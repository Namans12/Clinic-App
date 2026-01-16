import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { verifyToken } from '@/lib/auth';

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
             (COALESCE(p.address_line1, '') || CASE WHEN p.address_line2 IS NOT NULL THEN ', ' || p.address_line2 ELSE '' END || CASE WHEN p.city IS NOT NULL THEN ', ' || p.city ELSE '' END || CASE WHEN p.state IS NOT NULL THEN ', ' || p.state ELSE '' END || CASE WHEN p.pincode IS NOT NULL THEN ' - ' || p.pincode ELSE '' END) as patient_address,
             p.blood_group as patient_blood_group,
             u.name as created_by_name
      FROM receipts r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN users u ON r.created_by = u.id
      WHERE r.id = ?
    `).get(id);

        if (!receipt) {
            return NextResponse.json({ error: 'Receipt not found' }, { status: 404 });
        }

        // Get associated visit
        const visit = db.prepare(`
      SELECT * FROM visits WHERE receipt_id = ?
    `).get(id);

        return NextResponse.json({
            receipt,
            visit,
        });
    } catch (error) {
        console.error('Error fetching receipt:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
