import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { parseDbDate, toLocalDateString } from '@/lib/utils';
import { verifyToken, logAudit } from '@/lib/auth';
import { patientSchema } from '@/lib/validations';

// Helper to get authenticated user
function getUser(request: NextRequest) {
    const token = request.cookies.get('auth-token')?.value;
    if (!token) return null;
    const session = verifyToken(token);
    return session?.user || null;
}

// Helper to get full name from patient record
export function getFullName(patient: { first_name: string; middle_name?: string | null; last_name: string }): string {
    const parts = [patient.first_name];
    if (patient.middle_name) parts.push(patient.middle_name);
    parts.push(patient.last_name);
    return parts.join(' ');
}

// Helper to get full address from patient record
export function getFullAddress(patient: {
    address_line1?: string | null;
    address_line2?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
}): string {
    const parts = [];
    if (patient.address_line1) parts.push(patient.address_line1);
    if (patient.address_line2) parts.push(patient.address_line2);
    if (patient.city) parts.push(patient.city);
    if (patient.state && patient.pincode) {
        parts.push(`${patient.state} - ${patient.pincode}`);
    } else if (patient.state) {
        parts.push(patient.state);
    } else if (patient.pincode) {
        parts.push(patient.pincode);
    }
    return parts.join(', ');
}

// GET - List all patients or search
export async function GET(request: NextRequest) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const gender = searchParams.get('gender') || '';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    const minAge = searchParams.get('minAge') || '';
    const maxAge = searchParams.get('maxAge') || '';
    const sortBy = searchParams.get('sortBy') || 'updated_at';
    const sortOrder = searchParams.get('sortOrder') || 'DESC';
    const isExport = searchParams.get('export') === 'true';

    // Default limit/offset only if not exporting
    const limit = isExport ? -1 : parseInt(searchParams.get('limit') || '50');
    const offset = isExport ? 0 : parseInt(searchParams.get('offset') || '0');

    try {
        // Build dynamic WHERE clauses with proper table aliases from the start
        const conditions: string[] = ['p.is_deleted = 0'];
        const params: (string | number)[] = [];

        if (search) {
            const searchTerm = `%${search}%`;
            conditions.push(`(p.first_name LIKE ? OR p.last_name LIKE ? OR p.phone LIKE ? OR p.city LIKE ? OR (p.first_name || ' ' || p.last_name) LIKE ?)`);
            params.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
        }

        if (gender) {
            conditions.push(`p.gender = ?`);
            params.push(gender);
        }

        if (startDate) {
            conditions.push(`date(p.created_at, 'localtime') >= date(?)`);
            params.push(startDate);
        }

        if (endDate) {
            conditions.push(`date(p.created_at, 'localtime') <= date(?)`);
            params.push(endDate);
        }

        if (minAge) {
            // Support both age field and DOB-based age calculation
            conditions.push(`(p.age >= ? OR (p.date_of_birth IS NOT NULL AND (julianday('now') - julianday(p.date_of_birth)) / 365.25 >= ?))`);
            params.push(parseInt(minAge), parseInt(minAge));
        }

        if (maxAge) {
            conditions.push(`(p.age <= ? OR (p.date_of_birth IS NOT NULL AND (julianday('now') - julianday(p.date_of_birth)) / 365.25 <= ?))`);
            params.push(parseInt(maxAge), parseInt(maxAge));
        }

        const whereClause = conditions.join(' AND ');

        // Validate sort column to prevent SQL injection - map to actual column names
        const sortColumnMap: Record<string, string> = {
            'id': 'p.id',
            'first_name': 'p.first_name',
            'created_at': 'p.created_at',
            'updated_at': 'p.updated_at',
            'age': 'COALESCE(p.age, CAST((julianday(\'now\') - julianday(p.date_of_birth)) / 365.25 AS INTEGER))'
        };
        const sortColumnSQL = sortColumnMap[sortBy] || 'p.updated_at';
        const order = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

        const query = `
            SELECT p.*,
              (p.first_name || ' ' || COALESCE(p.middle_name || ' ', '') || p.last_name) as name,
              (COALESCE(p.address_line1, '') || ', ' || COALESCE(p.city, '') || ', ' || COALESCE(p.state, '')) as address,
              COALESCE(v.visit_count, 0) as visit_count,
              v.last_visit_date,
              CASE 
                WHEN p.date_of_birth IS NOT NULL THEN CAST((julianday('now') - julianday(p.date_of_birth)) / 365.25 AS INTEGER)
                ELSE p.age 
              END as calculated_age
            FROM patients p
            LEFT JOIN (
                SELECT patient_id, COUNT(*) as visit_count, MAX(created_at) as last_visit_date
                FROM receipts
                WHERE status != 'Cancelled'
                GROUP BY patient_id
            ) v ON p.id = v.patient_id
            WHERE ${whereClause}
            ORDER BY ${sortColumnSQL} ${order}
            ${limit !== -1 ? 'LIMIT ? OFFSET ?' : ''}
        `;

        const queryParams = limit !== -1 ? [...params, limit, offset] : [...params];
        const patients = db.prepare(query).all(...queryParams);

        // Handle Export
        if (isExport) {
            // Get financial summary for each patient
            const patientIds = (patients as any[]).map(p => p.id);
            const financialData: Record<number, {
                total_visits: number;
                total_revenue: number;
                last_visit_date: string | null;
                payment_modes: string;
                consultation_types: string;
                receipt_numbers: string;
            }> = {};

            if (patientIds.length > 0) {
                const financialQuery = db.prepare(`
                    SELECT 
                        patient_id,
                        COUNT(*) as total_visits,
                        SUM(total_amount) as total_revenue,
                        MAX(created_at) as last_visit_date,
                        GROUP_CONCAT(DISTINCT payment_mode) as payment_modes,
                        GROUP_CONCAT(DISTINCT consultation_types) as consultation_types,
                        GROUP_CONCAT(receipt_no) as receipt_numbers
                    FROM receipts 
                    WHERE patient_id IN (${patientIds.map(() => '?').join(',')})
                      AND status != 'Cancelled'
                    GROUP BY patient_id
                `);
                const results = financialQuery.all(...patientIds) as any[];
                results.forEach(r => {
                    financialData[r.patient_id] = {
                        total_visits: r.total_visits || 0,
                        total_revenue: r.total_revenue || 0,
                        last_visit_date: r.last_visit_date,
                        payment_modes: r.payment_modes || '',
                        consultation_types: r.consultation_types || '',
                        receipt_numbers: r.receipt_numbers || ''
                    };
                });
            }

            // Helper function to escape CSV values
            const escapeCSV = (value: string | number | null | undefined): string => {
                if (value === null || value === undefined || value === '') return '';
                const str = String(value);
                // Escape quotes and wrap in quotes if contains comma, quote, or newline
                if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
                    return `"${str.replace(/"/g, '""')}"`;
                }
                return str;
            };

            // Helper to format date as ISO-8601 (YYYY-MM-DD)
            const formatDateISO = (dateStr: string | null): string => {
                if (!dateStr) return '';
                try {
                    const d = parseDbDate(dateStr);
                    return isNaN(d.getTime()) ? '' : toLocalDateString(d); // YYYY-MM-DD
                } catch {
                    return '';
                }
            };

            // Helper to normalize phone number (ensure 10 digits)
            const normalizePhone = (phone: string | null): string => {
                if (!phone) return '';
                // Remove any non-digit characters and +91 prefix
                const cleaned = phone.replace(/\D/g, '').replace(/^91/, '');
                return cleaned.slice(-10); // Last 10 digits
            };

            // Helper to convert gender to code
            const genderCode = (gender: string | null): string => {
                if (!gender) return '';
                switch (gender.toLowerCase()) {
                    case 'male': return 'M';
                    case 'female': return 'F';
                    case 'other': return 'O';
                    default: return gender.charAt(0).toUpperCase();
                }
            };

            // Helper to calculate completeness score
            // Formula Documentation:
            // Mandatory fields (70% weight): first_name, last_name, age, gender, phone, city, state
            // Optional fields (30% weight): address_line1, pincode, blood_group, emergency_contact_phone
            // Score = (mandatory_filled/7 * 70) + (optional_filled/4 * 30)
            const calculateCompleteness = (p: any): number => {
                const mandatoryFields = [
                    p.first_name, p.last_name, p.age, p.gender, 
                    p.phone, p.city, p.state
                ];
                const optionalFields = [
                    p.address_line1, p.pincode, p.blood_group,
                    p.emergency_contact_phone
                ];
                
                const mandatoryFilled = mandatoryFields.filter(f => f !== null && f !== '' && f !== undefined).length;
                const optionalFilled = optionalFields.filter(f => f !== null && f !== '' && f !== undefined).length;
                
                // Weighted: mandatory fields worth 70%, optional 30%
                const mandatoryScore = (mandatoryFilled / mandatoryFields.length) * 70;
                const optionalScore = (optionalFilled / optionalFields.length) * 30;
                
                return Math.round(mandatoryScore + optionalScore);
            };

            // Calculate data quality flag based on completeness and validation
            const calculateDataQualityFlag = (p: any, completeness: number): string => {
                // RED: Critical issues
                if (!p.first_name || !p.last_name) return 'RED';
                if (completeness < 50) return 'RED';
                
                // AMBER: Missing important fields
                if (!p.phone || !p.gender || !p.age) return 'AMBER';
                if (completeness < 70) return 'AMBER';
                
                // GREEN: Good data quality
                return 'GREEN';
            };

            // Format consultation types for display
            const formatConsultationTypes = (types: string): string => {
                if (!types) return '';
                const typeMap: Record<string, string> = {
                    'consultancy': 'Consultancy',
                    'ecg': 'ECG',
                    'echo': 'ECHO'
                };
                return types.split(',')
                    .map(t => typeMap[t.trim().toLowerCase()] || t)
                    .filter((v, i, a) => a.indexOf(v) === i) // unique
                    .join(', ');
            };

            // CSV Header - Comprehensive & Analytics-Ready
            // Note: Full_Name is NOT included as it's derivable from First/Middle/Last names
            const csvHeader = [
                // Patient Identity
                'Patient_ID',
                'First_Name',
                'Middle_Name', 
                'Last_Name',
                // Demographics
                'Date_of_Birth',
                'Age',
                'Gender_Code',
                'Blood_Group',
                // Contact Information
                'Phone',
                'Emergency_Contact_Name',
                'Emergency_Contact_Relation',
                'Emergency_Contact_Phone',
                // Address (Normalized)
                'Address_Line1',
                'Address_Line2',
                'City',
                'State',
                'Pincode',
                // Medical Information
                'Allergies',
                'Chronic_Conditions',
                'Notes',
                // Financial Summary (from receipts)
                'Total_Visits',
                'Total_Revenue_INR',
                'Receipt_Numbers',
                'Consultation_Types_Used',
                'Payment_Modes_Used',
                'Last_Visit_Date',
                // Dates (ISO-8601)
                'Registration_Date',
                'Last_Updated',
                // Data Governance
                'Is_Active',
                'Record_Source',
                'Data_Quality_Flag',
                'Completeness_Percent',
                'Completeness_Formula'
            ];

            const csvRows = (patients as any[]).map(p => {
                const financial = financialData[p.id] || {
                    total_visits: 0,
                    total_revenue: 0,
                    last_visit_date: null,
                    payment_modes: '',
                    consultation_types: '',
                    receipt_numbers: ''
                };
                
                const completeness = calculateCompleteness(p);
                const dataQualityFlag = calculateDataQualityFlag(p, completeness);

                return [
                    // Patient Identity (Full_Name removed - derivable)
                    p.id,
                    escapeCSV(p.first_name),
                    escapeCSV(p.middle_name),
                    escapeCSV(p.last_name),
                    // Demographics
                    formatDateISO(p.date_of_birth),
                    p.age || '',
                    genderCode(p.gender),
                    escapeCSV(p.blood_group),
                    // Contact Information
                    normalizePhone(p.phone),
                    escapeCSV(p.emergency_contact_name),
                    escapeCSV(p.emergency_contact_relation),
                    normalizePhone(p.emergency_contact_phone),
                    // Address (Normalized)
                    escapeCSV(p.address_line1),
                    escapeCSV(p.address_line2),
                    escapeCSV(p.city),
                    escapeCSV(p.state),
                    escapeCSV(p.pincode),
                    // Medical Information
                    escapeCSV(p.allergies),
                    escapeCSV(p.chronic_conditions),
                    escapeCSV(p.notes),
                    // Financial Summary
                    financial.total_visits,
                    financial.total_revenue,
                    escapeCSV(financial.receipt_numbers),
                    escapeCSV(formatConsultationTypes(financial.consultation_types)),
                    escapeCSV(financial.payment_modes),
                    formatDateISO(financial.last_visit_date),
                    // Dates (ISO-8601)
                    formatDateISO(p.created_at),
                    formatDateISO(p.updated_at),
                    // Data Governance
                    p.is_active !== 0 ? 'Y' : 'N',
                    p.record_source || 'OPD',
                    dataQualityFlag,
                    completeness,
                    '"(mandatory_filled/7*70)+(optional_filled/4*30)"'
                ];
            });

            const csvContent = [
                csvHeader.join(','),
                ...csvRows.map(row => row.join(','))
            ].join('\n');

            // Add BOM for Excel UTF-8 compatibility
            const BOM = '\uFEFF';

            return new NextResponse(BOM + csvContent, {
                headers: {
                    'Content-Type': 'text/csv; charset=utf-8',
                    'Content-Disposition': `attachment; filename="patients_export_${toLocalDateString(new Date())}.csv"`
                }
            });
        }

        const total = db.prepare(`
            SELECT COUNT(*) as count FROM patients p
            WHERE ${whereClause}
        `).get(...params) as { count: number };

        return NextResponse.json({
            patients,
            total: total.count,
            limit,
            offset,
        });
    } catch (error) {
        console.error('Error fetching patients:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

// POST - Create new patient
export async function POST(request: NextRequest) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await request.json();
        const result = patientSchema.safeParse(body);

        if (!result.success) {
            return NextResponse.json(
                { error: 'Invalid input', details: result.error.flatten() },
                { status: 400 }
            );
        }

        const data = result.data;

        const stmt = db.prepare(`
      INSERT INTO patients (
        first_name, middle_name, last_name,
        date_of_birth, age, gender, phone, 
        address_line1, address_line2, city, state, pincode,
        blood_group, allergies, chronic_conditions, 
        emergency_contact_name, emergency_contact_relation, emergency_contact_phone, 
        notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

        const info = stmt.run(
            data.first_name,
            data.middle_name || null,
            data.last_name,
            data.date_of_birth || null,
            data.age || null,
            data.gender || null,
            data.phone || null,
            data.address_line1 || null,
            data.address_line2 || null,
            data.city || null,
            data.state || 'Rajasthan',
            data.pincode || null,
            data.blood_group || null,
            data.allergies || null,
            data.chronic_conditions || null,
            data.emergency_contact_name || null,
            data.emergency_contact_relation || null,
            data.emergency_contact_phone || null,
            data.notes || null
        );

        const fullName = `${data.first_name} ${data.last_name}`;
        logAudit(user.id, 'CREATE', 'patient', info.lastInsertRowid as number, `Created patient: ${fullName}`);

        const patient = db.prepare(`
      SELECT *,
        (first_name || ' ' || COALESCE(middle_name || ' ', '') || last_name) as name
      FROM patients WHERE id = ?
    `).get(info.lastInsertRowid);

        return NextResponse.json({ patient }, { status: 201 });
    } catch (error) {
        console.error('Error creating patient:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
