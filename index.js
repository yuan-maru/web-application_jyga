// Function to set logged in state (example)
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

// Check login status on page load
document.addEventListener('DOMContentLoaded', function() {
    const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
    setLoggedIn(isLoggedIn);

    // Gate "Book an Appointment" button and "Find Care" nav by login
    const bookBtn = document.querySelector('.book-btn');
    const findCareLink = document.querySelector('.nav-links a[href="booking.html"]');

    function handleProtectedNavClick(e) {
        const currentlyLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
        if (!currentlyLoggedIn) {
            e.preventDefault();
            if (typeof openLoginPopup === 'function') {
                openLoginPopup();
            }
        }
    }

    if (bookBtn) {
        bookBtn.addEventListener('click', handleProtectedNavClick);
    }
    if (findCareLink) {
        findCareLink.addEventListener('click', handleProtectedNavClick);
    }
});

// Logout Modal Functions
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
    // Clear login status from local storage
    localStorage.removeItem('isLoggedIn');
    // Update UI to show login and hide profile/logout
    setLoggedIn(false);
    // Close modal
    closeLogoutModal();
    // Redirect to home page
    window.location.assign('index.html');
}

// Handle logout link click
const logoutLink = document.getElementById('logout-link');
if(logoutLink) {
    logoutLink.addEventListener('click', function(e) {
        e.preventDefault();
        openLogoutModal();
    });
}

// Close modal when clicking outside
document.addEventListener('DOMContentLoaded', function() {
    const logoutModal = document.getElementById('logoutModal');
    if (logoutModal) {
        logoutModal.addEventListener('click', function(e) {
            if (e.target === logoutModal) {
                closeLogoutModal();
            }
        });
    }
});
