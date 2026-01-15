'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { formatDate } from '@/lib/utils';
import { Plus, Calendar, ChevronLeft, ChevronRight, Clock, Phone, User } from 'lucide-react';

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
}

export default function AppointmentsPage() {
    const [appointments, setAppointments] = useState<Appointment[]>([]);
    const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
    const [loading, setLoading] = useState(true);

    const fetchAppointments = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch(`/api/appointments?date=${selectedDate}`);
            if (res.ok) {
                const data = await res.json();
                setAppointments(data.appointments);
            }
        } catch (error) {
            console.error('Failed to fetch appointments:', error);
        } finally {
            setLoading(false);
        }
    }, [selectedDate]);

    useEffect(() => {
        fetchAppointments();
    }, [fetchAppointments]);

    const changeDate = (days: number) => {
        const date = new Date(selectedDate);
        date.setDate(date.getDate() + days);
        setSelectedDate(date.toISOString().split('T')[0]);
    };

    const updateAppointmentStatus = async (id: number, status: string) => {
        try {
            const res = await fetch(`/api/appointments/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status }),
            });
            if (res.ok) {
                fetchAppointments();
            }
        } catch (error) {
            console.error('Failed to update appointment:', error);
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'Scheduled': return 'secondary';
            case 'Completed': return 'success';
            case 'Cancelled': return 'destructive';
            case 'No-show': return 'warning';
            default: return 'secondary';
        }
    };

    const isToday = selectedDate === new Date().toISOString().split('T')[0];

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold">Appointments</h1>
                    <p className="text-muted-foreground">Manage patient appointments</p>
                </div>
                <Link href="/dashboard/appointments/new">
                    <Button className="gap-2">
                        <Plus className="w-4 h-4" />
                        Book Appointment
                    </Button>
                </Link>
            </div>

            {/* Date Navigation */}
            <Card>
                <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                        <Button variant="outline" size="icon" onClick={() => changeDate(-1)}>
                            <ChevronLeft className="w-4 h-4" />
                        </Button>
                        <div className="flex items-center gap-4">
                            <Input
                                type="date"
                                value={selectedDate}
                                onChange={(e) => setSelectedDate(e.target.value)}
                                className="w-40"
                            />
                            <div className="text-center">
                                <p className="font-semibold text-lg">{formatDate(selectedDate)}</p>
                                {isToday && <Badge variant="default">Today</Badge>}
                            </div>
                        </div>
                        <Button variant="outline" size="icon" onClick={() => changeDate(1)}>
                            <ChevronRight className="w-4 h-4" />
                        </Button>
                    </div>
                </CardContent>
            </Card>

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
                            <p>No appointments scheduled for this day.</p>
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
                                        <div className="flex items-center justify-center w-12 h-12 rounded-lg bg-primary/10 text-primary">
                                            <Clock className="w-6 h-6" />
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
                                                {appointment.appointment_time && (
                                                    <span className="flex items-center gap-1">
                                                        <Clock className="w-3 h-3" />
                                                        {appointment.appointment_time}
                                                    </span>
                                                )}
                                                {appointment.patient_phone && (
                                                    <span className="flex items-center gap-1">
                                                        <Phone className="w-3 h-3" />
                                                        {appointment.patient_phone}
                                                    </span>
                                                )}
                                                {appointment.consultation_type && (
                                                    <span>{appointment.consultation_type}</span>
                                                )}
                                            </div>
                                            {appointment.notes && (
                                                <p className="text-sm text-muted-foreground mt-2">{appointment.notes}</p>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex flex-col gap-2">
                                        {appointment.status === 'Scheduled' && (
                                            <>
                                                <Button
                                                    size="sm"
                                                    onClick={() => updateAppointmentStatus(appointment.id, 'Completed')}
                                                >
                                                    Complete
                                                </Button>
                                                <Link href={`/dashboard/billing/new?patient=${appointment.patient_id}`}>
                                                    <Button size="sm" variant="outline" className="w-full">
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
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    ))
                )}
            </div>

            {/* Stats */}
            {!loading && appointments.length > 0 && (
                <div className="grid gap-4 grid-cols-2 sm:grid-cols-4">
                    <Card>
                        <CardContent className="pt-6 text-center">
                            <p className="text-2xl font-bold">{appointments.length}</p>
                            <p className="text-sm text-muted-foreground">Total</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="pt-6 text-center">
                            <p className="text-2xl font-bold">{appointments.filter(a => a.status === 'Scheduled').length}</p>
                            <p className="text-sm text-muted-foreground">Scheduled</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="pt-6 text-center">
                            <p className="text-2xl font-bold text-green-600">{appointments.filter(a => a.status === 'Completed').length}</p>
                            <p className="text-sm text-muted-foreground">Completed</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="pt-6 text-center">
                            <p className="text-2xl font-bold text-yellow-600">{appointments.filter(a => a.status === 'No-show').length}</p>
                            <p className="text-sm text-muted-foreground">No-show</p>
                        </CardContent>
                    </Card>
                </div>
            )}
        </div>
    );
}
