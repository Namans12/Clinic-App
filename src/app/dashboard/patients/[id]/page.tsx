'use client';

import { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatDate, formatDateTime, formatCurrency } from '@/lib/utils';
import {
    ArrowLeft,
    Edit,
    Trash2,
    Receipt,
    Calendar,
    Phone,
    MapPin,
    User,
    Heart,
    AlertCircle,
    GitMerge,
    Loader2,
    Search,
} from 'lucide-react';
import { Input } from '@/components/ui/input';

interface Patient {
    id: number;
    first_name: string;
    middle_name: string | null;
    last_name: string;
    name: string;
    age: number | null;
    gender: string | null;
    phone: string | null;
    address_line1: string | null;
    address_line2: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
    address: string | null;
    blood_group: string | null;
    allergies: string | null;
    chronic_conditions: string | null;
    emergency_contact_name: string | null;
    emergency_contact_relation: string | null;
    emergency_contact_phone: string | null;
    notes: string | null;
    created_at: string;
}

interface Visit {
    id: number;
    consultation_types: string;
    diagnosis: string | null;
    visit_date: string;
    receipt_no: string;
    total_amount: number;
    payment_status: string;
}

interface MergeCandidate {
    id: number;
    name: string;
    first_name: string;
    last_name: string;
    age: number | null;
    gender: string | null;
    phone: string | null;
    city: string | null;
}

export default function PatientDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const router = useRouter();
    const { user } = useAuth();
    const [patient, setPatient] = useState<Patient | null>(null);
    const [visits, setVisits] = useState<Visit[]>([]);
    const [loading, setLoading] = useState(true);
    const [deleting, setDeleting] = useState(false);
    
    // Merge states
    const [showMergeDialog, setShowMergeDialog] = useState(false);
    const [mergeSearch, setMergeSearch] = useState('');
    const [mergeCandidates, setMergeCandidates] = useState<MergeCandidate[]>([]);
    const [searchingMerge, setSearchingMerge] = useState(false);
    const [selectedMergePatient, setSelectedMergePatient] = useState<MergeCandidate | null>(null);
    const [merging, setMerging] = useState(false);

    useEffect(() => {
        const fetchPatient = async () => {
            try {
                const res = await fetch(`/api/patients/${id}`);
                if (res.ok) {
                    const data = await res.json();
                    setPatient(data.patient);
                    setVisits(data.visits || []);
                } else if (res.status === 404) {
                    router.push('/dashboard/patients');
                }
            } catch (error) {
                console.error('Failed to fetch patient:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchPatient();
    }, [id, router]);

    const handleDelete = async () => {
        if (!confirm('Are you sure you want to delete this patient? This action cannot be undone.')) {
            return;
        }

        setDeleting(true);
        try {
            const res = await fetch(`/api/patients/${id}`, { method: 'DELETE' });
            if (res.ok) {
                router.push('/dashboard/patients');
            } else {
                alert('Failed to delete patient');
            }
        } catch {
            alert('Network error');
        } finally {
            setDeleting(false);
        }
    };

    // Merge patient search
    const searchMergeCandidates = async (searchTerm: string) => {
        if (searchTerm.length < 2) {
            setMergeCandidates([]);
            return;
        }

        setSearchingMerge(true);
        try {
            const res = await fetch(`/api/patients?search=${encodeURIComponent(searchTerm)}&limit=10`);
            if (res.ok) {
                const data = await res.json();
                // Filter out current patient
                setMergeCandidates(data.patients.filter((p: MergeCandidate) => p.id !== parseInt(id)));
            }
        } catch {
            // Silent fail
        } finally {
            setSearchingMerge(false);
        }
    };

    // Handle merge
    const handleMerge = async () => {
        if (!selectedMergePatient) return;

        const confirmMsg = `This will merge "${selectedMergePatient.name}" INTO "${patient?.name}". All visits, receipts, and appointments from ${selectedMergePatient.name} will be transferred to ${patient?.name}. ${selectedMergePatient.name}'s record will be deleted. Continue?`;
        
        if (!confirm(confirmMsg)) return;

        setMerging(true);
        try {
            const res = await fetch('/api/patients/merge', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    primaryPatientId: parseInt(id),
                    secondaryPatientId: selectedMergePatient.id
                })
            });

            if (res.ok) {
                setShowMergeDialog(false);
                setSelectedMergePatient(null);
                setMergeSearch('');
                // Refresh patient data
                const patientRes = await fetch(`/api/patients/${id}`);
                if (patientRes.ok) {
                    const data = await patientRes.json();
                    setPatient(data.patient);
                    setVisits(data.visits || []);
                }
                alert('Patients merged successfully!');
            } else {
                const data = await res.json();
                alert(data.error || 'Failed to merge patients');
            }
        } catch {
            alert('Network error');
        } finally {
            setMerging(false);
        }
    };

    const formatPhoneDisplay = (phone: string | null) => {
        if (!phone) return null;
        return `+91 ${phone}`;
    };

    const getFullAddress = (p: Patient) => {
        const parts = [];
        if (p.address_line1) parts.push(p.address_line1);
        if (p.address_line2) parts.push(p.address_line2);
        if (p.city) parts.push(p.city);
        if (p.state && p.pincode) {
            parts.push(`${p.state} - ${p.pincode}`);
        } else if (p.state) {
            parts.push(p.state);
        } else if (p.pincode) {
            parts.push(p.pincode);
        }
        return parts.join(', ');
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-12">
                <div className="animate-pulse text-muted-foreground">Loading patient...</div>
            </div>
        );
    }

    if (!patient) {
        return null;
    }

    const fullAddress = getFullAddress(patient);

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Merge Dialog */}
            {showMergeDialog && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <Card className="w-full max-w-lg mx-4 max-h-[80vh] overflow-hidden flex flex-col">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <GitMerge className="w-5 h-5" />
                                Merge Patient Records
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4 overflow-y-auto flex-1">
                            <p className="text-sm text-muted-foreground">
                                Search for a duplicate patient to merge into <strong>{patient.name}</strong>. 
                                All visits, receipts, and appointments will be transferred to this patient.
                            </p>
                            
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                <Input
                                    placeholder="Search by name or phone..."
                                    value={mergeSearch}
                                    onChange={(e) => {
                                        setMergeSearch(e.target.value);
                                        searchMergeCandidates(e.target.value);
                                    }}
                                    className="pl-10"
                                />
                            </div>

                            {searchingMerge && (
                                <div className="flex items-center justify-center py-4">
                                    <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                                </div>
                            )}

                            {mergeCandidates.length > 0 && (
                                <div className="space-y-2 max-h-48 overflow-y-auto">
                                    {mergeCandidates.map((candidate) => (
                                        <div
                                            key={candidate.id}
                                            onClick={() => setSelectedMergePatient(candidate)}
                                            className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                                                selectedMergePatient?.id === candidate.id 
                                                    ? 'border-primary bg-primary/5' 
                                                    : 'border-border hover:bg-accent/50'
                                            }`}
                                        >
                                            <p className="font-medium">{candidate.name}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {candidate.age && `${candidate.age} yrs`}
                                                {candidate.gender && `, ${candidate.gender}`}
                                                {candidate.phone && ` • +91 ${candidate.phone}`}
                                                {candidate.city && ` • ${candidate.city}`}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {selectedMergePatient && (
                                <div className="p-3 bg-warning/10 border border-warning/30 rounded-lg">
                                    <p className="text-sm font-medium">Selected for merge:</p>
                                    <p className="text-sm text-muted-foreground">
                                        {selectedMergePatient.name} will be merged INTO {patient.name}
                                    </p>
                                </div>
                            )}

                            <div className="flex gap-2 justify-end pt-2">
                                <Button variant="outline" onClick={() => {
                                    setShowMergeDialog(false);
                                    setSelectedMergePatient(null);
                                    setMergeSearch('');
                                    setMergeCandidates([]);
                                }} disabled={merging}>
                                    Cancel
                                </Button>
                                <Button onClick={handleMerge} disabled={!selectedMergePatient || merging}>
                                    {merging ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                            Merging...
                                        </>
                                    ) : (
                                        <>
                                            <GitMerge className="w-4 h-4 mr-2" />
                                            Merge Patients
                                        </>
                                    )}
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-4">
                    <Link href="/dashboard/patients">
                        <Button variant="ghost" size="icon">
                            <ArrowLeft className="w-5 h-5" />
                        </Button>
                    </Link>
                    <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-14 h-14 rounded-full bg-primary/10 text-primary font-bold text-xl">
                            {patient.first_name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold">{patient.name}</h1>
                            <p className="text-muted-foreground">
                                Patient since {formatDate(patient.created_at)}
                            </p>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-2 ml-auto sm:ml-0">
                    <Link href={`/dashboard/billing/new?patient=${id}`}>
                        <Button className="gap-2">
                            <Receipt className="w-4 h-4" />
                            New Receipt
                        </Button>
                    </Link>
                    <Link href={`/dashboard/patients/${id}/edit`}>
                        <Button variant="outline" size="icon">
                            <Edit className="w-4 h-4" />
                        </Button>
                    </Link>
                    {user?.role === 'doctor' && (
                        <>
                            <Button
                                variant="outline"
                                size="icon"
                                onClick={() => setShowMergeDialog(true)}
                                title="Merge with another patient"
                            >
                                <GitMerge className="w-4 h-4" />
                            </Button>
                            <Button
                                variant="outline"
                                size="icon"
                                onClick={handleDelete}
                                disabled={deleting}
                                className="text-destructive hover:bg-destructive hover:text-destructive-foreground"
                            >
                                <Trash2 className="w-4 h-4" />
                            </Button>
                        </>
                    )}
                </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
                {/* Patient Info */}
                <div className="lg:col-span-1 space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg">Personal Information</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            {patient.age && patient.gender && (
                                <div className="flex items-center gap-2 text-sm">
                                    <User className="w-4 h-4 text-muted-foreground" />
                                    <span>{patient.age} years, {patient.gender}</span>
                                </div>
                            )}
                            {patient.phone && (
                                <div className="flex items-center gap-2 text-sm">
                                    <Phone className="w-4 h-4 text-muted-foreground" />
                                    <a href={`tel:+91${patient.phone}`} className="hover:text-primary">
                                        {formatPhoneDisplay(patient.phone)}
                                    </a>
                                </div>
                            )}
                            {fullAddress && (
                                <div className="flex items-start gap-2 text-sm">
                                    <MapPin className="w-4 h-4 text-muted-foreground mt-0.5" />
                                    <span>{fullAddress}</span>
                                </div>
                            )}
                            {patient.blood_group && (
                                <div className="flex items-center gap-2 text-sm">
                                    <Heart className="w-4 h-4 text-muted-foreground" />
                                    <Badge variant="outline">{patient.blood_group}</Badge>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Medical Info */}
                    {(patient.allergies || patient.chronic_conditions) && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-lg">Medical Information</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {patient.allergies && (
                                    <div>
                                        <p className="text-sm font-medium text-destructive flex items-center gap-1">
                                            <AlertCircle className="w-4 h-4" />
                                            Allergies
                                        </p>
                                        <p className="text-sm text-muted-foreground mt-1">{patient.allergies}</p>
                                    </div>
                                )}
                                {patient.chronic_conditions && (
                                    <div>
                                        <p className="text-sm font-medium">Chronic Conditions</p>
                                        <p className="text-sm text-muted-foreground mt-1">{patient.chronic_conditions}</p>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    )}

                    {/* Emergency Contact */}
                    {patient.emergency_contact_name && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-lg">Emergency Contact</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <p className="font-medium">{patient.emergency_contact_name}</p>
                                {patient.emergency_contact_relation && (
                                    <p className="text-sm text-muted-foreground">{patient.emergency_contact_relation}</p>
                                )}
                                {patient.emergency_contact_phone && (
                                    <a href={`tel:+91${patient.emergency_contact_phone}`} className="text-sm text-muted-foreground hover:text-primary">
                                        {formatPhoneDisplay(patient.emergency_contact_phone)}
                                    </a>
                                )}
                            </CardContent>
                        </Card>
                    )}

                    {patient.notes && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-lg">Notes</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{patient.notes}</p>
                            </CardContent>
                        </Card>
                    )}
                </div>

                {/* Visit History */}
                <div className="lg:col-span-2">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <CardTitle>Visit History</CardTitle>
                            <Link href={`/dashboard/appointments/new?patient=${id}`}>
                                <Button variant="outline" size="sm" className="gap-2">
                                    <Calendar className="w-4 h-4" />
                                    Schedule
                                </Button>
                            </Link>
                        </CardHeader>
                        <CardContent>
                            {visits.length === 0 ? (
                                <div className="text-center py-8 text-muted-foreground">
                                    No visits recorded yet.
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {visits.map((visit) => (
                                        <Link
                                            key={visit.id}
                                            href={`/dashboard/billing/${visit.id}`}
                                            className="block p-4 rounded-lg border border-border hover:bg-accent/50 transition-colors"
                                        >
                                            <div className="flex items-start justify-between gap-4">
                                                <div>
                                                    <p className="font-medium">{visit.receipt_no}</p>
                                                    <p className="text-sm text-muted-foreground">
                                                        {visit.consultation_types.split(',').map(t =>
                                                            t === 'consultancy' ? 'Consultancy' : t === 'ecg' ? 'E.C.G' : 'E.C.H.O'
                                                        ).join(', ')}
                                                    </p>
                                                    {visit.diagnosis && (
                                                        <p className="text-sm mt-1">{visit.diagnosis}</p>
                                                    )}
                                                </div>
                                                <div className="text-right">
                                                    <p className="font-semibold">{formatCurrency(visit.total_amount)}</p>
                                                    <p className="text-xs text-muted-foreground">
                                                        {formatDateTime(visit.visit_date)}
                                                    </p>
                                                    <Badge
                                                        variant={
                                                            visit.payment_status === 'Paid' ? 'success' :
                                                                visit.payment_status === 'Pending' ? 'warning' : 'secondary'
                                                        }
                                                        className="mt-1"
                                                    >
                                                        {visit.payment_status}
                                                    </Badge>
                                                </div>
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
