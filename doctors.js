// doctors.js - Logic for Doctor Management (CRUD with API)

// --- CONFIGURATION ---
const API_BASE_URL = 'http://localhost:3000/api/doctors';
const usersTableBody = document.getElementById('users-table-body');
const addUserBtn = document.getElementById('add-user-btn');
const undoChangesBtn = document.getElementById('undo-changes-btn');

let lastModifiedRow = null;
let lastModifiedContent = null;
let originalRows = new Map(); // Store original state of all rows

// --- UTILITY FUNCTIONS ---

/**
 * Shows a custom status alert (replacing native alert).
 * @param {string} message - The message to display.
 * @param {string} [type='success'] - 'success' or 'error'.
 */
function showStatusAlert(message, type = 'success') {
    const container = document.getElementById('undo-delete-container');
    const alertElement = document.getElementById('status-alert') || document.createElement('div');
    
    alertElement.id = 'status-alert';
    alertElement.className = `status-alert ${type}`;
    alertElement.textContent = message;
    alertElement.style.display = 'block';

    if (!document.getElementById('status-alert')) {
        container.appendChild(alertElement);
    }

    // Hide after 3 seconds
    setTimeout(() => {
        alertElement.style.display = 'none';
    }, 3000);
}

/**
 * Displays a loading state in the table.
 * @param {boolean} show - true to show loading, false to hide.
 */
function toggleLoading(show) {
    if (show) {
        usersTableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 2rem;">
            <i class="fas fa-spinner fa-spin"></i> Loading doctors data...
        </td></tr>`;
    } else {
        // This is primarily for hiding the initial loading state before rendering data
        if (usersTableBody.querySelector('.fa-spinner')) {
             usersTableBody.innerHTML = '';
        }
    }
}

// --- DATA FETCHING (READ) ---

async function fetchDoctors() {
    toggleLoading(true);
    try {
        const response = await fetch(API_BASE_URL);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const doctors = await response.json();
        renderDoctors(doctors);
    } catch (error) {
        console.error("Error fetching doctors:", error);
        usersTableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; color: red; padding: 2rem;">
            <i class="fas fa-exclamation-triangle"></i> Failed to load doctors. Check API connection.
        </td></tr>`;
    }
}

/**
 * Renders the fetched doctor data into the table body.
 * @param {Array<Object>} doctors - Array of doctor objects.
 */
function renderDoctors(doctors) {
    usersTableBody.innerHTML = ''; // Clear existing (static/loading) rows
    originalRows.clear(); // Clear original state map

    if (doctors.length === 0) {
        usersTableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 2rem;">No doctor records found.</td></tr>`;
        return;
    }

    doctors.forEach(doctor => {
        // Format schedule for display
        let scheduleDisplay = doctor.schedule || 'N/A';
        // Check for common time formats to add <br>
        const timePattern = /(\d{1,2}:\d{2}(?:AM|PM)-\d{1,2}:\d{2}(?:AM|PM))/;
        if (timePattern.test(scheduleDisplay)) {
            scheduleDisplay = scheduleDisplay.replace(timePattern, '<br>$1');
        }

        const row = document.createElement('tr');
        // IMPORTANT: Use the actual MongoDB _id for data-id attribute for update/delete
        row.setAttribute('data-id', doctor._id); 
        
        // Use a unique Doctor ID if one exists, otherwise fallback to _id or N/A
        const doctorId = doctor.doctorID || doctor._id.substring(0, 8); 

        row.innerHTML = `
            <td>${doctorId}</td>
            <td>${doctor.fullName || 'N/A'}</td>
            <td>${doctor.specialization || 'N/A'}</td>
            <td>${doctor.licenseNumber || 'N/A'}</td>
            <td>${doctor.phoneNumber || 'N/A'}</td>
            <td>${scheduleDisplay}</td>
            <td>
                <button class="action-btn action-edit" title="Edit" aria-label="Edit"><img src="img/edit.png" alt="Edit"></button>
                <button class="action-btn action-delete" title="Delete" aria-label="Delete"><img src="img/delete.png" alt="Delete"></button>
            </td>
        `;

        // Store the original HTML content
        originalRows.set(row.getAttribute('data-id'), { content: row.innerHTML });
        usersTableBody.appendChild(row);
        attachRowHandlers(row);
    });
    toggleLoading(false);
}


// --- CRUD OPERATIONS (CREATE, UPDATE, DELETE) ---

/**
 * Handles adding a new doctor (POST request).
 * @param {HTMLElement} row - The row element containing the new data.
 * @param {Array<HTMLInputElement>} inputs - Array of input elements.
 */
async function addDoctor(row, inputs) {
    const doctorData = {
        doctorID: inputs[0].value.trim(),
        fullName: inputs[1].value.trim(),
        specialization: inputs[2].value.trim(),
        licenseNumber: inputs[3].value.trim(),
        phoneNumber: inputs[4].value.trim(),
        schedule: inputs[5].value.trim(),
    };

    try {
        const response = await fetch(API_BASE_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(doctorData),
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to add doctor.');
        }

        // Wait for the new doctor object (including the MongoDB _id)
        await response.json();
        showStatusAlert('Doctor added successfully!', 'success');
        
        // Re-fetch all doctors to update the table with the new API-assigned _id
        fetchDoctors(); 

    } catch (error) {
        showStatusAlert(`Error: ${error.message}`, 'error');
        console.error("Error adding doctor:", error);
        // Remove the row if the creation failed
        usersTableBody.removeChild(row);
    }
}

/**
 * Handles editing an existing doctor (PUT request).
 * @param {HTMLElement} row - The row element being edited.
 * @param {Array<HTMLInputElement>} inputs - Array of input elements.
 */
async function editDoctor(row, inputs) {
    const doctorId = row.getAttribute('data-id');
    const updateData = {
        doctorID: inputs[0].value.trim(),
        fullName: inputs[1].value.trim(),
        specialization: inputs[2].value.trim(),
        licenseNumber: inputs[3].value.trim(),
        phoneNumber: inputs[4].value.trim(),
        schedule: inputs[5].value.trim(),
    };

    try {
        const response = await fetch(`${API_BASE_URL}/${doctorId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updateData),
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to update doctor.');
        }

        // Apply visual updates immediately after successful API call
        updateRowContent(row, updateData);
        showStatusAlert('Doctor updated successfully!', 'success');
        
    } catch (error) {
        showStatusAlert(`Error: ${error.message}`, 'error');
        console.error("Error updating doctor:", error);
        
        // If API fails, revert the row visually (using the 'Cancel' logic)
        undoChangesBtn.click(); // Trigger the cancel button to revert the local row state
    }
}

/**
 * Handles deleting a doctor (DELETE request).
 * @param {HTMLElement} row - The row element to delete.
 */
async function deleteDoctor(row) {
    const doctorId = row.getAttribute('data-id');
    const doctorName = row.cells[1].textContent.trim();

    if (!confirm(`Are you sure you want to permanently delete the record for Dr. ${doctorName}?`)) {
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/${doctorId}`, {
            method: 'DELETE',
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to delete doctor.');
        }

        // Remove the row from the DOM upon successful API deletion
        usersTableBody.removeChild(row);
        showStatusAlert(`Doctor ${doctorName} deleted successfully.`, 'success');

    } catch (error) {
        showStatusAlert(`Error: ${error.message}`, 'error');
        console.error("Error deleting doctor:", error);
    }
}


// --- UI MANIPULATION AND EVENT HANDLERS ---

/**
 * Finalizes the visual update of the row after a successful API edit.
 */
function updateRowContent(row, data) {
    // Format schedule for display
    let scheduleDisplay = data.schedule;
    const timePattern = /(\d{1,2}:\d{2}(?:AM|PM)-\d{1,2}:\d{2}(?:AM|PM))/;
    if (timePattern.test(scheduleDisplay)) {
        scheduleDisplay = scheduleDisplay.replace(timePattern, '<br>$1');
    }

    const newContent = `
        <td>${data.doctorID}</td>
        <td>${data.fullName}</td>
        <td>${data.specialization}</td>
        <td>${data.licenseNumber}</td>
        <td>${data.phoneNumber}</td>
        <td>${scheduleDisplay}</td>
        <td>
            <button class="action-btn action-edit" title="Edit" aria-label="Edit"><img src="img/edit.png" alt="Edit"></button>
            <button class="action-btn action-delete" title="Delete" aria-label="Delete"><img src="img/delete.png" alt="Delete"></button>
        </td>
    `;
    
    // Update the row with new values
    row.innerHTML = newContent;

    // Update the original state map
    originalRows.set(row.getAttribute('data-id'), { content: newContent });

    // Clear undo state since changes were saved
    lastModifiedRow = null;
    lastModifiedContent = null;
    undoChangesBtn.style.display = 'none';

    // Reattach event handlers
    attachRowHandlers(row);
}


/**
 * Attaches event listeners to the edit and delete buttons of a table row.
 */
function attachRowHandlers(row) {
    // Detach any existing handlers to prevent duplicates by cloning the node
    const clone = row.cloneNode(true);
    row.parentNode.replaceChild(clone, row);
    row = clone; 
    
    // If the row was removed (e.g., failed add, or successful delete), stop here
    if (!row.parentElement) return; 

    const editBtn = row.querySelector('.action-edit');
    const deleteBtn = row.querySelector('.action-delete');
    
    if (editBtn) {
        editBtn.addEventListener('click', function() {
            const cells = row.cells;
            
            // Store the original content for undo (cancel edit)
            lastModifiedRow = row;
            lastModifiedContent = row.innerHTML;
            undoChangesBtn.style.display = 'inline-block';
            
            // Get current schedule value, replacing <br> with space for editing
            const scheduleValue = cells[5].textContent.trim().replace(/\s*<br>\s*/g, ' ').trim();
            
            // Create editable inputs with current values
            // Note: Doctor ID (cells[0]) is kept editable for convenience, but consider making it read-only
            cells[0].innerHTML = `<input type="text" class="edit-input" value="${cells[0].textContent.trim()}" required>`;
            cells[1].innerHTML = `<input type="text" class="edit-input" value="${cells[1].textContent.trim()}" required>`;
            cells[2].innerHTML = `<input type="text" class="edit-input" value="${cells[2].textContent.trim()}" required>`;
            cells[3].innerHTML = `<input type="text" class="edit-input" value="${cells[3].textContent.trim()}" required>`;
            cells[4].innerHTML = `<input type="tel" class="edit-input" value="${cells[4].textContent.trim()}" required>`;
            cells[5].innerHTML = `<input type="text" class="edit-input" value="${scheduleValue}" required>`;
            cells[6].innerHTML = `
                <button class="action-btn action-save" title="Save" aria-label="Save">Save</button>
            `;

            // Add event listener for save
            const saveBtn = cells[6].querySelector('.action-save');

            saveBtn.addEventListener('click', function() {
                const inputs = row.querySelectorAll('input, select');
                if (validateForm(row, inputs)) {
                    editDoctor(row, inputs); // Call API Update function
                }
            });
        });
    }

    if (deleteBtn) {
        deleteBtn.addEventListener('click', function() {
            deleteDoctor(row); // Call API Delete function with confirmation inside
        });
    }
}

/**
 * Shows the form inputs for adding a new doctor at the top of the table.
 */
function showAddUserForm() {
    // Check if a new row is already being edited
    if (usersTableBody.querySelector('.new-row-editing')) {
        showStatusAlert('Please save or cancel the currently added doctor first.', 'error');
        return;
    }
    
    const newRow = document.createElement('tr');
    newRow.classList.add('new-row-editing');
    newRow.innerHTML = `
        <td><input type="text" class="edit-input" placeholder="Doctor ID (e.g., D003)" required></td>
        <td><input type="text" class="edit-input" placeholder="Full Name" required></td>
        <td><input type="text" class="edit-input" placeholder="Specialization" required></td>
        <td><input type="text" class="edit-input" placeholder="License Number" required></td>
        <td><input type="tel" class="edit-input" placeholder="+63 9xx xxx xxxx" required></td>
        <td><input type="text" class="edit-input" placeholder="Schedule (e.g., MWF 9-5)" required></td>
        <td>
            <button class="action-btn action-save new-save" title="Save" aria-label="Save">Save</button>
            <button class="action-btn action-cancel new-cancel" title="Cancel" aria-label="Cancel">Cancel</button>
        </td>
    `;
    usersTableBody.insertBefore(newRow, usersTableBody.firstChild);

    const saveBtn = newRow.querySelector('.action-save');
    const cancelBtn = newRow.querySelector('.action-cancel');
    const inputs = newRow.querySelectorAll('input, select');

    saveBtn.addEventListener('click', function() {
        if (validateForm(newRow, inputs)) {
            addDoctor(newRow, inputs); // Call API Create function
        }
    });
    
    cancelBtn.addEventListener('click', function() {
        usersTableBody.removeChild(newRow);
    });
}

/**
 * Validates form inputs for both add and edit operations.
 */
function validateForm(row, inputs) {
    let isValid = true;
    let firstInvalidInput = null;

    inputs.forEach(input => {
        input.style.borderColor = ''; // Reset border
        if (!input.value.trim()) {
            isValid = false;
            input.style.borderColor = '#7bc1b7';
            if (!firstInvalidInput) {
                firstInvalidInput = input;
            }
        }
    });

    const phoneInput = row.querySelector('input[type="tel"]');
    const phoneValue = phoneInput ? phoneInput.value.trim() : '';
    // Basic phone pattern check: starts with +63, followed by 10 or more digits/spaces
    const phonePattern = /^\+63[\s\d]{10,}$/; 
    
    if (phoneInput && !phonePattern.test(phoneValue)) {
        isValid = false;
        phoneInput.style.borderColor = '#7bc1b7';
        if (!firstInvalidInput) {
            firstInvalidInput = phoneInput;
        }
    }

    if (!isValid) {
        showStatusAlert('Please fill in all fields correctly (e.g., Phone number format: +63 917 456 7821).', 'error');
        if (firstInvalidInput) {
            firstInvalidInput.focus();
        }
        return false;
    }
    return true;
}


// --- DOMContentLoaded and Initial Setup ---

document.addEventListener('DOMContentLoaded', function() {
    // Inject custom styles (Action button hover, Alert)
    const style = document.createElement('style');
    style.textContent = `
        .action-btn:hover { background-color: #b8e0d8 !important; opacity: 1 !important; }
        .status-alert {
            position: fixed; bottom: 2rem; right: 2rem; z-index: 1000;
            padding: 10px 20px; border-radius: 4px; color: white;
            font-weight: bold; box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            display: none; transition: opacity 0.3s;
        }
        .status-alert.success { background-color: #4CAF50; }
        .status-alert.error { background-color: #f44336; }
    `;
    document.head.appendChild(style);

    // Initial data fetch
    fetchDoctors(); 

    // Event Listeners
    addUserBtn.addEventListener('click', showAddUserForm);

    // Undo Changes (Cancel Edit)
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

    // --- ADMIN LOGOUT LOGIC ---
    const logoutLink = document.getElementById('admin-logout-link');
    const logoutModal = document.getElementById('logoutModal');

    // Logout Modal Functions (defined globally for HTML access)
    window.openLogoutModal = function() {
        if (logoutModal) {
            logoutModal.style.display = 'flex';
        }
    }

    window.closeLogoutModal = function() {
        if (logoutModal) {
            logoutModal.style.display = 'none';
        }
    }

    window.confirmLogout = function() {
        closeLogoutModal();
        // Clear local storage data for a clean logout
        localStorage.removeItem('isLoggedIn');
        localStorage.removeItem('currentUser');
        localStorage.removeItem('profileImage'); 
        // Use replace() for clean history to prevent navigation back to admin dashboard
        window.location.replace('index.html'); 
    }

    if (logoutLink) {
        logoutLink.addEventListener('click', function(e) {
            e.preventDefault();
            openLogoutModal();
        });
    }

    if (logoutModal) {
        logoutModal.addEventListener('click', function(e) {
            if (e.target === logoutModal) {
                closeLogoutModal();
            }
        });
    }
});