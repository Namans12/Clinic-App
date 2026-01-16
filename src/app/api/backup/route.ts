import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth';
import fs from 'fs';
import path from 'path';

// Helper to get authenticated user
function getUser(request: NextRequest) {
    const token = request.cookies.get('auth-token')?.value;
    if (!token) return null;
    const session = verifyToken(token);
    return session?.user || null;
}

// POST - Create backup
export async function POST(request: NextRequest) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (user.role !== 'doctor') {
        return NextResponse.json({ error: 'Forbidden: Doctor access required' }, { status: 403 });
    }

    try {
        const dataDir = path.join(process.cwd(), 'data');
        const backupsDir = path.join(process.cwd(), 'backups');
        const dbPath = path.join(dataDir, 'clinic.db');

        // Create backups directory if it doesn't exist
        if (!fs.existsSync(backupsDir)) {
            fs.mkdirSync(backupsDir, { recursive: true });
        }

        // Generate backup filename with timestamp
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const backupFilename = `clinic-backup-${timestamp}.db`;
        const backupPath = path.join(backupsDir, backupFilename);

        // Copy database file
        fs.copyFileSync(dbPath, backupPath);

        // Also copy WAL and SHM files if they exist
        const walPath = dbPath + '-wal';
        const shmPath = dbPath + '-shm';

        if (fs.existsSync(walPath)) {
            fs.copyFileSync(walPath, backupPath + '-wal');
        }
        if (fs.existsSync(shmPath)) {
            fs.copyFileSync(shmPath, backupPath + '-shm');
        }

        // Get list of all backups
        const backups = fs.readdirSync(backupsDir)
            .filter(f => f.endsWith('.db'))
            .map(f => ({
                filename: f,
                path: path.join(backupsDir, f),
                size: fs.statSync(path.join(backupsDir, f)).size,
                created: fs.statSync(path.join(backupsDir, f)).mtime,
            }))
            .sort((a, b) => b.created.getTime() - a.created.getTime());

        // Keep only last 10 backups
        if (backups.length > 10) {
            const toDelete = backups.slice(10);
            for (const backup of toDelete) {
                fs.unlinkSync(backup.path);
                // Also delete associated WAL and SHM files
                if (fs.existsSync(backup.path + '-wal')) fs.unlinkSync(backup.path + '-wal');
                if (fs.existsSync(backup.path + '-shm')) fs.unlinkSync(backup.path + '-shm');
            }
        }

        return NextResponse.json({
            success: true,
            filename: backupFilename,
            path: backupPath,
            backupCount: Math.min(backups.length, 10),
        });
    } catch (error) {
        console.error('Error creating backup:', error);
        return NextResponse.json({ error: 'Failed to create backup' }, { status: 500 });
    }
}

// GET - List backups
export async function GET(request: NextRequest) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (user.role !== 'doctor') {
        return NextResponse.json({ error: 'Forbidden: Doctor access required' }, { status: 403 });
    }

    try {
        const backupsDir = path.join(process.cwd(), 'backups');

        if (!fs.existsSync(backupsDir)) {
            return NextResponse.json({ backups: [] });
        }

        const backups = fs.readdirSync(backupsDir)
            .filter(f => f.endsWith('.db'))
            .map(f => {
                const stats = fs.statSync(path.join(backupsDir, f));
                return {
                    filename: f,
                    size: stats.size,
                    created: stats.mtime,
                };
            })
            .sort((a, b) => b.created.getTime() - a.created.getTime());

        return NextResponse.json({ backups });
    } catch (error) {
        console.error('Error listing backups:', error);
        return NextResponse.json({ error: 'Failed to list backups' }, { status: 500 });
    }
}
