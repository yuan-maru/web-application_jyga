// 1. MODULE IMPORTS & CONFIGURATION
require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcrypt'); // password hashing

const app = express();
const PORT = 3000;
const DB_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vitalsys_db';

// 2. MIDDLEWARE
app.use(cors());
app.use(express.json());

// Helper function for error handling
const handleUniqueErrors = (res, error, status = 500, defaultMessage = 'Server error') => {
    console.error(error);
    if (error.code === 11000) {
        // MongoDB duplicate key error for unique fields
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
        
        return res.status(400).json({ message: message });
    }
    res.status(status).json({ message: error.message || defaultMessage });
};

// 3. SCHEMA & MODELS DEFINITION
//// A. UNIFIED PATIENT MODEL ( Authentication and Record Data)
const patientSchema = new mongoose.Schema({
    username: { type: String, required: false, unique: true, sparse: true }, 
    email: { type: String, required: false, unique: true, sparse: true },
    password: { type: String, required: false },
    role: {                                     
        type: String,
        enum: ['user', 'admin'],
        default: 'user'
    },
    
    //PROFILE/RECORD FIELDS
    name: { type: String, required: true },     
    dateOfBirth: { type: Date, required: true },
    gender: String,
    phone: String,
    
    //MEDICAL RECORD FIELDS 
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
// MongoDB will automatically index the unique keys (username, email)
const Patient = mongoose.model('Patient', patientSchema);

// C. APPOINTMENT MODEL
const appointmentSchema = new mongoose.Schema({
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
        enum: ['Upcoming', 'Completed', 'Cancelled'],
        default: 'Upcoming' 
    },
    registrationDate: { type: Date, default: Date.now }
});
const Appointment = mongoose.model('Appointment', appointmentSchema);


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

// 3. SCHEMA & MODELS DEFINITION

// F. COUNTER MODEL (for generating unique sequential IDs)
const counterSchema = new mongoose.Schema({
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 }
});
const Counter = mongoose.model('Counter', counterSchema);

// Helper function to get the next sequential ID
async function getNextSequenceValue(sequenceName) {
    const sequenceDocument = await Counter.findByIdAndUpdate(
        { _id: sequenceName },
        { $inc: { seq: 1 } },
        { new: true, upsert: true } 
    );
    return sequenceDocument.seq;
}

// 4. API ROUTES

// GET /api/doctors
app.get('/api/doctors', async (req, res) => {
    try {
        const doctors = await Doctor.find({});
        res.status(200).json(doctors);
    } catch (error) {
        handleUniqueErrors(res, error, 500, 'Error fetching doctors data.');
    }
});

// POST: /api/doctors (Add New Doctor)
app.post('/api/doctors', async (req, res) => {
    try {
        const newDoctor = new Doctor(req.body);
        await newDoctor.save();
        res.status(201).json(newDoctor);
    } catch (error) {
        handleUniqueErrors(res, error, 400, 'Failed to add doctor. Check required fields or unique IDs.');
    }
});

// PUT: /api/doctors/:id (Update Doctor)
app.put('/api/doctors/:id', async (req, res) => {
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

// DELETE: /api/doctors/:id (Delete Doctor)
app.delete('/api/doctors/:id', async (req, res) => {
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

// GET All: /api/patients (Admin view of all patients/users)
app.get('/api/patients', async (req, res) => {
    try {
        // Exclude the password field for security
        const patients = await Patient.find({}).select('-password');
        res.status(200).json(patients);
    } catch (error) {
        handleUniqueErrors(res, error, 500, 'Error fetching patient/user data.');
    }
});

// POST: /api/patients (SECURE Add New User/Registration & Admin Record Creation)
app.post('/api/patients', async (req, res) => {
    try {
        const { password, username, email, ...patientData } = req.body; 
        
        let finalData = { ...patientData };
        let isRegistration = (username || email || password);

        // 1. Check for Registration Attempt (Must be complete)
        if (isRegistration) {
            
            if (!password || !username || !email) {
                return res.status(400).json({ message: 'User registration requires username, email, and password.' });
            }
            
            // Hash password for security
            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(password, salt);
            
            finalData.password = hashedPassword;
            finalData.username = username;
            finalData.email = email;
            finalData.role = 'user';

        } else {
            // 2. Admin Record Creation (Auto-generate unique placeholder credentials)
            
            // Get the next sequential ID
            const nextId = await getNextSequenceValue("patientRecordId");
            
            // Generate unique, non-login credentials to satisfy the unique constraints
            const generatedUsername = `patient_record_${nextId}`;
            const generatedEmail = `record_${nextId}@noreply.vitalsys`;
            
            finalData.username = generatedUsername;
            finalData.email = generatedEmail;
            
            // Ensure no password is set
            delete finalData.password;
            
            // Ensure role is set for the Patient model
            finalData.role = 'user';
        }
        
        const newPatient = new Patient(finalData); 
        
        await newPatient.save();
        
        // Return data without the password
        const responseData = newPatient.toObject();
        delete responseData.password;
        res.status(201).json({ 
            message: 'Patient record created successfully.', 
            data: responseData 
        });
    } catch (error) {
        handleUniqueErrors(res, error, 400, 'Failed to create record. Check unique constraints or required medical fields.');
    }
});

// POST: /api/login
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body; 

    if (!username || !password) {
        return res.status(400).json({ message: 'Login Error: Username and password are required.' });
    }

    try {
        // Find user in the unified Patient collection
        const patient = await Patient.findOne({ username });

        if (!patient) {
            return res.status(401).json({ message: 'Login Error: Invalid username or password.' });
        }
        
        // Validate the password
        const isMatch = await bcrypt.compare(password, patient.password);

        if (!isMatch) {
            return res.status(401).json({ message: 'Login Error: Invalid username or password.' });
        }

        // Successful login: Return the patient object with the new keys
        const responseData = {
            _id: patient._id,
            name: patient.name,          
            username: patient.username,
            email: patient.email,
            phone: patient.phone,
            gender: patient.gender,
            dateOfBirth: patient.dateOfBirth, 
            role: patient.role,
            message: 'Login successful!'
        };
        
        res.status(200).json(responseData); 
    } catch (error) {
        console.error('Login processing error:', error);
        res.status(500).json({ message: 'Login Error: An unexpected server error occurred.' });
    }
});


// PUT: /api/patients/:id (Update Patient/User)
app.put('/api/patients/:id', async (req, res) => {
    try {
        const updateData = req.body;

        // If a new password is provided, hash it before updating
        if (updateData.password) {
            const salt = await bcrypt.genSalt(10);
            updateData.password = await bcrypt.hash(updateData.password, salt);
        }
        
        const updatedPatient = await Patient.findByIdAndUpdate(
            req.params.id, 
            updateData, 
            { new: true, runValidators: true }
        ).select('-password'); // Exclude password from the returned object
        
        if (!updatedPatient) {
            return res.status(404).json({ message: 'Patient/User not found.' });
        }
        res.status(200).json(updatedPatient);
    } catch (error) {
        handleUniqueErrors(res, error, 400, 'Failed to update Patient/User. Check fields or unique constraints.');
    }
});

// DELETE: /api/patients/:id (Delete Patient/User)
app.delete('/api/patients/:id', async (req, res) => {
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


// PATIENT-SPECIFIC APPOINTMENTS ROUTE 

// GET: /api/user/appointments/:userId (Fetch appointments for a specific user)
app.get('/api/user/appointments/:userId', async (req, res) => {
    const { userId } = req.params;

    try {
        // 1. Find the Patient's full name and DOB based on the provided userId
        const patient = await Patient.findById(userId).select('name dateOfBirth'); // ⬅️ UNIFIED MODEL
        
        if (!patient) {
            return res.status(404).json({ message: 'Patient/User not found.' });
        }
        
        // Normalize the patient's name for comparison
        const targetName = (patient.name || '').toLowerCase().trim();

        if (!targetName) {
            return res.status(404).json({ message: 'Patient has no name defined for appointment lookup.' });
        }

        // 2. Search the Appointment collection using the patient's name
        const userAppointments = await Appointment.find({
            patientName: { $regex: new RegExp(`^${targetName}$`, 'i') }
        }).sort({ preferredAppointmentDate: -1 });
        
        // 3. Return the filtered appointment list
        res.status(200).json(userAppointments);

    } catch (error) {
        console.error('Error fetching patient appointments:', error);
        res.status(500).json({ message: 'Server error while fetching appointments.' });
    }
});


// STAFF CRUD ROUTES (/api/staff) ---
// GET All: /api/staff
app.get('/api/staff', async (req, res) => {
    try {
        const staff = await Staff.find({});
        res.status(200).json(staff);
    } catch (error) {
        handleUniqueErrors(res, error, 500, 'Error fetching staff data.');
    }
});

// POST: /api/staff (Add New Staff Member)
app.post('/api/staff', async (req, res) => {
    try {
        const newStaff = new Staff(req.body);
        await newStaff.save();
        res.status(201).json(newStaff);
    } catch (error) {
        handleUniqueErrors(res, error, 400, 'Failed to add staff member. Check required fields or unique ID.');
    }
});

// PUT: /api/staff/:id (Update Staff Member)
app.put('/api/staff/:id', async (req, res) => {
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

// DELETE: /api/staff/:id (Delete Staff Member)
app.delete('/api/staff/:id', async (req, res) => {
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


// PATIENT RECORD CRUD ROUTES 

// GET All: /api/patients (Fetch all pure patient records)
app.get('/api/patients', async (req, res) => {
    try {
        const patients = await Patient.find({});
        res.status(200).json(patients);
    } catch (error) {
        console.error("Patient GET ALL failed:", error);
        res.status(500).json({ message: 'Error fetching patient data.' });
    }
});

// GET Single: /api/patients/:id (Fetch single patient record for editing)
app.get('/api/patients/:id', async (req, res) => {
    try {
        const patient = await Patient.findById(req.params.id);
        if (!patient) {
            return res.status(404).json({ message: 'Patient record not found.' });
        }
        res.status(200).json(patient);
    } catch (error) {
        console.error("Patient GET single failed:", error);
        res.status(500).json({ message: 'Error fetching patient details.' });
    }
});

// POST: /api/patients (Only for Admin Add Patient Record)
app.post('/api/patients', async (req, res) => {
    try {
        const incomingData = req.body;
        
        // Ensure status is explicitly 'Record' if not provided, or reject appointment attempts
        if (incomingData.preferredAppointmentDate) {
             return res.status(400).json({ success: false, message: 'Appointment data must be posted to /api/appointments/book or /api/appointments/add.' });
        }

        const newRecord = new Patient({
            ...incomingData,
            status: 'Record' // Enforce Status: Record
        }); 

        await newRecord.save();
        
        res.status(201).json({ success: true, message: "Patient record created successfully!", data: newRecord });

    } catch (error) {
        console.error("Patient POST failed:", error);
        let message = 'Failed to create record. Check required fields.';
        if (error.name === 'ValidationError') {
            const requiredFields = Object.keys(error.errors).map(key => key).join(', ');
            message = `Validation failed. Missing or invalid fields: ${requiredFields}.`;
        }
        res.status(400).json({ 
            success: false, 
            message: message, 
            error: error.message 
        });
    }
});

// PUT: /api/patients/:id (Update patient record from Admin panel)
app.put('/api/patients/:id', async (req, res) => {
    const { id } = req.params;
    const incoming = req.body;

    // Remove any accidental appointment fields before updating the Patient record
    delete incoming.preferredAppointmentDate;
    delete incoming.preferredAppointmentTime;
    delete incoming.attendingPhysician;
    delete incoming.reasonForVisit;
    
    // Ensure the status remains 'Record'
    incoming.status = 'Record';
    
    try {
        const updatedPatient = await Patient.findByIdAndUpdate(
            id, 
            incoming, 
            { new: true, runValidators: true }
        );

        if (!updatedPatient) {
            return res.status(404).json({ message: 'Patient record not found for update' });
        }

        res.status(200).json({ success: true, message: 'Patient updated successfully', data: updatedPatient });

    } catch (error) {
        console.error("Patient PUT failed:", error);
        let message = 'Failed to update patient record.';
        if (error.name === 'ValidationError') {
            const requiredFields = Object.keys(error.errors).map(key => key).join(', ');
            message = `Validation failed. Missing or invalid fields: ${requiredFields}.`;
        }
        res.status(400).json({ 
            success: false, 
            message: message, 
            error: error.message 
        });
    }
});

// DELETE: /api/patients/:id (Delete patient record)
app.delete('/api/patients/:id', async (req, res) => {
    const { id } = req.params; 
    try {
        const deletedPatient = await Patient.findByIdAndDelete(id);
        if (!deletedPatient) {
            return res.status(404).json({ message: 'Patient record not found for deletion' });
        }
        res.status(204).send(); 
    } catch (error) {
        console.error("Patient DELETE failed:", error);
        res.status(500).json({ message: 'Failed to delete patient record', error: error.message });
    }
});


//APPOINTMENT MANAGEMENT CRUD ROUTES 
// Helper functions (Mapping FE status to DB status)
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

// GET All: /api/appointments/all (Loads the table data from the new Appointment model)
app.get('/api/appointments/all', async (req, res) => {
    try {
        const appointments = await Appointment.find({})
            .sort({ preferredAppointmentDate: 1, preferredAppointmentTime: 1 }); 
        
        // Map the new Appointment schema to the existing front-end structure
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

// POST New: /api/appointments/add (Saving a new admin-created appointment)
app.post('/api/appointments/add', async (req, res) => {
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

        // Map the result back to the FE structure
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

// New Route: POST for Public Booking Form (Final attempt with explicit data transfer)
app.post('/api/appointments/book', async (req, res) => {
    try {
        const incoming = req.body;
        const appointmentData = {
            patientName: incoming.patientName,
            patientDOB: incoming.patientDOB,
            patientGender: incoming.patientGender,
            patientPhone: incoming.patientPhone,
            preferredAppointmentDate: incoming.preferredAppointmentDate,
            preferredAppointmentTime: incoming.preferredAppointmentTime,
            attendingPhysician: incoming.attendingPhysician,
            reasonForVisit: incoming.reasonForVisit,
            additionalNotes: incoming.additionalNotes || '',
            // The client already sends status, but ensure a fallback
            status: incoming.status || 'Upcoming' 
        };

        const newAppointment = new Appointment(appointmentData); 
        await newAppointment.save(); 
        
        res.status(201).json({ success: true, message: "Appointment created successfully! We will contact you shortly." }); 

    } catch (error) {
        // Detailed error logging to finally see the missing field if Mongoose is still unhappy
        console.error("Public Booking POST failed:", error); 
        let errorMessage = 'Failed to create appointment record. Check required fields or unique constraints.'; 

        if (error.name === 'ValidationError') {
            const validationErrors = Object.keys(error.errors).map(field => field);
            errorMessage = `Mongoose Validation Failed. Missing/Invalid Fields: ${validationErrors.join(', ')}`;
            // If you check the server console, this will tell you the exact missing field!
            console.error("Mongoose Validation Details (Check server console):", error.errors);
        }

        res.status(400).json({ 
            success: false, 
            message: errorMessage 
        });
    }
});


// PATCH Update Full: /api/appointments/:id (Saving full row edits)
app.patch('/api/appointments/:id', async (req, res) => {
    const { id } = req.params;
    const incoming = req.body;
    
    // Map FE structure back to the new Appointment Schema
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

        const responseData = {
            _id: updatedAppointment._id,
            fullName: updatedAppointment.patientName,
            dateOfBirth: updatedAppointment.patientDOB.toISOString().split('T')[0],
            gender: updatedAppointment.patientGender,
            phone: updatedAppointment.patientPhone,
            preferredDate: updatedAppointment.preferredAppointmentDate ? updatedAppointment.preferredAppointmentDate.toISOString().split('T')[0] : null,
            preferredTime: updatedAppointment.preferredAppointmentTime,
            physician: updatedAppointment.attendingPhysician,
            reason: updatedAppointment.reasonForVisit,
            additionalRequest: updatedAppointment.additionalNotes || '',
            status: mapStatusToFe(updatedAppointment.status),
            registrationDate: updatedAppointment.registrationDate ? updatedAppointment.registrationDate.toISOString() : null
        };

        res.status(200).json(responseData);
    } catch (error) {
        console.error("Appointment PATCH failed:", error);
        res.status(400).json({ message: 'Failed to update appointment record', error: error.message });
    }
});

// PATCH Status Update: /api/appointments/:id/status (Quick status change)
app.patch('/api/appointments/:id/status', async (req, res) => {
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

// DELETE: /api/appointments/:id (Deleting an appointment)
app.delete('/api/appointments/:id', async (req, res) => {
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


//DASHBOARD DATA ROUTES
// Helper to calculate start of current year for 'New' counts
function getStartOfCurrentYear() {
    const now = new Date();
    now.setMonth(0, 1); // Set to January 1st
    now.setHours(0, 0, 0, 0);
    return now;
}

// A. Fetch all Dashboard Statistics (Counts for Cards and Chart)
app.get('/api/dashboard/stats', async (req, res) => {
    try {
        const startOfCurrentYear = getStartOfCurrentYear();

        // 1. Patient Stats (Count ONLY the Patient Records)
        const totalPatients = await Patient.countDocuments({}); 
        const newPatients = await Patient.countDocuments({ registrationDate: { $gte: startOfCurrentYear } });

        // 2. Doctor Stats
        const totalDoctors = await Doctor.countDocuments();
        const newDoctors = await Doctor.countDocuments({ createdAt: { $gte: startOfCurrentYear } }); 

        // 3. Appointment Status Counts (Count ONLY the Appointment records)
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

// B. Fetch Recent Appointments (for the dashboard table)
app.get('/api/appointments/recent', async (req, res) => {
    try {
        const recentAppointments = await Appointment.find({})
            .sort({ registrationDate: -1 })
            .limit(10)
            .select('patientName preferredAppointmentDate preferredAppointmentTime attendingPhysician reasonForVisit status _id'); 
        
        // Map Appointment fields to the expected Patient fields
        const mappedAppointments = recentAppointments.map(appt => ({
            _id: appt._id,
            name: appt.patientName, 
            preferredAppointmentDate: appt.preferredAppointmentDate,
            preferredAppointmentTime: appt.preferredAppointmentTime,
            attendingPhysician: appt.attendingPhysician,
            reasonForVisit: appt.reasonForVisit,
            status: appt.status,
        }));


        res.json(mappedAppointments);

    } catch (error) {
        handleUniqueErrors(res, error, 500, 'Failed to fetch recent appointments.');
    }
});

// C. Fetch Calendar Events (for the dashboard calendar)
app.get('/api/appointments/events', async (req, res) => {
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