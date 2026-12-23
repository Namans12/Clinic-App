import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth';
import db from '@/lib/db';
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
        const backupsDir = path.join(process.cwd(), 'backups');

        // Create backups directory if it doesn't exist
        if (!fs.existsSync(backupsDir)) {
            fs.mkdirSync(backupsDir, { recursive: true });
        }

        // Generate backup filename with timestamp
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const backupFilename = `clinic-backup-${timestamp}.db`;
        const backupPath = path.join(backupsDir, backupFilename);

        // Use db.backup() for a consistent, WAL-safe backup
        await db.backup(backupPath);

        // Get list of all backups
        const backups = fs.readdirSync(backupsDir)
            .filter(f => f.endsWith('.db'))
            .map(f => ({
                filename: f,
                size: fs.statSync(path.join(backupsDir, f)).size,
                created: fs.statSync(path.join(backupsDir, f)).mtime,
            }))
            .sort((a, b) => b.created.getTime() - a.created.getTime());

        // Keep only last 10 backups
        if (backups.length > 10) {
            const toDelete = backups.slice(10);
            for (const backup of toDelete) {
                const oldPath = path.join(backupsDir, backup.filename);
                fs.unlinkSync(oldPath);
                // Also delete associated WAL and SHM files if they exist
                if (fs.existsSync(oldPath + '-wal')) fs.unlinkSync(oldPath + '-wal');
                if (fs.existsSync(oldPath + '-shm')) fs.unlinkSync(oldPath + '-shm');
            }
        }

        return NextResponse.json({
            success: true,
            filename: backupFilename,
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
