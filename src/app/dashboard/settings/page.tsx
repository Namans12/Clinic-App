'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CLINIC_INFO } from '@/lib/utils';
import {
    Download,
    Database,
    Key,
    Shield,
    HardDrive,
    Loader2,
    Check,
    AlertCircle,
} from 'lucide-react';

export default function SettingsPage() {
    const { user } = useAuth();
    const router = useRouter();
    const [backupLoading, setBackupLoading] = useState(false);
    const [backupSuccess, setBackupSuccess] = useState(false);
    const [backupError, setBackupError] = useState('');

    const [passwordForm, setPasswordForm] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
    });
    const [passwordLoading, setPasswordLoading] = useState(false);
    const [passwordMessage, setPasswordMessage] = useState({ type: '', text: '' });

    // Redirect if not doctor
    if (user && user.role !== 'doctor') {
        router.push('/dashboard');
        return null;
    }

    const handleBackup = async () => {
        setBackupLoading(true);
        setBackupError('');
        setBackupSuccess(false);

        try {
            const res = await fetch('/api/backup', { method: 'POST' });
            if (res.ok) {
                const data = await res.json();
                setBackupSuccess(true);
                setTimeout(() => setBackupSuccess(false), 3000);
            } else {
                const data = await res.json();
                setBackupError(data.error || 'Backup failed');
            }
        } catch {
            setBackupError('Network error');
        } finally {
            setBackupLoading(false);
        }
    };

    const handlePasswordChange = async (e: React.FormEvent) => {
        e.preventDefault();
        if (passwordForm.newPassword !== passwordForm.confirmPassword) {
            setPasswordMessage({ type: 'error', text: 'Passwords do not match' });
            return;
        }
        if (passwordForm.newPassword.length < 6) {
            setPasswordMessage({ type: 'error', text: 'Password must be at least 6 characters' });
            return;
        }

        setPasswordLoading(true);
        setPasswordMessage({ type: '', text: '' });

        try {
            const res = await fetch('/api/auth/change-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    currentPassword: passwordForm.currentPassword,
                    newPassword: passwordForm.newPassword,
                }),
            });

            if (res.ok) {
                setPasswordMessage({ type: 'success', text: 'Password changed successfully' });
                setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
            } else {
                const data = await res.json();
                setPasswordMessage({ type: 'error', text: data.error || 'Failed to change password' });
            }
        } catch {
            setPasswordMessage({ type: 'error', text: 'Network error' });
        } finally {
            setPasswordLoading(false);
        }
    };

    return (
        <div className="space-y-6 animate-fade-in max-w-2xl">
            <div>
                <h1 className="text-2xl font-bold">Settings</h1>
                <p className="text-muted-foreground">Manage clinic settings and data</p>
            </div>

            {/* Clinic Info */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Shield className="w-5 h-5" />
                        Clinic Information
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                    <div>
                        <p className="text-sm font-medium text-muted-foreground">Clinic Name</p>
                        <p className="font-medium">{CLINIC_INFO.name}</p>
                    </div>
                    <div>
                        <p className="text-sm font-medium text-muted-foreground">Address</p>
                        <p>{CLINIC_INFO.address}</p>
                    </div>
                    <div>
                        <p className="text-sm font-medium text-muted-foreground">Contact</p>
                        <p>{CLINIC_INFO.phones.join(', ')}</p>
                    </div>
                </CardContent>
            </Card>

            {/* Backup */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Database className="w-5 h-5" />
                        Data Backup
                    </CardTitle>
                    <CardDescription>
                        Create a backup of your clinic database. Backups are stored in the /backups folder.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center gap-4">
                        <Button onClick={handleBackup} disabled={backupLoading} className="gap-2">
                            {backupLoading ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Creating Backup...
                                </>
                            ) : backupSuccess ? (
                                <>
                                    <Check className="w-4 h-4" />
                                    Backup Created!
                                </>
                            ) : (
                                <>
                                    <HardDrive className="w-4 h-4" />
                                    Create Backup
                                </>
                            )}
                        </Button>
                    </div>
                    {backupError && (
                        <p className="text-sm text-destructive mt-2 flex items-center gap-1">
                            <AlertCircle className="w-4 h-4" />
                            {backupError}
                        </p>
                    )}
                    <p className="text-sm text-muted-foreground mt-4">
                        Tip: The system automatically keeps the last 10 backups. Older backups are deleted automatically.
                    </p>
                </CardContent>
            </Card>

            {/* Change Password */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Key className="w-5 h-5" />
                        Change Password
                    </CardTitle>
                    <CardDescription>
                        Update your account password
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handlePasswordChange} className="space-y-4">
                        {passwordMessage.text && (
                            <div className={`p-3 rounded-lg text-sm ${passwordMessage.type === 'error'
                                    ? 'bg-destructive/10 border border-destructive/20 text-destructive'
                                    : 'bg-green-500/10 border border-green-500/20 text-green-600'
                                }`}>
                                {passwordMessage.text}
                            </div>
                        )}

                        <Input
                            label="Current Password"
                            type="password"
                            value={passwordForm.currentPassword}
                            onChange={(e) => setPasswordForm(prev => ({ ...prev, currentPassword: e.target.value }))}
                            required
                        />
                        <Input
                            label="New Password"
                            type="password"
                            value={passwordForm.newPassword}
                            onChange={(e) => setPasswordForm(prev => ({ ...prev, newPassword: e.target.value }))}
                            required
                        />
                        <Input
                            label="Confirm New Password"
                            type="password"
                            value={passwordForm.confirmPassword}
                            onChange={(e) => setPasswordForm(prev => ({ ...prev, confirmPassword: e.target.value }))}
                            required
                        />

                        <Button type="submit" disabled={passwordLoading}>
                            {passwordLoading ? (
                                <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    Changing...
                                </>
                            ) : (
                                'Change Password'
                            )}
                        </Button>
                    </form>
                </CardContent>
            </Card>

            {/* Default Credentials */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Shield className="w-5 h-5" />
                        Default Login Credentials
                    </CardTitle>
                    <CardDescription>
                        Please change these after first login
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-3 text-sm">
                        <div className="p-3 rounded-lg bg-accent">
                            <p className="font-medium">Doctor Account</p>
                            <p className="text-muted-foreground">Username: doctor | Password: doctor123</p>
                        </div>
                        <div className="p-3 rounded-lg bg-accent">
                            <p className="font-medium">Receptionist Account</p>
                            <p className="text-muted-foreground">Username: receptionist | Password: reception123</p>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
