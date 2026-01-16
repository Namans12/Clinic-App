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

    try {
        let query = `
      SELECT a.*, 
        (p.first_name || ' ' || COALESCE(p.middle_name || ' ', '') || p.last_name) as patient_name,
        p.phone as patient_phone
      FROM appointments a
      LEFT JOIN patients p ON a.patient_id = p.id
      WHERE 1=1
    `;
        const params: string[] = [];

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

        query += ` ORDER BY a.appointment_date ASC, a.appointment_time ASC`;

        const appointments = db.prepare(query).all(...params);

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

        const stmt = db.prepare(`
      INSERT INTO appointments (patient_id, appointment_date, appointment_time, consultation_type, status, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

        const info = stmt.run(
            data.patient_id,
            data.appointment_date,
            data.appointment_time || null,
            data.consultation_type || null,
            data.status,
            data.notes || null,
            user.id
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
