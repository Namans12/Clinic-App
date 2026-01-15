'use client';

import { ThemeToggle } from './ThemeToggle';
import { useAuth } from '@/contexts/AuthContext';
import { formatDate } from '@/lib/utils';

export function Header() {
    const { user } = useAuth();

    return (
        <header className="sticky top-0 z-30 bg-card/80 backdrop-blur-sm border-b border-border">
            <div className="flex items-center justify-between px-6 py-4">
                <div className="lg:hidden w-10" /> {/* Spacer for mobile menu button */}

                <div className="flex-1">
                    <h2 className="text-lg font-semibold text-foreground">
                        Welcome, {user?.name}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                        {formatDate(new Date())}
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <ThemeToggle />
                </div>
            </div>
        </header>
    );
}
