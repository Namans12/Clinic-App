'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { formatDate } from '@/lib/utils';
import { Search, Plus, User, Phone, MapPin, ChevronRight, Filter, X, Calendar, Download, ArrowUpDown, Receipt } from 'lucide-react';

interface Patient {
    id: number;
    name: string;
    age: number | null;
    gender: string | null;
    phone: string | null;
    address: string | null;
    blood_group: string | null;
    created_at: string;
    updated_at: string;
    visit_count: number;
    last_visit_date: string | null;
}

export default function PatientsPage() {
    const [patients, setPatients] = useState<Patient[]>([]);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [total, setTotal] = useState(0);

    // Filter states
    const [showFilters, setShowFilters] = useState(false);
    const [gender, setGender] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [minAge, setMinAge] = useState('');
    const [maxAge, setMaxAge] = useState('');
    const [sortBy, setSortBy] = useState('updated_at');

    const hasActiveFilters = gender || startDate || endDate || minAge || maxAge;

    const clearFilters = () => {
        setGender('');
        setStartDate('');
        setEndDate('');
        setMinAge('');
        setMaxAge('');
        setSortBy('updated_at');
    };

    const fetchPatients = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (search) params.set('search', search);
            if (gender) params.set('gender', gender);
            if (startDate) params.set('startDate', startDate);
            if (endDate) params.set('endDate', endDate);
            if (minAge) params.set('minAge', minAge);
            if (maxAge) params.set('maxAge', maxAge);
            params.set('sortBy', sortBy);

            const res = await fetch(`/api/patients?${params}`);
            if (res.ok) {
                const data = await res.json();
                setPatients(data.patients);
                setTotal(data.total);
            }
        } catch (error) {
            console.error('Failed to fetch patients:', error);
        } finally {
            setLoading(false);
        }
    }, [search, gender, startDate, endDate, minAge, maxAge, sortBy]);

    useEffect(() => {
        const debounce = setTimeout(() => {
            fetchPatients();
        }, 300);

        return () => clearTimeout(debounce);
    }, [fetchPatients]);

    const handleExport = async () => {
        try {
            const params = new URLSearchParams();
            if (search) params.set('search', search);
            if (gender) params.set('gender', gender);
            if (startDate) params.set('startDate', startDate);
            if (endDate) params.set('endDate', endDate);
            if (minAge) params.set('minAge', minAge);
            if (maxAge) params.set('maxAge', maxAge);
            params.set('sortBy', 'id');
            params.set('sortOrder', 'ASC');
            params.set('export', 'true');

            const response = await fetch(`/api/patients?${params.toString()}`);
            if (!response.ok) throw new Error('Export failed');

            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `patients-${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Export failed:', error);
        }
    };

    const setDatePreset = (days: number | 'all') => {
        if (days === 'all') {
            setStartDate('');
            setEndDate('');
            return;
        }
        const end = new Date();
        const start = new Date();
        start.setDate(end.getDate() - days);

        setEndDate(end.toISOString().split('T')[0]);
        setStartDate(start.toISOString().split('T')[0]);
    };

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold">Patients</h1>
                    <p className="text-muted-foreground">Manage patient records</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={handleExport} className="gap-2">
                        <Download className="w-4 h-4" />
                        Export
                    </Button>
                    <Link href="/dashboard/patients/new">
                        <Button className="gap-2">
                            <Plus className="w-4 h-4" />
                            Add Patient
                        </Button>
                    </Link>
                </div>
            </div>

            {/* Search and Filter Toggle */}
            <div className="flex gap-2">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                        placeholder="Search by name, phone, or address..."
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
                            { value: 'updated_at', label: 'Recently Updated' },
                            { value: 'created_at', label: 'Recently Added' },
                            { value: 'first_name', label: 'Name (A-Z)' },
                            { value: 'age', label: 'Age (Youngest)' },
                        ]}
                        className="w-[180px]"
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
                            {/* Gender Filter */}
                            <div className="space-y-1">
                                <label className="text-sm font-medium">Gender</label>
                                <Select
                                    value={gender}
                                    onChange={(e) => setGender(e.target.value)}
                                    options={[
                                        { value: '', label: 'All' },
                                        { value: 'Male', label: 'Male' },
                                        { value: 'Female', label: 'Female' },
                                        { value: 'Other', label: 'Other' },
                                    ]}
                                    className="w-32"
                                />
                            </div>

                            {/* Date Presets */}
                            <div className="w-full sm:w-auto space-x-2 pb-2">
                                <Button variant="outline" size="sm" onClick={() => setDatePreset(0)} className="text-xs h-8">Today</Button>
                                <Button variant="outline" size="sm" onClick={() => setDatePreset(7)} className="text-xs h-8">Last 7d</Button>
                                <Button variant="outline" size="sm" onClick={() => setDatePreset(30)} className="text-xs h-8">Last 30d</Button>
                                <Button variant="outline" size="sm" onClick={() => setDatePreset(90)} className="text-xs h-8">Last 3m</Button>
                                <Button variant="outline" size="sm" onClick={() => setDatePreset('all')} className="text-xs h-8">All Time</Button>
                            </div>

                            {/* Date Range Filter */}
                            <div className="flex items-end gap-2">
                                <div className="space-y-1">
                                    <label className="text-sm font-medium flex items-center gap-1">
                                        <Calendar className="w-3 h-3" />
                                        Registered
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

                            {/* Age Range Filter */}
                            <div className="flex items-end gap-2">
                                <div className="space-y-1">
                                    <label className="text-sm font-medium">Age</label>
                                    <Input
                                        type="number"
                                        placeholder="Min"
                                        value={minAge}
                                        onChange={(e) => setMinAge(e.target.value)}
                                        className="w-20"
                                        min={0}
                                        max={150}
                                    />
                                </div>
                                <span className="text-sm text-muted-foreground pb-2.5">to</span>
                                <Input
                                    type="number"
                                    placeholder="Max"
                                    value={maxAge}
                                    onChange={(e) => setMaxAge(e.target.value)}
                                    className="w-20"
                                    min={0}
                                    max={150}
                                />
                            </div>

                            {/* Clear Filters */}
                            {hasActiveFilters && (
                                <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-1">
                                    <X className="w-3 h-3" />
                                    Clear
                                </Button>
                            )}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Active Filter Chips */}
            {hasActiveFilters && (
                <div className="flex flex-wrap gap-2 animate-fade-in">
                    {gender && (
                        <Badge variant="secondary" className="gap-1 pl-1 pr-2 py-1">
                            <X className="w-3 h-3 cursor-pointer hover:text-destructive" onClick={() => setGender('')} />
                            Gender: {gender === 'Male' ? 'Male' : gender === 'Female' ? 'Female' : 'Other'}
                        </Badge>
                    )}
                    {(startDate || endDate) && (
                        <Badge variant="secondary" className="gap-1 pl-1 pr-2 py-1">
                            <X className="w-3 h-3 cursor-pointer hover:text-destructive" onClick={() => { setStartDate(''); setEndDate(''); }} />
                            Registered: {startDate ? formatDate(startDate) : 'Start'} - {endDate ? formatDate(endDate) : 'Now'}
                        </Badge>
                    )}
                    {(minAge || maxAge) && (
                        <Badge variant="secondary" className="gap-1 pl-1 pr-2 py-1">
                            <X className="w-3 h-3 cursor-pointer hover:text-destructive" onClick={() => { setMinAge(''); setMaxAge(''); }} />
                            Age: {minAge || '0'} - {maxAge || '150'}
                        </Badge>
                    )}
                    <Button variant="ghost" size="sm" onClick={clearFilters} className="text-xs h-6 px-2 text-muted-foreground hover:text-foreground">
                        Clear all
                    </Button>
                </div>
            )}

            {/* Stats */}
            <div className="text-sm text-muted-foreground">
                {loading ? 'Loading...' : `${total} patient${total !== 1 ? 's' : ''} found`}
            </div>

            {/* Patient List */}
            <div className="grid gap-3">
                {loading ? (
                    <Card>
                        <CardContent className="py-8 text-center text-muted-foreground">
                            Loading patients...
                        </CardContent>
                    </Card>
                ) : patients.length === 0 ? (
                    <Card>
                        <CardContent className="py-8 text-center text-muted-foreground">
                            <div className="flex flex-col items-center gap-2">
                                <p>
                                    {hasActiveFilters || search
                                        ? 'No patients found matching your criteria.'
                                        : 'No patients yet. Add your first patient.'}
                                </p>
                                {(hasActiveFilters || search) && (
                                    <Button variant="link" onClick={() => { setSearch(''); clearFilters(); }} className="text-primary">
                                        Clear all filters
                                    </Button>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                ) : (
                    patients.map((patient) => (
                        <Card key={patient.id} className="card-hover">
                            <CardContent className="p-4">
                                <div className="flex items-center gap-4">
                                    <Link href={`/dashboard/patients/${patient.id}`} className="flex items-center justify-center w-12 h-12 rounded-full bg-primary/10 text-primary font-semibold text-lg flex-shrink-0">
                                        {patient.name.charAt(0).toUpperCase()}
                                    </Link>
                                    <Link href={`/dashboard/patients/${patient.id}`} className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <h3 className="font-semibold truncate">{patient.name}</h3>
                                            {patient.blood_group && (
                                                <Badge variant="outline">{patient.blood_group}</Badge>
                                            )}
                                            {patient.visit_count > 0 && (
                                                <Badge variant="secondary" className="text-xs">
                                                    {patient.visit_count} visit{patient.visit_count !== 1 ? 's' : ''}
                                                </Badge>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground mt-1">
                                            {patient.age && patient.gender && (
                                                <span className="flex items-center gap-1">
                                                    <User className="w-3 h-3" />
                                                    {patient.age} yrs, {patient.gender}
                                                </span>
                                            )}
                                            {patient.phone && (
                                                <span className="flex items-center gap-1">
                                                    <Phone className="w-3 h-3" />
                                                    {patient.phone}
                                                </span>
                                            )}
                                            {patient.address && (
                                                <span className="flex items-center gap-1 truncate max-w-[200px]">
                                                    <MapPin className="w-3 h-3 flex-shrink-0" />
                                                    {patient.address}
                                                </span>
                                            )}
                                        </div>
                                    </Link>
                                    <div className="hidden sm:flex flex-col items-end gap-2">
                                        <span className="text-xs text-muted-foreground">
                                            {patient.last_visit_date 
                                                ? `Last visit: ${formatDate(patient.last_visit_date)}`
                                                : `Registered: ${formatDate(patient.created_at)}`
                                            }
                                        </span>
                                        <Link 
                                            href={`/dashboard/billing/new?patient=${patient.id}`}
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            <Button size="sm" variant="outline" className="gap-1 h-7 text-xs">
                                                <Receipt className="w-3 h-3" />
                                                New Visit
                                            </Button>
                                        </Link>
                                    </div>
                                    <Link href={`/dashboard/patients/${patient.id}`} className="sm:hidden">
                                        <ChevronRight className="w-5 h-5 text-muted-foreground" />
                                    </Link>
                                </div>
                            </CardContent>
                        </Card>
                    ))
                )}
            </div>
        </div>
    );
}
