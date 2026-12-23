import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { verifyToken, logAudit } from '@/lib/auth';

// Helper to get authenticated user
function getUser(request: NextRequest) {
    const token = request.cookies.get('auth-token')?.value;
    if (!token) return null;
    const session = verifyToken(token);
    return session?.user || null;
}

// PUT - Update appointment status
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
        const { status, notes } = body;

        // Validate status if provided
        const validStatuses = ['Scheduled', 'Completed', 'Cancelled', 'No-show'];
        if (status !== undefined && !validStatuses.includes(status)) {
            return NextResponse.json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` }, { status: 400 });
        }

        const existing = db.prepare('SELECT id, status as old_status, notes as old_notes FROM appointments WHERE id = ?').get(id) as { id: number; old_status: string; old_notes: string | null } | undefined;
        if (!existing) {
            return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
        }

        // Determine if status is changing
        const isStatusChanging = status && status !== existing.old_status;
        
        // Get local timestamp (IST) instead of UTC
        const localNow = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).replace(' ', ' ');
        
        // Update appointment with status change tracking
        if (isStatusChanging) {
            db.prepare(`
                UPDATE appointments 
                SET status = ?, notes = ?, status_changed_at = ?, status_changed_by = ?, updated_at = ? 
                WHERE id = ?
            `).run(status, notes ?? existing.old_notes, localNow, user.id, localNow, id);
        } else if (notes !== undefined) {
            // Only notes changed
            db.prepare(`
                UPDATE appointments SET notes = ?, updated_at = ? WHERE id = ?
            `).run(notes, localNow, id);
        }

        logAudit(user.id, 'UPDATE', 'appointment', parseInt(id), `Updated appointment${status ? ' status to ' + status : ''}`);

        const appointment = db.prepare(`
      SELECT a.*, 
        (p.first_name || ' ' || COALESCE(p.middle_name || ' ', '') || p.last_name) as patient_name,
        p.phone as patient_phone
      FROM appointments a
      LEFT JOIN patients p ON a.patient_id = p.id
      WHERE a.id = ?
    `).get(id);

        return NextResponse.json({ appointment });
    } catch (error) {
        console.error('Error updating appointment:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

// DELETE - Cancel appointment (doctor only)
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
        const existing = db.prepare('SELECT id, status FROM appointments WHERE id = ?').get(id) as { id: number; status: string } | undefined;
        if (!existing) {
            return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
        }

        if (existing.status === 'Cancelled') {
            return NextResponse.json({ error: 'Appointment is already cancelled' }, { status: 400 });
        }

        const localNow = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).replace(' ', ' ');
        db.prepare(`
            UPDATE appointments 
            SET status = 'Cancelled', status_changed_at = ?, status_changed_by = ?, updated_at = ?
            WHERE id = ?
        `).run(localNow, user.id, localNow, id);

        logAudit(user.id, 'DELETE', 'appointment', parseInt(id), 'Cancelled appointment');

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error cancelling appointment:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
