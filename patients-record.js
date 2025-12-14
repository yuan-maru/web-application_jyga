// patients-record.js - FINAL FIX (Updated for Server Separation)

const API_BASE_URL = 'http://localhost:3000/api/patients'; // Base URL for patient API
let patientDataStore = {}; // Patient data storage
let currentPatientId = null; 
let deletedPatientId = null;
let deletedPatientRow = null;

// =========================================================
// 1. CORE UTILITY FUNCTIONS (NO CHANGE)
// =========================================================

/**
 * Displays a toast notification.
 * @param {string} message - The message to display.
 * @param {boolean} isSuccess - True for success (green), false for error (red).
 */
function showToast(message, isSuccess = true) {
    const toast = document.createElement('div');
    // Using inline styles to match user's previous success message implementation, but centralized
    toast.style.position = 'fixed';
    toast.style.top = '20px';
    toast.style.right = '20px';
    toast.style.backgroundColor = isSuccess ? '#4CAF50' : '#F44336';
    toast.style.color = 'white';
    toast.style.padding = '15px 25px';
    toast.style.borderRadius = '4px';
    toast.style.zIndex = '1000';
    toast.style.fontFamily = "'Poppins-Light', sans-serif";
    toast.textContent = message;
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.5s ease';
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.style.opacity = '1';
    }, 10); // Start transition

    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 500);
    }, 3000);
}


/**
 * Calculates age from a date of birth string.
 * @param {string} dateString - The date of birth (e.g., "1990-01-01").
 * @returns {number|string} The age or an empty string if invalid.
 */
function calculateAgeFromDate(dateString) {
    if (!dateString) return '';
    const birthDate = new Date(dateString);
    if (isNaN(birthDate.getTime())) return '';
    
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();

    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
        age--;
    }

    return age >= 0 ? age : '';
}

// Function to update the Age input based on DOB input
function calculateAge() {
    const dobInput = document.getElementById('patient-date-of-birth');
    const ageInput = document.getElementById('patient-age');
    if (dobInput && ageInput) {
        ageInput.value = calculateAgeFromDate(dobInput.value);
    }
}

/**
 * Formats an ISO date string for display (e.g., "June 16, 2000").
 * @param {string} dateString - The date string.
 * @returns {string} The formatted date.
 */
function formatDisplayDate(dateString) {
    if (!dateString) return '';
    const datePart = dateString.split('T')[0]; 
    const date = new Date(datePart + 'T00:00:00'); 
    
    if (isNaN(date.getTime())) return dateString;
    
    const months = ['January', 'February', 'March', 'April', 'May', 'June',
                    'July', 'August', 'September', 'October', 'November', 'December'];
    return `${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

// =========================================================
// 2. DATA FETCHING AND RENDERING
// =========================================================

/**
 * Fetches all patient records from the server and renders them into the table.
 */
async function fetchAndRenderPatients() {
    const tbody = document.getElementById('patients-table-body');
    tbody.innerHTML = '<tr><td colspan="5" style="text-align: center;">Loading patient records...</td></tr>';
    
    try {
        // Hitting the dedicated /api/patients route which now only returns records
        const response = await fetch(API_BASE_URL); 
        if (!response.ok) {
            throw new Error('Failed to fetch patient records: ' + response.statusText);
        }
        const records = await response.json(); // These are GUARANTEED to be records now
        
        tbody.innerHTML = ''; 
        patientDataStore = {}; 

        if (records.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align: center;">No patient records found.</td></tr>';
            return;
        }

        // Render new rows from fetched data
        records.forEach(patient => {
            const patientId = patient._id; 
            patientDataStore[patientId] = patient; // Store the full object
            
            const newRow = tbody.insertRow();
            newRow.setAttribute('data-patient-id', patientId);
            newRow.innerHTML = `
                <td>PT${patientId.slice(-4).toUpperCase()}</td> 
                <td>${patient.name || 'N/A'}</td>
                <td>${formatDisplayDate(patient.dateOfBirth)}</td>
                <td>${patient.gender || 'N/A'}</td>
                <td>
                    <button class="action-btn action-view" title="Edit Record" aria-label="Edit Record" onclick="openPatientModal('${patientId}')"><img src="img/view.png" alt="Edit Record"></button>
                    <button class="action-btn action-delete" title="Delete" aria-label="Delete" onclick="deletePatient('${patientId}', this)"><img src="img/delete.png" alt="Delete"></button>
                </td>
            `;
        });

    } catch (error) {
        console.error("Error fetching patient records:", error);
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: red;">Error fetching data: ${error.message}. Is the server running?</td></tr>`;
    }
}

// =========================================================
// 3. MODAL HANDLERS (NO CHANGE)
// =========================================================

/**
 * Loads patient data into the modal form.
 * @param {string} patientId - The MongoDB ID of the patient.
 */
function loadPatientData(patientId) {
    const patient = patientDataStore[patientId];
    
    if (!patient) {
        showToast('Patient data not found in local store.', false);
        return;
    }

    // Map fetched data to form fields
    const fullNameParts = patient.name ? patient.name.split(' ') : ['', ''];
    const lastName = fullNameParts.pop() || '';
    const firstName = fullNameParts.join(' ') || '';
    
    const dob = patient.dateOfBirth ? patient.dateOfBirth.split('T')[0] : '';
    
    document.getElementById('patient-first-name').value = firstName;
    document.getElementById('patient-last-name').value = lastName;
    document.getElementById('patient-date-of-birth').value = dob;
    document.getElementById('patient-age').value = calculateAgeFromDate(dob);
    document.getElementById('patient-gender').value = patient.gender || '';
    document.getElementById('patient-contact-number').value = patient.phone || ''; 
    
    // Set record-specific fields
    document.getElementById('patient-address').value = patient.address || '';
    document.getElementById('patient-medical-history').value = patient.medicalHistory || '';
    document.getElementById('patient-allergies').value = patient.allergies || '';
    document.getElementById('patient-current-medications').value = patient.currentMedications || '';
    document.getElementById('patient-diagnosis').value = patient.diagnosis || '';
}

/**
 * Opens the patient modal in 'Add' or 'Edit' mode.
 * @param {string} patientId - The MongoDB ID, or 'new'.
 */
function openPatientModal(patientId) {
    const modal = document.getElementById('patientModal');
    const modalTitle = document.querySelector('.patient-modal-header h2 span');
    const form = document.getElementById('patientDetailsForm');
    const saveBtn = modal.querySelector('.patient-modal-btn-save');
    
    // Reset global ID, clear form, and ensure fields are enabled
    currentPatientId = null; 
    form.reset();
    document.getElementById('patient-age').value = '';

    const formFields = form.querySelectorAll('input, select, textarea');
    formFields.forEach(field => {
        field.removeAttribute('readonly');
        field.removeAttribute('disabled');
    });

    if (patientId === 'new') {
        // ADD NEW PATIENT MODE
        if (modalTitle) modalTitle.textContent = 'Add New Patient';
        saveBtn.textContent = 'Add Patient';
        saveBtn.style.display = 'inline-block';
        
    } else {
        // EDIT EXISTING PATIENT MODE
        currentPatientId = patientId; 
        if (modalTitle) modalTitle.textContent = 'Edit Patient Record';
        saveBtn.textContent = 'Save Changes';
        saveBtn.style.display = 'inline-block'; 
        loadPatientData(patientId);
    }
    
    modal.classList.add('active');
}

// Close patient modal
function closePatientModal() {
    const modal = document.getElementById('patientModal');
    const form = document.getElementById('patientDetailsForm');
    modal.classList.remove('active');
    form.reset();
    currentPatientId = null; 
    document.getElementById('patient-age').value = '';
}

// =========================================================
// 4. SERVER INTERACTION FUNCTIONS
// =========================================================

// Handle patient form submission (POST for new, PUT for existing)
document.getElementById('patientDetailsForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    
    // 1. Data Mapping
    const firstName = document.getElementById('patient-first-name').value;
    const lastName = document.getElementById('patient-last-name').value;

    const patientData = {
        name: `${firstName} ${lastName}`,
        dateOfBirth: document.getElementById('patient-date-of-birth').value,
        gender: document.getElementById('patient-gender').value,
        phone: document.getElementById('patient-contact-number').value, 
        address: document.getElementById('patient-address').value,
        medicalHistory: document.getElementById('patient-medical-history').value,
        allergies: document.getElementById('patient-allergies').value,
        currentMedications: document.getElementById('patient-current-medications').value,
        diagnosis: document.getElementById('patient-diagnosis').value,
        
        // --- FIXED: Explicitly set status to "Record" for all saves from this page ---
        status: "Record" 
    };

    // 2. Determine URL and Method
    let url = API_BASE_URL;
    let method = 'POST';
    let successMessage = 'Patient record added successfully!';
    let errorMessage = 'Error adding patient record:';
    
    if (currentPatientId) {
        // EDIT MODE: Change to PUT
        url = `${API_BASE_URL}/${currentPatientId}`;
        method = 'PUT';
        successMessage = 'Patient record updated successfully!';
        errorMessage = 'Error updating patient record:';
    }

    // 3. Send Request
    try {
        const response = await fetch(url, {
            method: method,
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(patientData)
        });

        if (!response.ok) {
            const errorBody = await response.json();
            throw new Error(errorBody.message || 'Server returned an error.');
        }

        // Success: Refetch and re-render the entire table
        await fetchAndRenderPatients(); 
        
        showToast(successMessage);
        closePatientModal();

    } catch (error) {
        console.error(`${errorMessage}`, error);
        showToast(`${errorMessage} ${error.message}`, false); 
    }
});

// Delete patient function (sends DELETE request to server)
function deletePatient(patientId, buttonElement) {
    if (confirm(`Are you sure you want to permanently delete patient ${patientId}? This action cannot be undone.`)) {
        
        // 1. Store for client-side undo
        const row = buttonElement.closest('tr');
        if (row) {
            deletedPatientId = patientId;
            deletedPatientRow = row.cloneNode(true);
            row.remove(); // Optimistically remove
            delete patientDataStore[patientId];
            showUndoDeleteButton();
        }

        // 2. Send DELETE request to server
        fetch(`${API_BASE_URL}/${patientId}`, { 
            method: 'DELETE'
        })
        .then(response => {
            if (response.ok || response.status === 204) {
                showToast('Patient record deleted successfully!');
            } else {
                return response.json().then(errorBody => {
                    // On server error, put the row back and show error
                    if (deletedPatientRow) document.getElementById('patients-table-body').appendChild(deletedPatientRow); 
                    throw new Error(errorBody.message || 'Failed to delete patient record.');
                });
            }
        })
        .catch(error => {
            console.error("Delete patient failed:", error);
            showToast(`Error deleting patient record: ${error.message}`, false);
        });
    }
}

// =========================================================
// 5. INITIALIZATION AND LOGOUT FUNCTIONS (NO CHANGE)
// =========================================================

// Show undo delete button (existing logic)
function showUndoDeleteButton() {
    const undoButton = document.getElementById('undo-delete-btn');
    if (undoButton) {
        undoButton.style.display = 'block';
        undoButton.onclick = function() {
            undoDelete();
        };
        // Auto-hide after 5 seconds
        setTimeout(() => {
            if (deletedPatientId) { 
                undoButton.style.display = 'none';
                deletedPatientId = null;
                deletedPatientRow = null;
            }
        }, 5000);
    }
}

// Undo delete (existing logic - client-side only)
function undoDelete() {
    if (deletedPatientId && deletedPatientRow) {
        const tableBody = document.getElementById('patients-table-body');
        tableBody.appendChild(deletedPatientRow); 
        
        const undoButton = document.getElementById('undo-delete-btn');
        if (undoButton) {
            undoButton.style.display = 'none';
        }
        
        deletedPatientId = null;
        deletedPatientRow = null;
        showToast('Delete operation undone (client-side).');
    }
}

// Logout Modal Functions (existing)
function openLogoutModal() {
    const modal = document.getElementById('logoutModal');
    if (modal) modal.classList.add('active');
}

function closeLogoutModal() {
    const modal = document.getElementById('logoutModal');
    if (modal) modal.classList.remove('active');
}

function confirmLogout() {
    closeLogoutModal();
    window.location.href = 'index.html';
}

// Master DOMContentLoaded block
document.addEventListener('DOMContentLoaded', function() {
    // 1. Load data from server
    fetchAndRenderPatients();

    // 2. Initialize age calculation for the modal
    const dobInput = document.getElementById('patient-date-of-birth');
    if (dobInput) {
        dobInput.addEventListener('change', calculateAge);
    }
    
    // 3. Attach logout handlers
    const logoutLink = document.getElementById('admin-logout-link');
    if (logoutLink) {
        logoutLink.addEventListener('click', function(e) {
            e.preventDefault();
            openLogoutModal();
        });
    }

    // 4. Attach modal close handlers when clicking outside
    const modalCloseTargets = [
        document.getElementById('logoutModal'), 
        document.getElementById('patientModal')
    ];
    modalCloseTargets.forEach(modal => {
        if (modal) {
            modal.addEventListener('click', function(e) {
                if (e.target === modal) {
                    if (modal.id === 'patientModal') closePatientModal();
                    if (modal.id === 'logoutModal') closeLogoutModal();
                }
            });
        }
    });
});

// Expose functions globally for HTML onclick attributes
window.openPatientModal = openPatientModal;
window.closePatientModal = closePatientModal;
window.deletePatient = deletePatient;
window.openLogoutModal = openLogoutModal;
window.closeLogoutModal = closeLogoutModal;
window.confirmLogout = confirmLogout;