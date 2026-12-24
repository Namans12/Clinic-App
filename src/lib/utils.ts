import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

// Format currency in Indian Rupees
export function formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    }).format(amount);
}

// YYYY-MM-DD in local time (toISOString() would give the UTC day, which is yesterday before 5:30 am IST)
export function toLocalDateString(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
}

// SQLite's CURRENT_TIMESTAMP saves UTC as "YYYY-MM-DD HH:MM:SS" with no time zone, which new Date()
// would read as local time. Appointment created/updated times are saved in IST, so don't pass those here.
export function parseDbDate(value: string): Date {
    const isDbTimestamp = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value);
    return new Date(isDbTimestamp ? value.replace(' ', 'T') + 'Z' : value);
}

// Format date for display
export function formatDate(date: Date | string): string {
    const d = typeof date === 'string' ? parseDbDate(date) : date;
    return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

// Format date and time for display
export function formatDateTime(date: Date | string): string {
    const d = typeof date === 'string' ? parseDbDate(date) : date;
    return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });
}

// Format time only
export function formatTime(date: Date | string): string {
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });
}

// Consultation types with default prices
export const CONSULTATION_TYPES = {
    consultancy: { label: 'Consultancy', defaultPrice: 500 },
    ecg: { label: 'E.C.G', defaultPrice: 700 },
    echo: { label: 'E.C.H.O', defaultPrice: 700 },
} as const;

// Blood groups
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

// Payment modes
export const PAYMENT_MODES = ['Cash', 'Card', 'UPI'] as const;

// Clinic information
export const CLINIC_INFO = {
    name: 'Dr. Devendra Heart Care Centre',
    address: '24 B, Shiva Colony, Natraj Nagar, J P Colony, Tonk Phatak, Jaipur, Rajasthan 302015',
    phones: ['9799367272', '9460200045'],
};

// Helper to format patient address
export function formatPatientAddress(
    address_line1: string | null = null,
    address_line2: string | null = null,
    city: string | null = null,
    state: string | null = null,
    pincode: string | null = null
): string {
    const parts = [];
    if (address_line1) parts.push(address_line1);
    if (address_line2) parts.push(address_line2);
    if (city) parts.push(city);
    if (state && pincode) {
        parts.push(`${state} - ${pincode}`);
    } else if (state) {
        parts.push(state);
    } else if (pincode) {
        parts.push(pincode);
    }
    return parts.join(', ');
}
