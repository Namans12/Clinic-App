import { NextRequest, NextResponse } from 'next/server';
import { verifyCredentials, createToken } from '@/lib/auth';
import { loginSchema } from '@/lib/validations';

// In-memory rate limiter: max 5 attempts per IP per 15 minutes
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

function getClientIP(request: NextRequest): string {
    return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
           request.headers.get('x-real-ip') ||
           '127.0.0.1';
}

export async function POST(request: NextRequest) {
    try {
        const ip = getClientIP(request);
        const now = Date.now();

        // Check rate limit
        const entry = loginAttempts.get(ip);
        if (entry) {
            if (now < entry.resetAt) {
                if (entry.count >= MAX_ATTEMPTS) {
                    const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000);
                    return NextResponse.json(
                        { error: `Too many login attempts. Try again in ${Math.ceil(retryAfterSec / 60)} minute(s).` },
                        { status: 429 }
                    );
                }
            } else {
                // Window expired, reset
                loginAttempts.delete(ip);
            }
        }

        const body = await request.json();

        // Validate input
        const result = loginSchema.safeParse(body);
        if (!result.success) {
            return NextResponse.json(
                { error: 'Invalid input', details: result.error.flatten() },
                { status: 400 }
            );
        }

        const { username, password } = result.data;

        // Verify credentials
        const user = verifyCredentials(username, password);
        if (!user) {
            // Increment rate limit counter on failed attempt
            const current = loginAttempts.get(ip);
            if (current && now < current.resetAt) {
                current.count += 1;
            } else {
                loginAttempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
            }
            return NextResponse.json(
                { error: 'Invalid username or password' },
                { status: 401 }
            );
        }

        // Successful login — clear rate limit for this IP
        loginAttempts.delete(ip);

        // Create token
        const token = createToken(user);

        // Create response with cookie
        const response = NextResponse.json({
            success: true,
            user: {
                id: user.id,
                username: user.username,
                role: user.role,
                name: user.name,
            },
        });

        // Set HTTP-only cookie
        response.cookies.set('auth-token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: 15 * 60, // 15 minutes
            path: '/',
        });

        return response;
    } catch (error) {
        console.error('Login error:', error);
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        );
    }
}
