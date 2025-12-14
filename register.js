// register.js - COMPLETE AND CORRECTED VERSION FOR UNIFIED PATIENT MODEL

// Function to handle the navigation/login state
function setLoggedIn(isLoggedIn) {
    const body = document.body;
    const loginItem = document.getElementById('nav-login-item');
    const profileItem = document.getElementById('nav-profile-item');
    const logoutItem = document.getElementById('logout-link-item');

    if (isLoggedIn) {
        body.classList.add('logged-in');
        if (loginItem) loginItem.style.display = 'none';
        if (profileItem) profileItem.style.display = 'list-item';
        if (logoutItem) logoutItem.style.display = 'list-item';
    } else {
        body.classList.remove('logged-in');
        if (loginItem) loginItem.style.display = 'list-item';
        if (profileItem) profileItem.style.display = 'none';
        if (logoutItem) logoutItem.style.display = 'none';
    }
}

// Function to submit data to the back-end API
async function submitRegistration(formData) {
    try {
        // 1. 🔑 FIX: URL CORRECTED to /api/patients
        const response = await fetch('http://localhost:3000/api/patients', { 
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(formData)
        });

        // The server returns a JSON object on success or error.
        const result = await response.json();

        if (!response.ok) {
            // If response is not OK (e.g., 400 Bad Request from unique constraint error), 
            // result.message will contain the error from the server.
            throw new Error(result.message || 'Registration failed.');
        }

        // --- SUCCESS LOGIC ---
        // 1. Store login state and user info
        localStorage.setItem('isLoggedIn', 'true');
        
        // 2. Store the unified patient data
        // The server returns the patient data directly in the 'data' field of the result object
        if (result.data) {
            localStorage.setItem('currentUser', JSON.stringify(result.data)); 
        }

        setLoggedIn(true);
        alert('You have successfully registered! Welcome to Vitalsys.');
        
        // Check the user role from the registered data for redirection
        const userRole = result.data ? result.data.role : 'user'; 

        // ROLE-BASED REDIRECTION
        if (userRole === 'admin') {
            window.location.assign('admin.html');
        } else {
            // Redirect regular users to their profile page (my-profile.html)
            // Note: If you want them to go to the index page, change this back to 'index.html'
            window.location.assign('my-profile.html'); 
        }

    } catch (error) {
        console.error("API Submission failed:", error);
        // Clean up the error message for the alert
        const displayMessage = error.message.replace('Error: ', '');
        alert(`Registration Error: ${displayMessage}`);
    }
}


document.addEventListener('DOMContentLoaded', function () {
    // Selector is correct: <form class="register-form">
    const regForm = document.querySelector('.register-form');
    
    if (regForm) {
        regForm.addEventListener('submit', async function (e) {
            e.preventDefault();

            // 1. COLLECT ALL DATA USING THE IDs FROM YOUR HTML
            // Your HTML fields use: fullname, username, email, phone, birthday
            const name = document.getElementById('fullname').value.trim(); // ⬅️ Renamed variable to 'name'
            const username = document.getElementById('username').value.trim(); 
            const email = document.getElementById('email').value.trim(); 
            const phone = document.getElementById('phone').value.trim(); 
            const dateOfBirth = document.getElementById('birthday').value; // ⬅️ Renamed variable to 'dateOfBirth'
            
            // Gender requires special handling since it's a radio group
            const genderElement = document.querySelector('input[name="gender"]:checked');
            const gender = genderElement ? genderElement.value : null;

            const password = document.getElementById('password').value;
            const confirmPassword = document.getElementById('confirm-password').value;
            
            // 2. Front-End Validation
            if (password.length < 8) {
                alert('Password must be at least 8 characters long.');
                return;
            }

            if (password !== confirmPassword) {
                alert('Passwords do not match.');
                return;
            }

            // 3. 🔑 FIX: Assemble data for the server (matches the unified Patient Schema)
            const formData = {
                name: name,                // ⬅️ CHANGED KEY from fullName to name
                username: username,
                email: email,
                phone: phone,
                gender: gender,
                dateOfBirth: dateOfBirth,  // ⬅️ CHANGED KEY from birthday to dateOfBirth
                password: password,
                // Assign a default 'user' role for registration.
                role: 'user' 
            };

            // 4. Send data to the back-end API
            await submitRegistration(formData); 
        });
    }
});