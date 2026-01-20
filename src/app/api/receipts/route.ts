import { NextRequest, NextResponse } from 'next/server';
import db, { generateReceiptNo } from '@/lib/db';
import { verifyToken, logAudit } from '@/lib/auth';
import { receiptSchema } from '@/lib/validations';
import { formatPatientAddress } from '@/lib/utils';

// Helper to get authenticated user
function getUser(request: NextRequest) {
    const token = request.cookies.get('auth-token')?.value;
    if (!token) return null;
    const session = verifyToken(token);
    return session?.user || null;
}

// GET - List all receipts
export async function GET(request: NextRequest) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const limit = parseInt(searchParams.get('limit') || '50');
    const offset = parseInt(searchParams.get('offset') || '0');

    try {
        let query = `
      SELECT r.*, 
        (p.first_name || ' ' || COALESCE(p.middle_name || ' ', '') || p.last_name) as patient_name,
        p.phone as patient_phone
      FROM receipts r
      LEFT JOIN patients p ON r.patient_id = p.id
      WHERE 1=1
    `;
        const params: (string | number)[] = [];

        if (search) {
            query += ` AND ((p.first_name || ' ' || p.last_name) LIKE ? OR p.phone LIKE ? OR r.receipt_no LIKE ?)`;
            const searchTerm = `%${search}%`;
            params.push(searchTerm, searchTerm, searchTerm);
        }

        if (startDate) {
            query += ` AND date(r.created_at) >= date(?)`;
            params.push(startDate);
        }

        if (endDate) {
            query += ` AND date(r.created_at) <= date(?)`;
            params.push(endDate);
        }

        // Get total count
        const countQuery = query.replace(
            `SELECT r.*, 
        (p.first_name || ' ' || COALESCE(p.middle_name || ' ', '') || p.last_name) as patient_name,
        p.phone as patient_phone`,
            'SELECT COUNT(*) as count'
        );
        const total = db.prepare(countQuery).get(...params) as { count: number };

        // Add ordering and pagination
        query += ` ORDER BY r.created_at DESC LIMIT ? OFFSET ?`;
        params.push(limit, offset);

        const receipts = db.prepare(query).all(...params);

        return NextResponse.json({
            receipts,
            total: total.count,
            limit,
            offset,
        });
    } catch (error) {
        console.error('Error fetching receipts:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

// POST - Create new receipt
export async function POST(request: NextRequest) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await request.json();
        const result = receiptSchema.safeParse(body);

        if (!result.success) {
            return NextResponse.json(
                { error: 'Invalid input', details: result.error.flatten() },
                { status: 400 }
            );
        }

        const data = result.data;
        const receiptNo = generateReceiptNo();
        const consultationTypesStr = data.consultation_types.join(',');
        const totalAmount =
            (data.consultation_types.includes('consultancy') ? data.consultancy_amount : 0) +
            (data.consultation_types.includes('ecg') ? data.ecg_amount : 0) +
            (data.consultation_types.includes('echo') ? data.echo_amount : 0);

        const amountPaid = data.payment_status === 'Paid' ? totalAmount : (data.amount_paid || 0);
        const amountDue = totalAmount - amountPaid;

        // Create receipt
        const receiptStmt = db.prepare(`
      INSERT INTO receipts (
        receipt_no, patient_id, consultation_types,
        consultancy_amount, ecg_amount, echo_amount, total_amount,
        payment_mode, payment_status, amount_paid, amount_due, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

        const receiptInfo = receiptStmt.run(
            receiptNo,
            data.patient_id,
            consultationTypesStr,
            data.consultation_types.includes('consultancy') ? data.consultancy_amount : 0,
            data.consultation_types.includes('ecg') ? data.ecg_amount : 0,
            data.consultation_types.includes('echo') ? data.echo_amount : 0,
            totalAmount,
            data.payment_mode,
            data.payment_status,
            amountPaid,
            amountDue,
            data.notes || null,
            user.id
        );

        // Create visit record
        const visitStmt = db.prepare(`
      INSERT INTO visits (
        patient_id, receipt_id, consultation_types,
        diagnosis, prescription, doctor_notes, follow_up_date, follow_up_notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

        visitStmt.run(
            data.patient_id,
            receiptInfo.lastInsertRowid,
            consultationTypesStr,
            data.diagnosis || null,
            data.prescription || null,
            data.doctor_notes || null,
            data.follow_up_date || null,
            data.follow_up_notes || null,
            user.id
        );

        // Update patient's updated_at to reflect the new visit
        db.prepare(`UPDATE patients SET updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(data.patient_id);

        logAudit(user.id, 'CREATE', 'receipt', receiptInfo.lastInsertRowid as number, `Created receipt: ${receiptNo}`);

        // Fetch complete receipt with patient info
        const receipt = db.prepare(`
      SELECT r.*, 
        (p.first_name || ' ' || COALESCE(p.middle_name || ' ', '') || p.last_name) as patient_name,
        p.phone as patient_phone, 
        p.age as patient_age, 
        p.gender as patient_gender,
        p.address_line1, p.address_line2, p.city, p.state, p.pincode
      FROM receipts r
      LEFT JOIN patients p ON r.patient_id = p.id
      WHERE r.id = ?
    `).get(receiptInfo.lastInsertRowid) as any;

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

        return NextResponse.json({ receipt: formattedReceipt }, { status: 201 });
    } catch (error) {
        console.error('Error creating receipt:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
