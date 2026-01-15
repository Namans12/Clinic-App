'use server';

import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { verifyToken } from '@/lib/auth';

// Helper to get authenticated user
function getUser(request: NextRequest) {
    const token = request.cookies.get('auth-token')?.value;
    if (!token) return null;
    const session = verifyToken(token);
    return session?.user || null;
}

interface DuplicateCheckRequest {
    first_name: string;
    last_name: string;
    phone?: string;
    age?: number;
}

// POST - Check for potential duplicate patients
export async function POST(request: NextRequest) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body: DuplicateCheckRequest = await request.json();
        const { first_name, last_name, phone, age } = body;

        if (!first_name || !last_name) {
            return NextResponse.json({ duplicates: [] });
        }

        // Build query for potential duplicates
        // Match: (first_name + last_name) AND (phone OR age)
        let query = `
            SELECT id, first_name, middle_name, last_name, age, gender, phone, city,
                (first_name || ' ' || COALESCE(middle_name || ' ', '') || last_name) as name
            FROM patients
            WHERE LOWER(first_name) = LOWER(?) AND LOWER(last_name) = LOWER(?)
        `;
        const params: (string | number)[] = [first_name.trim(), last_name.trim()];

        const conditions: string[] = [];

        if (phone && phone.length >= 5) {
            conditions.push('phone LIKE ?');
            params.push(`%${phone}%`);
        }

        if (age && age > 0) {
            // Allow age to be within ±2 years for flexibility
            conditions.push('(age BETWEEN ? AND ?)');
            params.push(age - 2, age + 2);
        }

        if (conditions.length > 0) {
            query += ` AND (${conditions.join(' OR ')})`;
        }

        query += ' LIMIT 5';

        const duplicates = db.prepare(query).all(...params);

        return NextResponse.json({ duplicates });
    } catch (error) {
        console.error('Error checking duplicates:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
