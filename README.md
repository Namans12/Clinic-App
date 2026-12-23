# Dr. Devendra Clinic — Practice Management System

Next.js clinic ERP with separate doctor and receptionist dashboards: patient records, appointments, visit notes, billing with PDF receipts, and reporting. Local SQLite, no cloud.

> **Database is not tracked.** `data/clinic.db` is generated locally on first run and is covered by `.gitignore`. Keep it that way — see [Data handling](#data-handling).

## Overview

A single-clinic practice management system for one doctor and one receptionist, with role-separated views over shared data. The receptionist registers patients, books appointments, and issues receipts; the doctor sees clinical history and visit notes.

Everything runs locally — SQLite on the clinic's own machine, JWT sessions, bcrypt-hashed logins. No external database, no subscription.

## Features

- **Patient records** — demographics, contact details, blood group, allergies, chronic conditions, emergency contacts, notes
- **Duplicate detection** on registration
- **Patient merging** — reconcile records that were entered twice
- **Follow-ups** — scheduled follow-up tracking
- **Appointments** — booking, rescheduling, per-day views
- **Visits** — clinical notes tied to patient history
- **Billing** — PDF receipts via `@react-pdf/renderer`
- **Reports** — charted summaries with Recharts
- **Backups** — create snapshots and **download them**
- **Role-based access** — doctor and receptionist dashboards
- **Audit log**
- **Error boundary** — graceful failure instead of a blank page

## What changed since `v2.0`

Added patient merging, follow-ups, backup downloads, an error boundary, and much stricter duplicate detection. The `Final` branch, now merged, added:

- Cancelled receipts no longer count towards reports
- Logins are blocked for 15 minutes after 5 wrong passwords from the same address
- Only the doctor can cancel appointments, and they are marked cancelled rather than deleted
- Receipts can be exported as CSV
- Backups are safe to take while the app is running
- Security headers, installable app (PWA) files, keyboard shortcuts, and a payment-method breakdown in reports

## Tech Stack

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · `better-sqlite3` 12 · `jsonwebtoken` · `bcryptjs` · React Hook Form + Zod · `@react-pdf/renderer` · Recharts · `date-fns` · Lucide

## Prerequisites

- Node.js 20+
- Build tools for `better-sqlite3` (Visual Studio Build Tools on Windows)

## Installation

```bash
git clone https://github.com/Namans12/Clinic-App.git
cd Clinic-App
npm install
npm run dev
```

Open <http://localhost:3000>.

### Production

`JWT_SECRET` signs login sessions and must be set for both `npm run build` and `npm start`; the app refuses to start in production without it. Use a long random value, and never commit it (`.env*` files are ignored by git):

```bash
echo "JWT_SECRET=$(openssl rand -hex 32)" > .env.local
```

Change the default passwords of both accounts straight after the first login. They are visible in this public repository.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |

## API Routes

| Route | Purpose |
|---|---|
| `/api/auth/login`, `/logout`, `/session`, `/change-password` | Authentication |
| `/api/patients`, `/api/patients/[id]` | Patient CRUD |
| `/api/patients/check-duplicate` | Duplicate detection |
| `/api/patients/merge` | Merge duplicate records |
| `/api/appointments`, `/api/appointments/[id]` | Appointments |
| `/api/follow-ups` | Follow-up scheduling |
| `/api/receipts`, `/api/receipts/[id]` | Billing |
| `/api/reports` | Report data |
| `/api/backup`, `/api/backup/[filename]` | Create and download backups |

## Project Structure

```
src/
  app/
    api/            route handlers (see above)
    dashboard/      patients, appointments, billing, reports, settings
    login/
  components/       shared UI, including ErrorBoundary
  lib/
    db.ts           SQLite connection and queries
    auth.ts         JWT sessions, bcrypt
    validations.ts  Zod schemas
    utils.ts
data/
  clinic.db         SQLite database — see Data handling
```

## Database

Seven tables: `users`, `patients`, `visits`, `receipts`, `appointments`, `audit_log`, `sqlite_sequence`.

## Data handling

This repository is **public**, and the app stores real patient data — names, ages, phone numbers, addresses, and clinical notes. The database is deliberately kept out of version control.

`.gitignore` covers:

```
*.db
*.db-wal
*.db-shm
```

`data/clinic.db` is created locally when the app first runs. Do not force-add it, and do not commit backups produced by `/api/backup` — they contain the same records.

If you need sample data for development, write a seed script that generates synthetic patients rather than sharing a real database file.

## Branches

| Branch | Notes |
|---|---|
| `master` *(default)* | Current trunk, including everything from `Final` |
| `Final` | Merged into `master` |
| `experimental` | January 2026 trial work, superseded by `master` |
| `old` | Early snapshot from before `v2.0`'s patient export and sorting; kept for history only |

The original version is tagged `v2.0`.

## License

Not specified.
