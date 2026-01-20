'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { formatDate } from '@/lib/utils';
import { Plus, Calendar, Clock, Phone, Download, Filter, X, Search } from 'lucide-react';

interface Appointment {
    id: number;
    patient_id: number;
    patient_name: string;
    patient_phone: string;
    appointment_date: string;
    appointment_time: string | null;
    consultation_type: string | null;
    status: string;
    notes: string | null;
    created_at: string;
}

export default function AppointmentsPage() {
    const [appointments, setAppointments] = useState<Appointment[]>([]);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);

    // Filter states
    const [showFilters, setShowFilters] = useState(false);
    const [status, setStatus] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [sortBy, setSortBy] = useState('appointment_date');

    const hasActiveFilters = status || startDate || endDate;

    const clearFilters = () => {
        setStatus('');
        setStartDate('');
        setEndDate('');
        setSortBy('appointment_date');
    };

    const fetchAppointments = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (search) params.set('search', search);
            if (status) params.set('status', status);
            if (startDate) params.set('startDate', startDate);
            if (endDate) params.set('endDate', endDate);
            params.set('sortBy', sortBy);

            const res = await fetch(`/api/appointments?${params}`);
            if (res.ok) {
                const data = await res.json();
                setAppointments(data.appointments);
            }
        } catch (error) {
            console.error('Failed to fetch appointments:', error);
        } finally {
            setLoading(false);
        }
    }, [search, status, startDate, endDate, sortBy]);

    useEffect(() => {
        const debounce = setTimeout(() => {
            fetchAppointments();
        }, 300);

        return () => clearTimeout(debounce);
    }, [fetchAppointments]);

    const handleExport = async () => {
        try {
            const params = new URLSearchParams();
            if (search) params.set('search', search);
            if (status) params.set('status', status);
            if (startDate) params.set('startDate', startDate);
            if (endDate) params.set('endDate', endDate);
            params.set('export', 'true');

            window.location.href = `/api/appointments?${params.toString()}`;
        } catch (error) {
            console.error('Export failed:', error);
        }
    };

    const updateAppointmentStatus = async (id: number, newStatus: string) => {
        try {
            const res = await fetch(`/api/appointments/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: newStatus }),
            });
            if (res.ok) {
                await fetchAppointments();
            } else {
                const error = await res.json();
                alert(`Failed to update status: ${error.error || 'Unknown error'}`);
            }
        } catch (error) {
            console.error('Failed to update appointment:', error);
            alert('Failed to update appointment status. Please try again.');
        }
    };

    const setDatePreset = (days: number | 'all' | 'today' | 'upcoming') => {
        if (days === 'all') {
            setStartDate('');
            setEndDate('');
            return;
        }
        if (days === 'today') {
            const today = new Date().toISOString().split('T')[0];
            setStartDate(today);
            setEndDate(today);
            return;
        }
        if (days === 'upcoming') {
            const today = new Date();
            const future = new Date();
            future.setDate(today.getDate() + 30);
            setStartDate(today.toISOString().split('T')[0]);
            setEndDate(future.toISOString().split('T')[0]);
            return;
        }
        const end = new Date();
        const start = new Date();
        start.setDate(end.getDate() - days);

        setEndDate(end.toISOString().split('T')[0]);
        setStartDate(start.toISOString().split('T')[0]);
    };

    const getStatusColor = (appointmentStatus: string) => {
        switch (appointmentStatus) {
            case 'Scheduled': return 'secondary';
            case 'Completed': return 'success';
            case 'Cancelled': return 'destructive';
            case 'No-show': return 'warning';
            default: return 'secondary';
        }
    };

    const formatTime = (timeStr: string | null) => {
        if (!timeStr) return '';
        try {
            const [hours, minutes] = timeStr.split(':');
            const h = parseInt(hours);
            const ampm = h >= 12 ? 'PM' : 'AM';
            const hour12 = h % 12 || 12;
            return `${hour12}:${minutes} ${ampm}`;
        } catch {
            return timeStr;
        }
    };

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold">Appointments</h1>
                    <p className="text-muted-foreground">Manage patient appointments</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={handleExport} className="gap-2">
                        <Download className="w-4 h-4" />
                        Export
                    </Button>
                    <Link href="/dashboard/appointments/new">
                        <Button className="gap-2">
                            <Plus className="w-4 h-4" />
                            Book Appointment
                        </Button>
                    </Link>
                </div>
            </div>

            {/* Search and Filter Toggle */}
            <div className="flex gap-2">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                        placeholder="Search by patient name or phone..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="pl-10"
                    />
                </div>
                <div className="flex gap-2">
                    <Select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        options={[
                            { value: 'appointment_date', label: 'By Date' },
                            { value: 'created_at', label: 'Recently Added' },
                            { value: 'patient_name', label: 'Patient Name' },
                        ]}
                        className="w-[160px]"
                    />
                    <Button
                        variant={showFilters ? "default" : "outline"}
                        onClick={() => setShowFilters(!showFilters)}
                        className="gap-2"
                    >
                        <Filter className="w-4 h-4" />
                        Filters
                        {hasActiveFilters && <Badge variant="secondary" className="ml-1">Active</Badge>}
                    </Button>
                </div>
            </div>

            {/* Filter Panel */}
            {showFilters && (
                <Card>
                    <CardContent className="pt-4">
                        <div className="flex flex-wrap items-end gap-4">
                            {/* Status Filter */}
                            <div className="space-y-1">
                                <label className="text-sm font-medium">Status</label>
                                <Select
                                    value={status}
                                    onChange={(e) => setStatus(e.target.value)}
                                    options={[
                                        { value: '', label: 'All' },
                                        { value: 'Scheduled', label: 'Scheduled' },
                                        { value: 'Completed', label: 'Completed' },
                                        { value: 'Cancelled', label: 'Cancelled' },
                                        { value: 'No-show', label: 'No-show' },
                                    ]}
                                    className="w-36"
                                />
                            </div>

                            {/* Date Presets */}
                            <div className="w-full sm:w-auto space-x-2 pb-2">
                                <Button variant="outline" size="sm" onClick={() => setDatePreset('today')} className="text-xs h-8">Today</Button>
                                <Button variant="outline" size="sm" onClick={() => setDatePreset('upcoming')} className="text-xs h-8">Upcoming 30d</Button>
                                <Button variant="outline" size="sm" onClick={() => setDatePreset(7)} className="text-xs h-8">Last 7d</Button>
                                <Button variant="outline" size="sm" onClick={() => setDatePreset(30)} className="text-xs h-8">Last 30d</Button>
                                <Button variant="outline" size="sm" onClick={() => setDatePreset('all')} className="text-xs h-8">All Time</Button>
                            </div>

                            {/* Date Range Filter */}
                            <div className="flex items-end gap-2">
                                <div className="space-y-1">
                                    <label className="text-sm font-medium flex items-center gap-1">
                                        <Calendar className="w-3 h-3" />
                                        Date Range
                                    </label>
                                    <input
                                        type="date"
                                        value={startDate}
                                        onChange={(e) => setStartDate(e.target.value)}
                                        className="px-3 py-2 rounded-md border border-input bg-background text-sm h-10"
                                    />
                                </div>
                                <span className="text-sm text-muted-foreground pb-2.5">to</span>
                                <input
                                    type="date"
                                    value={endDate}
                                    onChange={(e) => setEndDate(e.target.value)}
                                    className="px-3 py-2 rounded-md border border-input bg-background text-sm h-10"
                                />
                            </div>

                            {/* Clear Filters */}
                            {hasActiveFilters && (
                                <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-1 text-muted-foreground">
                                    <X className="w-4 h-4" />
                                    Clear
                                </Button>
                            )}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Results Summary */}
            <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>Showing {appointments.length} appointment{appointments.length !== 1 ? 's' : ''}</span>
                {!loading && appointments.length > 0 && (
                    <div className="flex gap-4">
                        <span className="flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                            {appointments.filter(a => a.status === 'Scheduled').length} Scheduled
                        </span>
                        <span className="flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-green-500"></span>
                            {appointments.filter(a => a.status === 'Completed').length} Completed
                        </span>
                        <span className="flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-yellow-500"></span>
                            {appointments.filter(a => a.status === 'No-show').length} No-show
                        </span>
                    </div>
                )}
            </div>

            {/* Appointments List */}
            <div className="space-y-3">
                {loading ? (
                    <Card>
                        <CardContent className="py-8 text-center text-muted-foreground">
                            Loading appointments...
                        </CardContent>
                    </Card>
                ) : appointments.length === 0 ? (
                    <Card>
                        <CardContent className="py-8 text-center text-muted-foreground">
                            <Calendar className="w-12 h-12 mx-auto mb-4 opacity-50" />
                            <p>No appointments found.</p>
                            <Link href="/dashboard/appointments/new">
                                <Button variant="outline" className="mt-4">Book an Appointment</Button>
                            </Link>
                        </CardContent>
                    </Card>
                ) : (
                    appointments.map((appointment) => (
                        <Card key={appointment.id} className="card-hover">
                            <CardContent className="p-4">
                                <div className="flex items-start justify-between gap-4">
                                    <div className="flex items-start gap-4">
                                        <div className="flex items-center justify-center w-12 h-12 rounded-lg bg-primary/10 text-primary flex-col">
                                            <span className="text-xs font-medium">{new Date(appointment.appointment_date).toLocaleDateString('en-IN', { day: '2-digit' })}</span>
                                            <span className="text-[10px] uppercase">{new Date(appointment.appointment_date).toLocaleDateString('en-IN', { month: 'short' })}</span>
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <Link href={`/dashboard/patients/${appointment.patient_id}`}>
                                                    <h3 className="font-semibold hover:text-primary">{appointment.patient_name}</h3>
                                                </Link>
                                                <Badge variant={getStatusColor(appointment.status) as 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning'}>
                                                    {appointment.status}
                                                </Badge>
                                            </div>
                                            <div className="flex items-center gap-4 text-sm text-muted-foreground mt-1">
                                                <span className="flex items-center gap-1">
                                                    <Calendar className="w-3 h-3" />
                                                    {formatDate(appointment.appointment_date)}
                                                </span>
                                                {appointment.appointment_time && (
                                                    <span className="flex items-center gap-1">
                                                        <Clock className="w-3 h-3" />
                                                        {formatTime(appointment.appointment_time)}
                                                    </span>
                                                )}
                                                {appointment.patient_phone && (
                                                    <span className="flex items-center gap-1">
                                                        <Phone className="w-3 h-3" />
                                                        +91 {appointment.patient_phone}
                                                    </span>
                                                )}
                                                {appointment.consultation_type && (
                                                    <span className="capitalize">{appointment.consultation_type}</span>
                                                )}
                                            </div>
                                            {appointment.notes && (
                                                <p className="text-sm text-muted-foreground mt-2 italic">{appointment.notes}</p>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        {appointment.status === 'Scheduled' && (
                                            <>
                                                <Button
                                                    size="sm"
                                                    onClick={() => updateAppointmentStatus(appointment.id, 'Completed')}
                                                >
                                                    Complete
                                                </Button>
                                                <Link href={`/dashboard/billing/new?patient=${appointment.patient_id}`}>
                                                    <Button size="sm" variant="outline">
                                                        Bill
                                                    </Button>
                                                </Link>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => updateAppointmentStatus(appointment.id, 'No-show')}
                                                >
                                                    No-show
                                                </Button>
                                            </>
                                        )}
                                        {appointment.status === 'Completed' && (
                                            <Link href={`/dashboard/patients/${appointment.patient_id}`}>
                                                <Button size="sm" variant="outline">
                                                    View Patient
                                                </Button>
                                            </Link>
                                        )}
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    ))
                )}
            </div>
        </div>
    );
}
