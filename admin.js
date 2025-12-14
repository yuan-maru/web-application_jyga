// 1. CONFIGURATION
const BASE_URL = 'http://localhost:3000'; 


// --- 2. CORE FETCHING FUNCTIONS ---

/**
 * Helper function to handle the fetch request, check status, and parse JSON.
 * @param {string} endpoint - The API endpoint (e.g., '/api/doctors').
 * @returns {Promise<Array|Object>} - The parsed JSON data or a safe default.
 */
async function apiFetch(endpoint) {
    const url = `${BASE_URL}${endpoint}`;
    try {
        const response = await fetch(url);
        
        if (!response.ok) {
            // Log the error but don't stop the whole page from loading
            console.error(`HTTP error! Status: ${response.status} for ${url}`);
            throw new Error('Network response was not ok');
        }
        
        const data = await response.json();
        return data;

    } catch (error) {
        console.error(`ERROR fetching ${endpoint}:`, error.message);
        // Return an appropriate default value
        return endpoint.includes('stats') ? null : []; 
    }
}

// Data Fetchers for the Dashboard
async function fetchDashboardStats() {
    return apiFetch('/api/dashboard/stats');
}

async function fetchRecentAppointments() {
    return apiFetch('/api/appointments/recent'); 
 }

async function fetchAppointmentEvents() {
    return apiFetch('/api/appointments/events');
}


// --- 3. RENDERING FUNCTIONS ---

/**
 * Updates the dashboard stat cards with fetched data.
 * @param {Object} stats - The statistics object from the API.
 */
function renderDashboardStats(stats) {
    if (!stats) return;

    const mappings = {
        'total-patients-value': stats.patients.total,
        'new-patients-value': stats.patients.new,
        'total-doctors-value': stats.doctors.total,
        'new-doctors-value': stats.doctors.new,
        'upcoming-appointments-value': stats.appointments.upcoming,
        'completed-appointments-value': stats.appointments.completed,
        'cancelled-appointments-value': stats.appointments.cancelled, 
    };
    
    for (const [id, value] of Object.entries(mappings)) {
        const element = document.getElementById(id);
        if (element) {
            // Use toLocaleString for number formatting (e.g., 1,234)
            element.textContent = value !== undefined ? value.toLocaleString() : 'N/A';
        }
    }
}

/**
 * Renders the recent appointments data into the dashboard table.
 * * FIX: This function now filters appointments to exclude 'Completed', 'Cancelled', 
 * and assumed 'Deleted' (based on a status field) appointments.
 * It also fetches the full schedule data.
 * * @param {Array<Object>} appointments - List of recent appointment objects.
 */
function renderRecentAppointmentsTable(appointments) {
    const tbody = document.getElementById('recent-appointments-body');
    if (!tbody) return;

    tbody.innerHTML = ''; // Clear existing (hardcoded) rows

    // Define the statuses we DO NOT want to display on the upcoming dashboard table
    const EXCLUDED_STATUSES = ['Completed', 'Cancelled', 'Deleted', 'Replaced']; 

    const filteredAppointments = appointments.filter(appt => 
        !EXCLUDED_STATUSES.includes(appt.status)
    );

    if (filteredAppointments.length === 0) {
        const row = tbody.insertRow();
        const cell = row.insertCell();
        cell.colSpan = 6; // Adjusted colspan for the new Status column
        cell.textContent = "No upcoming or pending appointments found.";
        cell.style.textAlign = 'center';
        return;
    }

    filteredAppointments.forEach(appt => {
        const row = tbody.insertRow();
        
        // Helper for date formatting
        const formatDate = (dateString) => dateString ? new Date(dateString).toLocaleDateString('en-US') : 'N/A';
        
        // Helper to determine status color
        const getStatusColor = (status) => {
            switch (status) {
                case 'Pending':
                    return 'orange'; 
                case 'Upcoming':
                    return 'blue'; 
                case 'Confirmed': // Add Confirmed if your status uses it
                    return 'green';
                default:
                    return 'gray';
            }
        };

        row.insertCell().textContent = formatDate(appt.preferredAppointmentDate);
        row.insertCell().textContent = appt.preferredAppointmentTime || 'N/A';
        row.insertCell().textContent = appt.name || 'N/A';
        row.insertCell().textContent = appt.attendingPhysician || 'N/A';
        row.insertCell().textContent = appt.reasonForVisit || 'N/A';
        
        // Add Status Cell with styling
        const statusCell = row.insertCell();
        statusCell.innerHTML = `<span style="color: ${getStatusColor(appt.status)}; font-weight: 600;">${appt.status || 'Pending'}</span>`;
    });
}


// --- 4. CHART & CALENDAR INITIALIZATION (Updated to use fetched data) ---

// Initialize patient chart
async function initializePatientChart() {
    const ctx = document.getElementById('patientChart');
    if (!ctx) return;
    
    const stats = await fetchDashboardStats();
    
    let chartData = [0, 0, 0];
    if (stats && stats.appointments) {
        chartData = [
            stats.appointments.upcoming || 0,
            stats.appointments.completed || 0,
            stats.appointments.cancelled || 0
        ];
    }
    
    // Check if the Chart instance already exists to prevent reinitialization
    if (ctx.chart) {
        ctx.chart.data.datasets[0].data = chartData;
        ctx.chart.update();
        return;
    }

    ctx.chart = new Chart(ctx, { // Store the Chart instance on the canvas element
        type: 'pie',
        data: {
            labels: ['Upcoming', 'Completed', 'Cancelled'],
            datasets: [{
                data: chartData, // Dynamic data
                backgroundColor: [
                    '#0b8fac',
                    '#7bc1b7',
                    '#6ba8a0'
                ],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        font: {
                            family: 'Poppins-Light',
                            size: 12
                        }
                    }
                }
            }
        }
    });
}

// Initialize patient calendar
async function initializePatientCalendar() {
    const calendarEl = document.getElementById('patientCalendar');
    if (!calendarEl) return;

    // Fetch dynamic events
    const events = await fetchAppointmentEvents();
    
    const calendar = new FullCalendar.Calendar(calendarEl, {
        initialView: 'dayGridMonth',
        headerToolbar: {
            left: 'prev,next today',
            center: 'title',
            right: ''
        },
        height: '250px',
        events: events, // Dynamic events array
        // ... (rest of the calendar options remain the same)
        eventContent: function(arg) {
            return {
                html: `<div class="fc-event-title">${arg.event.title}</div>`
            };
        },
        dayMaxEvents: true,
        displayEventTime: false,
        eventDisplay: 'block',
        buttonText: {
            today: 'Today'
        },
        buttonIcons: {
            prev: 'chevron-left',
            next: 'chevron-right'
        },
        themeSystem: 'bootstrap',
        customButtons: {
            today: {
                text: 'Today',
                click: function() {
                    calendar.today();
                }
            }
        },
        headerToolbar: {
            left: 'prev,next today',
            center: 'title',
            right: ''
        },
        eventDidMount: function(info) {
            calendarEl.classList.add('custom-calendar');
        }
    });

    // Add custom CSS for the calendar (unchanged, for styling)
    const style = document.createElement('style');
    style.textContent = `
        #patientCalendar .fc-toolbar-title {
            color: #0b8fac !important;
            font-family: 'Poppins-SemiBold', Arial, sans-serif;
        }
        #patientCalendar .fc-button-primary {
            color: #0b8fac !important;
            background-color: transparent !important;
            border-color: #0b8fac !important;
        }
        #patientCalendar .fc-button-primary:hover {
            background-color: #0b8fac !important;
            color: white !important;
        }
        #patientCalendar .fc-button-primary:not(:disabled):active,
        #patientCalendar .fc-button-primary:not(:disabled).fc-button-active {
            background-color: #0b8fac !important;
            color: white !important;
        }
        #patientCalendar .fc-button-primary:focus {
            box-shadow: 0 0 0 0.2rem rgba(11, 143, 172, 0.25) !important;
        }
        #patientCalendar .fc-col-header-cell {
            color: #0b8fac !important;
            font-family: 'Poppins-SemiBold', Arial, sans-serif;
        }
        #patientCalendar .fc-theme-standard td, 
        #patientCalendar .fc-theme-standard th {
            border-color: #efecec !important;
        }
        #patientCalendar .fc-daygrid-day {
            border-color: #efecec !important;
        }
        #patientCalendar .fc-daygrid-day-number {
            color: #0b8fac !important;
            font-family: 'Poppins-Light', Arial, sans-serif;
        }
    `;
    document.head.appendChild(style);

    calendar.render();
}


// --- 5. NAVIGATION & MAIN LOGIC ---

// Admin navigation logic
const navLinks = document.querySelectorAll('.admin-nav a');
const contentPanel = document.getElementById('admin-content-panel');

async function loadSection(section) {
    let html = '';
    
    if (section === 'dashboard') {
        // Updated HTML to include unique IDs for data injection
        html = `
        <div class="admin-section-header">
            <div>
                <h2>Dashboard</h2>
                <p>Welcome to the VitalSys Admin Dashboard. Monitor and manage all aspects of the platform.</p>
            </div>
        </div>
        
        <div class="dashboard-grid">
            <div class="stats-cards-container" style="display: flex; gap: 1rem; margin-bottom: 0; position: relative; padding-top: 3.2rem;">
                <div style="position: absolute; top: 0; left: 0; font-family: 'Poppins-SemiBold', Arial, sans-serif; color: #0b8fac; font-size: 1.8rem;">Patients</div>
                <div style="position: absolute; top: 0; left: 51%; font-family: 'Poppins-SemiBold', Arial, sans-serif; color: #7bc1b7; font-size: 1.8rem;">Doctors</div>

                <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 1rem; flex: 1;">
                    <div class="dashboard-card patient-stats-card total-patients" style="height: 120px; background: url('img/teal-gradient.png') no-repeat center center; background-size: cover; border: none; position: relative;">
                        <div style="position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(255, 255, 255, 0.5);"></div>
                        <div class="stat-item" style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; text-align: center; position: relative; z-index: 1;">
                            <div style="height: 2.5rem; display: flex; align-items: center;">
                                <span class="stat-value" id="total-patients-value" style="color: #0b8fac; font-size: 2rem; font-family: 'Poppins-SemiBold', Arial, sans-serif;">---</span>
                            </div>
                            <span class="stat-label">Total Number of Patients</span>
                        </div>
                    </div>
                    <div class="dashboard-card patient-stats-card available-patients" style="height: 120px; background: url('img/teal-gradient.png') no-repeat center center; background-size: cover; border: none; position: relative;">
                        <div style="position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(255, 255, 255, 0.5);"></div>
                        <div class="stat-item" style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; text-align: center; position: relative; z-index: 1;">
                            <div style="height: 2.5rem; display: flex; align-items: center;">
                                <span class="stat-value" id="new-patients-value" style="color: #0b8fac; font-size: 2rem; font-family: 'Poppins-SemiBold', Arial, sans-serif;">---</span>
                            </div>
                            <span class="stat-label">New Patients</span>
                        </div>
                    </div>
                </div>

                <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 1rem; flex: 1;">
                    <div class="dashboard-card user-stats-card total-registered" style="height: 120px; background: url('img/light-teal-gradient.png') no-repeat center center; background-size: cover; border: none; position: relative;">
                        <div style="position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(255, 255, 255, 0.5);"></div>
                        <div class="stat-item" style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; text-align: center; position: relative; z-index: 1;">
                            <div style="height: 2.5rem; display: flex; align-items: center;">
                                <span class="stat-value" id="total-doctors-value" style="color: #7bc1b7; font-size: 2rem; font-family: 'Poppins-SemiBold', Arial, sans-serif;">---</span>
                            </div>
                            <span class="stat-label">Total Number of Doctors</span>
                        </div>
                    </div>
                    <div class="dashboard-card user-stats-card new-month" style="height: 120px; background: url('img/light-teal-gradient.png') no-repeat center center; background-size: cover; border: none; position: relative;">
                        <div style="position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(255, 255, 255, 0.5);"></div>
                        <div class="stat-item" style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; text-align: center; position: relative; z-index: 1;">
                            <div style="height: 2.5rem; display: flex; align-items: center;">
                                <span class="stat-value" id="new-doctors-value" style="color: #7bc1b7; font-size: 2rem; font-family: 'Poppins-SemiBold', Arial, sans-serif;">---</span>
                            </div>
                            <span class="stat-label">New Doctors</span>
                        </div>
                    </div>
                </div>
            </div>

            <div class="patient-requests-section" style="margin-top: 0; padding-top: 0;">
                <h3 class="grid-title patient-requests-title" style="margin-top: 0; margin-bottom: 0.2rem;">Appointments Status</h3>
                <div class="patient-requests-content" style="padding-top: 0;">
                    <div class="patient-request-stats-and-chart">
                        <div class="patient-request-stats">
                            <div class="dashboard-card patient-stats-card total-requests" style="background: url('img/teal-gradient.png') no-repeat center center; background-size: cover; border: none; position: relative;">
                                <div style="position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(255, 255, 255, 0.5);"></div>
                                <div class="stat-item" style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; text-align: center; position: relative; z-index: 1;">
                                    <div style="height: 2.5rem; display: flex; align-items: center;">
                                        <span class="stat-value" id="upcoming-appointments-value" style="color: #0b8fac; font-size: 2rem; font-family: 'Poppins-SemiBold', Arial, sans-serif;">---</span>
                                    </div>
                                    <span class="stat-label">Upcoming</span>
                                </div>
                            </div>
                            <div class="dashboard-card patient-stats-card pending-requests" style="background: url('img/light-teal-gradient.png') no-repeat center center; background-size: cover; border: none; position: relative;">
                                <div style="position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(255, 255, 255, 0.5);"></div>
                                <div class="stat-item" style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; text-align: center; position: relative; z-index: 1;">
                                    <div style="height: 2.5rem; display: flex; align-items: center;">
                                        <span class="stat-value" id="completed-appointments-value" style="color: #0b8fac; font-size: 2rem; font-family: 'Poppins-SemiBold', Arial, sans-serif;">---</span>
                                    </div>
                                    <span class="stat-label">Completed</span>
                                </div>
                            </div>
                            <div class="dashboard-card patient-stats-card approved-requests" style="background: url('img/yellow-gradient.png') no-repeat center center; background-size: cover; border: none; position: relative;">
                                <div style="position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(255, 255, 255, 0.5);"></div>
                                <div class="stat-item" style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; text-align: center; position: relative; z-index: 1;">
                                    <div style="height: 2.5rem; display: flex; align-items: center;">
                                        <span class="stat-value" id="cancelled-appointments-value" style="color: #0b8fac; font-size: 2rem; font-family: 'Poppins-SemiBold', Arial, sans-serif;">---</span>
                                    </div>
                                    <span class="stat-label">Cancelled</span>
                                </div>
                            </div>
                        </div>
                        <div class="dashboard-card patient-stats-chart-card" style="height: 280px;">
                            <canvas id="patientChart"></canvas>
                        </div>
                    </div>
                    <div class="patient-calendar-card">
                        <div id="patientCalendar"></div>
                    </div>
                </div>
            </div>

            <div class="upcoming-appointments-section">
                <h3 class="grid-title upcoming-appointments-title" style="margin-bottom: 0.5rem;">Upcoming Appointments</h3>
                <div class="recent-medical-updates">
                    <table class="patient-table">
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Time</th>
                                <th>Patient</th>
                                <th>Physician</th>
                                <th>Reason for Visit</th>
                                <th>Status</th> </tr>
                        </thead>
                        <tbody id="recent-appointments-body">
                            <tr><td colspan="6" style="text-align: center;">Loading appointments...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
        `;
    } else if (section === 'patient-profiles') {
        window.location.href = 'patients-record.html';
        return;
    } else if (section === 'manage-users') {
        window.location.href = 'doctors.html';
        return;
    } else if (section === 'patient-requests') {
        window.location.href = 'staffs.html';
        return;
    } else if (section === 'appointment-schedules') {
        window.location.href = 'appointment-schedules.html';
        return;
    }
    
    contentPanel.innerHTML = html;

    // *** DYNAMIC DATA LOADING AND INITIALIZATION ***
    if (section === 'dashboard') {
        // 1. Fetch stats and update cards
        const stats = await fetchDashboardStats();
        if (stats) {
            renderDashboardStats(stats);
        }
        
        // 2. Fetch and render recent appointments table
        const recentAppointments = await fetchRecentAppointments();
        renderRecentAppointmentsTable(recentAppointments);

        // 3. Initialize Chart (now uses fetched stats)
        initializePatientChart();

        // 4. Initialize Calendar (now uses fetched events)
        initializePatientCalendar();
    }
}

// Initialize navigation
navLinks.forEach(link => {
    link.addEventListener('click', function(e) {
        e.preventDefault();
        navLinks.forEach(l => l.classList.remove('active'));
        this.classList.add('active');
        const target = this.getAttribute('data-content');
        loadSection(target);
    });
});


// Load dashboard by default
loadSection('dashboard');


// --- LOGOUT MODAL FUNCTIONS (Unchanged) ---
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
    closeLogoutModal();
    window.location.href = 'index.html';
}

// Handle logout link click
document.addEventListener('DOMContentLoaded', function() {
    const logoutLink = document.getElementById('admin-logout-link');
    if (logoutLink) {
        logoutLink.addEventListener('click', function(e) {
            e.preventDefault();
            openLogoutModal();
        });
    }

    // Close modal when clicking outside
    const logoutModal = document.getElementById('logoutModal');
    if (logoutModal) {
        logoutModal.addEventListener('click', function(e) {
            if (e.target === logoutModal) {
                closeLogoutModal();
            }
        });
    }
});