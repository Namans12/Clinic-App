'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { formatDate, formatCurrency, toLocalDateString } from '@/lib/utils';
import { Search, Plus, Receipt, Calendar, Download } from 'lucide-react';

interface ReceiptItem {
    id: number;
    receipt_no: string;
    patient_name: string;
    patient_phone: string;
    total_amount: number;
    payment_status: string;
    payment_mode: string;
    consultation_types: string;
    created_at: string;
    status: string;
}

export default function BillingPage() {
    const [receipts, setReceipts] = useState<ReceiptItem[]>([]);
    const [search, setSearch] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [loading, setLoading] = useState(true);
    const [total, setTotal] = useState(0);

    const fetchReceipts = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (search) params.set('search', search);
            if (startDate) params.set('startDate', startDate);
            if (endDate) params.set('endDate', endDate);

            const res = await fetch(`/api/receipts?${params}`);
            if (res.ok) {
                const data = await res.json();
                setReceipts(data.receipts);
                setTotal(data.total);
            }
        } catch (error) {
            console.error('Failed to fetch receipts:', error);
        } finally {
            setLoading(false);
        }
    }, [search, startDate, endDate]);

    useEffect(() => {
        const debounce = setTimeout(() => {
            fetchReceipts();
        }, 300);

        return () => clearTimeout(debounce);
    }, [fetchReceipts]);

    const handleExport = async () => {
        try {
            const params = new URLSearchParams();
            if (search) params.set('search', search);
            if (startDate) params.set('startDate', startDate);
            if (endDate) params.set('endDate', endDate);
            params.set('export', 'true');

            const response = await fetch(`/api/receipts?${params.toString()}`);
            if (!response.ok) throw new Error('Export failed');

            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `receipts-${toLocalDateString(new Date())}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Export failed:', error);
        }
    };

    const formatConsultationTypes = (types: string) => {
        return types.split(',').map(t => {
            switch (t.trim()) {
                case 'consultancy': return 'Consultancy';
                case 'ecg': return 'E.C.G';
                case 'echo': return 'E.C.H.O';
                default: return t;
            }
        }).join(', ');
    };

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold">Billing</h1>
                    <p className="text-muted-foreground">Manage receipts and payments</p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={handleExport} className="gap-2">
                        <Download className="w-4 h-4" />
                        Export
                    </Button>
                    <Link href="/dashboard/billing/new">
                        <Button className="gap-2">
                            <Plus className="w-4 h-4" />
                            New Receipt
                        </Button>
                    </Link>
                </div>
            </div>

            {/* Filters */}
            <Card>
                <CardContent className="pt-6">
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="relative sm:col-span-2">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by name, phone, or receipt no..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="pl-10"
                            />
                        </div>
                        <div className="relative">
                            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <Input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="pl-10"
                                placeholder="From date"
                            />
                        </div>
                        <div className="relative">
                            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <Input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="pl-10"
                                placeholder="To date"
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Stats */}
            <div className="text-sm text-muted-foreground">
                {loading ? 'Loading...' : `${total} receipt${total !== 1 ? 's' : ''} found`}
            </div>

            {/* Receipts List */}
            <div className="grid gap-3">
                {loading ? (
                    <Card>
                        <CardContent className="py-8 text-center text-muted-foreground">
                            Loading receipts...
                        </CardContent>
                    </Card>
                ) : receipts.length === 0 ? (
                    <Card>
                        <CardContent className="py-8 text-center text-muted-foreground">
                            {search || startDate || endDate
                                ? 'No receipts found matching your filters.'
                                : 'No receipts yet. Create your first receipt.'}
                        </CardContent>
                    </Card>
                ) : (
                    receipts.map((receipt) => (
                        <Link key={receipt.id} href={`/dashboard/billing/${receipt.id}`}>
                            <Card className="card-hover cursor-pointer">
                                <CardContent className="p-4">
                                    <div className="flex items-center gap-4">
                                        <div className="flex items-center justify-center w-12 h-12 rounded-lg bg-primary/10 text-primary">
                                            <Receipt className="w-6 h-6" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h3 className="font-semibold">{receipt.patient_name}</h3>
                                                <Badge variant="outline">{receipt.receipt_no}</Badge>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground mt-1">
                                                <span>{formatConsultationTypes(receipt.consultation_types)}</span>
                                                {receipt.patient_phone && <span>{receipt.patient_phone}</span>}
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className={`text-lg font-bold ${receipt.status === 'Cancelled' ? 'line-through text-muted-foreground' : ''}`}>{formatCurrency(receipt.total_amount)}</p>
                                            <div className="flex items-center gap-2 justify-end mt-1">
                                                <span className="text-xs text-muted-foreground">
                                                    {formatDate(receipt.created_at)}
                                                </span>
                                                {receipt.status === 'Cancelled' ? (
                                                    <Badge variant="destructive">Cancelled</Badge>
                                                ) : (
                                                    <Badge
                                                        variant={
                                                            receipt.payment_status === 'Paid' ? 'success' :
                                                                receipt.payment_status === 'Pending' ? 'warning' : 'secondary'
                                                        }
                                                    >
                                                        {receipt.payment_status}
                                                    </Badge>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </Link>
                    ))
                )}
            </div>
        </div>
    );
}
