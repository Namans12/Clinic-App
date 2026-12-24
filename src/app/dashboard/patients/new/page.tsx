'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { BLOOD_GROUPS, toLocalDateString } from '@/lib/utils';
import { ArrowLeft, Loader2, Save, AlertTriangle, User, UserPlus } from 'lucide-react';
import Link from 'next/link';

interface PotentialDuplicate {
    id: number;
    name: string;
    first_name: string;
    last_name: string;
    age?: number;
    gender?: string;
    phone?: string;
    city?: string;
    match_reason?: string;
    match_confidence?: 'HIGH' | 'MEDIUM' | 'LOW';
    years_since_registered?: number;
    expected_current_age?: number;
}

const INDIAN_STATES = [
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
    'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
    'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
    'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
    'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
    'Delhi', 'Jammu and Kashmir', 'Ladakh'
];

export default function NewPatientPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [duplicates, setDuplicates] = useState<PotentialDuplicate[]>([]);
    const [checkingDuplicates, setCheckingDuplicates] = useState(false);
    const [showDuplicateWarning, setShowDuplicateWarning] = useState(false);
    const [bypassDuplicateCheck, setBypassDuplicateCheck] = useState(false);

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
        city: 'Jaipur',
        state: 'Rajasthan',
        pincode: '',
        blood_group: '',
        allergies: '',
        chronic_conditions: '',
        emergency_contact_name: '',
        emergency_contact_relation: '',
        emergency_contact_phone: '',
        notes: '',
    });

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
            // Clear error when user starts typing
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

        // For age, ensure non-negative integer, max 3 digits
        if (name === 'age') {
            // Allow empty str for deletion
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

        // Clear error when user starts typing
        if (fieldErrors[name]) {
            setFieldErrors(prev => ({ ...prev, [name]: '' }));
        }
    };

    // Debounced duplicate check
    const checkForDuplicates = useCallback(async () => {
        const { first_name, last_name, phone, age, city } = formData;

        if (!first_name.trim() || !last_name.trim()) {
            setDuplicates([]);
            return;
        }

        setCheckingDuplicates(true);
        try {
            const res = await fetch('/api/patients/check-duplicate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    first_name: first_name.trim(),
                    last_name: last_name.trim(),
                    phone: phone || undefined,
                    age: age ? parseInt(age) : undefined,
                    city: city || undefined,
                }),
            });

            if (res.ok) {
                const data = await res.json();
                setDuplicates(data.duplicates || []);
            }
        } catch {
            // Silently fail - duplicate check is not critical
        } finally {
            setCheckingDuplicates(false);
        }
    }, [formData]);

    // Debounce the duplicate check
    useEffect(() => {
        if (bypassDuplicateCheck) return;

        const timer = setTimeout(() => {
            checkForDuplicates();
        }, 500);

        return () => clearTimeout(timer);
    }, [formData.first_name, formData.last_name, formData.phone, formData.age, formData.city, checkForDuplicates, bypassDuplicateCheck]);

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

        // Show warning if duplicates found and not bypassed
        if (duplicates.length > 0 && !bypassDuplicateCheck) {
            setShowDuplicateWarning(true);
            return;
        }

        setLoading(true);

        try {
            const res = await fetch('/api/patients', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...formData,
                    age: formData.age ? parseInt(formData.age) : undefined,
                    date_of_birth: formData.date_of_birth || undefined,
                }),
            });

            if (res.ok) {
                const data = await res.json();
                router.push(`/dashboard/patients/${data.patient.id}`);
            } else {
                const data = await res.json();
                setError(data.error || 'Failed to create patient');
            }
        } catch {
            setError('Network error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6 animate-fade-in max-w-2xl">
            <div className="flex items-center gap-4">
                <Link href="/dashboard/patients">
                    <Button variant="ghost" size="icon">
                        <ArrowLeft className="w-5 h-5" />
                    </Button>
                </Link>
                <div>
                    <h1 className="text-2xl font-bold">New Patient</h1>
                    <p className="text-muted-foreground">Add a new patient record</p>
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

                        {/* Duplicate Warning Banner */}
                        {duplicates.length > 0 && !bypassDuplicateCheck && (
                            <div className="p-4 rounded-lg bg-warning/10 border border-warning/30 space-y-3">
                                <div className="flex items-center gap-2 text-warning">
                                    <AlertTriangle className="w-5 h-5" />
                                    <span className="font-medium">Potential duplicate found!</span>
                                    {checkingDuplicates && <Loader2 className="w-4 h-4 animate-spin" />}
                                </div>
                                <p className="text-sm text-muted-foreground">
                                    Similar patient records found. If this is a returning patient, use their existing record to add a new visit.
                                </p>
                                <div className="space-y-2">
                                    {duplicates.map((dup) => (
                                        <div key={dup.id} className="flex items-center justify-between p-3 bg-background rounded-md border">
                                            <div className="flex items-center gap-3">
                                                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold ${
                                                    dup.match_confidence === 'HIGH' 
                                                        ? 'bg-destructive/10 text-destructive' 
                                                        : dup.match_confidence === 'MEDIUM'
                                                        ? 'bg-warning/10 text-warning'
                                                        : 'bg-muted text-muted-foreground'
                                                }`}>
                                                    {dup.match_confidence === 'HIGH' ? '!' : dup.match_confidence === 'MEDIUM' ? '?' : '~'}
                                                </div>
                                                <div>
                                                    <p className="font-medium">{dup.name}</p>
                                                    <p className="text-xs text-muted-foreground">
                                                        {dup.age && `${dup.age} yrs`}
                                                        {dup.expected_current_age && dup.expected_current_age !== dup.age && ` (now ~${dup.expected_current_age})`}
                                                        {dup.gender && `, ${dup.gender}`}
                                                        {dup.phone && ` • +91 ${dup.phone}`}
                                                        {dup.city && ` • ${dup.city}`}
                                                    </p>
                                                    {dup.match_reason && (
                                                        <p className="text-xs text-primary mt-0.5">{dup.match_reason}</p>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex gap-2">
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => router.push(`/dashboard/billing/new?patient=${dup.id}`)}
                                                    className="text-xs"
                                                >
                                                    New Visit
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="default"
                                                    size="sm"
                                                    onClick={() => router.push(`/dashboard/patients/${dup.id}`)}
                                                    className="text-xs"
                                                >
                                                    View
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="flex items-center justify-between pt-2 border-t border-warning/20">
                                    <p className="text-xs text-muted-foreground">
                                        Not the same person?
                                    </p>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setBypassDuplicateCheck(true)}
                                    >
                                        <UserPlus className="w-4 h-4 mr-2" />
                                        Create as New Patient
                                    </Button>
                                </div>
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
                            <Link href="/dashboard/patients">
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
                                        Save Patient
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
