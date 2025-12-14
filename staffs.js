document.addEventListener('DOMContentLoaded', function() {
    // API Configuration
    // *** FIX APPLIED: Changed to singular 'staff' to match server.js route definition ***
    const API_BASE_URL = 'http://localhost:3000/api/staff'; 
    
    // DOM Elements
    const addStaffBtn = document.getElementById('add-staff-btn');
    const staffsTableBody = document.getElementById('staffs-table-body');
    const undoDeleteBtn = document.getElementById('undo-delete-btn-staffs');
    const undoChangesBtn = document.getElementById('undo-changes-btn');
    
    // State Management
    let deletedRows = []; 
    let lastModifiedRow = null;
    let lastModifiedContent = null;
    let originalRows = new Map();

    // --- API Functions ---

    // 1. Fetch all staff members (READ)
    async function fetchStaffs() {
        try {
            const response = await fetch(API_BASE_URL);
            if (!response.ok) {
                // If it's a 404, we can give a more specific error:
                if (response.status === 404) {
                    throw new Error(`Failed to load staff. Check if the API endpoint (${API_BASE_URL}) is correct on the server.`);
                }
                throw new Error(`Failed to load staffs. Status: ${response.status}`);
            }
            const staffs = await response.json();
            renderStaffsTable(staffs);
        } catch (error) {
            console.error(error.message);
            // Display error to the user
            staffsTableBody.innerHTML = `<tr><td colspan="7" style="color: red; text-align: center;">${error.message}. Check API connection.</td></tr>`;
        }
    }

    // 2. Add a new staff member (CREATE)
    async function addStaff(staffData) {
        try {
            const response = await fetch(API_BASE_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(staffData),
            });
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || 'Failed to add staff member.');
            }
            return await response.json(); // Returns the new staff object with the MongoDB _id
        } catch (error) {
            alert(`Error adding staff: ${error.message}`);
            console.error('Add Staff Error:', error);
            return null;
        }
    }

    // 3. Update an existing staff member (UPDATE)
    async function updateStaff(id, staffData) {
        try {
            const response = await fetch(`${API_BASE_URL}/${id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(staffData),
            });
            if (!response.ok) {
                 const errorData = await response.json();
                 throw new Error(errorData.message || 'Failed to update staff member.');
            }
            return await response.json(); // Returns the updated staff object
        } catch (error) {
            alert(`Error updating staff: ${error.message}`);
            console.error('Update Staff Error:', error);
            return null;
        }
    }

    // 4. Delete a staff member (DELETE)
    async function deleteStaff(id) {
        try {
            const response = await fetch(`${API_BASE_URL}/${id}`, {
                method: 'DELETE',
            });
            if (response.status === 404) {
                 throw new Error('Staff member not found.');
            }
            if (!response.ok && response.status !== 204) {
                throw new Error('Failed to delete staff member.');
            }
            return true; // Success (204 No Content)
        } catch (error) {
            alert(`Error deleting staff: ${error.message}`);
            console.error('Delete Staff Error:', error);
            return false;
        }
    }

    // --- Utility & Rendering Functions ---

    // Function to render a single staff member object into a table row
    function createStaffRow(staff) {
        const row = document.createElement('tr');
        // Store the MongoDB _id in a data attribute
        row.dataset.id = staff._id;

        // Format schedule - if it contains time format, add <br> before time
        let scheduleDisplay = staff.workSchedule || '';
        const timePattern = /(\d{1,2}:\d{2}(?:AM|PM)-\d{1,2}:\d{2}(?:AM|PM))/;
        if (timePattern.test(scheduleDisplay)) {
            scheduleDisplay = scheduleDisplay.replace(timePattern, '<br>$1');
        }

        row.innerHTML = `
            <td>${staff.staffID}</td>
            <td>${staff.fullName}</td>
            <td>${staff.position}</td>
            <td>${staff.contactNumber}</td>
            <td>${scheduleDisplay}</td>
            <td>${staff.department}</td>
            <td>
                <button class="action-btn action-edit" title="Edit" aria-label="Edit"><img src="img/edit.png" alt="Edit"></button>
                <button class="action-btn action-delete" title="Delete" aria-label="Delete"><img src="img/delete.png" alt="Delete"></button>
            </td>
        `;
        
        // Store original content for client-side undo/cancel
        originalRows.set(staff._id, { content: row.innerHTML });

        attachRowHandlers(row);
        return row;
    }

    // Function to render all staff members fetched from the API
    function renderStaffsTable(staffs) {
        staffsTableBody.innerHTML = ''; // Clear existing static rows
        if (staffs.length === 0) {
            staffsTableBody.innerHTML = `<tr><td colspan="7" style="text-align: center;">No staff records found.</td></tr>`;
            return;
        }
        staffs.forEach(staff => {
            staffsTableBody.appendChild(createStaffRow(staff));
        });
    }

    // Function to handle the form to add a new staff member
    function showAddStaffForm() {
        // ... (Your existing code to create and insert the new row form)
        const newRow = document.createElement('tr');
        newRow.classList.add('editing');
        newRow.innerHTML = `
            <td><input type="text" class="edit-input" placeholder="Staff ID" required></td>
            <td><input type="text" class="edit-input" placeholder="Full Name" required></td>
            <td><input type="text" class="edit-input" placeholder="Position" required></td>
            <td><input type="tel" class="edit-input" placeholder="+63 9xx xxx xxxx" required></td>
            <td><input type="text" class="edit-input" placeholder="Work Schedule (e.g., MWF 9-5)" required></td>
            <td><input type="text" class="edit-input" placeholder="Department" required></td>
            <td>
                <button class="action-btn action-save" title="Save" aria-label="Save">Save</button>
            </td>
        `;
        staffsTableBody.insertBefore(newRow, staffsTableBody.firstChild);

        const saveBtn = newRow.querySelector('.action-save');

        saveBtn.addEventListener('click', async function() {
            const inputs = newRow.querySelectorAll('input, select');
            let isValid = true;
            let firstInvalidInput = null;
            
            // Collect data
            const newStaffData = {
                staffID: inputs[0].value.trim(),
                fullName: inputs[1].value.trim(),
                position: inputs[2].value.trim(),
                contactNumber: inputs[3].value.trim(),
                workSchedule: inputs[4].value.trim(),
                department: inputs[5].value.trim(),
            };

            // Re-run validation logic (Must be robust)
            if (!newStaffData.staffID || !newStaffData.fullName || !newStaffData.position || !newStaffData.contactNumber || !newStaffData.workSchedule || !newStaffData.department) {
                 isValid = false;
            }
            
            // Added stricter phone validation message to match regex
            const phonePattern = /^\+63\s?\d{3}\s?\d{3}\s?\d{4}$/;
            if (!phonePattern.test(newStaffData.contactNumber.replace(/\s/g, ''))) { // strip spaces for pattern check
                 isValid = false;
            }

            if (!isValid) {
                 alert('Please fill in all fields correctly:\n- All fields are required\n- Phone number must start with +63 and follow the format +63 9XX XXX XXXX.');
                 // Focus logic here...
                 return;
            }

            // --- API Call for Creation ---
            const staff = await addStaff(newStaffData);

            if (staff) {
                // If successful, replace the form row with the new rendered row
                const savedRow = createStaffRow(staff);
                staffsTableBody.replaceChild(savedRow, newRow);
            } else {
                // If failed, just remove the temporary form row
                staffsTableBody.removeChild(newRow);
            }
        });
        
        // Add cancel button functionality if needed (similar to the edit undoChangesBtn)
    }

    // Function to attach edit/delete event handlers to a row
    function attachRowHandlers(row) {
        const editBtn = row.querySelector('.action-edit');
        const deleteBtn = row.querySelector('.action-delete');
        const rowId = row.dataset.id; // Get the MongoDB _id

        if (editBtn) {
            editBtn.removeEventListener('click', handleEditClick);
            editBtn.addEventListener('click', handleEditClick);
        }

        if (deleteBtn) {
            deleteBtn.removeEventListener('click', handleDeleteClick);
            deleteBtn.addEventListener('click', handleDeleteClick);
        }

        function handleEditClick() {
            // Your existing edit setup logic here
            const cells = row.cells;
            
            // Store the original content for undo
            lastModifiedRow = row;
            lastModifiedContent = row.innerHTML;
            undoChangesBtn.style.display = 'inline-block';
            
            // Get schedule value - handle <br> tags by replacing with space
            const scheduleValue = cells[4].textContent.trim().replace(/\s+/g, ' ');
            
            // Create editable inputs with current values
            cells[0].innerHTML = `<input type="text" class="edit-input" value="${cells[0].textContent.trim()}" required>`;
            cells[1].innerHTML = `<input type="text" class="edit-input" value="${cells[1].textContent.trim()}" required>`;
            cells[2].innerHTML = `<input type="text" class="edit-input" value="${cells[2].textContent.trim()}" required>`;
            cells[3].innerHTML = `<input type="tel" class="edit-input" value="${cells[3].textContent.trim()}" required>`;
            cells[4].innerHTML = `<input type="text" class="edit-input" value="${scheduleValue}" required>`;
            cells[5].innerHTML = `<input type="text" class="edit-input" value="${cells[5].textContent.trim()}" required>`;
            cells[6].innerHTML = `<button class="action-btn action-save" title="Save" aria-label="Save">Save</button>`;

            // Add event listener for save
            const saveBtn = cells[6].querySelector('.action-save');

            saveBtn.addEventListener('click', async function() {
                const inputs = row.querySelectorAll('input, select');
                let isValid = true;
                // ... (Validation logic here)
                
                // Collect data
                const updatedStaffData = {
                    staffID: inputs[0].value.trim(),
                    fullName: inputs[1].value.trim(),
                    position: inputs[2].value.trim(),
                    contactNumber: inputs[3].value.trim(),
                    workSchedule: inputs[4].value.trim(),
                    department: inputs[5].value.trim(),
                };
                
                // Re-run validation logic
                if (!updatedStaffData.staffID || !updatedStaffData.fullName || !updatedStaffData.position || !updatedStaffData.contactNumber || !updatedStaffData.workSchedule || !updatedStaffData.department) {
                     isValid = false;
                }
                
                const phonePattern = /^\+63\s?\d{3}\s?\d{3}\s?\d{4}$/;
                if (!phonePattern.test(updatedStaffData.contactNumber.replace(/\s/g, ''))) { 
                     isValid = false;
                }

                if (!isValid) {
                     alert('Please fill in all fields correctly (required fields and phone format: +63 9XX XXX XXXX).');
                     return;
                }


                // --- API Call for Update ---
                const updatedStaff = await updateStaff(rowId, updatedStaffData);

                if (updatedStaff) {
                    // If successful, re-render the row with the data returned from the server
                    const savedRow = createStaffRow(updatedStaff);
                    staffsTableBody.replaceChild(savedRow, row);
                    
                    // Clear undo state since changes were saved
                    lastModifiedRow = null;
                    lastModifiedContent = null;
                    undoChangesBtn.style.display = 'none';

                } else {
                    // If failed, restore the original content (undo)
                    // The alert is already handled in updateStaff function
                    if (lastModifiedRow && lastModifiedContent) {
                        lastModifiedRow.innerHTML = lastModifiedContent;
                        attachRowHandlers(lastModifiedRow);
                    }
                }
            });
        }
        
        function handleDeleteClick() {
            if (!confirm(`Are you sure you want to delete staff member with ID ${row.cells[0].textContent}?`)) {
                return;
            }

            // Temporarily hide the row and prepare for API call
            const deletedRowData = {
                row: row,
                index: Array.from(staffsTableBody.children).indexOf(row),
                id: rowId, // Store MongoDB _id
                content: row.innerHTML // Store original content
            };
            
            // Remove the row from the DOM immediately for better UX
            staffsTableBody.removeChild(row);
            
            // Add to the deleted queue for client-side undo
            deletedRows.push(deletedRowData);
            undoDeleteBtn.style.display = 'inline-block';
            
            // Immediately perform the API delete after a short delay for undo option
            setTimeout(async () => {
                // Only attempt delete if the user hasn't pressed 'Undo'
                const itemStillInQueue = deletedRows.find(item => item.id === rowId);

                if (itemStillInQueue) {
                    const success = await deleteStaff(rowId);
                    
                    if (success) {
                        // Successfully deleted from DB, remove from client-side queue permanently
                        deletedRows = deletedRows.filter(item => item.id !== rowId);
                        if (deletedRows.length === 0) {
                            undoDeleteBtn.style.display = 'none';
                        }
                    } else {
                        // API deletion failed, restore the row in the DOM and remove from queue
                        alert('Deletion failed on the server. Restoring row.');
                        const rows = Array.from(staffsTableBody.children);
                        if (deletedRowData.index >= rows.length) {
                             staffsTableBody.appendChild(deletedRowData.row);
                        } else {
                            staffsTableBody.insertBefore(deletedRowData.row, rows[deletedRowData.index]);
                        }
                        deletedRows = deletedRows.filter(item => item.id !== rowId);
                        if (deletedRows.length === 0) {
                            undoDeleteBtn.style.display = 'none';
                        }
                        attachRowHandlers(deletedRowData.row);
                    }
                }
            }, 5000); // 5 second window for undo
        }
    }

    // --- Event Listeners and Initial Load ---

    addStaffBtn.addEventListener('click', showAddStaffForm);
    
    // Undo Delete Button Logic (Client-side)
    undoDeleteBtn.addEventListener('click', function() {
        if (deletedRows.length > 0) {
            deletedRows.forEach(deletedRow => {
                const rows = Array.from(staffsTableBody.children);
                // Restore row in DOM
                if (deletedRow.index >= rows.length) {
                    staffsTableBody.appendChild(deletedRow.row);
                } else {
                    staffsTableBody.insertBefore(deletedRow.row, rows[deletedRow.index]);
                }
                // Restore content
                deletedRow.row.innerHTML = deletedRow.content;
                attachRowHandlers(deletedRow.row);
            });
            deletedRows = []; // Clear the deleted rows array
            undoDeleteBtn.style.display = 'none';
        }
    });

    // Undo Changes (Cancel Edit) Button Logic (Client-side)
    undoChangesBtn.addEventListener('click', function() {
        if (lastModifiedRow && lastModifiedContent) {
            // Restore the original content
            lastModifiedRow.innerHTML = lastModifiedContent;
            // Reattach event handlers
            attachRowHandlers(lastModifiedRow);
            // Clear the modified state
            lastModifiedRow = null;
            lastModifiedContent = null;
            // Hide the undo button
            undoChangesBtn.style.display = 'none';
        }
    });

    // Initial data load
    fetchStaffs();
    
    // Add style for action buttons hover
    const style = document.createElement('style');
    style.textContent = `
        .action-btn:hover {
            background-color: #b8e0d8 !important;
            opacity: 1 !important;
        }
    `;
    document.head.appendChild(style);

    // Initial setup of undo buttons visibility
    undoDeleteBtn.style.display = 'none';
    undoChangesBtn.style.display = 'none';
    undoChangesBtn.textContent = 'Cancel'; 
});

// Logout Modal Functions (unchanged, for completeness)
function openLogoutModal() {
    const modal = document.getElementById('logoutModal');
    if (modal) {
        modal.classList.add('active');
    }
}

function closeLogoutModal() {
    const modal = document.getElementById('logoutModal');
    if (modal) {
        modal.classList.remove('active');
    }
}

function confirmLogout() {
    localStorage.removeItem('currentUser'); 
    closeLogoutModal();
    window.location.href = 'index.html';
}

// Handle logout link click (unchanged, for completeness)
document.addEventListener('DOMContentLoaded', function() {
    const logoutLink = document.getElementById('admin-logout-link');
    if (logoutLink) {
        logoutLink.addEventListener('click', function(e) {
            e.preventDefault();
            openLogoutModal();
        });
    }

    const logoutModal = document.getElementById('logoutModal');
    if (logoutModal) {
        logoutModal.addEventListener('click', function(e) {
            if (e.target === logoutModal) {
                closeLogoutModal();
            }
        });
    }
});