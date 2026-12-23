import { NextRequest, NextResponse } from 'next/server';
import { isHttps } from '@/lib/auth';

export async function POST(request: NextRequest) {
    const response = NextResponse.json({ success: true });

    // Clear the auth cookie
    response.cookies.set('auth-token', '', {
        httpOnly: true,
        secure: isHttps(request),
        sameSite: 'lax',
        maxAge: 0,
        path: '/',
    });

    return response;
}
