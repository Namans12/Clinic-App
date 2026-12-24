import { NextRequest, NextResponse } from 'next/server';
import db, { generateReceiptNo } from '@/lib/db';
import { verifyToken, logAudit } from '@/lib/auth';
import { receiptSchema } from '@/lib/validations';
import { formatPatientAddress, parseDbDate, toLocalDateString } from '@/lib/utils';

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
    const isExport = searchParams.get('export') === 'true';
    const limit = isExport ? -1 : parseInt(searchParams.get('limit') || '50');
    const offset = isExport ? 0 : parseInt(searchParams.get('offset') || '0');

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
            query += ` AND date(r.created_at, 'localtime') >= date(?)`;
            params.push(startDate);
        }

        if (endDate) {
            query += ` AND date(r.created_at, 'localtime') <= date(?)`;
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

        const receipts = db.prepare(query).all(...params) as any[];

        // Handle CSV export
        if (isExport) {
            const escapeCSV = (value: string | number | null | undefined): string => {
                if (value === null || value === undefined) return '';
                const str = String(value);
                if (str.includes(',') || str.includes('"') || str.includes('\n')) {
                    return `"${str.replace(/"/g, '""')}"`;
                }
                return str;
            };

            const formatConsultation = (types: string) => types.split(',').map((t: string) => {
                switch (t.trim()) {
                    case 'consultancy': return 'Consultancy';
                    case 'ecg': return 'ECG';
                    case 'echo': return 'ECHO';
                    default: return t.trim();
                }
            }).join(' + ');

            const csvHeader = ['Receipt No', 'Date', 'Patient Name', 'Phone', 'Consultation Types', 'Total Amount', 'Amount Paid', 'Amount Due', 'Payment Status', 'Payment Mode', 'Consultancy Amount', 'ECG Amount', 'ECHO Amount', 'Receipt Status'].join(',');
            const csvRows = receipts.map(r => [
                escapeCSV(r.receipt_no),
                escapeCSV(parseDbDate(r.created_at).toLocaleDateString('en-IN')),
                escapeCSV(r.patient_name),
                escapeCSV(r.patient_phone),
                escapeCSV(formatConsultation(r.consultation_types || '')),
                escapeCSV(r.total_amount),
                escapeCSV(r.amount_paid),
                escapeCSV(r.amount_due),
                escapeCSV(r.payment_status),
                escapeCSV(r.payment_mode),
                escapeCSV(r.consultancy_amount),
                escapeCSV(r.ecg_amount),
                escapeCSV(r.echo_amount),
                escapeCSV(r.status || 'Active'),
            ].join(','));

            const csv = [csvHeader, ...csvRows].join('\n');
            const dateStr = toLocalDateString(new Date());

            return new Response(csv, {
                headers: {
                    'Content-Type': 'text/csv; charset=utf-8',
                    'Content-Disposition': `attachment; filename="receipts-${dateStr}.csv"`,
                },
            });
        }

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

        // Wrap receipt + visit creation in a transaction so they succeed or fail together
        const createReceiptAndVisit = db.transaction(() => {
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

            db.prepare(`UPDATE patients SET updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(data.patient_id);

            return receiptInfo.lastInsertRowid as number;
        });

        const newReceiptId = createReceiptAndVisit();
        logAudit(user.id, 'CREATE', 'receipt', newReceiptId, `Created receipt: ${receiptNo}`);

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
    `).get(newReceiptId) as any;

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
