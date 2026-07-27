# Dr. Devendra Clinic — Practice Management System (Dupe of [Clinic-App-Decoy](https://github.com/Namans12/Clinic-App-Decoy))

Next.js clinic ERP with separate doctor and receptionist dashboards: patient records, appointments, visit notes, billing with PDF receipts, and reporting. Local SQLite, no cloud.

> **Copy of [`Clinic-App-Decoy`](https://github.com/Namans12/Clinic-App-Decoy)**, taken 2026-01-17 — that repo was created two days earlier and holds the `v2.0` tag. Despite the naming, **this is the maintained version**: all development after the split happened here.

> **Database is not tracked.** `data/clinic.db` is generated locally on first run and is covered by `.gitignore`. Keep it that way — see [Data handling](#data-handling).

## Overview

A single-clinic practice management system for one doctor and one receptionist, with role-separated views over shared data. The receptionist registers patients, books appointments, and issues receipts; the doctor sees clinical history and visit notes.

Everything runs locally — SQLite on the clinic's own machine, JWT sessions, bcrypt-hashed logins. No external database, no subscription.

## Features

- **Patient records** — demographics, contact details, blood group, allergies, chronic conditions, emergency contacts, notes
- **Duplicate detection** on registration
- **Patient merging** — reconcile records that were entered twice *(added in this repo)*
- **Follow-ups** — scheduled follow-up tracking *(added in this repo)*
- **Appointments** — booking, rescheduling, per-day views
- **Visits** — clinical notes tied to patient history
- **Billing** — PDF receipts via `@react-pdf/renderer`
- **Reports** — charted summaries with Recharts
- **Backups** — create snapshots and **download them** *(download added in this repo)*
- **Role-based access** — doctor and receptionist dashboards
- **Audit log**
- **Error boundary** — graceful failure instead of a blank page *(added in this repo)*

## What changed versus `Clinic-App-Decoy`

66 files there, 68 here — 47 identical, 17 modified, 4 added, 2 removed.

### Added

| File | Purpose |
|---|---|
| `src/app/api/patients/merge/route.ts` | Merge duplicate patient records |
| `src/app/api/follow-ups/route.ts` | Follow-up scheduling |
| `src/app/api/backup/[filename]/route.ts` | Download a specific backup |
| `src/components/ErrorBoundary.tsx` | Client-side error boundary |

### Removed

`data/clinic.db-shm` and `data/clinic.db-wal` — SQLite runtime sidecars. Both repos now ignore all `*.db*` artefacts.

### Modified

| File | origin | here | Δ |
|---|---|---|---|
| `src/app/api/patients/route.ts` | 233 | 481 | +248 |
| `src/app/api/patients/check-duplicate/route.ts` | 73 | 257 | +184 |
| `src/app/api/appointments/route.ts` | 120 | 302 | +182 |
| `src/app/dashboard/appointments/page.tsx` | 242 | 406 | +164 |
| `src/app/dashboard/settings/page.tsx` | 261 | 405 | +144 |
| `src/app/dashboard/page.tsx` | 320 | 450 | +130 |
| `src/lib/db.ts` | 160 | 262 | +102 |
| `src/app/dashboard/patients/new/page.tsx` | 549 | 618 | +69 |

Duplicate detection more than tripled in size — the bulk of the work here went into getting patient identity right.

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

This repository is **public** and stores real patient data — names, ages, phone numbers, addresses, and clinical notes. The database is deliberately kept out of version control.

`.gitignore` covers:

```
*.db
*.db-wal
*.db-shm
```

`data/clinic.db` is created locally when the app first runs. Do not force-add it, and do not commit backups produced by `/api/backup` — they contain the same records.

If you need sample data for development, write a seed script that generates synthetic patients rather than sharing a real database file.

## Branches

| Branch | Date | Ahead | Notes |
|---|---|---|---|
| `master` *(default)* | 2026-01-21 | — | Current trunk |
| `experimental` | 2026-01-19 | +3 | Patient-feature work — 25 files, +1892/−199. Predates `master`'s tip; likely already folded in |
| `Final` | 2026-07-27 | +1 | **Newest commit in the repo** — 25 files, +650/−136. Never merged |
| `old` | 2026-01-17 | — | The `Clinic-App-Decoy` tree at the point of copying |

`Final` holds the most recent work and is not on `master`. Diff it before continuing:

```bash
git diff master origin/Final
```

## Related Repositories

| Repo | Relationship |
|---|---|
| [`Clinic-App-Decoy`](https://github.com/Namans12/Clinic-App-Decoy) | Origin, created 2026-01-15, tagged `v2.0`. Private |

## License

Not specified.
