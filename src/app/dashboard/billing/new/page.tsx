'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { CONSULTATION_TYPES, PAYMENT_MODES, formatCurrency, toLocalDateString } from '@/lib/utils';
import { ArrowLeft, Loader2, Receipt, Search } from 'lucide-react';
import Link from 'next/link';

interface Patient {
    id: number;
    name: string;
    phone: string | null;
    age: number | null;
    gender: string | null;
    address: string | null;
}

export default function NewBillingPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const preselectedPatientId = searchParams.get('patient');

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [patients, setPatients] = useState<Patient[]>([]);
    const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
    const [showPatientSearch, setShowPatientSearch] = useState(!preselectedPatientId);

    const [formData, setFormData] = useState({
        consultation_types: [] as string[],
        consultancy_amount: CONSULTATION_TYPES.consultancy.defaultPrice as number,
        ecg_amount: CONSULTATION_TYPES.ecg.defaultPrice as number,
        echo_amount: CONSULTATION_TYPES.echo.defaultPrice as number,
        payment_mode: 'Cash',
        payment_status: 'Paid',
        amount_paid: 0,
        diagnosis: '',
        prescription: '',
        doctor_notes: '',
        notes: '',
        follow_up_date: '',
        follow_up_notes: '',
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

    const handleConsultationToggle = (type: string) => {
        setFormData(prev => ({
            ...prev,
            consultation_types: prev.consultation_types.includes(type)
                ? prev.consultation_types.filter(t => t !== type)
                : [...prev.consultation_types, type],
        }));
    };

    const calculateTotal = () => {
        let total = 0;
        if (formData.consultation_types.includes('consultancy')) total += formData.consultancy_amount;
        if (formData.consultation_types.includes('ecg')) total += formData.ecg_amount;
        if (formData.consultation_types.includes('echo')) total += formData.echo_amount;
        return total;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedPatient) {
            setError('Please select a patient');
            return;
        }
        if (formData.consultation_types.length === 0) {
            setError('Please select at least one consultation type');
            return;
        }

        setError('');
        setLoading(true);

        try {
            const res = await fetch('/api/receipts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    patient_id: selectedPatient.id,
                    ...formData,
                }),
            });

            if (res.ok) {
                const data = await res.json();
                router.push(`/dashboard/billing/${data.receipt.id}`);
            } else {
                const data = await res.json();
                setError(data.error || 'Failed to create receipt');
            }
        } catch {
            setError('Network error');
        } finally {
            setLoading(false);
        }
    };

    const total = calculateTotal();

    return (
        <div className="space-y-6 animate-fade-in max-w-3xl">
            <div className="flex items-center gap-4">
                <Link href="/dashboard/billing">
                    <Button variant="ghost" size="icon">
                        <ArrowLeft className="w-5 h-5" />
                    </Button>
                </Link>
                <div>
                    <h1 className="text-2xl font-bold">New Receipt</h1>
                    <p className="text-muted-foreground">Create a billing receipt</p>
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
                                    <p className="text-sm text-muted-foreground">
                                        {[selectedPatient.age && `${selectedPatient.age} yrs`, selectedPatient.gender, selectedPatient.phone]
                                            .filter(Boolean)
                                            .join(' | ')}
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        setSelectedPatient(null);
                                        setShowPatientSearch(true);
                                    }}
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
                                    <div className="border rounded-lg divide-y max-h-60 overflow-y-auto">
                                        {patients.map((patient) => (
                                            <button
                                                key={patient.id}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedPatient(patient);
                                                    setShowPatientSearch(false);
                                                    setSearchTerm('');
                                                    setPatients([]);
                                                }}
                                                className="w-full text-left p-3 hover:bg-accent/50 transition-colors"
                                            >
                                                <p className="font-medium">{patient.name}</p>
                                                <p className="text-sm text-muted-foreground">
                                                    {[patient.phone, patient.age && `${patient.age} yrs`].filter(Boolean).join(' | ')}
                                                </p>
                                            </button>
                                        ))}
                                    </div>
                                )}
                                <p className="text-sm text-muted-foreground">
                                    Patient not found?{' '}
                                    <Link href="/dashboard/patients/new" className="text-primary hover:underline">
                                        Add new patient
                                    </Link>
                                </p>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Consultation Types */}
                <Card className="mb-6">
                    <CardHeader>
                        <CardTitle>Consultation Type & Charges</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {/* Consultancy */}
                        <div className="flex items-center justify-between p-4 rounded-lg border">
                            <label className="flex items-center gap-3 cursor-pointer flex-1">
                                <input
                                    type="checkbox"
                                    checked={formData.consultation_types.includes('consultancy')}
                                    onChange={() => handleConsultationToggle('consultancy')}
                                    className="w-5 h-5 rounded border-input text-primary focus:ring-primary"
                                />
                                <span className="font-medium">Consultancy</span>
                            </label>
                            <div className="w-32">
                                <Input
                                    type="number"
                                    value={formData.consultancy_amount}
                                    onChange={(e) => setFormData(prev => ({ ...prev, consultancy_amount: parseFloat(e.target.value) || 0 }))}
                                    disabled={!formData.consultation_types.includes('consultancy')}
                                    className="text-right"
                                />
                            </div>
                        </div>

                        {/* ECG */}
                        <div className="flex items-center justify-between p-4 rounded-lg border">
                            <label className="flex items-center gap-3 cursor-pointer flex-1">
                                <input
                                    type="checkbox"
                                    checked={formData.consultation_types.includes('ecg')}
                                    onChange={() => handleConsultationToggle('ecg')}
                                    className="w-5 h-5 rounded border-input text-primary focus:ring-primary"
                                />
                                <span className="font-medium">E.C.G</span>
                            </label>
                            <div className="w-32">
                                <Input
                                    type="number"
                                    value={formData.ecg_amount}
                                    onChange={(e) => setFormData(prev => ({ ...prev, ecg_amount: parseFloat(e.target.value) || 0 }))}
                                    disabled={!formData.consultation_types.includes('ecg')}
                                    className="text-right"
                                />
                            </div>
                        </div>

                        {/* ECHO */}
                        <div className="flex items-center justify-between p-4 rounded-lg border">
                            <label className="flex items-center gap-3 cursor-pointer flex-1">
                                <input
                                    type="checkbox"
                                    checked={formData.consultation_types.includes('echo')}
                                    onChange={() => handleConsultationToggle('echo')}
                                    className="w-5 h-5 rounded border-input text-primary focus:ring-primary"
                                />
                                <span className="font-medium">E.C.H.O</span>
                            </label>
                            <div className="w-32">
                                <Input
                                    type="number"
                                    value={formData.echo_amount}
                                    onChange={(e) => setFormData(prev => ({ ...prev, echo_amount: parseFloat(e.target.value) || 0 }))}
                                    disabled={!formData.consultation_types.includes('echo')}
                                    className="text-right"
                                />
                            </div>
                        </div>

                        {/* Total */}
                        <div className="flex items-center justify-between p-4 rounded-lg bg-primary/10">
                            <span className="font-semibold text-lg">Total Amount</span>
                            <span className="font-bold text-2xl text-primary">{formatCurrency(total)}</span>
                        </div>
                    </CardContent>
                </Card>

                {/* Payment Details */}
                <Card className="mb-6">
                    <CardHeader>
                        <CardTitle>Payment Details</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Select
                                label="Payment Mode"
                                value={formData.payment_mode}
                                onChange={(e) => setFormData(prev => ({ ...prev, payment_mode: e.target.value }))}
                                options={PAYMENT_MODES.map(mode => ({ value: mode, label: mode }))}
                            />
                            <Select
                                label="Payment Status"
                                value={formData.payment_status}
                                onChange={(e) => setFormData(prev => ({ ...prev, payment_status: e.target.value }))}
                                options={[
                                    { value: 'Paid', label: 'Paid' },
                                    { value: 'Pending', label: 'Pending' },
                                    { value: 'Partial', label: 'Partial' },
                                ]}
                            />
                        </div>

                        {formData.payment_status === 'Partial' && (
                            <Input
                                label="Amount Paid"
                                type="number"
                                value={formData.amount_paid}
                                onChange={(e) => setFormData(prev => ({ ...prev, amount_paid: parseFloat(e.target.value) || 0 }))}
                                placeholder="Enter amount paid"
                            />
                        )}

                        <Textarea
                            label="Notes (Optional)"
                            value={formData.notes}
                            onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                            placeholder="Any additional notes..."
                            rows={2}
                        />
                    </CardContent>
                </Card>

                {/* Medical Notes (Optional) */}
                <Card className="mb-6">
                    <CardHeader>
                        <CardTitle>Medical Notes (Optional)</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <Textarea
                            label="Diagnosis"
                            value={formData.diagnosis}
                            onChange={(e) => setFormData(prev => ({ ...prev, diagnosis: e.target.value }))}
                            placeholder="Enter diagnosis..."
                            rows={2}
                        />
                        <Textarea
                            label="Prescription"
                            value={formData.prescription}
                            onChange={(e) => setFormData(prev => ({ ...prev, prescription: e.target.value }))}
                            placeholder="Enter prescription..."
                            rows={3}
                        />
                        
                        <div className="border-t pt-4 mt-4">
                            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Follow-up Scheduling</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Input
                                    label="Follow-up Date (Optional)"
                                    type="date"
                                    value={formData.follow_up_date}
                                    onChange={(e) => setFormData(prev => ({ ...prev, follow_up_date: e.target.value }))}
                                    min={toLocalDateString(new Date())}
                                />
                                <Textarea
                                    label="Follow-up Notes"
                                    value={formData.follow_up_notes}
                                    onChange={(e) => setFormData(prev => ({ ...prev, follow_up_notes: e.target.value }))}
                                    placeholder="Reason for follow-up, instructions, etc."
                                    rows={2}
                                />
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Submit */}
                <div className="flex justify-end gap-3">
                    <Link href="/dashboard/billing">
                        <Button type="button" variant="outline">Cancel</Button>
                    </Link>
                    <Button type="submit" disabled={loading}>
                        {loading ? (
                            <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                Creating...
                            </>
                        ) : (
                            <>
                                <Receipt className="w-4 h-4 mr-2" />
                                Create Receipt
                            </>
                        )}
                    </Button>
                </div>
            </form>
        </div>
    );
}
