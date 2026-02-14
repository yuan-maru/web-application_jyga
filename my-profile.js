// my-profile.js - Logic for Profile Display, Navigation, and Logout

// =========================================================
// 1. CUSTOM MODAL FUNCTIONS (Replaces alert() and confirm())
// =========================================================

/**
 * Shows a custom alert box.
 * @param {string} message - The message to display.
 * @param {string} [title="Notice"] - The title of the alert.
 */
function showCustomAlert(message, title = "Notice") {
    const modal = document.getElementById('customAlertModal');
    const messageEl = document.getElementById('customAlertMessage');
    const titleEl = document.getElementById('customAlertTitle');

    if (modal && messageEl && titleEl) {
        titleEl.textContent = title;
        messageEl.textContent = message;
        modal.style.display = 'flex';
    } else {
        console.error("Custom alert modal structure not found in HTML.");
        // Fallback for logging if structure is missing
        console.log(`ALERT: [${title}] ${message}`);
    }
}
window.showCustomAlert = showCustomAlert; // Make global

/**
 * Shows a custom confirmation modal.
 * @param {string} message - The message to display.
 * @param {Function} onConfirm - Callback function if user confirms.
 * @param {string} [title="Confirm Action"] - The modal title.
 */
function showCustomConfirm(message, onConfirm, title = "Confirm Action") {
    const modal = document.getElementById('customConfirmModal');
    const messageEl = document.getElementById('customConfirmMessage');
    const titleEl = document.getElementById('customConfirmTitle');
    const confirmBtn = document.getElementById('customConfirmConfirmBtn');
    const cancelBtn = document.getElementById('customConfirmCancelBtn');

    if (modal && messageEl && titleEl && confirmBtn && cancelBtn) {
        titleEl.textContent = title;
        messageEl.textContent = message;
        
        // Remove previous listeners
        confirmBtn.onclick = null;
        cancelBtn.onclick = null;

        // Set up new listeners
        confirmBtn.onclick = () => {
            modal.style.display = 'none';
            onConfirm();
        };
        cancelBtn.onclick = () => {
            modal.style.display = 'none';
        };

        modal.style.display = 'flex';
    } else {
        console.error("Custom confirm modal structure not found in HTML.");
        // If HTML structure is missing, just execute the confirm callback for a fail-safe test.
        onConfirm(); 
    }
}
window.showCustomConfirm = showCustomConfirm; // Make global


// =========================================================
// 2. NAVIGATION & AUTH STATE
// =========================================================

/**
 * Updates the navigation bar items (Login/Profile/Logout) based on login status.
 */
function setLoggedIn(isLoggedIn) {
    const body = document.body;
    const loginItem = document.getElementById('nav-login-item');
    const profileItem = document.getElementById('nav-profile-item');
    const logoutItem = document.getElementById('logout-link-item');

    if (isLoggedIn) {
        body.classList.add('logged-in');
        if(loginItem) loginItem.style.display = 'none';
        if(profileItem) profileItem.style.display = 'list-item';
        if(logoutItem) logoutItem.style.display = 'list-item';
    } else {
        body.classList.remove('logged-in');
        if(loginItem) loginItem.style.display = 'list-item';
        if(profileItem) profileItem.style.display = 'none';
        if(logoutItem) logoutItem.style.display = 'none';
    }
}

/**
 * Switches the displayed content panel and updates the navigation highlight.
 * @param {Event} evt - The click event (can be null for initial load).
 * @param {string} panelId - The ID of the content panel to show.
 */
function switchContentPanel(evt, panelId) {
    // 1. Hide all content panels
    document.querySelectorAll('.content-panel').forEach(panel => {
        panel.style.display = 'none';
    });

    // 2. Remove 'active' class from all navigation links
    document.querySelectorAll('.profile-nav a').forEach(link => {
        link.classList.remove('active');
    });

    // 3. Show the target panel
    const targetPanel = document.getElementById(panelId);
    if (targetPanel) {
        targetPanel.style.display = 'block';
    }

    // 4. Set 'active' class on the clicked/target link
    let activeLink;
    if (evt && evt.currentTarget) {
        activeLink = evt.currentTarget;
        evt.preventDefault(); // Prevent default link behavior
    } else {
        // Find the link manually if called from DOMContentLoaded
        activeLink = document.querySelector(`.profile-nav a[onclick*="${panelId}"]`);
    }

    if (activeLink) {
        activeLink.classList.add('active');
    }

    // 5. If the Appointments panel is opened, fetch the data
    if (panelId === 'appointments-content') {
        fetchAppointments();
    }
}
window.switchContentPanel = switchContentPanel; // Make global for HTML onclick


// =========================================================
// 3. LOGOUT MODAL FUNCTIONS (Uses custom modals if needed)
// =========================================================

function openLogoutModal() {
    const modal = document.getElementById('logoutModal');
    if (modal) {
        modal.style.display = 'flex';
    }
}

function closeLogoutModal() {
    const modal = document.getElementById('logoutModal');
    if (modal) {
        modal.style.display = 'none';
    }
}

/**
 * Logs the user out by clearing local storage and redirecting.
 * FIX: Using window.location.replace for a cleaner session termination.
 */
function confirmLogout() {
    // Clear session data
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('currentUser');
    localStorage.removeItem('profileImage'); 
    
    // Update UI
    setLoggedIn(false);

    // Close modal and redirect using replace() to prevent back navigation to profile
    closeLogoutModal();
    window.location.replace('index.html');
}

window.closeLogoutModal = closeLogoutModal;
window.confirmLogout = confirmLogout;

// =========================================================
// 4. PROFILE DATA DISPLAY & UNAUTHORIZED CHECK (UPDATED FOR UNIFIED PATIENT MODEL)
// =========================================================

/**
 * Helper function to format Mongoose Date string to YYYY-MM-DD or readable format.
 */
const formatDate = (dateString, longFormat = false) => {
    if (!dateString) return 'N/A';
    try {
        const date = new Date(dateString);
        if (longFormat) {
            // For profile display (e.g., January 1, 1990)
            return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
        }
        // For appointments table (e.g., 12/03/2025)
        // NOTE: This remains compatible whether the key is 'birthday' or 'dateOfBirth'
        return date.toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' }); 
    } catch (e) {
        return 'N/A'; // Return 'N/A' on any parsing failure
    }
};

/**
 * Fetches patient/user data from localStorage and populates the profile fields.
 * Also handles redirection if the user is not logged in.
 * KEY CHANGES: 'fullName' -> 'name', 'birthday' -> 'dateOfBirth', and improved error handling.
 */
function loadUserProfileData() {
    const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
    const userDataString = localStorage.getItem('currentUser');

    setLoggedIn(isLoggedIn); // Update navigation state

    if (!isLoggedIn || !userDataString) {
        // ... (unauthorized check and redirect logic remains the same) ...
        showCustomAlert('You must be logged in to view your profile.', 'Access Denied');
        setTimeout(() => {
            window.location.replace('index.html'); 
        }, 1500);
        return;
    }

    let user;
    try {
        user = JSON.parse(userDataString);
    } catch (e) {
        console.error("Failed to parse user data from localStorage:", e);
        
        // 💥 FIX for the disappearing data bug (The JSON.parse fails and clears everything)
        // Instead of localStorage.clear(), remove only the session keys and redirect.
        localStorage.removeItem('currentUser');
        localStorage.removeItem('isLoggedIn');
        
        showCustomAlert('Your session data was corrupted. Please log in again.', 'Session Error');
        setTimeout(() => {
            window.location.replace('index.html'); 
        }, 1500);
        return; // Stop execution
    }
    
    // Populate the HTML elements using the new keys (name, dateOfBirth)
    if (user) {
        // Core mandatory fields (user.name replaces user.fullName)
        document.getElementById('profile-full-name').textContent = user.name || 'N/A'; // ⬅️ CHANGED TO user.name
        document.getElementById('profile-username').textContent = user.username || 'N/A';
        document.getElementById('profile-email').textContent = user.email || 'N/A';

        // Optional/Non-mandatory fields (Use a cleaner check for empty string/null)
        document.getElementById('profile-phone').textContent = user.phone && user.phone.trim() !== '' ? user.phone : 'N/A';
        
        // Gender: Capitalize and check for emptiness
        const displayGender = user.gender && user.gender.trim() !== '' ? 
            user.gender.charAt(0).toUpperCase() + user.gender.slice(1) : 'N/A';
            
        document.getElementById('profile-gender').textContent = displayGender;
        
        // Birthday: Use the robust formatter (user.dateOfBirth replaces user.birthday)
        document.getElementById('profile-birthday').textContent = formatDate(user.dateOfBirth, true); // ⬅️ CHANGED TO user.dateOfBirth
    }
}

// =========================================================
// 5. PROFILE PICTURE LOGIC
// =========================================================

function setupProfilePicture() {
    const profileImageInput = document.getElementById('profile-image-input');
    const profileImage = document.getElementById('profile-image');

    // Load saved profile image if exists
    const savedImage = localStorage.getItem('profileImage');
    if (savedImage) {
        profileImage.src = savedImage;
    }

    // Add click handler for the profile image (removal confirmation)
    profileImage.addEventListener('click', function() {
        if (profileImage.src.includes('dp.png')) {
            return; // Don't show remove option for default image
        }
        
        // Use custom confirm instead of native confirm()
        showCustomConfirm('Do you want to remove this photo?', () => {
            // Confirmation logic
            profileImage.src = 'img/dp.png';
            localStorage.removeItem('profileImage');
            
            // Show success message using the custom alert (optional, simple logging is better)
            showCustomAlert('Profile picture removed successfully!', 'Success');
        });
    });

    profileImageInput.addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (file) {
            if (!file.type.startsWith('image/')) {
                // Use custom alert instead of native alert()
                showCustomAlert('Please select an image file', 'Invalid File');
                return;
            }
            if (file.size > 5 * 1024 * 1024) {
                // Use custom alert instead of native alert()
                showCustomAlert('Image size should be less than 5MB', 'File Too Large');
                return;
            }

            const reader = new FileReader();
            reader.onload = function(e) {
                profileImage.src = e.target.result;
                localStorage.setItem('profileImage', e.target.result); // Save as Base64 string

                // Show success message
                showCustomAlert('Profile picture updated successfully!', 'Success');
            };
            reader.readAsDataURL(file);
        }
    });
}

// ---------------------------------------------------------
// NEW FUNCTION ADDED TO RESOLVE ReferenceError: renderAppointments is not defined
// ---------------------------------------------------------

/**
 * Renders the list of user appointments into the table body.
 * NOTE: This function relies on the formatDate helper defined earlier.
 * @param {Array<Object>} appointments - The filtered list of appointment objects.
 * @param {HTMLElement} tbody - The <tbody> element of the appointments table.
 */
function renderAppointments(appointments, tbody) {
    // Clear previous content
    tbody.innerHTML = ''; 

    appointments.forEach(appt => {
        const row = document.createElement('tr');
        
        // 1. Determine the status class for styling
        let statusClass = '';
        let statusText = appt.status;
        
        if (appt.status === 'Upcoming') {
            statusClass = 'status-upcoming';
        } else if (appt.status === 'Completed') {
            statusClass = 'status-completed';
        } else if (appt.status === 'Cancelled') {
            statusClass = 'status-cancelled';
        } else {
             // Default styling for unknown/missing status
             statusClass = 'status-default'; 
             statusText = appt.status || 'N/A';
        }

        // 2. Populate the table row with formatted data
        row.innerHTML = `
        <td>${formatDate(appt.preferredAppointmentDate)}</td>
        <td>${appt.preferredAppointmentTime}</td>
        <td>${appt.attendingPhysician}</td>
        <td>${appt.reasonForVisit}</td>
        <td><span class="appointment-status ${statusClass}">${statusText}</span></td>
        `;


        tbody.appendChild(row);
    });
}


// =========================================================
// 6. APPOINTMENT FETCHING AND RENDERING LOGIC (CORRECTED TO USE NEW API ROUTE)
// =========================================================

async function fetchAppointments() {
    const loadingDiv = document.getElementById('appointments-loading');
    const emptyDiv = document.getElementById('appointments-empty');
    const tbody = document.getElementById('appointments-tbody');

    // 1. Get the current user ID from localStorage
    const userDataString = localStorage.getItem('currentUser');
    if (!userDataString) {
        // Handle case where user session is lost
        return; 
    }
    
    let currentUser;
    try {
        currentUser = JSON.parse(userDataString);
    } catch (e) {
        console.error("Failed to parse currentUser data:", e);
        return;
    }

    const userId = currentUser._id; // Get the ID we need to pass to the API

    // Check if we have the necessary ID
    if (!userId) {
        loadingDiv.style.display = 'block';
        loadingDiv.style.color = 'red';
        loadingDiv.innerHTML = `<i class="fas fa-exclamation-triangle"></i> User ID not found in session.`;
        return;
    }

    // Reset state and show loading
    tbody.innerHTML = '';
    emptyDiv.style.display = 'none';
    loadingDiv.style.display = 'block';
    loadingDiv.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Fetching your appointments...';

    console.log("TOKEN:", token);

    try {
        // 2. Fetch data using the new, secure, and efficient API route
        const token = localStorage.getItem("token");

const response = await fetch(`http://localhost:3000/api/user/appointments/${userId}`, {
  headers: {
    Authorization: `Bearer ${token}`,
  }
});

        if (response.status === 404) {
             // Treat 404 as "no appointments found" specific to this user
             loadingDiv.style.display = 'none';
             emptyDiv.style.display = 'block';
             return;
        }

        if (!response.ok) {
            throw new Error('Server responded with an error while fetching user appointments.');
        }

        // 3. The server only returns this user's appointments now!
        const userAppointments = await response.json(); 
        
        loadingDiv.style.display = 'none';

        if (userAppointments.length === 0) {
            emptyDiv.style.display = 'block';
        } else {
            // 4. Render the appointments
            renderAppointments(userAppointments, tbody);
        }

    } catch (error) {
        loadingDiv.style.display = 'block';
        loadingDiv.style.color = 'red';
        loadingDiv.innerHTML = `<i class="fas fa-exclamation-triangle"></i> Error: Could not fetch appointments.`;
        console.error("Error fetching user appointments:", error);
    }
}


// =========================================================
// 7. MAIN DOM LOAD ENTRY POINT
// =========================================================

/**
 * Helper function to extract a specific URL parameter (e.g., 'tab' from ?tab=appointments)
 */
function getUrlParameter(name) {
    name = name.replace(/[\[]/, '\\[').replace(/[\]]/, '\\]');
    const regex = new RegExp('[\\?&]' + name + '=([^&#]*)');
    const results = regex.exec(location.search);
    return results === null ? '' : decodeURIComponent(results[1].replace(/\+/g, ' '));
};

document.addEventListener('DOMContentLoaded', function() {
    // 1. Load User Data and perform unauthorized check
    loadUserProfileData(); 
    
    // 2. Setup Profile Picture logic 
    setupProfilePicture();

    // 3. Setup initial view based on URL PARAMETER (booking.js redirect) or default
    
    const tabParam = getUrlParameter('tab');
    const urlHash = window.location.hash.substring(1);

    if (tabParam === 'appointments') {
        // Priority 1: If redirected from booking, open appointments tab
        switchContentPanel(null, 'appointments-content');
    } else if (urlHash) {
        // Priority 2: If user navigates with a URL hash (e.g., my-profile.html#appointments-content)
        switchContentPanel(null, urlHash);
    } else {
        // Default: Open My Profile tab
        switchContentPanel(null, 'my-profile-content');
    }

    // 4. Attach listener to the Logout link in the navigation bar
    const logoutLink = document.getElementById('logout-link');
    if(logoutLink) {
        logoutLink.addEventListener('click', function(e) {
            e.preventDefault();
            openLogoutModal();
        });
    }

    // 5. Close logout modal when clicking outside its content
    const logoutModal = document.getElementById('logoutModal');
    if (logoutModal) {
        logoutModal.addEventListener('click', function(e) {
            if (e.target === logoutModal) {
                closeLogoutModal();
            }
        });
    }
});