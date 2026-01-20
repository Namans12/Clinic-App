import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { verifyToken, logAudit } from '@/lib/auth';
import { formatPatientAddress } from '@/lib/utils';

// Helper to get authenticated user
function getUser(request: NextRequest) {
    const token = request.cookies.get('auth-token')?.value;
    if (!token) return null;
    const session = verifyToken(token);
    return session?.user || null;
}

// GET - Get single receipt with full details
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
        const receipt = db.prepare(`
      SELECT r.*,
            (p.first_name || ' ' || COALESCE(p.middle_name || ' ', '') || p.last_name) as patient_name,
            p.phone as patient_phone,
            p.age as patient_age,
            p.gender as patient_gender,
            p.address_line1, p.address_line2, p.city, p.state, p.pincode,
            p.blood_group as patient_blood_group,
            u.name as created_by_name,
            cu.name as cancelled_by_name
      FROM receipts r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN users u ON r.created_by = u.id
      LEFT JOIN users cu ON r.cancelled_by = cu.id
      WHERE r.id = ?
            `).get(id) as any;

        if (!receipt) {
            return NextResponse.json({ error: 'Receipt not found' }, { status: 404 });
        }

        // Get associated visit
        const visit = db.prepare(`
      SELECT * FROM visits WHERE receipt_id = ?
            `).get(id);

        const formattedReceipt = {
            ...receipt,
            patient_address: formatPatientAddress(
                receipt.address_line1,
                receipt.address_line2,
                receipt.city,
                receipt.state,
                receipt.pincode
            ),
        };

        return NextResponse.json({
            receipt: formattedReceipt,
            visit,
        });
    } catch (error) {
        console.error('Error fetching receipt:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

// PUT - Cancel receipt (doctor only)
export async function PUT(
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
        const body = await request.json();
        const { action, reason } = body;

        if (action === 'cancel') {
            const receipt = db.prepare('SELECT receipt_no, status FROM receipts WHERE id = ?').get(id) as { receipt_no: string; status: string } | undefined;

            if (!receipt) {
                return NextResponse.json({ error: 'Receipt not found' }, { status: 404 });
            }

            if (receipt.status === 'Cancelled') {
                return NextResponse.json({ error: 'Receipt already cancelled' }, { status: 400 });
            }

            // Cancel the receipt
            db.prepare(`
                UPDATE receipts 
                SET status = 'Cancelled',
                    cancelled_at = CURRENT_TIMESTAMP,
                    cancelled_by = ?,
                    cancellation_reason = ?
                WHERE id = ?
            `).run(user.id, reason || 'No reason provided', id);

            logAudit(user.id, 'CANCEL', 'receipt', parseInt(id), `Cancelled receipt: ${receipt.receipt_no}. Reason: ${reason || 'No reason provided'}`);

            return NextResponse.json({ success: true, message: 'Receipt cancelled successfully' });
        }

        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    } catch (error) {
        console.error('Error updating receipt:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
