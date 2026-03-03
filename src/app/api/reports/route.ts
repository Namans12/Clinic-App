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

// GET - Dashboard stats and reports
export async function GET(request: NextRequest) {
  const user = getUser(request);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Only doctor can view full reports
  if (user.role !== 'doctor') {
    return NextResponse.json({ error: 'Forbidden: Doctor access required' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const period = searchParams.get('period') || 'today'; // today, week, month, year, custom
  const startDate = searchParams.get('startDate');
  const endDate = searchParams.get('endDate');

  try {
    let dateFilter = '';
    const params: string[] = [];

    if (period === 'today') {
      dateFilter = `date(created_at) = date('now', 'localtime')`;
    } else if (period === 'week') {
      dateFilter = `date(created_at) >= date('now', 'localtime', '-7 days')`;
    } else if (period === 'month') {
      dateFilter = `date(created_at) >= date('now', 'localtime', '-30 days')`;
    } else if (period === 'year') {
      dateFilter = `date(created_at) >= date('now', 'localtime', '-365 days')`;
    } else if (startDate && endDate) {
      dateFilter = `date(created_at) >= date(?) AND date(created_at) <= date(?)`;
      params.push(startDate, endDate);
    } else {
      dateFilter = '1=1';
    }

    // Total earnings for period (exclude cancelled receipts)
    const earnings = db.prepare(`
      SELECT 
        COALESCE(SUM(total_amount), 0) as total_earnings,
        COALESCE(SUM(amount_paid), 0) as amount_collected,
        COALESCE(SUM(amount_due), 0) as amount_pending,
        COUNT(*) as receipt_count
      FROM receipts
      WHERE ${dateFilter} AND (status IS NULL OR status != 'Cancelled')
    `).get(...params) as {
      total_earnings: number;
      amount_collected: number;
      amount_pending: number;
      receipt_count: number;
    };

    // Patient count for period (exclude cancelled receipts)
    const patients = db.prepare(`
      SELECT COUNT(DISTINCT patient_id) as patient_count
      FROM receipts
      WHERE ${dateFilter} AND (status IS NULL OR status != 'Cancelled')
    `).get(...params) as { patient_count: number };

    // Consultation type breakdown (exclude cancelled receipts)
    const consultationBreakdown = db.prepare(`
      SELECT 
        COALESCE(SUM(consultancy_amount), 0) as consultancy_total,
        COALESCE(SUM(ecg_amount), 0) as ecg_total,
        COALESCE(SUM(echo_amount), 0) as echo_total,
        SUM(CASE WHEN consultation_types LIKE '%consultancy%' THEN 1 ELSE 0 END) as consultancy_count,
        SUM(CASE WHEN consultation_types LIKE '%ecg%' THEN 1 ELSE 0 END) as ecg_count,
        SUM(CASE WHEN consultation_types LIKE '%echo%' THEN 1 ELSE 0 END) as echo_count
      FROM receipts
      WHERE ${dateFilter} AND (status IS NULL OR status != 'Cancelled')
    `).get(...params);

    // Today's appointments
    const todayAppointments = db.prepare(`
      SELECT COUNT(*) as count FROM appointments
      WHERE appointment_date = date('now', 'localtime')
      AND status = 'Scheduled'
    `).get() as { count: number };

    // Daily earnings for chart (use the selected dateFilter, exclude cancelled)
    const dailyEarnings = db.prepare(`
      SELECT 
        date(created_at) as date,
        SUM(total_amount) as earnings,
        COUNT(*) as visits
      FROM receipts
      WHERE ${dateFilter}
        AND (status IS NULL OR status != 'Cancelled')
      GROUP BY date(created_at)
      ORDER BY date(created_at) ASC
    `).all(...params);

    // Monthly earnings for chart (use same period for consistency, exclude cancelled)
    const monthlyEarnings = db.prepare(`
      SELECT 
        strftime('%Y-%m', created_at) as month,
        SUM(total_amount) as earnings,
        COUNT(*) as visits
      FROM receipts
      WHERE ${dateFilter}
        AND (status IS NULL OR status != 'Cancelled')
      GROUP BY strftime('%Y-%m', created_at)
      ORDER BY month ASC
    `).all(...params);

    // Total stats (all time, exclude soft-deleted patients and cancelled receipts)
    const totalStats = db.prepare(`
      SELECT 
        (SELECT COUNT(*) FROM patients WHERE is_deleted = 0) as total_patients,
        (SELECT COALESCE(SUM(total_amount), 0) FROM receipts WHERE status IS NULL OR status != 'Cancelled') as total_revenue,
        (SELECT COUNT(*) FROM receipts WHERE status IS NULL OR status != 'Cancelled') as total_receipts
    `).get();

    // Recent receipts (exclude cancelled)
    const recentReceipts = db.prepare(`
      SELECT r.*, 
        (p.first_name || ' ' || COALESCE(p.middle_name || ' ', '') || p.last_name) as patient_name
      FROM receipts r
      LEFT JOIN patients p ON r.patient_id = p.id
      WHERE r.status IS NULL OR r.status != 'Cancelled'
      ORDER BY r.created_at DESC
      LIMIT 5
    `).all();

    // Payment mode breakdown
    const paymentBreakdown = db.prepare(`
      SELECT 
        payment_mode,
        COUNT(*) as count,
        COALESCE(SUM(amount_paid), 0) as total
      FROM receipts
      WHERE ${dateFilter} AND (status IS NULL OR status != 'Cancelled')
      GROUP BY payment_mode
      ORDER BY total DESC
    `).all(...params);

    return NextResponse.json({
      period,
      earnings,
      patients,
      consultationBreakdown,
      todayAppointments: todayAppointments.count,
      dailyEarnings,
      monthlyEarnings,
      totalStats,
      recentReceipts,
      paymentBreakdown,
    });
  } catch (error) {
    console.error('Error fetching reports:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
