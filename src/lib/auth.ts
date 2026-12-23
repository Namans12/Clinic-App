import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { NextRequest } from 'next/server';
import db from './db';

// In production JWT_SECRET MUST be set as an environment variable.
// In development a safe fallback is used for convenience.
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
    throw new Error('FATAL: JWT_SECRET environment variable is not set. The application cannot start safely.');
}
const JWT_SECRET = process.env.JWT_SECRET || 'dr-devendra-heart-care-dev-only-not-for-production';
const SESSION_DURATION = 15 * 60 * 1000; // 15 minutes in milliseconds

export interface User {
    id: number;
    username: string;
    role: 'doctor' | 'receptionist';
    name: string;
}

export interface Session {
    user: User;
    expiresAt: number;
}

// Initialize default users if they don't exist
export function initializeDefaultUsers() {
    const doctorExists = db.prepare('SELECT id FROM users WHERE username = ?').get('doctor');
    const receptionistExists = db.prepare('SELECT id FROM users WHERE username = ?').get('receptionist');

    if (!doctorExists) {
        const hashedPassword = bcrypt.hashSync('doctor123', 10);
        db.prepare(`
      INSERT INTO users (username, password_hash, role, name) 
      VALUES (?, ?, ?, ?)
    `).run('doctor', hashedPassword, 'doctor', 'Dr. Devendra');
    }

    if (!receptionistExists) {
        const hashedPassword = bcrypt.hashSync('reception123', 10);
        db.prepare(`
      INSERT INTO users (username, password_hash, role, name) 
      VALUES (?, ?, ?, ?)
    `).run('receptionist', hashedPassword, 'receptionist', 'Receptionist');
    }
}

// Verify user credentials
export function verifyCredentials(username: string, password: string): User | null {
    const user = db.prepare(`
    SELECT id, username, password_hash, role, name FROM users WHERE username = ?
  `).get(username) as { id: number; username: string; password_hash: string; role: 'doctor' | 'receptionist'; name: string } | undefined;

    if (!user) return null;

    const isValid = bcrypt.compareSync(password, user.password_hash);
    if (!isValid) return null;

    // Update last login
    db.prepare('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?').run(user.id);

    return {
        id: user.id,
        username: user.username,
        role: user.role,
        name: user.name,
    };
}

// Create JWT token
export function createToken(user: User): string {
    return jwt.sign(
        {
            userId: user.id,
            username: user.username,
            role: user.role,
            name: user.name,
            expiresAt: Date.now() + SESSION_DURATION,
        },
        JWT_SECRET,
        { expiresIn: '15m' }
    );
}

// Browsers drop `Secure` cookies on plain http, which is how phones and other
// PCs reach the app over the clinic network. Only set the flag on https.
export function isHttps(request: NextRequest): boolean {
    const proto = request.headers.get('x-forwarded-proto')?.split(',')[0].trim()
        || request.nextUrl.protocol.replace(':', '');
    return proto === 'https';
}

// Verify JWT token
export function verifyToken(token: string): Session | null {
    try {
        const decoded = jwt.verify(token, JWT_SECRET) as {
            userId: number;
            username: string;
            role: 'doctor' | 'receptionist';
            name: string;
            expiresAt: number;
        };

        return {
            user: {
                id: decoded.userId,
                username: decoded.username,
                role: decoded.role,
                name: decoded.name,
            },
            expiresAt: decoded.expiresAt,
        };
    } catch {
        return null;
    }
}

// Change password
export function changePassword(userId: number, currentPassword: string, newPassword: string): boolean {
    const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(userId) as { password_hash: string } | undefined;

    if (!user) return false;

    const isValid = bcrypt.compareSync(currentPassword, user.password_hash);
    if (!isValid) return false;

    const newHash = bcrypt.hashSync(newPassword, 10);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, userId);

    return true;
}

// Log audit action
export function logAudit(userId: number | null, action: string, entityType?: string, entityId?: number, details?: string) {
    db.prepare(`
    INSERT INTO audit_log (user_id, action, entity_type, entity_id, details)
    VALUES (?, ?, ?, ?, ?)
  `).run(userId, action, entityType || null, entityId || null, details || null);
}

// Initialize users on import
initializeDefaultUsers();
