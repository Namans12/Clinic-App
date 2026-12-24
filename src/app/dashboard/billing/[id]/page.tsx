'use client';

import { useEffect, useState, useRef, use } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatDate, formatDateTime, formatCurrency, CLINIC_INFO } from '@/lib/utils';
import { ArrowLeft, Printer, Download, XCircle, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { HeartLogoPrint } from '@/components/HeartLogo';

interface Receipt {
    id: number;
    receipt_no: string;
    patient_id: number;
    patient_name: string;
    patient_phone: string;
    patient_age: number | null;
    patient_gender: string | null;
    patient_address: string | null;
    patient_blood_group: string | null;
    consultation_types: string;
    consultancy_amount: number;
    ecg_amount: number;
    echo_amount: number;
    total_amount: number;
    payment_mode: string;
    payment_status: string;
    amount_paid: number;
    amount_due: number;
    notes: string | null;
    created_at: string;
    created_by_name: string;
    status: string;
    cancelled_at: string | null;
    cancellation_reason: string | null;
}

interface Visit {
    diagnosis: string | null;
    prescription: string | null;
    doctor_notes: string | null;
}

export default function ReceiptDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const { user } = useAuth();
    const [receipt, setReceipt] = useState<Receipt | null>(null);
    const [visit, setVisit] = useState<Visit | null>(null);
    const [loading, setLoading] = useState(true);
    const [cancelling, setCancelling] = useState(false);
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    const printRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const fetchReceipt = async () => {
            try {
                const res = await fetch(`/api/receipts/${id}`);
                if (res.ok) {
                    const data = await res.json();
                    setReceipt(data.receipt);
                    setVisit(data.visit);
                }
            } catch (error) {
                console.error('Failed to fetch receipt:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchReceipt();
    }, [id]);

    const handleCancel = async () => {
        if (!cancelReason.trim()) {
            alert('Please provide a reason for cancellation');
            return;
        }

        setCancelling(true);
        try {
            const res = await fetch(`/api/receipts/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'cancel',
                    reason: cancelReason.trim()
                })
            });

            if (res.ok) {
                setShowCancelDialog(false);
                setCancelReason('');
                // Re-fetch to get updated receipt state
                const refreshed = await fetch(`/api/receipts/${id}`);
                if (refreshed.ok) {
                    const refreshedData = await refreshed.json();
                    setReceipt(refreshedData.receipt);
                    setVisit(refreshedData.visit);
                }
            } else {
                const data = await res.json();
                alert(data.error || 'Failed to cancel receipt');
            }
        } catch {
            alert('Network error');
        } finally {
            setCancelling(false);
        }
    };

    const handlePrint = () => {
        window.print();
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-12">
                <div className="animate-pulse text-muted-foreground">Loading receipt...</div>
            </div>
        );
    }

    if (!receipt) {
        return (
            <div className="text-center py-12">
                <p className="text-muted-foreground">Receipt not found</p>
                <Link href="/dashboard/billing">
                    <Button variant="outline" className="mt-4">Back to Billing</Button>
                </Link>
            </div>
        );
    }

    const consultationTypes = receipt.consultation_types.split(',');
    const isCancelled = receipt.status === 'Cancelled';

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Cancelled Banner */}
            {isCancelled && (
                <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4 no-print">
                    <div className="flex items-center gap-2 text-destructive">
                        <XCircle className="w-5 h-5" />
                        <span className="font-semibold">This receipt has been cancelled</span>
                    </div>
                    {receipt.cancellation_reason && (
                        <p className="text-sm text-muted-foreground mt-1">Reason: {receipt.cancellation_reason}</p>
                    )}
                    {receipt.cancelled_at && (
                        <p className="text-xs text-muted-foreground mt-1">Cancelled on: {formatDateTime(receipt.cancelled_at)}</p>
                    )}
                </div>
            )}

            {/* Cancel Dialog */}
            {showCancelDialog && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 no-print">
                    <Card className="w-full max-w-md mx-4">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-destructive">
                                <XCircle className="w-5 h-5" />
                                Cancel Receipt
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <p className="text-sm text-muted-foreground">
                                Are you sure you want to cancel receipt <strong>{receipt.receipt_no}</strong>? This action cannot be undone.
                            </p>
                            <div>
                                <label className="text-sm font-medium">Reason for cancellation *</label>
                                <textarea
                                    value={cancelReason}
                                    onChange={(e) => setCancelReason(e.target.value)}
                                    placeholder="Enter reason for cancellation..."
                                    className="w-full mt-1.5 px-3 py-2 border rounded-md text-sm min-h-[80px] focus:outline-none focus:ring-2 focus:ring-ring"
                                />
                            </div>
                            <div className="flex gap-2 justify-end">
                                <Button variant="outline" onClick={() => setShowCancelDialog(false)} disabled={cancelling}>
                                    Keep Receipt
                                </Button>
                                <Button variant="destructive" onClick={handleCancel} disabled={cancelling || !cancelReason.trim()}>
                                    {cancelling ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                            Cancelling...
                                        </>
                                    ) : (
                                        'Cancel Receipt'
                                    )}
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Header - No Print */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
                <div className="flex items-center gap-4">
                    <Link href="/dashboard/billing">
                        <Button variant="ghost" size="icon">
                            <ArrowLeft className="w-5 h-5" />
                        </Button>
                    </Link>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-2xl font-bold">Receipt {receipt.receipt_no}</h1>
                            {isCancelled && <Badge variant="destructive">Cancelled</Badge>}
                        </div>
                        <p className="text-muted-foreground">{formatDateTime(receipt.created_at)}</p>
                    </div>
                </div>
                <div className="flex items-center gap-2 ml-auto sm:ml-0">
                    {!isCancelled && user?.role === 'doctor' && (
                        <Button variant="outline" onClick={() => setShowCancelDialog(true)} className="gap-2 text-destructive hover:text-destructive">
                            <XCircle className="w-4 h-4" />
                            Cancel
                        </Button>
                    )}
                    <Button onClick={handlePrint} className="gap-2" disabled={isCancelled}>
                        <Printer className="w-4 h-4" />
                        Print Receipt
                    </Button>
                </div>
            </div>

            {/* Printable Receipt */}
            <div ref={printRef} className="print-receipt">
                <Card className="max-w-2xl mx-auto">
                    <CardContent className="p-8">
                        {/* Header */}
                        <div className="text-center border-b-2 border-black pb-4 mb-4">
                            <div className="flex items-center justify-center gap-2 mb-2">
                                <HeartLogoPrint className="w-10 h-10" />
                            </div>
                            <h1 className="text-xl font-bold">{CLINIC_INFO.name}</h1>
                            <p className="text-sm mt-1">{CLINIC_INFO.address}</p>
                            <p className="text-sm">Tel: {CLINIC_INFO.phones.join(', ')}</p>
                        </div>

                        {/* Receipt Info */}
                        <div className="flex justify-between border-b border-dashed pb-3 mb-4">
                            <div>
                                <p className="text-sm"><strong>Receipt No:</strong> {receipt.receipt_no}</p>
                            </div>
                            <div className="text-right">
                                <p className="text-sm"><strong>Date:</strong> {formatDateTime(receipt.created_at)}</p>
                            </div>
                        </div>

                        {/* Patient Info */}
                        <div className="border-b border-dashed pb-4 mb-4">
                            <h3 className="font-semibold mb-2">Patient Details</h3>
                            <div className="grid grid-cols-2 gap-2 text-sm">
                                <p><strong>Name:</strong> {receipt.patient_name}</p>
                                <p><strong>Age/Gender:</strong> {receipt.patient_age ? `${receipt.patient_age} yrs` : '-'} / {receipt.patient_gender || '-'}</p>
                                {receipt.patient_phone && <p><strong>Contact:</strong> +91 {receipt.patient_phone}</p>}
                                {receipt.patient_address && <p className="col-span-2"><strong>Address:</strong> {receipt.patient_address}</p>}
                            </div>
                        </div>

                        {/* Consultation Details */}
                        <div className="mb-4">
                            <h3 className="font-semibold mb-3">Consultation Details</h3>
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b">
                                        <th className="text-left py-2">Description</th>
                                        <th className="text-right py-2">Amount (Rs.)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {consultationTypes.includes('consultancy') && (
                                        <tr className="border-b border-dashed">
                                            <td className="py-2">Consultancy</td>
                                            <td className="text-right py-2">{receipt.consultancy_amount.toFixed(2)}</td>
                                        </tr>
                                    )}
                                    {consultationTypes.includes('ecg') && (
                                        <tr className="border-b border-dashed">
                                            <td className="py-2">E.C.G</td>
                                            <td className="text-right py-2">{receipt.ecg_amount.toFixed(2)}</td>
                                        </tr>
                                    )}
                                    {consultationTypes.includes('echo') && (
                                        <tr className="border-b border-dashed">
                                            <td className="py-2">E.C.H.O</td>
                                            <td className="text-right py-2">{receipt.echo_amount.toFixed(2)}</td>
                                        </tr>
                                    )}
                                </tbody>
                                <tfoot>
                                    <tr className="font-bold text-lg">
                                        <td className="py-3">Total</td>
                                        <td className="text-right py-3">Rs. {receipt.total_amount.toFixed(2)}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>

                        {/* Payment Info */}
                        <div className="bg-muted p-3 rounded mb-4 text-sm">
                            <div className="flex justify-between">
                                <span><strong>Payment Mode:</strong> {receipt.payment_mode}</span>
                                <span><strong>Status:</strong> {receipt.payment_status}</span>
                            </div>
                            {receipt.payment_status === 'Partial' && (
                                <div className="flex justify-between mt-2">
                                    <span><strong>Amount Paid:</strong> Rs. {receipt.amount_paid.toFixed(2)}</span>
                                    <span><strong>Amount Due:</strong> Rs. {receipt.amount_due.toFixed(2)}</span>
                                </div>
                            )}
                        </div>

                        {/* Notes */}
                        {receipt.notes && (
                            <div className="text-sm mb-4">
                                <p><strong>Notes:</strong> {receipt.notes}</p>
                            </div>
                        )}

                        {/* Footer */}
                        <div className="text-center border-t-2 border-black pt-4 mt-6">
                            <p className="font-medium">Thank You! Get Well Soon!</p>
                            <p className="text-xs text-muted-foreground mt-2">This is a computer generated receipt.</p>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Additional Info - No Print */}
            {visit && (visit.diagnosis || visit.prescription) && (
                <Card className="max-w-2xl mx-auto no-print">
                    <CardHeader>
                        <CardTitle>Medical Notes</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {visit.diagnosis && (
                            <div>
                                <p className="text-sm font-medium text-muted-foreground">Diagnosis</p>
                                <p className="mt-1">{visit.diagnosis}</p>
                            </div>
                        )}
                        {visit.prescription && (
                            <div>
                                <p className="text-sm font-medium text-muted-foreground">Prescription</p>
                                <p className="mt-1 whitespace-pre-wrap">{visit.prescription}</p>
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Print Styles */}
            <style jsx global>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .print-receipt, .print-receipt * {
            visibility: visible;
          }
          .print-receipt {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>
        </div>
    );
}
