'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { ArrowLeft, Loader2, Calendar, Search } from 'lucide-react';
import Link from 'next/link';
import { toLocalDateString } from '@/lib/utils';

interface Patient {
    id: number;
    name: string;
    phone: string | null;
}

export default function NewAppointmentPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const preselectedPatientId = searchParams.get('patient');

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [patients, setPatients] = useState<Patient[]>([]);
    const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);

    // Get today's date as default
    const today = new Date();
    const defaultDate = toLocalDateString(today);

    // Get next rounded time (round to next 30-min or hour)
    const getDefaultTime = () => {
        const now = new Date();
        const minutes = now.getMinutes();
        
        if (minutes < 30) {
            // Round to 30 minutes
            now.setMinutes(30);
        } else {
            // Round to next hour
            now.setHours(now.getHours() + 1);
            now.setMinutes(0);
        }
        
        const hours = now.getHours().toString().padStart(2, '0');
        const mins = now.getMinutes().toString().padStart(2, '0');
        return `${hours}:${mins}`;
    };

    const [formData, setFormData] = useState({
        appointment_date: defaultDate,
        appointment_time: getDefaultTime(),
        consultation_type: 'Consultancy',
        notes: '',
    });

    // Fetch preselected patient
    useEffect(() => {
        if (preselectedPatientId) {
            fetch(`/api/patients/${preselectedPatientId}`)
                .then(res => res.json())
                .then(data => {
                    if (data.patient) {
                        setSelectedPatient(data.patient);
                    }
                });
        }
    }, [preselectedPatientId]);

    // Search patients
    useEffect(() => {
        if (!searchTerm) {
            setPatients([]);
            return;
        }

        const debounce = setTimeout(async () => {
            try {
                const res = await fetch(`/api/patients?search=${encodeURIComponent(searchTerm)}&limit=10`);
                if (res.ok) {
                    const data = await res.json();
                    setPatients(data.patients);
                }
            } catch (error) {
                console.error('Failed to search patients:', error);
            }
        }, 300);

        return () => clearTimeout(debounce);
    }, [searchTerm]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedPatient) {
            setError('Please select a patient');
            return;
        }

        setError('');
        setLoading(true);

        try {
            const res = await fetch('/api/appointments', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    patient_id: selectedPatient.id,
                    ...formData,
                }),
            });

            if (res.ok) {
                router.push('/dashboard/appointments');
            } else {
                const data = await res.json();
                setError(data.error || 'Failed to create appointment');
            }
        } catch {
            setError('Network error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6 animate-fade-in max-w-xl">
            <div className="flex items-center gap-4">
                <Link href="/dashboard/appointments">
                    <Button variant="ghost" size="icon">
                        <ArrowLeft className="w-5 h-5" />
                    </Button>
                </Link>
                <div>
                    <h1 className="text-2xl font-bold">Book Appointment</h1>
                    <p className="text-muted-foreground">Schedule a new appointment</p>
                </div>
            </div>

            <form onSubmit={handleSubmit}>
                {error && (
                    <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm mb-4">
                        {error}
                    </div>
                )}

                {/* Patient Selection */}
                <Card className="mb-6">
                    <CardHeader>
                        <CardTitle>Patient</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {selectedPatient ? (
                            <div className="flex items-center justify-between p-4 rounded-lg bg-accent/50">
                                <div>
                                    <p className="font-semibold">{selectedPatient.name}</p>
                                    {selectedPatient.phone && (
                                        <p className="text-sm text-muted-foreground">{selectedPatient.phone}</p>
                                    )}
                                </div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setSelectedPatient(null)}
                                >
                                    Change
                                </Button>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                    <Input
                                        placeholder="Search patient by name or phone..."
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        className="pl-10"
                                    />
                                </div>
                                {patients.length > 0 && (
                                    <div className="border rounded-lg divide-y max-h-48 overflow-y-auto">
                                        {patients.map((patient) => (
                                            <button
                                                key={patient.id}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedPatient(patient);
                                                    setSearchTerm('');
                                                    setPatients([]);
                                                }}
                                                className="w-full text-left p-3 hover:bg-accent/50 transition-colors"
                                            >
                                                <p className="font-medium">{patient.name}</p>
                                                {patient.phone && (
                                                    <p className="text-sm text-muted-foreground">{patient.phone}</p>
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Appointment Details */}
                <Card className="mb-6">
                    <CardHeader>
                        <CardTitle>Appointment Details</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input
                                label="Date"
                                type="date"
                                value={formData.appointment_date}
                                onChange={(e) => setFormData(prev => ({ ...prev, appointment_date: e.target.value }))}
                                min={toLocalDateString(new Date())}
                                required
                            />
                            <Input
                                label="Time"
                                type="time"
                                value={formData.appointment_time}
                                onChange={(e) => setFormData(prev => ({ ...prev, appointment_time: e.target.value }))}
                            />
                        </div>

                        <Select
                            label="Consultation Type"
                            value={formData.consultation_type}
                            onChange={(e) => setFormData(prev => ({ ...prev, consultation_type: e.target.value }))}
                            options={[
                                { value: 'Consultancy', label: 'Consultancy' },
                                { value: 'E.C.G', label: 'E.C.G' },
                                { value: 'E.C.H.O', label: 'E.C.H.O' },
                                { value: 'Follow-up', label: 'Follow-up' },
                            ]}
                        />

                        <Textarea
                            label="Notes (Optional)"
                            value={formData.notes}
                            onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                            placeholder="Any notes about this appointment..."
                            rows={3}
                        />
                    </CardContent>
                </Card>

                {/* Submit */}
                <div className="flex justify-end gap-3">
                    <Link href="/dashboard/appointments">
                        <Button type="button" variant="outline">Cancel</Button>
                    </Link>
                    <Button type="submit" disabled={loading}>
                        {loading ? (
                            <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                Booking...
                            </>
                        ) : (
                            <>
                                <Calendar className="w-4 h-4 mr-2" />
                                Book Appointment
                            </>
                        )}
                    </Button>
                </div>
            </form>
        </div>
    );
}
