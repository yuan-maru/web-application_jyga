// register.js - COMPLETE AND CORRECTED VERSION FOR UNIFIED PATIENT MODEL

// Function to handle the navigation/login state
function setLoggedIn(isLoggedIn) {
  const body = document.body;
  const loginItem = document.getElementById("nav-login-item");
  const profileItem = document.getElementById("nav-profile-item");
  const logoutItem = document.getElementById("logout-link-item");

  if (isLoggedIn) {
    body.classList.add("logged-in");
    if (loginItem) loginItem.style.display = "none";
    if (profileItem) profileItem.style.display = "list-item";
    if (logoutItem) logoutItem.style.display = "list-item";
  } else {
    body.classList.remove("logged-in");
    if (loginItem) loginItem.style.display = "list-item";
    if (profileItem) profileItem.style.display = "none";
    if (logoutItem) logoutItem.style.display = "none";
  }
}

// ✅ ADD THIS: helper to get CSRF token
async function getCsrfToken() {
  const res = await fetch("http://localhost:3000/api/csrf-token", {
    credentials: "include", // ✅ REQUIRED (so CSRF cookie is included)
  });

  const data = await res.json();
  return data.csrfToken;
}

// Function to submit data to the back-end API
async function submitRegistration(formData) {
  try {
    // ✅ ADD THIS: fetch csrf token first
    const csrfToken = await getCsrfToken();

    // 1. URL stays /api/patients
    const response = await fetch("http://localhost:3000/api/patients", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": csrfToken, // ✅ REQUIRED
      },
      credentials: "include", // ✅ REQUIRED (send CSRF cookie back)
      body: JSON.stringify(formData),
    });

    const text = await response.text();
let result;

try {
  result = JSON.parse(text);
} catch {
  console.error("Server returned non-JSON:", text);
  throw new Error("Server returned HTML instead of JSON (check backend error).");
}


    if (!response.ok) {
      throw new Error(result.message || "Registration failed.");
    }

    // --- SUCCESS LOGIC ---
    localStorage.setItem("isLoggedIn", "true");

    if (result.data) {
      localStorage.setItem("currentUser", JSON.stringify(result.data));
    }

    setLoggedIn(true);
    alert("You have successfully registered! Welcome to Vitalsys.");

    const userRole = result.data ? result.data.role : "user";

    if (userRole === "admin") {
      window.location.assign("admin.html");
    } else {
      window.location.assign("my-profile.html");
    }
  } catch (error) {
    console.error("API Submission failed:", error);
    const displayMessage = (error.message || "").replace("Error: ", "");
    alert(`Registration Error: ${displayMessage}`);
  }
}

document.addEventListener("DOMContentLoaded", function () {
  const regForm = document.querySelector(".register-form");

  if (regForm) {
    regForm.addEventListener("submit", async function (e) {
      e.preventDefault();

      const name = document.getElementById("fullname").value.trim();
      const username = document.getElementById("username").value.trim();
      const email = document.getElementById("email").value.trim();
      const phone = document.getElementById("phone").value.trim();
      const dateOfBirth = document.getElementById("birthday").value;

      const genderElement = document.querySelector('input[name="gender"]:checked');
      const gender = genderElement ? genderElement.value : null;

      const password = document.getElementById("password").value;
      const confirmPassword = document.getElementById("confirm-password").value;

      if (password.length < 8) {
        alert("Password must be at least 8 characters long.");
        return;
      }

      if (password !== confirmPassword) {
        alert("Passwords do not match.");
        return;
      }

      const formData = {
        name,
        username,
        email,
        phone,
        gender,
        dateOfBirth,
        password,
        role: "user",
      };

      await submitRegistration(formData);
    });
  }
});
