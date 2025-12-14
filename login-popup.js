// Vitalsys/login-popup.js - FINAL CORRECTED AND CLEANED LOGIC

// Function to handle the API login request
async function submitLogin(identifier, password) {
    try {
        const response = await fetch('http://localhost:3000/api/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            // CRITICAL FIX: Sending 'username' as expected by the server
            body: JSON.stringify({ 
                username: identifier, 
                password: password 
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Login failed. Please check your credentials.');
        }

        // --- SUCCESS LOGIC ---
        
        // 1. Store login state and user info
        localStorage.setItem('isLoggedIn', 'true');
        // Store the full user object for the profile page
        localStorage.setItem('currentUser', JSON.stringify(result)); 

        // 2. Update navigation/UI state 
        if (typeof setLoggedIn === 'function') {
            setLoggedIn(true);
        } else {
            // Fallback UI update logic 
            const loginItem = document.getElementById('nav-login-item');
            const profileItem = document.getElementById('nav-profile-item');
            const logoutItem = document.getElementById('logout-link-item');
            if(loginItem) loginItem.style.display = 'none';
            if(profileItem) profileItem.style.display = 'list-item';
            if(logoutItem) logoutItem.style.display = 'list-item';
        }
        
        // 3. Close popup and redirect 
        const loginPopup = document.getElementById('login-popup');
        if (loginPopup) loginPopup.style.display = 'none';

        // Role-based redirection is a good idea for a health system
        const userRole = result.role; 

        if (userRole === 'admin') {
            window.location.assign('admin.html');
        } else {
            window.location.assign('my-profile.html'); // Direct user to their profile upon login
        }

    } catch (error) {
        console.error("Login API Submission failed:", error);
        alert(`Login Error: ${error.message}`);
    }
}


// Helper function relies on #login-popup existing in index.html
function openLoginPopup() {
    const loginPopup = document.getElementById('login-popup');
    if (loginPopup) {
        loginPopup.style.display = 'flex';
    }
}

// Always attach event listeners after HTML is in the DOM
function setupLoginPopup() {
    // 1. Element lookup for the click trigger
    const loginIcon = document.getElementById('login-icon-link'); 
    const loginPopup = document.getElementById('login-popup');
    const loginClose = document.getElementById('login-popup-close');
    
    // 2. Element lookup for the form handling (Using the correct 'vitalsys-' IDs)
    const loginForm = document.getElementById('vitalsys-login-form'); 

    // Attach listeners to open/close the popup
    if (loginIcon && loginPopup && loginClose) {
        loginIcon.addEventListener('click', function(e) {
            e.preventDefault();
            openLoginPopup();
        });
        loginClose.addEventListener('click', function() {
            loginPopup.style.display = 'none';
        });
        window.addEventListener('click', function(e) {
            if (e.target === loginPopup) {
                loginPopup.style.display = 'none';
            }
        });
    }

    // Add login logic - HANDLES FORM SUBMISSION
    if (loginForm) {
        loginForm.addEventListener('submit', function(e) {
            e.preventDefault();
            
            // Collect data from the popup form (Using the correct 'vitalsys-' IDs)
            const identifier = document.getElementById('vitalsys-username').value.trim();
            const password = document.getElementById('vitalsys-password').value;

            // Call the new asynchronous API function
            submitLogin(identifier, password);
        });
    }
}

// Run setup after DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupLoginPopup);
} else {
    setupLoginPopup();
}