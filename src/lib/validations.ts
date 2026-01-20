import { z } from 'zod';

// Login validation
export const loginSchema = z.object({
    username: z.string().min(1, 'Username is required'),
    password: z.string().min(1, 'Password is required'),
});

// Patient validation
export const patientSchema = z.object({
    first_name: z.string().min(1, 'First name is required'),
    middle_name: z.string().optional(),
    last_name: z.string().min(1, 'Last name is required'),
    date_of_birth: z.string().optional().refine((val) => {
        if (!val) return true;
        const date = new Date(val);
        return !isNaN(date.getTime()) && date <= new Date();
    }, 'Invalid date of birth'),
    age: z.coerce.number().int().min(1, 'Age must be at least 1').max(150, 'Age must be realistic').optional(),
    gender: z.enum(['Male', 'Female', 'Other', 'Unknown']).optional(),
    phone: z.string()
        .regex(/^[6-9]\d{9}$/, 'Phone number must start with 6-9 and be exactly 10 digits')
        .refine((val) => {
            if (!val) return true;
            // Block dummy/test numbers
            const dummyPatterns = ['0000000000', '1111111111', '1234567890', '9999999999', '9000000000', '8888888888', '7777777777'];
            return !dummyPatterns.includes(val);
        }, 'Please enter a valid phone number (not a test/dummy number)')
        .optional()
        .or(z.literal('')),
    address_line1: z.string().optional(),
    address_line2: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    pincode: z.string()
        .regex(/^\d{6}$/, 'Pincode must be exactly 6 digits')
        .optional()
        .or(z.literal('')),
    blood_group: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', '']).optional().or(z.literal('')),
    allergies: z.string().optional(),
    chronic_conditions: z.string().optional(),
    emergency_contact_name: z.string().optional(),
    emergency_contact_relation: z.string().optional(),
    emergency_contact_phone: z.string()
        .regex(/^\d{10}$/, 'Phone number must be exactly 10 digits')
        .optional()
        .or(z.literal('')),
    notes: z.string().optional(),
});

// Receipt validation
export const receiptSchema = z.object({
    patient_id: z.coerce.number().min(1, 'Patient is required'),
    consultation_types: z.array(z.enum(['consultancy', 'ecg', 'echo'])).min(1, 'At least one consultation type is required'),
    consultancy_amount: z.coerce.number().min(0).default(0),
    ecg_amount: z.coerce.number().min(0).default(0),
    echo_amount: z.coerce.number().min(0).default(0),
    payment_mode: z.enum(['Cash', 'Card', 'UPI']),
    payment_status: z.enum(['Paid', 'Pending', 'Partial']).default('Paid'),
    amount_paid: z.coerce.number().min(0).optional(),
    notes: z.string().optional(),
    diagnosis: z.string().optional(),
    prescription: z.string().optional(),
    doctor_notes: z.string().optional(),
    follow_up_date: z.string().optional(),
    follow_up_notes: z.string().optional(),
});

// Appointment validation
export const appointmentSchema = z.object({
    patient_id: z.coerce.number().min(1, 'Patient is required'),
    appointment_date: z.string().min(1, 'Date is required'),
    appointment_time: z.string().optional(),
    consultation_type: z.string().optional(),
    status: z.enum(['Scheduled', 'Completed', 'Cancelled', 'No-show']).default('Scheduled'),
    notes: z.string().optional(),
});

// Change password validation
export const changePasswordSchema = z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
}).refine(data => data.newPassword === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
});

export type LoginInput = z.infer<typeof loginSchema>;
export type PatientInput = z.infer<typeof patientSchema>;
export type ReceiptInput = z.infer<typeof receiptSchema>;
export type AppointmentInput = z.infer<typeof appointmentSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
