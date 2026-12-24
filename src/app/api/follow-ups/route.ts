import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { toLocalDateString } from '@/lib/utils';

// Helper to get authenticated user
function getUser(request: NextRequest) {
    const token = request.cookies.get('auth-token')?.value;
    if (!token) return null;
    const session = verifyToken(token);
    return session?.user || null;
}

// GET - Get upcoming follow-ups
export async function GET(request: NextRequest) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const days = parseInt(searchParams.get('days') || '7');
    const includeOverdue = searchParams.get('includeOverdue') !== 'false';

    try {
        let query = `
            SELECT 
                v.id as visit_id,
                v.follow_up_date,
                v.follow_up_notes,
                v.diagnosis,
                v.visit_date,
                p.id as patient_id,
                (p.first_name || ' ' || COALESCE(p.middle_name || ' ', '') || p.last_name) as patient_name,
                p.phone as patient_phone,
                p.age as patient_age,
                p.gender as patient_gender,
                r.receipt_no
            FROM visits v
            JOIN patients p ON v.patient_id = p.id
            LEFT JOIN receipts r ON v.receipt_id = r.id
            WHERE v.follow_up_date IS NOT NULL
            AND p.is_deleted = 0
        `;

        const params: (string | number)[] = [];

        if (includeOverdue) {
            // Include overdue (past dates) and upcoming within specified days
            query += ` AND v.follow_up_date <= date('now', 'localtime', '+' || ? || ' days')`;
            params.push(days);
        } else {
            // Only upcoming within specified days
            query += ` AND v.follow_up_date >= date('now', 'localtime') AND v.follow_up_date <= date('now', 'localtime', '+' || ? || ' days')`;
            params.push(days);
        }

        query += ` ORDER BY v.follow_up_date ASC`;

        const followUps = db.prepare(query).all(...params) as any[];

        // Categorize follow-ups
        const today = toLocalDateString(new Date());
        const categorized = {
            overdue: [] as any[],
            today: [] as any[],
            upcoming: [] as any[],
        };

        for (const fu of followUps) {
            if (fu.follow_up_date < today) {
                categorized.overdue.push({ ...fu, status: 'overdue' });
            } else if (fu.follow_up_date === today) {
                categorized.today.push({ ...fu, status: 'today' });
            } else {
                categorized.upcoming.push({ ...fu, status: 'upcoming' });
            }
        }

        return NextResponse.json({
            followUps: categorized,
            total: followUps.length,
            overdueCount: categorized.overdue.length,
            todayCount: categorized.today.length,
            upcomingCount: categorized.upcoming.length,
        });
    } catch (error) {
        console.error('Error fetching follow-ups:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
