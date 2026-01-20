'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import {
    Users,
    Receipt,
    IndianRupee,
    Calendar,
    TrendingUp,
    ArrowRight,
    Activity,
    Bell,
    Clock,
    AlertTriangle,
} from 'lucide-react';
import Link from 'next/link';

interface DashboardStats {
    earnings: {
        total_earnings: number;
        amount_collected: number;
        amount_pending: number;
        receipt_count: number;
    };
    patients: { patient_count: number };
    todayAppointments: number;
    totalStats: {
        total_patients: number;
        total_revenue: number;
        total_receipts: number;
    };
    recentReceipts: Array<{
        id: number;
        receipt_no: string;
        patient_name: string;
        total_amount: number;
        created_at: string;
        payment_status: string;
    }>;
    consultationBreakdown: {
        consultancy_total: number;
        ecg_total: number;
        echo_total: number;
        consultancy_count: number;
        ecg_count: number;
        echo_count: number;
    };
}

interface FollowUp {
    id: number;
    patient_id: number;
    patient_name: string;
    follow_up_date: string;
    follow_up_notes: string | null;
    diagnosis: string | null;
    days_until: number;
}

export default function DashboardPage() {
    const { user } = useAuth();
    const [stats, setStats] = useState<DashboardStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [followUps, setFollowUps] = useState<{ overdue: FollowUp[]; today: FollowUp[]; upcoming: FollowUp[] } | null>(null);
    const [followUpsLoading, setFollowUpsLoading] = useState(true);

    useEffect(() => {
        const fetchStats = async () => {
            if (user?.role !== 'doctor') {
                setLoading(false);
                return;
            }

            try {
                const res = await fetch('/api/reports?period=today');
                if (res.ok) {
                    const data = await res.json();
                    setStats(data);
                }
            } catch (error) {
                console.error('Failed to fetch stats:', error);
            } finally {
                setLoading(false);
            }
        };

        const fetchFollowUps = async () => {
            try {
                const res = await fetch('/api/follow-ups');
                if (res.ok) {
                    const data = await res.json();
                    setFollowUps(data.followUps);
                }
            } catch (error) {
                console.error('Failed to fetch follow-ups:', error);
            } finally {
                setFollowUpsLoading(false);
            }
        };

        fetchStats();
        fetchFollowUps();
    }, [user]);

    const isDoctor = user?.role === 'doctor';

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Quick Actions */}
            <div className="flex flex-wrap gap-3">
                <Link href="/dashboard/patients/new">
                    <Button className="gap-2">
                        <Users className="w-4 h-4" />
                        New Patient
                    </Button>
                </Link>
                <Link href="/dashboard/billing/new">
                    <Button variant="outline" className="gap-2">
                        <Receipt className="w-4 h-4" />
                        Create Receipt
                    </Button>
                </Link>
                <Link href="/dashboard/appointments/new">
                    <Button variant="outline" className="gap-2">
                        <Calendar className="w-4 h-4" />
                        Book Appointment
                    </Button>
                </Link>
            </div>

            {/* Stats Cards - Only for Doctor */}
            {isDoctor && (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    <Card className="card-hover">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium">Today&apos;s Earnings</CardTitle>
                            <IndianRupee className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold text-primary">
                                {loading ? '...' : formatCurrency(stats?.earnings.total_earnings || 0)}
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                                {loading ? '' : `${stats?.earnings.receipt_count || 0} receipts today`}
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="card-hover">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium">Patients Today</CardTitle>
                            <Users className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {loading ? '...' : stats?.patients.patient_count || 0}
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                                {loading ? '' : `${stats?.totalStats.total_patients || 0} total patients`}
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="card-hover">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium">Appointments</CardTitle>
                            <Calendar className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {loading ? '...' : stats?.todayAppointments || 0}
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                                Scheduled for today
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="card-hover">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
                            <TrendingUp className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {loading ? '...' : formatCurrency(stats?.totalStats.total_revenue || 0)}
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                                All time earnings
                            </p>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Consultation Breakdown - Only for Doctor */}
            {isDoctor && stats && (
                <div className="grid gap-4 md:grid-cols-3">
                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                                <Activity className="w-4 h-4" />
                                Consultancy
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-xl font-bold">{formatCurrency(stats.consultationBreakdown?.consultancy_total || 0)}</div>
                            <p className="text-xs text-muted-foreground">{stats.consultationBreakdown?.consultancy_count || 0} consultations today</p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                                <Activity className="w-4 h-4" />
                                E.C.G
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-xl font-bold">{formatCurrency(stats.consultationBreakdown?.ecg_total || 0)}</div>
                            <p className="text-xs text-muted-foreground">{stats.consultationBreakdown?.ecg_count || 0} tests today</p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                                <Activity className="w-4 h-4" />
                                E.C.H.O
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-xl font-bold">{formatCurrency(stats.consultationBreakdown?.echo_total || 0)}</div>
                            <p className="text-xs text-muted-foreground">{stats.consultationBreakdown?.echo_count || 0} tests today</p>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Follow-up Reminders Widget */}
            {isDoctor && (
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle className="flex items-center gap-2">
                            <Bell className="w-5 h-5" />
                            Follow-up Reminders
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        {followUpsLoading ? (
                            <div className="text-center py-4 text-muted-foreground">Loading...</div>
                        ) : followUps && ((followUps.overdue?.length || 0) > 0 || (followUps.today?.length || 0) > 0 || (followUps.upcoming?.length || 0) > 0) ? (
                            <div className="space-y-4">
                                {/* Overdue */}
                                {(followUps.overdue?.length || 0) > 0 && (
                                    <div>
                                        <div className="flex items-center gap-2 text-destructive mb-2">
                                            <AlertTriangle className="w-4 h-4" />
                                            <span className="font-medium text-sm">Overdue ({followUps.overdue?.length || 0})</span>
                                        </div>
                                        <div className="space-y-2">
                                            {followUps.overdue?.slice(0, 3).map((fu) => (
                                                <Link
                                                    key={fu.id}
                                                    href={`/dashboard/patients/${fu.patient_id}`}
                                                    className="flex items-center justify-between p-2 rounded-lg border border-destructive/30 bg-destructive/5 hover:bg-destructive/10 transition-colors"
                                                >
                                                    <div>
                                                        <p className="font-medium text-sm">{fu.patient_name}</p>
                                                        <p className="text-xs text-muted-foreground">{fu.follow_up_notes || fu.diagnosis || 'Follow-up scheduled'}</p>
                                                    </div>
                                                    <Badge variant="destructive">{Math.abs(fu.days_until)} days ago</Badge>
                                                </Link>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Today */}
                                {(followUps.today?.length || 0) > 0 && (
                                    <div>
                                        <div className="flex items-center gap-2 text-primary mb-2">
                                            <Clock className="w-4 h-4" />
                                            <span className="font-medium text-sm">Today ({followUps.today?.length || 0})</span>
                                        </div>
                                        <div className="space-y-2">
                                            {followUps.today?.map((fu) => (
                                                <div key={`today-${fu.patient_id}-${fu.id}`}>
                                                    <Link
                                                        href={`/dashboard/patients/${fu.patient_id}`}
                                                        className="flex items-center justify-between p-2 rounded-lg border border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors"
                                                    >
                                                        <div>
                                                            <p className="font-medium text-sm">{fu.patient_name}</p>
                                                            <p className="text-xs text-muted-foreground">{fu.follow_up_notes || fu.diagnosis || 'Follow-up scheduled'}</p>
                                                        </div>
                                                        <Badge variant="default">Today</Badge>
                                                    </Link>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Upcoming */}
                                {(followUps.upcoming?.length || 0) > 0 && (
                                    <div>
                                        <div className="flex items-center gap-2 text-muted-foreground mb-2">
                                            <Calendar className="w-4 h-4" />
                                            <span className="font-medium text-sm">Upcoming ({followUps.upcoming?.length || 0})</span>
                                        </div>
                                        <div className="space-y-2">
                                            {followUps.upcoming?.slice(0, 3).map((fu) => (
                                                <div key={`upcoming-${fu.patient_id}-${fu.id}`}>
                                                    <Link
                                                        href={`/dashboard/patients/${fu.patient_id}`}
                                                        className="flex items-center justify-between p-2 rounded-lg border border-border hover:bg-accent/50 transition-colors"
                                                    >
                                                        <div>
                                                            <p className="font-medium text-sm">{fu.patient_name}</p>
                                                            <p className="text-xs text-muted-foreground">{fu.follow_up_notes || fu.diagnosis || 'Follow-up scheduled'}</p>
                                                        </div>
                                                        <Badge variant="secondary">In {fu.days_until} days</Badge>
                                                    </Link>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="text-center py-4 text-muted-foreground">
                                No follow-up reminders scheduled
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Recent Receipts - Only for Doctor */}
            {isDoctor && (
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle>Recent Receipts</CardTitle>
                        <Link href="/dashboard/billing">
                            <Button variant="ghost" size="sm" className="gap-1">
                                View All
                                <ArrowRight className="w-4 h-4" />
                            </Button>
                        </Link>
                    </CardHeader>
                    <CardContent>
                        {loading ? (
                            <div className="text-center py-8 text-muted-foreground">Loading...</div>
                        ) : stats?.recentReceipts && stats.recentReceipts.length > 0 ? (
                            <div className="space-y-3">
                                {stats.recentReceipts.map((receipt) => (
                                    <Link
                                        key={receipt.id}
                                        href={`/dashboard/billing/${receipt.id}`}
                                        className="flex items-center justify-between p-3 rounded-lg border border-border hover:bg-accent/50 transition-colors"
                                    >
                                        <div className="flex-1">
                                            <p className="font-medium">{receipt.patient_name}</p>
                                            <p className="text-sm text-muted-foreground">{receipt.receipt_no}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="font-semibold">{formatCurrency(receipt.total_amount)}</p>
                                            <div className="flex items-center gap-2 justify-end">
                                                <span className="text-xs text-muted-foreground">
                                                    {formatDateTime(receipt.created_at)}
                                                </span>
                                                <Badge
                                                    variant={
                                                        receipt.payment_status === 'Paid'
                                                            ? 'success'
                                                            : receipt.payment_status === 'Pending'
                                                                ? 'warning'
                                                                : 'secondary'
                                                    }
                                                >
                                                    {receipt.payment_status}
                                                </Badge>
                                            </div>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center py-8 text-muted-foreground">
                                No receipts today. Start by creating a new receipt.
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Receptionist View */}
            {!isDoctor && (
                <Card>
                    <CardHeader>
                        <CardTitle>Welcome, {user?.name}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-muted-foreground mb-4">
                            Use the quick actions above to manage patients, create receipts, or schedule appointments.
                        </p>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Link href="/dashboard/patients">
                                <Card className="card-hover cursor-pointer">
                                    <CardContent className="pt-6">
                                        <div className="flex items-center gap-4">
                                            <div className="p-3 rounded-lg bg-primary/10">
                                                <Users className="w-6 h-6 text-primary" />
                                            </div>
                                            <div>
                                                <h3 className="font-semibold">Manage Patients</h3>
                                                <p className="text-sm text-muted-foreground">View and add patients</p>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            </Link>
                            <Link href="/dashboard/billing">
                                <Card className="card-hover cursor-pointer">
                                    <CardContent className="pt-6">
                                        <div className="flex items-center gap-4">
                                            <div className="p-3 rounded-lg bg-primary/10">
                                                <Receipt className="w-6 h-6 text-primary" />
                                            </div>
                                            <div>
                                                <h3 className="font-semibold">Billing</h3>
                                                <p className="text-sm text-muted-foreground">Create and view receipts</p>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            </Link>
                        </div>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
