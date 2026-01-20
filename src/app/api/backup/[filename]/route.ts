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

// GET - Download a specific backup file
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ filename: string }> }
) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (user.role !== 'doctor') {
        return NextResponse.json({ error: 'Forbidden: Doctor access required' }, { status: 403 });
    }

    const { filename } = await params;

    // Validate filename to prevent directory traversal attacks
    if (!filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
        return NextResponse.json({ error: 'Invalid filename' }, { status: 400 });
    }

    // Only allow .db files
    if (!filename.endsWith('.db')) {
        return NextResponse.json({ error: 'Invalid file type' }, { status: 400 });
    }

    try {
        const backupsDir = path.join(process.cwd(), 'backups');
        const filePath = path.join(backupsDir, filename);

        // Check if file exists
        if (!fs.existsSync(filePath)) {
            return NextResponse.json({ error: 'Backup file not found' }, { status: 404 });
        }

        // Read the file
        const fileBuffer = fs.readFileSync(filePath);
        const stats = fs.statSync(filePath);

        // Return the file as a download
        return new NextResponse(fileBuffer, {
            headers: {
                'Content-Type': 'application/octet-stream',
                'Content-Disposition': `attachment; filename="${filename}"`,
                'Content-Length': stats.size.toString(),
            },
        });
    } catch (error) {
        console.error('Error downloading backup:', error);
        return NextResponse.json({ error: 'Failed to download backup' }, { status: 500 });
    }
}

// DELETE - Delete a specific backup file
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ filename: string }> }
) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (user.role !== 'doctor') {
        return NextResponse.json({ error: 'Forbidden: Doctor access required' }, { status: 403 });
    }

    const { filename } = await params;

    // Validate filename to prevent directory traversal attacks
    if (!filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
        return NextResponse.json({ error: 'Invalid filename' }, { status: 400 });
    }

    if (!filename.endsWith('.db')) {
        return NextResponse.json({ error: 'Invalid file type' }, { status: 400 });
    }

    try {
        const backupsDir = path.join(process.cwd(), 'backups');
        const filePath = path.join(backupsDir, filename);

        if (!fs.existsSync(filePath)) {
            return NextResponse.json({ error: 'Backup file not found' }, { status: 404 });
        }

        // Delete main file and associated WAL/SHM files
        fs.unlinkSync(filePath);
        if (fs.existsSync(filePath + '-wal')) fs.unlinkSync(filePath + '-wal');
        if (fs.existsSync(filePath + '-shm')) fs.unlinkSync(filePath + '-shm');

        return NextResponse.json({ success: true, message: 'Backup deleted successfully' });
    } catch (error) {
        console.error('Error deleting backup:', error);
        return NextResponse.json({ error: 'Failed to delete backup' }, { status: 500 });
    }
}
