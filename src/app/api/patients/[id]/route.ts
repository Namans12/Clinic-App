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

// GET - Get single patient with history
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    try {
        const patient = db.prepare(`
      SELECT *,
        (first_name || ' ' || COALESCE(middle_name || ' ', '') || last_name) as name,
        (COALESCE(address_line1, '') || CASE WHEN address_line2 IS NOT NULL THEN ', ' || address_line2 ELSE '' END || CASE WHEN city IS NOT NULL THEN ', ' || city ELSE '' END || CASE WHEN state IS NOT NULL THEN ', ' || state ELSE '' END || CASE WHEN pincode IS NOT NULL THEN ' - ' || pincode ELSE '' END) as address
      FROM patients WHERE id = ? AND is_deleted = 0
    `).get(id);

        if (!patient) {
            return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
        }

        // Get visit history
        const visits = db.prepare(`
      SELECT v.*, r.receipt_no, r.total_amount, r.payment_status
      FROM visits v
      LEFT JOIN receipts r ON v.receipt_id = r.id
      WHERE v.patient_id = ?
      ORDER BY v.visit_date DESC
    `).all(id);

        // Get appointments
        const appointments = db.prepare(`
      SELECT * FROM appointments
      WHERE patient_id = ?
      ORDER BY appointment_date DESC, appointment_time DESC
    `).all(id);

        return NextResponse.json({
            patient,
            visits,
            appointments,
        });
    } catch (error) {
        console.error('Error fetching patient:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

// PUT - Update patient
export async function PUT(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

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

        const existing = db.prepare('SELECT id FROM patients WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
        }

        db.prepare(`
      UPDATE patients SET
        first_name = ?, middle_name = ?, last_name = ?,
        date_of_birth = ?, age = ?, gender = ?, phone = ?,
        address_line1 = ?, address_line2 = ?, city = ?, state = ?, pincode = ?,
        blood_group = ?, allergies = ?, chronic_conditions = ?,
        emergency_contact_name = ?, emergency_contact_relation = ?, emergency_contact_phone = ?,
        notes = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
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
            data.notes || null,
            id
        );

        const fullName = `${data.first_name} ${data.last_name}`;
        logAudit(user.id, 'UPDATE', 'patient', parseInt(id), `Updated patient: ${fullName}`);

        const patient = db.prepare(`
      SELECT *,
        (first_name || ' ' || COALESCE(middle_name || ' ', '') || last_name) as name
      FROM patients WHERE id = ?
    `).get(id);

        return NextResponse.json({ patient });
    } catch (error) {
        console.error('Error updating patient:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

// DELETE - Soft delete patient (doctor only)
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (user.role !== 'doctor') {
        return NextResponse.json({ error: 'Forbidden: Doctor access required' }, { status: 403 });
    }

    const { id } = await params;

    try {
        const patient = db.prepare('SELECT first_name, last_name, is_deleted FROM patients WHERE id = ?').get(id) as { first_name: string; last_name: string; is_deleted: number } | undefined;

        if (!patient) {
            return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
        }

        if (patient.is_deleted === 1) {
            return NextResponse.json({ error: 'Patient already deleted' }, { status: 400 });
        }

        // Soft delete - mark as deleted instead of actually deleting
        db.prepare(`
            UPDATE patients 
            SET is_deleted = 1, 
                deleted_at = CURRENT_TIMESTAMP, 
                deleted_by = ?
            WHERE id = ?
        `).run(user.id, id);

        logAudit(user.id, 'DELETE', 'patient', parseInt(id), `Soft deleted patient: ${patient.first_name} ${patient.last_name}`);

        return NextResponse.json({ success: true, message: 'Patient archived successfully' });
    } catch (error) {
        console.error('Error deleting patient:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
