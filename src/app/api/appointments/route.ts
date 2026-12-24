import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { verifyToken, logAudit } from '@/lib/auth';
import { appointmentSchema } from '@/lib/validations';

// Helper to get authenticated user
function getUser(request: NextRequest) {
    const token = request.cookies.get('auth-token')?.value;
    if (!token) return null;
    const session = verifyToken(token);
    return session?.user || null;
}

// GET - List appointments
export async function GET(request: NextRequest) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const date = searchParams.get('date');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const status = searchParams.get('status');
    const search = searchParams.get('search');
    const sortBy = searchParams.get('sortBy') || 'appointment_date';
    const isExport = searchParams.get('export') === 'true';

    try {
        let query = `
      SELECT a.*, 
        p.first_name as patient_first_name,
        p.middle_name as patient_middle_name,
        p.last_name as patient_last_name,
        (p.first_name || ' ' || COALESCE(p.middle_name || ' ', '') || p.last_name) as patient_name,
        p.phone as patient_phone,
        p.date_of_birth as patient_dob,
        p.age as patient_age,
        p.gender as patient_gender,
        p.blood_group as patient_blood_group,
        p.address_line1 as patient_address_line1,
        p.city as patient_city,
        p.state as patient_state,
        p.pincode as patient_pincode,
        p.emergency_contact_name as patient_emergency_contact,
        p.emergency_contact_phone as patient_emergency_phone,
        datetime(p.created_at, 'localtime') as patient_registered_at
      FROM appointments a
      LEFT JOIN patients p ON a.patient_id = p.id
      WHERE 1=1
    `;
        const params: string[] = [];

        if (search) {
            query += ` AND ((p.first_name || ' ' || p.last_name) LIKE ? OR p.phone LIKE ?)`;
            const searchTerm = `%${search}%`;
            params.push(searchTerm, searchTerm);
        }

        if (date) {
            query += ` AND a.appointment_date = ?`;
            params.push(date);
        }

        if (startDate) {
            query += ` AND a.appointment_date >= ?`;
            params.push(startDate);
        }

        if (endDate) {
            query += ` AND a.appointment_date <= ?`;
            params.push(endDate);
        }

        if (status) {
            query += ` AND a.status = ?`;
            params.push(status);
        }

        // Handle sorting
        // For export: ascending by ID for chronological history
        // For UI: default to date descending for latest first
        const sortColumnMap: Record<string, string> = {
            'appointment_date': 'a.appointment_date DESC, a.appointment_time DESC',
            'created_at': 'a.created_at DESC',
            'patient_name': 'patient_name ASC',
        };
        
        let orderClause: string;
        if (isExport) {
            orderClause = 'a.id ASC'; // Ascending for export (chronological)
        } else {
            orderClause = sortColumnMap[sortBy] || 'a.appointment_date DESC, a.appointment_time DESC';
        }
        query += ` ORDER BY ${orderClause}`;

        const appointments = db.prepare(query).all(...params);

        // Handle Export
        if (isExport) {
            // Helper function to escape CSV values
            const escapeCSV = (value: string | number | null | undefined): string => {
                if (value === null || value === undefined || value === '') return '';
                const str = String(value);
                if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
                    return `"${str.replace(/"/g, '""')}"`;
                }
                return str;
            };

            // Helper to format date as ISO-8601
            const formatDateISO = (dateStr: string | null): string => {
                if (!dateStr) return '';
                try {
                    const d = new Date(dateStr);
                    return d.toISOString().split('T')[0];
                } catch {
                    return '';
                }
            };

            // Helper to format time
            const formatTime = (timeStr: string | null): string => {
                if (!timeStr) return '';
                try {
                    // Handle HH:MM:SS or HH:MM format
                    const [hours, minutes] = timeStr.split(':');
                    const h = parseInt(hours);
                    const ampm = h >= 12 ? 'PM' : 'AM';
                    const hour12 = h % 12 || 12;
                    return `${hour12}:${minutes} ${ampm}`;
                } catch {
                    return timeStr;
                }
            };

            // Helper for gender code
            const getGenderCode = (gender: string | null): string => {
                if (!gender) return 'U';
                const g = gender.toLowerCase();
                if (g === 'male') return 'M';
                if (g === 'female') return 'F';
                if (g === 'other') return 'O';
                return 'U';
            };

            // Helper to format datetime - preserves local time without timezone conversion
            const formatDateTime = (dateTimeStr: string | null): string => {
                if (!dateTimeStr) return '';
                try {
                    // SQLite stores in local time, format as DD-MM-YYYY HH:MM for better readability
                    const dt = dateTimeStr.replace('T', ' ').slice(0, 19);
                    const [datePart, timePart] = dt.split(' ');
                    const [year, month, day] = datePart.split('-');
                    const [hours, minutes, seconds] = timePart.split(':');
                    return `${day}-${month}-${year} ${hours}:${minutes}:${seconds}`;
                } catch {
                    return dateTimeStr || '';
                }
            };

            // CSV Header - matches patients export format with common Patient_ID for cross-referencing
            const csvHeader = [
                'Appointment_ID',
                'Patient_ID',
                'First_Name',
                'Middle_Name',
                'Last_Name',
                'Full_Name',
                'Date_of_Birth',
                'Age',
                'Gender_Code',
                'Blood_Group',
                'Phone',
                'Emergency_Contact_Name',
                'Emergency_Contact_Phone',
                'Address_Line1',
                'City',
                'State',
                'Pincode',
                'Appointment_Date',
                'Appointment_Time',
                'Consultation_Type',
                'Status',
                'Status_Marked_On',
                'Notes',
                'Patient_First_Registration',
                'Appointment_Booked_On',
                'Appointment_Last_Modified'
            ];

            const csvRows = (appointments as any[]).map(a => [
                a.id,
                a.patient_id,
                escapeCSV(a.patient_first_name),
                escapeCSV(a.patient_middle_name),
                escapeCSV(a.patient_last_name),
                escapeCSV(a.patient_name),
                formatDateISO(a.patient_dob),
                a.patient_age || '',
                getGenderCode(a.patient_gender),
                escapeCSV(a.patient_blood_group),
                a.patient_phone || '',
                escapeCSV(a.patient_emergency_contact),
                a.patient_emergency_phone || '',
                escapeCSV(a.patient_address_line1),
                escapeCSV(a.patient_city),
                escapeCSV(a.patient_state),
                a.patient_pincode || '',
                formatDateISO(a.appointment_date),
                formatTime(a.appointment_time),
                escapeCSV(a.consultation_type),
                a.status,
                formatDateTime(a.status_changed_at),
                escapeCSV(a.notes),
                formatDateTime(a.patient_registered_at),
                formatDateTime(a.created_at),
                formatDateTime(a.updated_at)
            ]);

            const csvContent = [
                csvHeader.join(','),
                ...csvRows.map(row => row.join(','))
            ].join('\n');

            // Add BOM for Excel UTF-8 compatibility
            const BOM = '\uFEFF';
            const filename = `appointments_${startDate || date || 'all'}_${endDate || ''}.csv`.replace(/_+/g, '_').replace(/_\./, '.');

            return new NextResponse(BOM + csvContent, {
                headers: {
                    'Content-Type': 'text/csv; charset=utf-8',
                    'Content-Disposition': `attachment; filename="${filename}"`,
                },
            });
        }

        return NextResponse.json({ appointments });
    } catch (error) {
        console.error('Error fetching appointments:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

// POST - Create appointment
export async function POST(request: NextRequest) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await request.json();
        const result = appointmentSchema.safeParse(body);

        if (!result.success) {
            return NextResponse.json(
                { error: 'Invalid input', details: result.error.flatten() },
                { status: 400 }
            );
        }

        const data = result.data;

        // Get local timestamp (IST) instead of UTC
        const localNow = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).replace(' ', ' ');

        const stmt = db.prepare(`
      INSERT INTO appointments (patient_id, appointment_date, appointment_time, consultation_type, status, notes, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

        const info = stmt.run(
            data.patient_id,
            data.appointment_date,
            data.appointment_time || null,
            data.consultation_type || null,
            data.status,
            data.notes || null,
            user.id,
            localNow,
            localNow
        );

        logAudit(user.id, 'CREATE', 'appointment', info.lastInsertRowid as number, `Created appointment for patient ${data.patient_id}`);

        const appointment = db.prepare(`
      SELECT a.*, 
        (p.first_name || ' ' || COALESCE(p.middle_name || ' ', '') || p.last_name) as patient_name,
        p.phone as patient_phone
      FROM appointments a
      LEFT JOIN patients p ON a.patient_id = p.id
      WHERE a.id = ?
    `).get(info.lastInsertRowid);

        return NextResponse.json({ appointment }, { status: 201 });
    } catch (error) {
        console.error('Error creating appointment:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
