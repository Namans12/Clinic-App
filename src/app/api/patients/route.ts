import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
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
        // Build dynamic WHERE clauses
        const conditions: string[] = ['1=1'];
        const params: (string | number)[] = [];

        if (search) {
            const searchTerm = `%${search}%`;
            conditions.push(`(first_name LIKE ? OR last_name LIKE ? OR phone LIKE ? OR city LIKE ? OR (first_name || ' ' || last_name) LIKE ?)`);
            params.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
        }

        if (gender) {
            conditions.push(`gender = ?`);
            params.push(gender);
        }

        if (startDate) {
            conditions.push(`date(created_at) >= date(?)`);
            params.push(startDate);
        }

        if (endDate) {
            conditions.push(`date(created_at) <= date(?)`);
            params.push(endDate);
        }

        if (minAge) {
            conditions.push(`age >= ?`);
            params.push(parseInt(minAge));
        }

        if (maxAge) {
            conditions.push(`age <= ?`);
            params.push(parseInt(maxAge));
        }

        const whereClause = conditions.join(' AND ');

        // Validate sort column to prevent SQL injection
        const allowedSortColumns = ['first_name', 'created_at', 'updated_at', 'age'];
        const sortColumn = allowedSortColumns.includes(sortBy) ? sortBy : 'updated_at';
        const order = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

        const query = `
            SELECT *,
              (first_name || ' ' || COALESCE(middle_name || ' ', '') || last_name) as name,
              (COALESCE(address_line1, '') || ', ' || COALESCE(city, '') || ', ' || COALESCE(state, '')) as address
            FROM patients 
            WHERE ${whereClause}
            ORDER BY ${sortColumn} ${order}
            ${limit !== -1 ? 'LIMIT ? OFFSET ?' : ''}
        `;

        const queryParams = limit !== -1 ? [...params, limit, offset] : [...params];
        const patients = db.prepare(query).all(...queryParams);

        // Handle Export
        if (isExport) {
            // Generate CSV
            const csvHeader = ['Patient ID', 'Name', 'Age', 'Gender', 'Phone', 'Address', 'Registered Date'];
            const csvRows = (patients as any[]).map(p => [
                p.id,
                `"${p.name}"`, // Quote to handle commas in names
                p.age || '',
                p.gender || '',
                p.phone || '',
                `"${p.address}"`, // Quote to handle commas in address
                new Date(p.created_at).toLocaleDateString()
            ]);

            const csvContent = [
                csvHeader.join(','),
                ...csvRows.map(row => row.join(','))
            ].join('\n');

            return new NextResponse(csvContent, {
                headers: {
                    'Content-Type': 'text/csv',
                    'Content-Disposition': `attachment; filename="patients_export_${new Date().toISOString().split('T')[0]}.csv"`
                }
            });
        }

        const total = db.prepare(`
            SELECT COUNT(*) as count FROM patients 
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
        age, gender, phone, 
        address_line1, address_line2, city, state, pincode,
        blood_group, allergies, chronic_conditions, 
        emergency_contact_name, emergency_contact_relation, emergency_contact_phone, 
        notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

        const info = stmt.run(
            data.first_name,
            data.middle_name || null,
            data.last_name,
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
