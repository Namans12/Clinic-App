import Image from 'next/image';

export function HeartLogo({ className = "w-10 h-10" }: { className?: string }) {
    return (
        <div className={`relative ${className}`}>
            <Image
                src="/logo.svg"
                alt="Clinic Logo"
                fill
                className="object-contain"
                priority
            />
        </div>
    );
}

export function HeartLogoPrint({ className = "w-10 h-10" }: { className?: string }) {
    return (
        <div className={`relative ${className}`}>
            <Image
                src="/logo.svg"
                alt="Clinic Logo"
                fill
                className="object-contain"
            />
        </div>
    );
}
