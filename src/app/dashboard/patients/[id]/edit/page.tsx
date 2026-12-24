'use client';

import { useState, useEffect, use, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { BLOOD_GROUPS, toLocalDateString } from '@/lib/utils';
import { ArrowLeft, Loader2, Save, AlertTriangle } from 'lucide-react';
import Link from 'next/link';

const INDIAN_STATES = [
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
    'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
    'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
    'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
    'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
    'Delhi', 'Jammu and Kashmir', 'Ladakh'
];

interface Patient {
    id: number;
    first_name: string;
    middle_name: string | null;
    last_name: string;
    date_of_birth: string | null;
    age: number | null;
    gender: string | null;
    phone: string | null;
    address_line1: string | null;
    address_line2: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
    blood_group: string | null;
    allergies: string | null;
    chronic_conditions: string | null;
    emergency_contact_name: string | null;
    emergency_contact_relation: string | null;
    emergency_contact_phone: string | null;
    notes: string | null;
}

export default function EditPatientPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(true);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

    const lastNameRef = useRef<HTMLInputElement>(null);

    const [formData, setFormData] = useState({
        first_name: '',
        middle_name: '',
        last_name: '',
        date_of_birth: '',
        age: '',
        gender: '',
        phone: '',
        address_line1: '',
        address_line2: '',
        city: '',
        state: '',
        pincode: '',
        blood_group: '',
        allergies: '',
        chronic_conditions: '',
        emergency_contact_name: '',
        emergency_contact_relation: '',
        emergency_contact_phone: '',
        notes: '',
    });

    useEffect(() => {
        const fetchPatient = async () => {
            try {
                const res = await fetch(`/api/patients/${id}`);
                if (res.ok) {
                    const data = await res.json();
                    const patient: Patient = data.patient;
                    setFormData({
                        first_name: patient.first_name || '',
                        middle_name: patient.middle_name || '',
                        last_name: patient.last_name || '',
                        date_of_birth: patient.date_of_birth || '',
                        age: patient.age?.toString() || '',
                        gender: patient.gender || '',
                        phone: patient.phone || '',
                        address_line1: patient.address_line1 || '',
                        address_line2: patient.address_line2 || '',
                        city: patient.city || '',
                        state: patient.state || 'Rajasthan',
                        pincode: patient.pincode || '',
                        blood_group: patient.blood_group || '',
                        allergies: patient.allergies || '',
                        chronic_conditions: patient.chronic_conditions || '',
                        emergency_contact_name: patient.emergency_contact_name || '',
                        emergency_contact_relation: patient.emergency_contact_relation || '',
                        emergency_contact_phone: patient.emergency_contact_phone || '',
                        notes: patient.notes || '',
                    });
                } else {
                    router.push('/dashboard/patients');
                }
            } catch {
                router.push('/dashboard/patients');
            } finally {
                setFetching(false);
            }
        };

        fetchPatient();
    }, [id, router]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;

        // For phone fields, only allow digits and limit to 10
        if (name === 'phone' || name === 'emergency_contact_phone') {
            const digitsOnly = value.replace(/\D/g, '').slice(0, 10);

            // If it's the first digit, ensure it's 6, 7, 8, or 9 (only for primary phone)
            if (name === 'phone' && digitsOnly.length === 1 && !['6', '7', '8', '9'].includes(digitsOnly)) {
                return; // Ignore invalid start digit
            }

            setFormData(prev => ({ ...prev, [name]: digitsOnly }));
            if (fieldErrors[name]) {
                setFieldErrors(prev => ({ ...prev, [name]: '' }));
            }
            return;
        }

        // For date of birth, auto-calculate age
        if (name === 'date_of_birth') {
            setFormData(prev => {
                const newData = { ...prev, [name]: value };
                if (value) {
                    const birthDate = new Date(value);
                    const today = new Date();
                    let age = today.getFullYear() - birthDate.getFullYear();
                    const monthDiff = today.getMonth() - birthDate.getMonth();
                    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
                        age--;
                    }
                    if (age >= 0 && age <= 150) {
                        newData.age = String(age);
                    }
                }
                return newData;
            });
            return;
        }

        // For age, ensure strictly positive integer, max 3 digits
        if (name === 'age') {
            if (value === '') {
                setFormData(prev => ({ ...prev, [name]: '' }));
                return;
            }
            const num = parseInt(value);
            if (!isNaN(num) && num >= 0 && String(num).length <= 3) {
                setFormData(prev => ({ ...prev, [name]: String(num) }));
            }
            return;
        }

        // For pincode, only allow digits and limit to 6
        if (name === 'pincode') {
            const digitsOnly = value.replace(/\D/g, '').slice(0, 6);
            setFormData(prev => ({ ...prev, [name]: digitsOnly }));
            return;
        }

        setFormData(prev => ({ ...prev, [name]: value }));

        if (fieldErrors[name]) {
            setFieldErrors(prev => ({ ...prev, [name]: '' }));
        }
    };

    const handleFirstNameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Tab' && !e.shiftKey) {
            e.preventDefault();
            lastNameRef.current?.focus();
        }
    };

    const validateForm = () => {
        const errors: Record<string, string> = {};

        if (!formData.first_name.trim()) {
            errors.first_name = 'First name is required';
        }
        if (!formData.last_name.trim()) {
            errors.last_name = 'Last name is required';
        }
        if (formData.phone && formData.phone.length !== 10) {
            errors.phone = 'Phone number must be exactly 10 digits';
        } else if (formData.phone && !['6', '7', '8', '9'].includes(formData.phone[0])) {
            errors.phone = 'Phone number must start with 6, 7, 8, or 9';
        }

        if (formData.pincode && formData.pincode.length !== 6) {
            errors.pincode = 'Pincode must be exactly 6 digits';
        }
        if (formData.emergency_contact_phone && formData.emergency_contact_phone.length !== 10) {
            errors.emergency_contact_phone = 'Phone number must be exactly 10 digits';
        }

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!validateForm()) {
            return;
        }

        setLoading(true);

        try {
            const res = await fetch(`/api/patients/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...formData,
                    age: formData.age ? parseInt(formData.age) : undefined,
                    date_of_birth: formData.date_of_birth || undefined,
                }),
            });

            if (res.ok) {
                router.push(`/dashboard/patients/${id}`);
            } else {
                const data = await res.json();
                setError(data.error || 'Failed to update patient');
            }
        } catch {
            setError('Network error');
        } finally {
            setLoading(false);
        }
    };

    if (fetching) {
        return (
            <div className="flex items-center justify-center py-12">
                <div className="animate-pulse text-muted-foreground">Loading patient...</div>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fade-in max-w-2xl">
            <div className="flex items-center gap-4">
                <Link href={`/dashboard/patients/${id}`}>
                    <Button variant="ghost" size="icon">
                        <ArrowLeft className="w-5 h-5" />
                    </Button>
                </Link>
                <div>
                    <h1 className="text-2xl font-bold">Edit Patient</h1>
                    <p className="text-muted-foreground">Update patient information</p>
                </div>
            </div>

            <form onSubmit={handleSubmit}>
                <Card>
                    <CardHeader>
                        <CardTitle>Patient Information</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {error && (
                            <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                                {error}
                            </div>
                        )}

                        {/* Name Fields */}
                        <div className="grid gap-4 sm:grid-cols-3">
                            <Input
                                label="First Name *"
                                name="first_name"
                                value={formData.first_name}
                                onChange={handleChange}
                                onKeyDown={handleFirstNameKeyDown}
                                placeholder="First name"
                                error={fieldErrors.first_name}
                                required
                            />
                            <Input
                                label="Middle Name"
                                name="middle_name"
                                value={formData.middle_name}
                                onChange={handleChange}
                                placeholder="Middle name (optional)"
                                tabIndex={-1}
                            />
                            <Input
                                ref={lastNameRef}
                                label="Last Name *"
                                name="last_name"
                                value={formData.last_name}
                                onChange={handleChange}
                                placeholder="Last name"
                                error={fieldErrors.last_name}
                                required
                            />
                        </div>

                        <div className="grid gap-4 sm:grid-cols-4">
                            <Input
                                label="Date of Birth"
                                name="date_of_birth"
                                type="date"
                                value={formData.date_of_birth}
                                onChange={handleChange}
                                max={toLocalDateString(new Date())}
                            />
                            <Input
                                label="Age"
                                name="age"
                                type="text"
                                inputMode="numeric"
                                maxLength={3}
                                value={formData.age}
                                onChange={handleChange}
                                placeholder="Age (1-150)"
                            />
                            <Select
                                label="Gender"
                                name="gender"
                                value={formData.gender}
                                onChange={handleChange}
                                options={[
                                    { value: 'Male', label: 'Male' },
                                    { value: 'Female', label: 'Female' },
                                    { value: 'Other', label: 'Other' },
                                    { value: 'Unknown', label: 'Unknown' },
                                ]}
                                placeholder="Select gender"
                            />
                            <Select
                                label="Blood Group"
                                name="blood_group"
                                value={formData.blood_group}
                                onChange={handleChange}
                                options={BLOOD_GROUPS.map(bg => ({ value: bg, label: bg }))}
                                placeholder="Select"
                            />
                        </div>

                        {/* Phone Number with +91 prefix */}
                        <div>
                            <label className="block text-sm font-medium text-foreground mb-1.5">
                                Phone Number
                            </label>
                            <div className="flex">
                                <span className="inline-flex items-center px-3 rounded-l-md border border-r-0 border-input bg-muted text-muted-foreground text-sm">
                                    +91
                                </span>
                                <input
                                    type="tel"
                                    name="phone"
                                    value={formData.phone}
                                    onChange={handleChange}
                                    placeholder="10-digit mobile number"
                                    maxLength={10}
                                    className={`flex h-10 w-full rounded-r-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${fieldErrors.phone ? 'border-destructive focus-visible:ring-destructive' : ''
                                        }`}
                                />
                            </div>
                            {fieldErrors.phone && (
                                <p className="mt-1 text-sm text-destructive">{fieldErrors.phone}</p>
                            )}
                        </div>

                        {/* Address Fields */}
                        <div className="border-t pt-4 mt-4">
                            <h3 className="font-medium mb-4">Address</h3>
                            <div className="space-y-4">
                                <Input
                                    label="Address Line 1"
                                    name="address_line1"
                                    value={formData.address_line1}
                                    onChange={handleChange}
                                    placeholder="House/Flat No., Building, Street"
                                />
                                <Input
                                    label="Address Line 2"
                                    name="address_line2"
                                    value={formData.address_line2}
                                    onChange={handleChange}
                                    placeholder="Area, Landmark (optional)"
                                />
                                <div className="grid gap-4 sm:grid-cols-3">
                                    <Input
                                        label="City"
                                        name="city"
                                        value={formData.city}
                                        onChange={handleChange}
                                        placeholder="City"
                                    />
                                    <Select
                                        label="State"
                                        name="state"
                                        value={formData.state}
                                        onChange={handleChange}
                                        options={INDIAN_STATES.map(s => ({ value: s, label: s }))}
                                    />
                                    <Input
                                        label="Pincode"
                                        name="pincode"
                                        value={formData.pincode}
                                        onChange={handleChange}
                                        placeholder="6-digit pincode"
                                        maxLength={6}
                                        error={fieldErrors.pincode}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Medical Information */}
                        <div className="border-t pt-4 mt-4">
                            <h3 className="font-medium mb-4">Medical Information (Optional)</h3>
                            <div className="space-y-4">
                                <Input
                                    label="Allergies"
                                    name="allergies"
                                    value={formData.allergies}
                                    onChange={handleChange}
                                    placeholder="Any known allergies (optional)"
                                />
                                <Input
                                    label="Chronic Conditions"
                                    name="chronic_conditions"
                                    value={formData.chronic_conditions}
                                    onChange={handleChange}
                                    placeholder="E.g., Diabetes, Hypertension (optional)"
                                />
                            </div>
                        </div>

                        {/* Emergency Contact */}
                        <div className="border-t pt-4 mt-4">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="font-medium">Emergency Contact {parseInt(formData.age) >= 60 ? '' : '(Optional)'}</h3>
                                {parseInt(formData.age) >= 60 && !formData.emergency_contact_phone && (
                                    <span className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
                                        <AlertTriangle className="w-3 h-3" />
                                        Recommended for patients 60+
                                    </span>
                                )}
                            </div>
                            <div className="space-y-4">
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Input
                                        label="Contact Name"
                                        name="emergency_contact_name"
                                        value={formData.emergency_contact_name}
                                        onChange={handleChange}
                                        placeholder="Emergency contact name"
                                    />
                                    <Input
                                        label="Relation"
                                        name="emergency_contact_relation"
                                        value={formData.emergency_contact_relation}
                                        onChange={handleChange}
                                        placeholder="E.g., Spouse, Son, Daughter"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-foreground mb-1.5">
                                        Contact Phone
                                    </label>
                                    <div className="flex">
                                        <span className="inline-flex items-center px-3 rounded-l-md border border-r-0 border-input bg-muted text-muted-foreground text-sm">
                                            +91
                                        </span>
                                        <input
                                            type="tel"
                                            name="emergency_contact_phone"
                                            value={formData.emergency_contact_phone}
                                            onChange={handleChange}
                                            placeholder="10-digit mobile number"
                                            maxLength={10}
                                            className={`flex h-10 w-full rounded-r-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${fieldErrors.emergency_contact_phone ? 'border-destructive focus-visible:ring-destructive' : ''
                                                }`}
                                        />
                                    </div>
                                    {fieldErrors.emergency_contact_phone && (
                                        <p className="mt-1 text-sm text-destructive">{fieldErrors.emergency_contact_phone}</p>
                                    )}
                                </div>
                            </div>
                        </div>

                        <Textarea
                            label="Notes (Optional)"
                            name="notes"
                            value={formData.notes}
                            onChange={handleChange}
                            placeholder="Additional notes..."
                            rows={3}
                        />

                        <div className="flex justify-end gap-3 pt-4">
                            <Link href={`/dashboard/patients/${id}`}>
                                <Button type="button" variant="outline">Cancel</Button>
                            </Link>
                            <Button type="submit" disabled={loading}>
                                {loading ? (
                                    <>
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                        Saving...
                                    </>
                                ) : (
                                    <>
                                        <Save className="w-4 h-4 mr-2" />
                                        Save Changes
                                    </>
                                )}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </form>
        </div>
    );
}
