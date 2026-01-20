'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface Props {
    children: ReactNode;
    fallback?: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
    errorInfo: ErrorInfo | null;
}

class ErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = {
            hasError: false,
            error: null,
            errorInfo: null,
        };
    }

    static getDerivedStateFromError(error: Error): Partial<State> {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
        console.error('Error Boundary caught an error:', error, errorInfo);
        this.setState({ errorInfo });
        
        // You could also log to an error reporting service here
        // logErrorToService(error, errorInfo);
    }

    handleReset = (): void => {
        this.setState({ hasError: false, error: null, errorInfo: null });
    };

    handleReload = (): void => {
        window.location.reload();
    };

    handleGoHome = (): void => {
        window.location.href = '/dashboard';
    };

    render(): ReactNode {
        if (this.state.hasError) {
            if (this.props.fallback) {
                return this.props.fallback;
            }

            return (
                <div className="min-h-screen flex items-center justify-center p-4 bg-background">
                    <Card className="max-w-lg w-full">
                        <CardHeader className="text-center">
                            <div className="flex justify-center mb-4">
                                <div className="p-3 rounded-full bg-destructive/10">
                                    <AlertTriangle className="w-10 h-10 text-destructive" />
                                </div>
                            </div>
                            <CardTitle className="text-xl">Something went wrong</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <p className="text-center text-muted-foreground">
                                An unexpected error occurred. Please try refreshing the page or go back to the dashboard.
                            </p>
                            
                            {process.env.NODE_ENV === 'development' && this.state.error && (
                                <div className="p-3 rounded-lg bg-destructive/5 border border-destructive/20">
                                    <p className="text-sm font-mono text-destructive break-all">
                                        {this.state.error.message}
                                    </p>
                                    {this.state.errorInfo?.componentStack && (
                                        <details className="mt-2">
                                            <summary className="text-xs text-muted-foreground cursor-pointer">
                                                Stack trace
                                            </summary>
                                            <pre className="mt-2 text-xs text-muted-foreground overflow-auto max-h-40">
                                                {this.state.errorInfo.componentStack}
                                            </pre>
                                        </details>
                                    )}
                                </div>
                            )}

                            <div className="flex flex-col sm:flex-row gap-2">
                                <Button onClick={this.handleReset} variant="outline" className="flex-1 gap-2">
                                    <RefreshCw className="w-4 h-4" />
                                    Try Again
                                </Button>
                                <Button onClick={this.handleReload} variant="outline" className="flex-1 gap-2">
                                    <RefreshCw className="w-4 h-4" />
                                    Reload Page
                                </Button>
                                <Button onClick={this.handleGoHome} className="flex-1 gap-2">
                                    <Home className="w-4 h-4" />
                                    Go to Dashboard
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;

// Hook-based error boundary for functional components
export function useErrorHandler() {
    const [error, setError] = React.useState<Error | null>(null);

    const resetError = React.useCallback(() => {
        setError(null);
    }, []);

    const handleError = React.useCallback((error: Error) => {
        setError(error);
    }, []);

    React.useEffect(() => {
        if (error) {
            throw error;
        }
    }, [error]);

    return { handleError, resetError };
}
