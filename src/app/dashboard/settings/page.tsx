'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CLINIC_INFO, formatDate } from '@/lib/utils';
import {
    Download,
    Database,
    Key,
    Shield,
    HardDrive,
    Loader2,
    Check,
    AlertCircle,
    Trash2,
    RefreshCw,
} from 'lucide-react';

interface BackupFile {
    filename: string;
    size: number;
    created: string;
}

export default function SettingsPage() {
    const { user } = useAuth();
    const router = useRouter();
    const [backupLoading, setBackupLoading] = useState(false);
    const [backupSuccess, setBackupSuccess] = useState(false);
    const [backupError, setBackupError] = useState('');
    const [backups, setBackups] = useState<BackupFile[]>([]);
    const [loadingBackups, setLoadingBackups] = useState(true);
    const [downloadingFile, setDownloadingFile] = useState<string | null>(null);
    const [deletingFile, setDeletingFile] = useState<string | null>(null);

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

    // Fetch existing backups
    const fetchBackups = async () => {
        try {
            const res = await fetch('/api/backup');
            if (res.ok) {
                const data = await res.json();
                setBackups(data.backups || []);
            }
        } catch {
            // Silently fail
        } finally {
            setLoadingBackups(false);
        }
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => {
        fetchBackups();
    }, []);

    const handleBackup = async () => {
        setBackupLoading(true);
        setBackupError('');
        setBackupSuccess(false);

        try {
            const res = await fetch('/api/backup', { method: 'POST' });
            if (res.ok) {
                setBackupSuccess(true);
                fetchBackups(); // Refresh backup list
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

    const handleDownloadBackup = async (filename: string) => {
        setDownloadingFile(filename);
        try {
            const res = await fetch(`/api/backup/${encodeURIComponent(filename)}`);
            if (res.ok) {
                const blob = await res.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                window.URL.revokeObjectURL(url);
                document.body.removeChild(a);
            }
        } catch {
            setBackupError('Failed to download backup');
        } finally {
            setDownloadingFile(null);
        }
    };

    const handleDeleteBackup = async (filename: string) => {
        if (!confirm(`Are you sure you want to delete "${filename}"?`)) return;
        
        setDeletingFile(filename);
        try {
            const res = await fetch(`/api/backup/${encodeURIComponent(filename)}`, {
                method: 'DELETE'
            });
            if (res.ok) {
                fetchBackups(); // Refresh backup list
            } else {
                const data = await res.json();
                setBackupError(data.error || 'Failed to delete backup');
            }
        } catch {
            setBackupError('Failed to delete backup');
        } finally {
            setDeletingFile(null);
        }
    };

    const formatFileSize = (bytes: number) => {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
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
                        Create and manage backups of your clinic database.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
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
                        <Button 
                            variant="outline" 
                            size="icon" 
                            onClick={fetchBackups}
                            disabled={loadingBackups}
                        >
                            <RefreshCw className={`w-4 h-4 ${loadingBackups ? 'animate-spin' : ''}`} />
                        </Button>
                    </div>
                    
                    {backupError && (
                        <p className="text-sm text-destructive flex items-center gap-1">
                            <AlertCircle className="w-4 h-4" />
                            {backupError}
                        </p>
                    )}

                    {/* Existing Backups List */}
                    {backups.length > 0 && (
                        <div className="space-y-2">
                            <p className="text-sm font-medium text-muted-foreground">
                                Existing Backups ({backups.length})
                            </p>
                            <div className="space-y-2 max-h-64 overflow-y-auto">
                                {backups.map((backup) => (
                                    <div 
                                        key={backup.filename} 
                                        className="flex items-center justify-between p-3 bg-accent/50 rounded-lg"
                                    >
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-medium truncate">
                                                {backup.filename}
                                            </p>
                                            <p className="text-xs text-muted-foreground">
                                                {formatFileSize(backup.size)} • {formatDate(backup.created)}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2 ml-4">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => handleDownloadBackup(backup.filename)}
                                                disabled={downloadingFile === backup.filename}
                                            >
                                                {downloadingFile === backup.filename ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <Download className="w-4 h-4" />
                                                )}
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => handleDeleteBackup(backup.filename)}
                                                disabled={deletingFile === backup.filename}
                                                className="text-destructive hover:text-destructive"
                                            >
                                                {deletingFile === backup.filename ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <Trash2 className="w-4 h-4" />
                                                )}
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <p className="text-sm text-muted-foreground">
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
