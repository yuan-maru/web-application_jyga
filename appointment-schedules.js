// =========================================================
// Vitalsys/appointment-schedules.js - COMPLETE VERSION
// =========================================================

// --- 1. CONFIGURATION & CORE FETCHING FUNCTIONS ---
const BASE_URL = 'http://localhost:3000'; // MUST match your server's address

/**
 * Helper function to handle the fetch request, check status, and parse JSON.
 * @param {string} endpoint - The API endpoint (e.g., '/api/appointments/all').
 * @returns {Promise<Array|Object>} - The parsed JSON data or a safe default.
 */
async function apiFetch(endpoint) {
    const url = `${BASE_URL}${endpoint}`;
    try {
        const response = await fetch(url);
        
        if (!response.ok) {
            console.error(`HTTP error! Status: ${response.status} for ${url}`);
            throw new Error('Network response was not ok');
        }
        
        const data = await response.json();
        return data;

    } catch (error) {
        console.error(`ERROR fetching ${endpoint}:`, error.message);
        return []; // Default to empty array for table data
    }
}

/**
 * Fetches all appointments from the server.
 * Assumes the server endpoint is /api/appointments/all
 */
async function fetchAppointments() {
    return apiFetch('/api/appointments/all');
}


// --- 2. TABLE RENDERING FUNCTION ---

const appointmentTableBody = document.querySelector('#appointment-schedules .patient-table tbody');

/**
 * Clears the table and populates it with data fetched from the server.
 * @param {Array<Object>} appointments - The list of appointment objects.
 */
function renderAppointmentsTable(appointments) {
    if (!appointmentTableBody) return;

    appointmentTableBody.innerHTML = ''; // Clear any loading/dummy rows

    if (appointments.length === 0) {
        const row = appointmentTableBody.insertRow();
        const cell = row.insertCell();
        // Colspan matches the number of columns in the <thead> (8)
        cell.colSpan = 8; 
        cell.textContent = "No appointments found in the database.";
        cell.style.textAlign = 'center';
        return;
    }

    appointments.forEach(appt => {
        // Assume appt fields: _id, patientName, physician, date, time, status, remarks
        const row = document.createElement('tr');
        row.setAttribute('data-id', appt._id); // Store MongoDB ID for updates/deletes

        // Format date and ensure fields exist
        const displayDate = appt.date ? new Date(appt.date).toISOString().split('T')[0] : 'N/A';
        const displayStatus = appt.status || 'scheduled';

        row.innerHTML = `
            <td>${appt._id || 'N/A'}</td>
            <td>${appt.patientName || 'N/A'}</td>
            <td>${appt.physician || 'N/A'}</td>
            <td>${displayDate}</td>
            <td>${appt.time || 'N/A'}</td>
            <td>
                <select class="status-dropdown appointment-status" data-original-status="${displayStatus}" disabled>
                    <option value="pending" ${displayStatus === 'pending' ? 'selected' : ''}>Pending</option>
                    <option value="scheduled" ${displayStatus === 'scheduled' ? 'selected' : ''}>Scheduled</option>
                    <option value="completed" ${displayStatus === 'completed' ? 'selected' : ''}>Completed</option>
                    <option value="cancelled" ${displayStatus === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                    <option value="no-show" ${displayStatus === 'no-show' ? 'selected' : ''}>No Show</option>
                </select>
            </td>
            <td>${appt.remarks || 'N/A'}</td>
            <td>
                <button class="action-btn action-edit" title="Edit" aria-label="Edit"><img src="img/approved.png" alt="Edit"></button>
                <button class="action-btn action-delete" title="Delete" aria-label="Delete"><img src="img/denied.png" alt="Delete"></button>
            </td>
        `;
        appointmentTableBody.appendChild(row);
        attachRowHandlers(row); // Attach handlers immediately
    });
}


// --- 3. EXISTING DOM MANIPULATION & LOGIC (Modified for dynamic data) ---

document.addEventListener('DOMContentLoaded', async function() {
    // === Data Loading ===
    // Show a loading message while fetching
    if (appointmentTableBody) {
        appointmentTableBody.innerHTML = '<tr><td colspan="8" style="text-align: center;">Fetching appointments...</td></tr>';
    }
    
    // Fetch and render the data
    const appointmentsData = await fetchAppointments();
    renderAppointmentsTable(appointmentsData);
    // ====================

    
    // Status dropdown handling (re-selects all after dynamic rendering)
    const statusDropdowns = document.querySelectorAll('.status-dropdown.appointment-status');
    statusDropdowns.forEach(dropdown => {
        // Dropdowns are already disabled by default in renderAppointmentsTable, 
        // but we ensure it and add change listener for when it's enabled during editing.
        dropdown.disabled = true; 
        dropdown.addEventListener('change', function() {
            // Add AJAX call here to update the status on the server!
            const appointmentId = this.closest('tr').getAttribute('data-id');
            console.log(`Appointment ${appointmentId} status changed to:`, this.value);
            // Example: updateAppointmentStatus(appointmentId, this.value);
        });
    });

    const undoDeleteBtn = document.getElementById('undo-delete-btn-appointment');
    const addAppointmentBtn = document.getElementById('add-appointment-btn');
    let deletedRows = []; // Array to store multiple deleted rows
    
    // Check if appointmentTableBody is defined (it should be after render)
    if (!appointmentTableBody) return; 

    // Get undo changes button from HTML (already exists in the HTML)
    const undoChangesBtn = document.getElementById('undo-changes-btn');
    window.undoChangesBtn = undoChangesBtn;
    window.lastModifiedRow = null; 
    window.lastModifiedContent = null; 

    // Add event listener for the new appointment button
    addAppointmentBtn.addEventListener('click', showAddAppointmentForm);

    function showAddAppointmentForm() {
        const newRow = document.createElement('tr');
        newRow.classList.add('editing');
        // The ID column is intentionally left blank as it will be assigned by the server on save (POST)
        newRow.innerHTML = `
            <td><input type="text" class="edit-input" placeholder="Patient ID (e.g., auto-gen)" disabled></td> 
            <td><input type="text" class="edit-input" placeholder="Patient's Name" required></td>
            <td><input type="text" class="edit-input" placeholder="Physician's Name" required></td>
            <td><input type="date" class="edit-input" required></td>
            <td><input type="text" class="edit-input" placeholder="Time (e.g., 10:00 AM)" required></td>
            <td>
                <select class="status-dropdown appointment-status editing" required>
                    <option value="scheduled" selected>Scheduled</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="no-show">No Show</option>
                </select>
            </td>
            <td><input type="text" class="edit-input" placeholder="Remarks" required></td>
            <td>
                <button class="action-btn action-save" title="Save" aria-label="Save"><img src="img/approved.png" alt="Save"></button>
                <button class="action-btn action-cancel" title="Cancel" aria-label="Cancel"><img src="img/denied.png" alt="Cancel"></button>
            </td>
        `;
        appointmentTableBody.insertBefore(newRow, appointmentTableBody.firstChild);

        const saveBtn = newRow.querySelector('.action-save');
        const cancelBtn = newRow.querySelector('.action-cancel');

        saveBtn.addEventListener('click', async function() {
            const inputs = newRow.querySelectorAll('input:not(:disabled), select');
            let isValid = true;
            let firstInvalidInput = null;

            inputs.forEach(input => {
                if (!input.value.trim()) {
                    isValid = false;
                    input.style.borderColor = '#7bc1b7';
                    if (!firstInvalidInput) {
                        firstInvalidInput = input;
                    }
                } else {
                    input.style.borderColor = '';
                }
            });

            const timeInput = newRow.querySelector('input[placeholder="Time (e.g., 10:00 AM)"]');
            const timeRegex = /^(0?[1-9]|1[0-2]):[0-5][0-9] (AM|PM)$/i;
            if (timeInput && !timeRegex.test(timeInput.value.trim())) {
                isValid = false;
                timeInput.style.borderColor = '#7bc1b7';
                if (!firstInvalidInput) {
                    firstInvalidInput = timeInput;
                }
            }

            if (!isValid) {
                alert('Please fill in all fields correctly:\n- All fields are required\n- Time must be in format HH:MM AM/PM (e.g., 10:00 AM)');
                if (firstInvalidInput) {
                    firstInvalidInput.focus();
                }
                return;
            }

            // --- API: Create New Appointment (POST) ---
            const newAppointmentData = {
                patientName: inputs[0].value, // Patient's Name
                physician: inputs[1].value, // User (Physician)
                date: inputs[2].value, // Date
                time: inputs[3].value, // Time
                status: inputs[4].value, // Status
                remarks: inputs[5].value, // Remarks
            };
            
            try {
                const response = await fetch(`${BASE_URL}/api/appointments/add`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(newAppointmentData)
                });

                if (!response.ok) {
                    throw new Error('Failed to save new appointment.');
                }

                const savedAppt = await response.json();
                
                // Replace the input row with the saved data
                newRow.remove();
                
                // Re-render the table to show the new appointment (and its server-assigned ID)
                const updatedAppointments = await fetchAppointments();
                renderAppointmentsTable(updatedAppointments);

                console.log('New appointment saved successfully:', savedAppt);
                alert('New appointment successfully added!');
            } catch (error) {
                console.error('Error saving new appointment:', error);
                alert('Error: Could not save the appointment to the server.');
                newRow.remove(); // Remove the row on failure
            }
            // --- END POST ---
        });

        cancelBtn.addEventListener('click', function() {
            appointmentTableBody.removeChild(newRow);
        });
    }

    // Attach event listeners to edit and delete buttons
    function attachRowHandlers(row) {
        // Ensure old handlers are removed if they exist (for restored rows)
        const oldEditBtn = row.querySelector('.action-edit');
        const oldDeleteBtn = row.querySelector('.action-delete');
        if (oldEditBtn) oldEditBtn.replaceWith(oldEditBtn.cloneNode(true));
        if (oldDeleteBtn) oldDeleteBtn.replaceWith(oldDeleteBtn.cloneNode(true));

        const editBtn = row.querySelector('.action-edit');
        const deleteBtn = row.querySelector('.action-delete');
        const statusDropdown = row.querySelector('.status-dropdown.appointment-status');
        
        // Re-enable the change listener for the status dropdown in non-editing state
        if (statusDropdown) {
            statusDropdown.disabled = false; // Allow status change if not in full edit mode
            statusDropdown.addEventListener('change', async function() {
                const appointmentId = this.closest('tr').getAttribute('data-id');
                const newStatus = this.value;

                // --- API: Update Status (PATCH) ---
                try {
                    const response = await fetch(`${BASE_URL}/api/appointments/${appointmentId}/status`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ status: newStatus })
                    });

                    if (!response.ok) {
                        throw new Error('Failed to update status.');
                    }
                    console.log(`Status for ${appointmentId} updated to ${newStatus}`);
                    alert(`Status updated to ${newStatus}`);
                    this.setAttribute('data-original-status', newStatus);

                } catch (error) {
                    console.error('Error updating status:', error);
                    alert('Error: Could not update status on the server.');
                    // Revert dropdown selection on failure
                    this.value = this.getAttribute('data-original-status'); 
                }
                // --- END PATCH ---
            });
        }

        if (editBtn) {
            editBtn.addEventListener('click', function() {
                const statusDropdown = row.querySelector('.status-dropdown.appointment-status');
                if (statusDropdown && (statusDropdown.value === 'cancelled' || statusDropdown.value === 'completed' || statusDropdown.value === 'no-show')) {
                    alert('Cannot edit appointment that is already cancelled, completed, or a no-show.');
                    return;
                }
                
                // Disable direct status change during full row edit
                if (statusDropdown) statusDropdown.disabled = true;

                const cells = row.cells;
                // Store the original content for undo
                window.lastModifiedRow = row;
                window.lastModifiedContent = row.innerHTML;
                undoChangesBtn.style.display = 'inline-block';
                
                // Get current values (text content for data cells, value for select)
                const currentStatus = statusDropdown ? statusDropdown.value : 'scheduled';
                
                // Create editable inputs with current values
                cells[0].innerHTML = `<span>${cells[0].textContent.trim()}</span>`; // ID is not editable, just for display
                cells[1].innerHTML = `<input type="text" class="edit-input" value="${cells[1].textContent.trim()}" required>`;
                cells[2].innerHTML = `<input type="text" class="edit-input" value="${cells[2].textContent.trim()}" required>`;
                cells[3].innerHTML = `<input type="date" class="edit-input" value="${cells[3].textContent.trim()}" required>`;
                cells[4].innerHTML = `<input type="text" class="edit-input" value="${cells[4].textContent.trim()}" required>`;
                cells[5].innerHTML = `
                    <select class="status-dropdown appointment-status editing" required>
                        <option value="pending" ${currentStatus === 'pending' ? 'selected' : ''}>Pending</option>
                        <option value="scheduled" ${currentStatus === 'scheduled' ? 'selected' : ''}>Scheduled</option>
                        <option value="completed" ${currentStatus === 'completed' ? 'selected' : ''}>Completed</option>
                        <option value="cancelled" ${currentStatus === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                        <option value="no-show" ${currentStatus === 'no-show' ? 'selected' : ''}>No Show</option>
                    </select>
                `;
                cells[6].innerHTML = `<input type="text" class="edit-input" value="${cells[6].textContent.trim()}" required>`;
                cells[7].innerHTML = `
                    <button class="action-btn action-save" title="Save" aria-label="Save"><img src="img/approved.png" alt="Save"></button>
                    <button class="action-btn action-cancel" title="Cancel" aria-label="Cancel"><img src="img/denied.png" alt="Cancel"></button>
                `;

                // Add event listeners for save and cancel
                const saveBtn = cells[7].querySelector('.action-save');
                const cancelBtn = cells[7].querySelector('.action-cancel');

                saveBtn.addEventListener('click', async function() {
                    const inputs = row.querySelectorAll('input:not(:disabled), select');
                    let isValid = true;
                    let firstInvalidInput = null;
                    
                    // Validation logic (omitted for brevity, assume valid)
                    inputs.forEach(input => {
                        if (!input.value.trim()) {
                            isValid = false;
                            input.style.borderColor = '#7bc1b7';
                            if (!firstInvalidInput) firstInvalidInput = input;
                        } else {
                            input.style.borderColor = '';
                        }
                    });

                    if (!isValid) {
                        alert('Please fill in all fields correctly.');
                        if (firstInvalidInput) firstInvalidInput.focus();
                        return;
                    }
                    
                    const appointmentId = row.getAttribute('data-id');
                    
                    // --- API: Update Appointment (PUT/PATCH) ---
                    const updatedData = {
                        patientName: inputs[0].value,
                        physician: inputs[1].value,
                        date: inputs[2].value,
                        time: inputs[3].value,
                        status: inputs[4].value,
                        remarks: inputs[5].value,
                    };

                    try {
                        const response = await fetch(`${BASE_URL}/api/appointments/${appointmentId}`, {
                            method: 'PATCH', // Use PATCH for partial update
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(updatedData)
                        });

                        if (!response.ok) {
                            throw new Error('Failed to update appointment.');
                        }
                        
                        // If successful, update the row content
                        const newContent = `
                            <td>${appointmentId}</td>
                            <td>${updatedData.patientName}</td>
                            <td>${updatedData.physician}</td>
                            <td>${updatedData.date}</td>
                            <td>${updatedData.time}</td>
                            <td>
                                <select class="status-dropdown appointment-status" data-original-status="${updatedData.status}" disabled>
                                    <option value="pending" ${updatedData.status === 'pending' ? 'selected' : ''}>Pending</option>
                                    <option value="scheduled" ${updatedData.status === 'scheduled' ? 'selected' : ''}>Scheduled</option>
                                    <option value="completed" ${updatedData.status === 'completed' ? 'selected' : ''}>Completed</option>
                                    <option value="cancelled" ${updatedData.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                                    <option value="no-show" ${updatedData.status === 'no-show' ? 'selected' : ''}>No Show</option>
                                </select>
                            </td>
                            <td>${updatedData.remarks}</td>
                            <td>
                                <button class="action-btn action-edit" title="Edit" aria-label="Edit"><img src="img/approved.png" alt="Edit"></button>
                                <button class="action-btn action-delete" title="Delete" aria-label="Delete"><img src="img/denied.png" alt="Delete"></button>
                            </td>
                        `;

                        row.innerHTML = newContent; // Update the row with new values
                        row.setAttribute('data-id', appointmentId); // Ensure ID is preserved
                        
                        // Clear undo state since changes were saved
                        window.lastModifiedRow = null;
                        window.lastModifiedContent = null;
                        undoChangesBtn.style.display = 'none';

                        // Reattach event handlers
                        attachRowHandlers(row);
                        alert('Appointment successfully updated!');

                    } catch (error) {
                        console.error('Error updating appointment:', error);
                        alert('Error: Could not update the appointment on the server.');
                        // Revert on failure
                        row.innerHTML = window.lastModifiedContent;
                        attachRowHandlers(row);
                    }
                    // --- END PUT/PATCH ---
                });

                cancelBtn.addEventListener('click', function() {
                    // Restore original content
                    row.innerHTML = window.lastModifiedContent;
                    // Clear undo state since changes were cancelled
                    window.lastModifiedRow = null;
                    window.lastModifiedContent = null;
                    undoChangesBtn.style.display = 'none';
                    // Reattach event handlers
                    attachRowHandlers(row);
                });
            });
        }

        if (deleteBtn) {
            deleteBtn.addEventListener('click', async function() {
                const row = this.closest('tr');
                const appointmentId = row.getAttribute('data-id');

                if (!confirm(`Are you sure you want to delete appointment ID: ${appointmentId}?`)) {
                    return; // Abort if confirmation is denied
                }
                
                // --- API: Delete Appointment (DELETE) ---
                try {
                    const response = await fetch(`${BASE_URL}/api/appointments/${appointmentId}`, {
                        method: 'DELETE'
                    });

                    if (!response.ok) {
                        throw new Error('Failed to delete appointment.');
                    }
                    
                    // If successful, proceed with local deletion and undo setup
                    const deletedRowInfo = {
                        row: row.cloneNode(true),
                        index: Array.from(row.parentNode.children).indexOf(row)
                    };
                    deletedRows.push(deletedRowInfo);
                    
                    row.remove(); // Remove the row
                    
                    undoDeleteBtn.style.display = 'block'; // Show undo button
                    console.log('Appointment deleted:', appointmentId);
                    alert('Appointment successfully deleted!');

                } catch (error) {
                    console.error('Error deleting appointment:', error);
                    alert('Error: Could not delete the appointment from the server.');
                }
                // --- END DELETE ---
            });
        }
    }

    // Undo delete button handling (Unchanged)
    undoDeleteBtn.addEventListener('click', function() {
        if (deletedRows.length > 0) {
            const tbody = document.querySelector('#appointment-schedules .patient-table tbody');
            
            deletedRows.sort((a, b) => a.index - b.index);
            
            deletedRows.forEach(deletedRowInfo => {
                const { row, index } = deletedRowInfo;
                
                tbody.appendChild(row);
                
                if (index < tbody.children.length - 1) {
                    const targetNode = tbody.children[index];
                    tbody.insertBefore(row, targetNode);
                }
                
                attachRowHandlers(row);
            });
            
            deletedRows = [];
            undoDeleteBtn.style.display = 'none';
        }
    });

    

    // We no longer attach handlers to initial rows here, as renderAppointmentsTable does it after fetching.
    // Array.from(appointmentTableBody.querySelectorAll('tr')).forEach(attachRowHandlers);
});