// 1. MODULE IMPORTS & CONFIGURATION
require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const csrf = require("csurf");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const crypto = require("crypto");

const app = express();

// ✅ Check required env early
if (!process.env.JWT_SECRET) {
  throw new Error("Missing JWT_SECRET in .env");
}

const isProd = process.env.NODE_ENV === "production";

// ✅ Basic security
app.use(helmet());
app.disable("x-powered-by");

// ✅ CSP
app.use(
  helmet.contentSecurityPolicy({
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      formAction: ["'self'"],

      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      fontSrc: ["'self'", "data:"],

      connectSrc: ["'self'", "http://localhost:5500", "http://localhost:3000"],
    },
  })
);


// ✅ CORS (MUST be before csrf)
app.use(
  cors({
    origin: "http://localhost:5500",
    credentials: true,
    allowedHeaders: ["Content-Type", "X-CSRF-Token", "Authorization"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  })
);

// ✅ Parsers (MUST be before csrf)
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ✅ Disable caching
app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("Surrogate-Control", "no-store");
  next();
});

// ✅ CSRF (ONLY ONCE)
app.use(
  csrf({
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd, // true only when HTTPS
    },
  })
);

// ✅ CSRF token endpoint
app.get("/api/csrf-token", (req, res) => {
  res.json({ csrfToken: req.csrfToken() });
});

// ✅ Root route
app.get("/", (req, res) => {
  res.status(200).send("VitalSys API is running");
});

const PORT = 3000;
const DB_URI = process.env.MONGO_URI || "mongodb://localhost:27017/vitalsys_db";

    // 2. MIDDLEWARE
    app.use(cors({
    origin: "http://localhost:5500",
    credentials: true,
    allowedHeaders: ["Content-Type", "X-CSRF-Token", "Authorization"],
    methods: ["GET","POST","PUT","PATCH","DELETE","OPTIONS"]
    }));


    app.use(express.json());

        // Security headers (hardening)
    app.disable("x-powered-by");

    app.use((req, res, next) => {
    // Clickjacking protection
    res.setHeader("X-Frame-Options", "DENY");

    // Prevent MIME sniffing
    res.setHeader("X-Content-Type-Options", "nosniff");

    next();
    });

    const sendError = (res, status, message) => {
    return res.status(status).json({ success: false, message });
    };

    const handleError = (req, res, err, fallback = "Server error") => {
    console.error(`[ERROR] ${req.method} ${req.originalUrl} - ${err.message}`);
    return sendError(res, 500, fallback);
    };


    const validationError = (res, message, details = null) => {
    return res.status(400).json({
        success: false,
        message,
        ...(details ? { details } : {})
    });
    };

    const authenticateToken = (req, res, next) => {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) return res.status(401).json({ message: "Unauthorized: token required." });

    jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
        if (err) return res.status(401).json({ message: "Unauthorized: invalid or expired token." });
        req.user = user;
        next();
    });
    };

    // 2️⃣ Role Check (ONLY defined once, outside)
    const requireRole = (role) => (req, res, next) => {
    if (!req.user || req.user.role !== role) {
        return res.status(403).json({ message: "Forbidden" });
    }
    next();
    };


    // Allow admin OR owner (userId matches token id)
    const requireAdminOrSelf = (paramKey = "userId") => (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: "Unauthorized: token required." });

    const targetId = req.params[paramKey];
    if (req.user.role === "admin" || (targetId && String(req.user.id) === String(targetId))) {
        return next();
    }
    return res.status(403).json({ message: "Forbidden: insufficient permission." });
    };

    const blockRoleFromBody = (req, _res, next) => {
    if (req.body && Object.prototype.hasOwnProperty.call(req.body, "role")) {
        delete req.body.role;
    }
    next();
    };

    // Helper function for error handling
    const handleUniqueErrors = (res, error, status = 500, defaultMessage = 'Server error') => {
    console.error(error);

    if (error.code === 11000) {
        const valueMatch = error.errmsg ? error.errmsg.match(/dup key: { : \"(.*?)\" }/) : null;
        const duplicateField = error.keyPattern ? Object.keys(error.keyPattern)[0] : 'field';
        const value = valueMatch ? valueMatch[1] : '';

        let message = 'Duplicate entry detected.';
        if (duplicateField === 'doctorID' || duplicateField === 'licenseNumber') {
        message = `Duplicate entry: Doctor ${duplicateField} ${value} already exists.`;
        } else if (duplicateField === 'staffID') {
        message = `Duplicate entry: Staff ID ${value} already exists.`;
        } else if (duplicateField === 'username' || duplicateField === 'email') {
        message = `Duplicate entry: User ${duplicateField} ${value} already exists.`;
        }

        return res.status(400).json({ message });
    }

    res.status(status).json({ message: error.message || defaultMessage });
    };

    // 3. SCHEMA & MODELS DEFINITION
    // A. UNIFIED PATIENT MODEL (Authentication and Record Data)
    const patientSchema = new mongoose.Schema({
    username: { type: String, required: false, unique: true, sparse: true },
    email: { type: String, required: false, unique: true, sparse: true },
    password: { type: String, required: false },

    role: {
        type: String,
        enum: ['user', 'admin'],
        default: 'user'
    },

    // PROFILE/RECORD FIELDS
    name: { type: String, required: true },
    dateOfBirth: { type: Date, required: true },
    gender: String,
    phone: String,

    // MEDICAL RECORD FIELDS
    address: String,
    medicalHistory: String,
    allergies: String,
    currentMedications: String,
    diagnosis: String,
    additionalNotes: String,
    status: {
        type: String,
        enum: ['Record'],
        default: 'Record'
    },
    registrationDate: { type: Date, default: Date.now }
    });
    const Patient = mongoose.model('Patient', patientSchema);

    // C. APPOINTMENT MODEL
   const appointmentSchema = new mongoose.Schema({
  // 🔗 LINK TO LOGGED-IN USER (ADD THIS)
  patientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Patient",
    required: false, // allows guest bookings
  },

  patientName: { type: String, required: true },
  patientDOB: { type: Date, required: true },
  patientPhone: { type: String },
  patientGender: { type: String },

  preferredAppointmentDate: { type: Date, required: true },
  preferredAppointmentTime: { type: String, required: true },
  attendingPhysician: { type: String, required: true },
  reasonForVisit: { type: String },
  additionalNotes: String,

  status: {
    type: String,
    enum: ["Upcoming", "Completed", "Cancelled"],
    default: "Upcoming",
  },

  registrationDate: { type: Date, default: Date.now },
});

const Appointment = mongoose.model("Appointment", appointmentSchema);

    // D. DOCTOR MODEL
    const doctorSchema = new mongoose.Schema({
    doctorID: { type: String, required: true, unique: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    specialization: { type: String, required: true },
    licenseNumber: { type: String, required: true, unique: true },
    phoneNumber: { type: String, required: true },
    schedule: { type: String, required: true }
    }, { timestamps: true });
    const Doctor = mongoose.model('Doctor', doctorSchema);

    // E. STAFF MODEL
    const staffSchema = new mongoose.Schema({
    staffID: { type: String, required: true, unique: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    position: { type: String, required: true },
    contactNumber: { type: String, required: true },
    workSchedule: { type: String, required: true },
    department: { type: String, required: true }
    }, { timestamps: true });
    const Staff = mongoose.model('Staff', staffSchema);

    // F. COUNTER MODEL (for generating unique sequential IDs)
    const counterSchema = new mongoose.Schema({
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 }
    });
    const Counter = mongoose.model('Counter', counterSchema);

    async function getNextSequenceValue(sequenceName) {
    const sequenceDocument = await Counter.findByIdAndUpdate(
        { _id: sequenceName },
        { $inc: { seq: 1 } },
        { new: true, upsert: true }
    );
    return sequenceDocument.seq;
    }

    const algorithm = "aes-256-cbc";

    if (!process.env.ENCRYPTION_KEY) {
    throw new Error("Missing ENCRYPTION_KEY in .env");
    }

    if (process.env.ENCRYPTION_KEY.length !== 32) {
    throw new Error("ENCRYPTION_KEY must be exactly 32 characters");
    }

    const key = Buffer.from(process.env.ENCRYPTION_KEY, "utf8");


    function encrypt(text) {
    if (!text) return text;

    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(algorithm, key, iv);

    let encrypted = cipher.update(String(text), "utf8", "hex");
    encrypted += cipher.final("hex");

    // store iv + encrypted together
    return iv.toString("hex") + ":" + encrypted;
    }

    // 4. API ROUTES

    // -------------------- PUBLIC / USER ROUTES --------------------

    // GET /api/doctors (public list)
    app.get('/api/doctors', async (_req, res) => {
    try {
        const doctors = await Doctor.find({});
        res.status(200).json(doctors);
    } catch (error) {
        handleUniqueErrors(res, error, 500, 'Error fetching doctors data.');
    }
    });

    // POST: /api/login  (FIXED: now returns token)
    app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;

    if (typeof username !== "string" || typeof password !== "string") {
        return res.status(400).json({ message: "Invalid input type." });
    }

    const allowedKeys = ["username", "password"];
    const extraKeys = Object.keys(req.body).filter(k => !allowedKeys.includes(k));
    if (extraKeys.length > 0) {
        return res.status(400).json({ message: "Unexpected fields provided." });
    }

    const cleanUsername = username.trim();
    const cleanPassword = password;

    if (!cleanUsername || !cleanPassword) {
        return res.status(400).json({ message: 'Login Error: Username and password are required.' });
    }

    if (cleanUsername.length > 30) {
        return res.status(400).json({ message: "Username exceeds maximum length." });
    }
    if (cleanPassword.length > 72) {
        return res.status(400).json({ message: "Password exceeds maximum length." });
    }

    try {
        const patient = await Patient.findOne({ username: cleanUsername });
        if (!patient || !patient.password) {
        return res.status(401).json({ message: 'Login Error: Invalid username or password.' });
        }

        const isMatch = await bcrypt.compare(cleanPassword, patient.password);
        if (!isMatch) {
        return res.status(401).json({ message: 'Login Error: Invalid username or password.' });
        }

        const token = jwt.sign(
        { id: patient._id, role: patient.role },
        process.env.JWT_SECRET,
        { expiresIn: "1h" }
        );

        return res.status(200).json({
        message: "Login successful",
        token,
        user: {
            _id: patient._id,
            name: patient.name,
            username: patient.username,
            email: patient.email,
            phone: patient.phone,
            gender: patient.gender,
            dateOfBirth: patient.dateOfBirth,
            role: patient.role
        }
        });

    } catch (error) {
        console.error('Login processing error:', error);
        return res.status(500).json({ message: 'Login Error: An unexpected server error occurred.' });
    }
    });


    app.post('/api/patients', blockRoleFromBody, async (req, res) => {
    try {
        const { username, email, password, ...patientData } = req.body;

        const cleanUsername = typeof username === "string" ? username.trim() : "";
        const cleanEmail = typeof email === "string" ? email.trim() : "";
        const cleanPassword = typeof password === "string" ? password : "";

        const isRegistration = Boolean(username || email || password);

        let finalData = { ...patientData };

        if (isRegistration) {
        if (!cleanUsername || !cleanEmail || !cleanPassword) {
            return res.status(400).json({
            message: "Registration Error: username, email, and password are required."
            });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(cleanPassword, salt);

        finalData.username = cleanUsername;
        finalData.email = cleanEmail;
        finalData.password = hashedPassword;
        finalData.role = 'user';

        } else {
        const nextId = await getNextSequenceValue("patientRecordId");
        finalData.username = `patient_record_${nextId}`;
        finalData.email = `record_${nextId}@noreply.vitalsys`;
        delete finalData.password;
        finalData.role = 'user';
        }

        finalData.medicalHistory = encrypt(finalData.medicalHistory);
        finalData.diagnosis = encrypt(finalData.diagnosis);
        finalData.additionalNotes = encrypt(finalData.additionalNotes);

        const newPatient = new Patient(finalData);
        await newPatient.save();

        const responseData = newPatient.toObject();
        delete responseData.password;

        return res.status(201).json({
        message: 'Patient record created successfully.',
        data: responseData
        });

    } catch (error) {
        handleUniqueErrors(res, error, 400, 'Failed to create record. Check unique constraints or required medical fields.');
    }
    });

    // GET: /api/user/appointments/:userId (owner OR admin)
app.get(
  "/api/user/appointments/:userId",
  authenticateToken,
  requireAdminOrSelf("userId"),
  async (req, res) => {
    const { userId } = req.params;

    try {
      // ✅ Optional: verify the user exists
      const patient = await Patient.findById(userId).select("_id");
      if (!patient) {
        return res.status(404).json({ message: "Patient/User not found." });
      }

      // ✅ Correct: fetch by patientId (not by name)
      const userAppointments = await Appointment.find({ patientId: userId })
        .sort({ preferredAppointmentDate: -1 });

      // ✅ Return 200 always (empty array means none)
      return res.status(200).json(userAppointments);
    } catch (error) {
      console.error("Error fetching patient appointments:", error);
      return res.status(500).json({ message: "Server error while fetching appointments." });
    }
  }
);

    // Public booking route (public)
    app.post("/api/appointments/book", async (req, res) => {
  try {
    const incoming = req.body;

    const appointmentData = {
      patientId: incoming.patientId || null, // ✅ ADD THIS

      patientName: incoming.patientName,
      patientDOB: incoming.patientDOB,
      patientGender: incoming.patientGender,
      patientPhone: incoming.patientPhone,
      preferredAppointmentDate: incoming.preferredAppointmentDate,
      preferredAppointmentTime: incoming.preferredAppointmentTime,
      attendingPhysician: incoming.attendingPhysician,
      reasonForVisit: incoming.reasonForVisit,
      additionalNotes: incoming.additionalNotes || "",
      status: incoming.status || "Upcoming",
    };

    const newAppointment = new Appointment(appointmentData);
    await newAppointment.save();

    return res
      .status(201)
      .json({ success: true, message: "Appointment created successfully! We will contact you shortly." });

  } catch (error) {
    console.error("Public Booking POST failed:", error);

    let errorMessage = "Failed to create appointment record. Check required fields or unique constraints.";

    if (error.name === "ValidationError") {
      const validationErrors = Object.keys(error.errors).map((field) => field);
      errorMessage = `Mongoose Validation Failed. Missing/Invalid Fields: ${validationErrors.join(", ")}`;
      console.error("Mongoose Validation Details:", error.errors);
    }

    return res.status(400).json({ success: false, message: errorMessage });
  }
});


    // -------------------- ADMIN ONLY ROUTES --------------------

    // Manage doctors (admin-only)
    app.post('/api/doctors', authenticateToken, requireRole('admin'), async (req, res) => {
    try {
        const newDoctor = new Doctor(req.body);
        await newDoctor.save();
        res.status(201).json(newDoctor);
    } catch (error) {
        handleUniqueErrors(res, error, 400, 'Failed to add doctor. Check required fields or unique IDs.');
    }
    });

    app.put('/api/doctors/:id', authenticateToken, requireRole('admin'), async (req, res) => {
    try {
        const updatedDoctor = await Doctor.findByIdAndUpdate(
        req.params.id,
        req.body,
        { new: true, runValidators: true }
        );
        if (!updatedDoctor) {
        return res.status(404).json({ message: 'Doctor not found.' });
        }
        res.status(200).json(updatedDoctor);
    } catch (error) {
        handleUniqueErrors(res, error, 400, 'Failed to update doctor. Check fields or unique IDs.');
    }
    });

    app.delete('/api/doctors/:id', authenticateToken, requireRole('admin'), async (req, res) => {
    try {
        const deletedDoctor = await Doctor.findByIdAndDelete(req.params.id);
        if (!deletedDoctor) {
        return res.status(404).json({ message: 'Doctor not found for deletion.' });
        }
        res.status(204).send();
    } catch (error) {
        handleUniqueErrors(res, error, 500, 'Failed to delete doctor.');
    }
    });

    // Manage staff (admin-only)
    app.get('/api/staff', authenticateToken, requireRole('admin'), async (_req, res) => {
    try {
        const staff = await Staff.find({});
        res.status(200).json(staff);
    } catch (error) {
        handleUniqueErrors(res, error, 500, 'Error fetching staff data.');
    }
    });

    app.post('/api/staff', authenticateToken, requireRole('admin'), async (req, res) => {
    try {
        const newStaff = new Staff(req.body);
        await newStaff.save();
        res.status(201).json(newStaff);
    } catch (error) {
        handleUniqueErrors(res, error, 400, 'Failed to add staff member. Check required fields or unique ID.');
    }
    });

    app.put('/api/staff/:id', authenticateToken, requireRole('admin'), async (req, res) => {
    try {
        const updatedStaff = await Staff.findByIdAndUpdate(
        req.params.id,
        req.body,
        { new: true, runValidators: true }
        );
        if (!updatedStaff) {
        return res.status(404).json({ message: 'Staff member not found.' });
        }
        res.status(200).json(updatedStaff);
    } catch (error) {
        handleUniqueErrors(res, error, 400, 'Failed to update staff member. Check fields or unique ID.');
    }
    });

    app.delete('/api/staff/:id', authenticateToken, requireRole('admin'), async (req, res) => {
    try {
        const deletedStaff = await Staff.findByIdAndDelete(req.params.id);
        if (!deletedStaff) {
        return res.status(404).json({ message: 'Staff member not found for deletion.' });
        }
        res.status(204).send();
    } catch (error) {
        handleUniqueErrors(res, error, 500, 'Failed to delete staff member.');
    }
    });

    // View/manage all patients (admin-only)
    app.get('/api/patients', authenticateToken, requireRole('admin'), async (_req, res) => {
    try {
        const patients = await Patient.find({}).select('-password');
        res.status(200).json(patients);
    } catch (error) {
        handleUniqueErrors(res, error, 500, 'Error fetching patient/user data.');
    }
    });

    app.get('/api/patients/:id', authenticateToken, requireRole('admin'), async (req, res) => {
    try {
        const patient = await Patient.findById(req.params.id).select('-password');
        if (!patient) {
        return res.status(404).json({ message: 'Patient record not found.' });
        }
        res.status(200).json(patient);
    } catch (error) {
        console.error("Patient GET single failed:", error);
        res.status(500).json({ message: 'Error fetching patient details.' });
    }
    });

    // Admin create record (admin-only)
    app.post('/api/admin/patients', authenticateToken, requireRole('admin'), blockRoleFromBody, async (req, res) => {
    try {
        const incomingData = req.body;

        if (incomingData.preferredAppointmentDate) {
        return res.status(400).json({
            success: false,
            message: 'Appointment data must be posted to /api/appointments/book or /api/appointments/add.'
        });
        }

        const newRecord = new Patient({
        ...incomingData,
        status: 'Record',
        role: 'user'
        });

        await newRecord.save();

        const responseData = newRecord.toObject();
        delete responseData.password;

        res.status(201).json({ success: true, message: "Patient record created successfully!", data: responseData });

    } catch (error) {
        console.error("Patient POST failed:", error);
        let message = 'Failed to create record. Check required fields.';
        if (error.name === 'ValidationError') {
        const requiredFields = Object.keys(error.errors).map(key => key).join(', ');
        message = `Validation failed. Missing or invalid fields: ${requiredFields}.`;
        }
        res.status(400).json({ success: false, message, error: error.message });
    }
    });

    // Admin update (admin-only) + privilege escalation blocked
    app.put('/api/patients/:id', authenticateToken, requireRole('admin'), blockRoleFromBody, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ message: "Invalid patient ID format." });
        }

        const incoming = req.body;

        delete incoming.preferredAppointmentDate;
        delete incoming.preferredAppointmentTime;
        delete incoming.attendingPhysician;
        delete incoming.reasonForVisit;

        const allowedFields = [
        "name",
        "dateOfBirth",
        "gender",
        "phone",
        "address",
        "medicalHistory",
        "allergies",
        "currentMedications",
        "diagnosis",
        "additionalNotes",
        "password",
        "status"
        ];

        const updateData = {};
        for (const key of allowedFields) {
        if (incoming[key] !== undefined) updateData[key] = incoming[key];
        }

        updateData.status = 'Record';

        const stringFields = [
        "name", "gender", "phone", "address", "medicalHistory",
        "allergies", "currentMedications", "diagnosis", "additionalNotes"
        ];

        for (const field of stringFields) {
        if (updateData[field] !== undefined) {
            if (typeof updateData[field] !== "string") {
            return res.status(400).json({ message: `Invalid type for ${field}.` });
            }
            updateData[field] = updateData[field].trim();
        }
        }

        if (updateData.dateOfBirth !== undefined) {
        const date = new Date(updateData.dateOfBirth);
        if (isNaN(date.getTime())) {
            return res.status(400).json({ message: "Invalid dateOfBirth." });
        }
        updateData.dateOfBirth = date;
        }

        if (updateData.password !== undefined) {
        if (typeof updateData.password !== "string") {
            return res.status(400).json({ message: "Invalid type for password." });
        }
        if (updateData.password.length < 8) {
            return res.status(400).json({ message: "Password must be at least 8 characters." });
        }
        const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d).+$/;
        if (!passwordRegex.test(updateData.password)) {
        return res.status(400).json({
            message: "Password must contain at least one letter and one number."
        });
        }
        const salt = await bcrypt.genSalt(10);
        updateData.password = await bcrypt.hash(updateData.password, salt);
        }

        updateData.medicalHistory = encrypt(updateData.medicalHistory);
        updateData.diagnosis = encrypt(updateData.diagnosis);
        updateData.additionalNotes = encrypt(updateData.additionalNotes);

        const updatedPatient = await Patient.findByIdAndUpdate(
        req.params.id,
        updateData,
        { new: true, runValidators: true }
        ).select('-password');

        if (!updatedPatient) {
        return res.status(404).json({ message: 'Patient/User not found.' });
        }

        return res.status(200).json({ success: true, message: 'Patient updated successfully', data: updatedPatient });

    } catch (error) {
        handleUniqueErrors(res, error, 400, 'Failed to update Patient/User. Check fields or unique constraints.');
    }
    });

    app.delete('/api/patients/:id', authenticateToken, requireRole('admin'), async (req, res) => {
    try {
        const deletedPatient = await Patient.findByIdAndDelete(req.params.id);
        if (!deletedPatient) {
        return res.status(404).json({ message: 'Patient/User not found for deletion.' });
        }
        res.status(204).send();
    } catch (error) {
        handleUniqueErrors(res, error, 500, 'Failed to delete Patient/User.');
    }
    });

    // APPOINTMENT MANAGEMENT (admin-only)
    function mapStatusToDb(feStatus) {
    if (feStatus === 'scheduled') return 'Upcoming';
    if (feStatus === 'completed') return 'Completed';
    if (feStatus === 'cancelled' || feStatus === 'no-show') return 'Cancelled';
    return 'Upcoming';
    }
    function mapStatusToFe(dbStatus) {
    if (dbStatus === 'Upcoming') return 'scheduled';
    if (dbStatus === 'Completed') return 'completed';
    if (dbStatus === 'Cancelled') return 'cancelled';
    return 'scheduled';
    }

    app.get('/api/appointments/all', authenticateToken, requireRole('admin'), async (_req, res) => {
    try {
        const appointments = await Appointment.find({})
        .sort({ preferredAppointmentDate: 1, preferredAppointmentTime: 1 });

        const mappedAppointments = appointments.map(appt => ({
        _id: appt._id,
        fullName: appt.patientName,
        dateOfBirth: appt.patientDOB ? appt.patientDOB.toISOString().split('T')[0] : null,
        gender: appt.patientGender,
        phone: appt.patientPhone,
        preferredDate: appt.preferredAppointmentDate ? appt.preferredAppointmentDate.toISOString().split('T')[0] : null,
        preferredTime: appt.preferredAppointmentTime,
        physician: appt.attendingPhysician,
        reason: appt.reasonForVisit,
        additionalRequest: appt.additionalNotes || '',
        status: mapStatusToFe(appt.status),
        registrationDate: appt.registrationDate ? appt.registrationDate.toISOString() : null
        }));

        res.status(200).json(mappedAppointments);
    } catch (error) {
        console.error("Appointment GET ALL failed:", error);
        res.status(500).json({ message: 'Error fetching appointment data' });
    }
    });

    app.post('/api/appointments/add', authenticateToken, requireRole('admin'), async (req, res) => {
    try {
        const incoming = req.body;

        const fullName = `${incoming.firstName || ''} ${incoming.lastName || ''}`.trim();
        const appointmentData = {
        patientName: fullName,
        patientDOB: incoming.dateOfBirth,
        patientGender: incoming.gender,
        patientPhone: incoming.contactNumber,
        reasonForVisit: incoming.reasonForVisit,
        preferredAppointmentDate: incoming.preferredDate,
        preferredAppointmentTime: incoming.preferredTime,
        attendingPhysician: incoming.physician,
        additionalNotes: incoming.additionalRequest,
        status: mapStatusToDb(incoming.status || 'upcoming'),
        };

        const newAppointment = new Appointment(appointmentData);
        const result = await newAppointment.save();

        const responseData = {
        _id: result._id,
        fullName: result.patientName,
        dateOfBirth: result.patientDOB.toISOString().split('T')[0],
        gender: result.patientGender,
        phone: result.patientPhone,
        preferredDate: result.preferredAppointmentDate ? result.preferredAppointmentDate.toISOString().split('T')[0] : null,
        preferredTime: result.preferredAppointmentTime,
        physician: result.attendingPhysician,
        reason: result.reasonForVisit,
        additionalRequest: result.additionalNotes || '',
        status: mapStatusToFe(result.status),
        registrationDate: result.registrationDate ? result.registrationDate.toISOString() : null
        };

        res.status(201).json(responseData);
    } catch (error) {
        console.error("Appointment POST failed:", error);
        res.status(400).json({
        message: 'Failed to create appointment record. Check required fields or unique constraints.',
        error: error.message
        });
    }
    });

    app.patch('/api/appointments/:id', authenticateToken, requireRole('admin'), async (req, res) => {
    const { id } = req.params;
    const incoming = req.body;

    const updatedFields = {
        patientName: `${incoming.firstName || ''} ${incoming.lastName || ''}`.trim(),
        patientDOB: incoming.dateOfBirth,
        patientGender: incoming.gender,
        patientPhone: incoming.contactNumber,
        preferredAppointmentDate: incoming.preferredDate,
        preferredAppointmentTime: incoming.preferredTime,
        attendingPhysician: incoming.physician,
        reasonForVisit: incoming.reasonForVisit,
        additionalNotes: incoming.additionalRequest,
        status: mapStatusToDb(incoming.status),
    };

    try {
        const updatedAppointment = await Appointment.findByIdAndUpdate(
        id,
        updatedFields,
        { new: true, runValidators: true }
        );

        if (!updatedAppointment) {
        return res.status(404).json({ message: 'Appointment not found for update' });
        }

        res.status(200).json(updatedAppointment);
    } catch (error) {
        console.error("Appointment PATCH failed:", error);
        res.status(400).json({ message: 'Failed to update appointment record', error: error.message });
    }
    });

    app.patch('/api/appointments/:id/status', authenticateToken, requireRole('admin'), async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;

    const dbStatus = mapStatusToDb(status);

    try {
        const updatedAppointment = await Appointment.findByIdAndUpdate(
        id,
        { status: dbStatus },
        { new: true, runValidators: true, select: 'status' }
        );
        if (!updatedAppointment) {
        return res.status(404).json({ message: 'Appointment not found for status update' });
        }
        res.status(200).json({ status: mapStatusToFe(updatedAppointment.status) });
    } catch (error) {
        console.error("Appointment Status PATCH failed:", error);
        res.status(400).json({ message: 'Failed to update appointment status', error: error.message });
    }
    });

    app.delete('/api/appointments/:id', authenticateToken, requireRole('admin'), async (req, res) => {
    const { id } = req.params;
    try {
        const deletedAppointment = await Appointment.findByIdAndDelete(id);
        if (!deletedAppointment) {
        return res.status(404).json({ message: 'Appointment record not found for deletion' });
        }
        res.status(204).send();
    } catch (error) {
        console.error("Appointment DELETE failed:", error);
        res.status(500).json({ message: 'Failed to delete appointment record', error: error.message });
    }
    });

    // DASHBOARD (admin-only)
    function getStartOfCurrentYear() {
    const now = new Date();
    now.setMonth(0, 1);
    now.setHours(0, 0, 0, 0);
    return now;
    }

    app.get('/api/dashboard/stats', authenticateToken, requireRole('admin'), async (_req, res) => {
    try {
        const startOfCurrentYear = getStartOfCurrentYear();

        const totalPatients = await Patient.countDocuments({});
        const newPatients = await Patient.countDocuments({ registrationDate: { $gte: startOfCurrentYear } });

        const totalDoctors = await Doctor.countDocuments();
        const newDoctors = await Doctor.countDocuments({ createdAt: { $gte: startOfCurrentYear } });

        const upcomingCount = await Appointment.countDocuments({ status: 'Upcoming' });
        const completedCount = await Appointment.countDocuments({ status: 'Completed' });
        const cancelledCount = await Appointment.countDocuments({ status: 'Cancelled' });

        res.json({
        patients: { total: totalPatients, new: newPatients },
        doctors: { total: totalDoctors, new: newDoctors },
        appointments: { upcoming: upcomingCount, completed: completedCount, cancelled: cancelledCount }
        });

    } catch (error) {
        handleUniqueErrors(res, error, 500, 'Failed to fetch dashboard statistics.');
    }
    });

    app.get('/api/appointments/recent', authenticateToken, requireRole('admin'), async (_req, res) => {
    try {
        const recentAppointments = await Appointment.find({})
        .sort({ registrationDate: -1 })
        .limit(10)
        .select('patientName preferredAppointmentDate preferredAppointmentTime attendingPhysician reasonForVisit status _id');

        res.json(recentAppointments);
    } catch (error) {
        handleUniqueErrors(res, error, 500, 'Failed to fetch recent appointments.');
    }
    });

    app.get('/api/appointments/events', authenticateToken, requireRole('admin'), async (_req, res) => {
    try {
        const appointments = await Appointment.find({ status: { $in: ['Upcoming', 'Completed'] } })
        .select('patientName preferredAppointmentDate status');

        const events = appointments.map(appt => ({
        title: appt.patientName,
        start: appt.preferredAppointmentDate ? appt.preferredAppointmentDate.toISOString().split('T')[0] : null,
        color: appt.status === 'Upcoming' ? '#0b8fac' : '#7bc1b7'
        })).filter(event => event.start);

        res.json(events);
    } catch (error) {
        handleUniqueErrors(res, error, 500, 'Failed to fetch calendar events.');
    }
    });

    app.get("/favicon.ico", (req, res) => {
    res.status(204).end();
    });

    app.get("/robots.txt", (req, res) => {
    res.type("text/plain").send("User-agent: *\nDisallow:");
    });

    app.get("/sitemap.xml", (req, res) => {
    res.type("application/xml").send(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?><urlset></urlset>"
    );
    });

    app.use((err, req, res, next) => {
    if (err.code === "EBADCSRFTOKEN") {
    return res.status(403).json({ message: "Invalid CSRF token." });
    }
    next(err);
    });

    // 5. DATABASE CONNECTION & SERVER START
    mongoose.connect(DB_URI)
    .then(() => {
        console.log('✅ MongoDB connected successfully!');
        app.listen(PORT, () => {
        console.log(`🚀 Server running on http://localhost:${PORT}`);
        });
    })
    .catch(err => {
        console.error('❌ CRITICAL MONGODB CONNECTION ERROR:', err.message);
    });
