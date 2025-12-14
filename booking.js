// Vitalsys/client/booking.js - Handles public appointment booking logic

const DOCTOR_API_BASE = 'http://localhost:3000/api/doctors';
const APPOINTMENT_API_ENDPOINT = 'http://localhost:3000/api/appointments/book';
const BOOKING_FORM = document.querySelector('.booking-form');

let availableDoctors = []; // Global storage for doctor list

// =========================================================
// 1. HELPER FUNCTIONS
// =========================================================

// Function to convert FormData to a simple JavaScript object
function formDataToObject(formData) {
    const object = {};
    formData.forEach((value, key) => {
        object[key] = value;
    });
    return object;
}

// Function to update the color of select elements based on selection
function updateSelectColors() {
    const selects = document.querySelectorAll('.booking-form select');
    selects.forEach(select => {
        if (select.value === '' || select.selectedIndex === 0) {
            select.style.color = '#999';
        } else {
            select.style.color = '#292929';
        }
    });
}

// Calculate age helper function (used for validation)
function calculateAgeFromDate(dateOfBirthString) {
    if (!dateOfBirthString) return -1;
    const birthDate = new Date(dateOfBirthString);
    if (isNaN(birthDate.getTime())) return -1;
    
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();

    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
        age--;
    }
    
    return age;
}


// =========================================================
// 2. DOCTOR FETCHING & DROPDOWN POPULATION
// =========================================================

/**
 * Fetches the list of doctors from the server and stores them globally.
 */
async function fetchDoctors() {
    try {
        const response = await fetch(DOCTOR_API_BASE);
        
        if (!response.ok) {
            throw new Error(`Failed to load doctors: ${response.statusText}`);
        }
        
        const data = await response.json();
        availableDoctors = data; 
        populateDoctorDropdown();

    } catch (error) {
        console.error("Error fetching doctors:", error);
        const dropdown = document.getElementById('attending-physician');
        dropdown.innerHTML = '<option value="" disabled selected>Error loading physicians</option>';
    }
}

/**
 * Populates the 'Attending Physician' dropdown.
 */
function populateDoctorDropdown() {
    const dropdown = document.getElementById('attending-physician');
    dropdown.innerHTML = '<option value="" disabled selected>Select Physician</option>'; 
    
    availableDoctors.forEach(doctor => {
        const option = document.createElement('option');
        option.value = doctor.fullName; 
        option.textContent = doctor.fullName;
        dropdown.appendChild(option);
    });
    updateSelectColors();
}


// =========================================================
// 3. MODAL MANAGEMENT & SUBMISSION LOGIC
// =========================================================

function closeBookingModal() {
    const modal = document.getElementById('bookingModal');
    modal.classList.remove('active');
    // Reset loading state
    const loadingDiv = document.getElementById('bookingLoading');
    const buttonsDiv = document.getElementById('bookingModalButtons');
    loadingDiv.style.display = 'none'; 
    buttonsDiv.style.display = 'flex';
}

function closeSuccessModal() {
    const successModal = document.getElementById('bookingSuccessModal');
    successModal.classList.remove('active');
    
    // Redirect to home page
    window.location.href = 'index.html'; 
}

/**
 * Sends the booking data to the Node.js server and handles success/failure.
 */
async function confirmBooking() {
    
    // Check form validity before proceeding
    if (!BOOKING_FORM.checkValidity()) {
        alert("Please fill out all required fields.");
        closeBookingModal();
        return;
    }
    
    const formData = new FormData(BOOKING_FORM); 
    const dataObject = formDataToObject(formData); 
    
    // --- Final Data Mapping to Server Schema fields ---
    const patientDOBString = dataObject['date-of-birth'];
    const preferredDateString = dataObject['preferred-date'];

    const dataToSend = {
        // Keys match your Mongoose Appointment Schema (patientName, patientDOB, etc.)
        patientName: `${dataObject['first-name'].trim()} ${dataObject['last-name'].trim()}`,
        
        // Use ISO string conversion for Mongoose Date type
        patientDOB: patientDOBString ? new Date(patientDOBString).toISOString() : undefined, 
        
        patientGender: dataObject.gender,
        patientPhone: dataObject['contact-number'], 
        
        // Use ISO string conversion for Mongoose Date type
        preferredAppointmentDate: preferredDateString ? new Date(preferredDateString).toISOString() : undefined,
        preferredAppointmentTime: dataObject['preferred-time'],
        
        attendingPhysician: dataObject['attending-physician'],
        reasonForVisit: dataObject['reason-for-visit'],
        
        additionalNotes: dataObject['additional-request'] || '',
        status: 'Upcoming' 
    };
    
    // Check for future date of birth using the mapped DOB field
    const age = calculateAgeFromDate(dataToSend.patientDOB);
    if (age < 0) {
        alert('Date of Birth cannot be in the future.');
        closeBookingModal();
        return;
    }
    
    // Debugging log 
    console.log("Data to be sent to server (FINAL):", dataToSend);
    
    // Show loading state
    const loadingDiv = document.getElementById('bookingLoading');
    const buttonsDiv = document.getElementById('bookingModalButtons');
    loadingDiv.style.display = 'flex';
    buttonsDiv.style.display = 'none';

    try {
        const response = await fetch(APPOINTMENT_API_ENDPOINT, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json' 
            },
            body: JSON.stringify(dataToSend), 
        });

        if (!response.ok) {
            // Read the server's error message for better feedback
            const errorDetails = await response.json().catch(() => ({}));
            
            // Log specific Mongoose validation errors if available
            console.error("Server Error Details:", errorDetails); 
            
            throw new Error(errorDetails.message || `Server Error: ${response.status}. Check server console.`);
        }
        
        // Success flow
        closeBookingModal();
        BOOKING_FORM.reset(); 
        document.getElementById('bookingSuccessModal').classList.add('active');

    } catch (error) {
        // Error flow
        loadingDiv.style.display = 'none';
        buttonsDiv.style.display = 'flex';
        alert(`Booking failed. Detailed Error: ${error.message}. Please check the browser console for details.`); 
    }
}


// =========================================================
// 4. INITIALIZATION & LISTENERS
// =========================================================

document.addEventListener('DOMContentLoaded', function() {
    
    // 1. Age Calculation Listener 
    const dateOfBirthInput = document.getElementById('date-of-birth');
    const ageInput = document.getElementById('age');

    function calculateAge() {
        // Calculate age using the input value
        const age = calculateAgeFromDate(dateOfBirthInput.value);
        ageInput.value = age >= 0 ? age : '';
    }

    dateOfBirthInput.addEventListener('change', calculateAge);
    dateOfBirthInput.addEventListener('input', calculateAge);
    
    // 2. Doctor Fetching
    fetchDoctors(); 

    // 3. Handle booking form submission: prevents default submission and opens modal
    if (BOOKING_FORM) {
        BOOKING_FORM.addEventListener('submit', function(e) {
            e.preventDefault();
            
            if (!BOOKING_FORM.checkValidity()) {
                 BOOKING_FORM.reportValidity(); 
                 return;
            }
            
            const modal = document.getElementById('bookingModal');
            modal.classList.add('active');
        });
    }

    // 4. Close modal when clicking outside
    document.getElementById('bookingModal').addEventListener('click', function(e) {
        if (e.target === this) {
            closeBookingModal();
        }
    });
    
    // 5. Select Dropdown Color Update Listeners
    const selects = document.querySelectorAll('.booking-form select');
    selects.forEach(select => {
        select.addEventListener('change', updateSelectColors);
    });
    updateSelectColors();
    
    // Ensure modal functions are globally accessible
    window.closeBookingModal = closeBookingModal;
    window.closeSuccessModal = closeSuccessModal;
    window.confirmBooking = confirmBooking;
});