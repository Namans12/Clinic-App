'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { formatCurrency, toLocalDateString } from '@/lib/utils';
import {
    IndianRupee,
    Users,
    Receipt,
    TrendingUp,
    Activity,
    Calendar,
} from 'lucide-react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    PieChart,
    Pie,
    Cell,
    LineChart,
    Line,
} from 'recharts';
import { useRouter } from 'next/navigation';

interface ReportData {
    period: string;
    earnings: {
        total_earnings: number;
        amount_collected: number;
        amount_pending: number;
        receipt_count: number;
    };
    patients: { patient_count: number };
    consultationBreakdown: {
        consultancy_total: number;
        ecg_total: number;
        echo_total: number;
        consultancy_count: number;
        ecg_count: number;
        echo_count: number;
    };
    dailyEarnings: Array<{ date: string; earnings: number; visits: number }>;
    monthlyEarnings: Array<{ month: string; earnings: number; visits: number }>;
    totalStats: {
        total_patients: number;
        total_revenue: number;
        total_receipts: number;
    };
    paymentBreakdown: Array<{ payment_mode: string; count: number; total: number }>;
}

const COLORS = ['#dc2626', '#f97316', '#eab308'];

export default function ReportsPage() {
    const { user } = useAuth();
    const router = useRouter();
    const [data, setData] = useState<ReportData | null>(null);
    const [period, setPeriod] = useState('week');
    const [loading, setLoading] = useState(true);
    const [startDate, setStartDate] = useState(() => {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        return toLocalDateString(d);
    });
    const [endDate, setEndDate] = useState(() => toLocalDateString(new Date()));

    // Calculate dynamic chart title based on date range
    const getChartTitle = () => {
        if (period === 'custom') {
            const start = new Date(startDate);
            const end = new Date(endDate);
            const diffDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
            if (diffDays === 1) return 'Daily Earnings (1 Day)';
            return `Daily Earnings (${diffDays} Days)`;
        }
        switch (period) {
            case 'today': return 'Daily Earnings (Today)';
            case 'week': return 'Daily Earnings (Last 7 Days)';
            case 'month': return 'Daily Earnings (Last 30 Days)';
            case 'year': return 'Daily Earnings (Last 365 Days)';
            default: return 'Daily Earnings';
        }
    };

    useEffect(() => {
        if (user && user.role !== 'doctor') {
            router.push('/dashboard');
            return;
        }

        const fetchReports = async () => {
            setLoading(true);
            try {
                let url = `/api/reports?period=${period}`;
                if (period === 'custom') {
                    url = `/api/reports?period=custom&startDate=${startDate}&endDate=${endDate}`;
                }
                const res = await fetch(url);
                if (res.ok) {
                    const reportData = await res.json();
                    setData(reportData);
                }
            } catch (error) {
                console.error('Failed to fetch reports:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchReports();
    }, [period, startDate, endDate, user, router]);

    if (!user || user.role !== 'doctor') {
        return null;
    }

    const pieData = data ? [
        { name: 'Consultancy', value: data.consultationBreakdown.consultancy_total, count: data.consultationBreakdown.consultancy_count },
        { name: 'E.C.G', value: data.consultationBreakdown.ecg_total, count: data.consultationBreakdown.ecg_count },
        { name: 'E.C.H.O', value: data.consultationBreakdown.echo_total, count: data.consultationBreakdown.echo_count },
    ].filter(item => item.value > 0) : [];

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold">Reports & Analytics</h1>
                    <p className="text-muted-foreground">View clinic performance and earnings</p>
                </div>
                <div className="flex items-center gap-3">
                    {period === 'custom' && (
                        <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1">
                                <Calendar className="w-4 h-4 text-muted-foreground" />
                                <input
                                    type="date"
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    className="px-2 py-1.5 rounded-md border border-input bg-background text-sm"
                                />
                            </div>
                            <span className="text-muted-foreground">to</span>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="px-2 py-1.5 rounded-md border border-input bg-background text-sm"
                            />
                        </div>
                    )}
                    <Select
                        value={period}
                        onChange={(e) => setPeriod(e.target.value)}
                        options={[
                            { value: 'today', label: 'Today' },
                            { value: 'week', label: 'Last 7 Days' },
                            { value: 'month', label: 'Last 30 Days' },
                            { value: 'year', label: 'Last Year' },
                            { value: 'custom', label: 'Custom Range' },
                        ]}
                        className="w-40"
                    />
                </div>
            </div>

            {loading ? (
                <div className="text-center py-12 text-muted-foreground">Loading reports...</div>
            ) : data ? (
                <>
                    {/* Summary Cards */}
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        <Card className="card-hover">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-sm font-medium">Total Earnings</CardTitle>
                                <IndianRupee className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold text-primary">
                                    {formatCurrency(data.earnings.total_earnings)}
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    Collected: {formatCurrency(data.earnings.amount_collected)}
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="card-hover">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-sm font-medium">Patients Seen</CardTitle>
                                <Users className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">{data.patients.patient_count}</div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    {data.totalStats.total_patients} total patients
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="card-hover">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-sm font-medium">Receipts</CardTitle>
                                <Receipt className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">{data.earnings.receipt_count}</div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    {data.totalStats.total_receipts} total receipts
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="card-hover">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-sm font-medium">Pending Amount</CardTitle>
                                <TrendingUp className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold text-yellow-600">
                                    {formatCurrency(data.earnings.amount_pending)}
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    To be collected
                                </p>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Charts */}
                    <div className="grid gap-6 lg:grid-cols-2">
                        {/* Daily Earnings Chart */}
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <TrendingUp className="w-5 h-5" />
                                    {getChartTitle()}
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                {data.dailyEarnings.length > 0 ? (
                                    <ResponsiveContainer width="100%" height={300}>
                                        <BarChart data={data.dailyEarnings}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis
                                                dataKey="date"
                                                tickFormatter={(value) => new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                                            />
                                            <YAxis tickFormatter={(value) => `₹${value}`} />
                                            <Tooltip
                                                formatter={(value) => [formatCurrency(value as number), 'Earnings']}
                                                labelFormatter={(label) => new Date(label).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                            />
                                            <Bar dataKey="earnings" fill="#dc2626" radius={[4, 4, 0, 0]} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                                        No data available
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Consultation Breakdown */}
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Activity className="w-5 h-5" />
                                    Consultation Breakdown
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                {pieData.length > 0 ? (
                                    <div className="flex items-center">
                                        <ResponsiveContainer width="50%" height={300}>
                                            <PieChart>
                                                <Pie
                                                    data={pieData}
                                                    cx="50%"
                                                    cy="50%"
                                                    innerRadius={60}
                                                    outerRadius={100}
                                                    paddingAngle={5}
                                                    dataKey="value"
                                                >
                                                    {pieData.map((entry, index) => (
                                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                    ))}
                                                </Pie>
                                                <Tooltip formatter={(value) => formatCurrency(value as number)} />
                                            </PieChart>
                                        </ResponsiveContainer>
                                        <div className="flex-1 space-y-3">
                                            {pieData.map((entry, index) => (
                                                <div key={entry.name} className="flex items-center gap-3">
                                                    <div
                                                        className="w-4 h-4 rounded"
                                                        style={{ backgroundColor: COLORS[index % COLORS.length] }}
                                                    />
                                                    <div className="flex-1">
                                                        <p className="font-medium">{entry.name}</p>
                                                        <p className="text-sm text-muted-foreground">
                                                            {formatCurrency(entry.value)} ({entry.count} sessions)
                                                        </p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                                        No data available
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Monthly Trends */}
                        <Card className="lg:col-span-2">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <TrendingUp className="w-5 h-5" />
                                    Monthly Earnings Trend
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                {data.monthlyEarnings.length > 0 ? (
                                    <ResponsiveContainer width="100%" height={300}>
                                        <LineChart data={data.monthlyEarnings}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis
                                                dataKey="month"
                                                tickFormatter={(value) => {
                                                    const [year, month] = value.split('-');
                                                    return new Date(parseInt(year), parseInt(month) - 1).toLocaleDateString('en-IN', { month: 'short' });
                                                }}
                                            />
                                            <YAxis tickFormatter={(value) => `₹${value}`} />
                                            <Tooltip
                                                formatter={(value, name) => [
                                                    name === 'earnings' ? formatCurrency(value as number) : value,
                                                    name === 'earnings' ? 'Earnings' : 'Visits'
                                                ]}
                                            />
                                            <Line
                                                type="monotone"
                                                dataKey="earnings"
                                                stroke="#dc2626"
                                                strokeWidth={2}
                                                dot={{ fill: '#dc2626' }}
                                            />
                                        </LineChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                                        No data available
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Payment Methods */}
                        {data.paymentBreakdown && data.paymentBreakdown.length > 0 && (
                            <Card className="lg:col-span-2">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <Receipt className="w-5 h-5" />
                                        Payment Methods
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                        {data.paymentBreakdown.map((item) => (
                                            <div key={item.payment_mode} className="rounded-lg border bg-muted/30 p-4">
                                                <p className="text-sm font-medium text-muted-foreground">{item.payment_mode || 'N/A'}</p>
                                                <p className="text-xl font-bold mt-1">{formatCurrency(item.total)}</p>
                                                <p className="text-xs text-muted-foreground mt-0.5">{item.count} receipt{item.count !== 1 ? 's' : ''}</p>
                                            </div>
                                        ))}
                                    </div>
                                </CardContent>
                            </Card>
                        )}
                    </div>
                </>
            ) : (
                <div className="text-center py-12 text-muted-foreground">Failed to load reports</div>
            )}
        </div>
    );
}
