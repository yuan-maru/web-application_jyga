// Vitalsys/login-popup.js - FULL UPDATED VERSION (CSRF + JWT TOKEN SAVE + ROLE REDIRECT)

async function getCsrfToken() {
  const res = await fetch("http://localhost:3000/api/csrf-token", {
    credentials: "include",
  });
  const data = await res.json();
  return data.csrfToken;
}

// Function to handle the API login request
async function submitLogin(identifier, password) {
  try {
    const csrfToken = await getCsrfToken();

    const response = await fetch("http://localhost:3000/api/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": csrfToken,
      },
      credentials: "include",
      // Sending 'username' as expected by the server
      body: JSON.stringify({
        username: identifier,
        password: password,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Login failed. Please check your credentials.");
    }

    // --- SUCCESS LOGIC ---
    localStorage.setItem("token", result.token);
    localStorage.setItem("currentUser", JSON.stringify(result.user));
    localStorage.setItem("isLoggedIn", "true");

    // Update navigation/UI state
    if (typeof setLoggedIn === "function") {
      setLoggedIn(true);
    } else {
      const loginItem = document.getElementById("nav-login-item");
      const profileItem = document.getElementById("nav-profile-item");
      const logoutItem = document.getElementById("logout-link-item");
      if (loginItem) loginItem.style.display = "none";
      if (profileItem) profileItem.style.display = "list-item";
      if (logoutItem) logoutItem.style.display = "list-item";
    }

    // Close popup
    const loginPopup = document.getElementById("login-popup");
    if (loginPopup) loginPopup.style.display = "none";

    // Role-based redirect (FIXED: role is inside result.user)
    const userRole = result.user?.role;

    if (userRole === "admin") {
      window.location.assign("admin.html");
    } else {
      window.location.assign("my-profile.html");
    }
  } catch (error) {
    console.error("Login API Submission failed:", error);
    alert(`Login Error: ${error.message}`);
  }
}

// Helper function relies on #login-popup existing in index.html
function openLoginPopup() {
  const loginPopup = document.getElementById("login-popup");
  if (loginPopup) {
    loginPopup.style.display = "flex";
  }
}

// Always attach event listeners after HTML is in the DOM
function setupLoginPopup() {
  // Element lookup for the click trigger
  const loginIcon = document.getElementById("login-icon-link");
  const loginPopup = document.getElementById("login-popup");
  const loginClose = document.getElementById("login-popup-close");

  // Element lookup for the form handling
  const loginForm = document.getElementById("vitalsys-login-form");

  // Attach listeners to open/close the popup
  if (loginIcon && loginPopup && loginClose) {
    loginIcon.addEventListener("click", function (e) {
      e.preventDefault();
      openLoginPopup();
    });

    loginClose.addEventListener("click", function () {
      loginPopup.style.display = "none";
    });

    window.addEventListener("click", function (e) {
      if (e.target === loginPopup) {
        loginPopup.style.display = "none";
      }
    });
  }

  // Add login logic - HANDLES FORM SUBMISSION
  if (loginForm) {
    loginForm.addEventListener("submit", function (e) {
      e.preventDefault();

      const identifier = document.getElementById("vitalsys-username").value.trim();
      const password = document.getElementById("vitalsys-password").value;

      submitLogin(identifier, password);
    });
  }
}

// Run setup after DOM is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", setupLoginPopup);
} else {
  setupLoginPopup();
}
