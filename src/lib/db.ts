import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// `next build` loads this module in several workers at once. Give each one a
// throwaway in-memory database so they neither collide nor touch real data.
const isBuild = process.env.NEXT_PHASE === 'phase-production-build';

// Ensure data directory exists
const dataDir = path.join(process.cwd(), 'data');
if (!isBuild && !fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = isBuild ? ':memory:' : path.join(dataDir, 'clinic.db');
const db = new Database(dbPath);

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');

// Enforce foreign key constraints (SQLite disables them by default)
db.pragma('foreign_keys = ON');

// Initialize database schema
db.exec(`
  -- Users table
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('doctor', 'receptionist')),
    name TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_login DATETIME
  );

  -- Patients table
  CREATE TABLE IF NOT EXISTS patients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    first_name TEXT NOT NULL,
    middle_name TEXT,
    last_name TEXT NOT NULL,
    date_of_birth DATE,
    age INTEGER,
    gender TEXT CHECK (gender IN ('Male', 'Female', 'Other', 'Unknown')),
    phone TEXT,
    address_line1 TEXT,
    address_line2 TEXT,
    city TEXT,
    state TEXT DEFAULT 'Rajasthan',
    pincode TEXT,
    blood_group TEXT CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-') OR blood_group IS NULL OR blood_group = ''),
    allergies TEXT,
    chronic_conditions TEXT,
    emergency_contact_name TEXT,
    emergency_contact_relation TEXT,
    emergency_contact_phone TEXT,
    notes TEXT,
    is_active INTEGER DEFAULT 1,
    is_deleted INTEGER DEFAULT 0,
    deleted_at DATETIME,
    deleted_by INTEGER,
    record_source TEXT DEFAULT 'OPD' CHECK (record_source IN ('OPD', 'App', 'Import', 'Migration')),
    data_quality_flag TEXT DEFAULT 'GREEN' CHECK (data_quality_flag IN ('GREEN', 'AMBER', 'RED')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER,
    FOREIGN KEY (deleted_by) REFERENCES users(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
  );

  -- Visits table
  CREATE TABLE IF NOT EXISTS visits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER NOT NULL,
    receipt_id INTEGER,
    consultation_types TEXT NOT NULL,
    diagnosis TEXT,
    prescription TEXT,
    doctor_notes TEXT,
    follow_up_date DATE,
    follow_up_notes TEXT,
    visit_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER,
    FOREIGN KEY (patient_id) REFERENCES patients(id),
    FOREIGN KEY (receipt_id) REFERENCES receipts(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
  );

  -- Receipts table
  CREATE TABLE IF NOT EXISTS receipts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    receipt_no TEXT UNIQUE NOT NULL,
    patient_id INTEGER NOT NULL,
    visit_id INTEGER,
    consultation_types TEXT NOT NULL,
    consultancy_amount REAL DEFAULT 0,
    ecg_amount REAL DEFAULT 0,
    echo_amount REAL DEFAULT 0,
    total_amount REAL NOT NULL,
    payment_mode TEXT CHECK (payment_mode IN ('Cash', 'Card', 'UPI')),
    payment_status TEXT DEFAULT 'Paid' CHECK (payment_status IN ('Paid', 'Pending', 'Partial')),
    amount_paid REAL DEFAULT 0,
    amount_due REAL DEFAULT 0,
    status TEXT DEFAULT 'Active' CHECK (status IN ('Active', 'Cancelled')),
    cancelled_at DATETIME,
    cancelled_by INTEGER,
    cancellation_reason TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER,
    FOREIGN KEY (patient_id) REFERENCES patients(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    FOREIGN KEY (cancelled_by) REFERENCES users(id)
  );

  -- Appointments table
  CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER NOT NULL,
    appointment_date DATE NOT NULL,
    appointment_time TIME,
    consultation_type TEXT,
    status TEXT DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'Completed', 'Cancelled', 'No-show')),
    status_changed_at DATETIME,
    status_changed_by INTEGER,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER,
    FOREIGN KEY (patient_id) REFERENCES patients(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    FOREIGN KEY (status_changed_by) REFERENCES users(id)
  );

  -- Audit log table
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    action TEXT NOT NULL,
    entity_type TEXT,
    entity_id INTEGER,
    details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  -- Create indexes for better search performance
  CREATE INDEX IF NOT EXISTS idx_patients_first_name ON patients(first_name);
  CREATE INDEX IF NOT EXISTS idx_patients_last_name ON patients(last_name);
  CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone);
  CREATE INDEX IF NOT EXISTS idx_patients_age ON patients(age);
  CREATE INDEX IF NOT EXISTS idx_patients_gender ON patients(gender);
  CREATE INDEX IF NOT EXISTS idx_receipts_date ON receipts(created_at);
  CREATE INDEX IF NOT EXISTS idx_receipts_patient ON receipts(patient_id);
  CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(appointment_date);

  -- Trigger to set updated_at on INSERT for appointments
  CREATE TRIGGER IF NOT EXISTS appointments_insert_updated_at
  AFTER INSERT ON appointments
  FOR EACH ROW
  WHEN NEW.updated_at IS NULL
  BEGIN
    UPDATE appointments SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
  END;
`);

// Run migrations for existing databases
try {
  // Add new columns if they don't exist (for existing databases)
  const migrations = [
    `ALTER TABLE patients ADD COLUMN date_of_birth DATE`,
    `ALTER TABLE patients ADD COLUMN is_deleted INTEGER DEFAULT 0`,
    `ALTER TABLE patients ADD COLUMN deleted_at DATETIME`,
    `ALTER TABLE patients ADD COLUMN deleted_by INTEGER`,
    `ALTER TABLE patients ADD COLUMN is_active INTEGER DEFAULT 1`,
    `ALTER TABLE patients ADD COLUMN record_source TEXT DEFAULT 'OPD'`,
    `ALTER TABLE patients ADD COLUMN data_quality_flag TEXT DEFAULT 'GREEN'`,
    `ALTER TABLE patients ADD COLUMN created_by INTEGER`,
    `ALTER TABLE receipts ADD COLUMN status TEXT DEFAULT 'Active'`,
    `ALTER TABLE receipts ADD COLUMN cancelled_at DATETIME`,
    `ALTER TABLE receipts ADD COLUMN cancelled_by INTEGER`,
    `ALTER TABLE receipts ADD COLUMN cancellation_reason TEXT`,
    `ALTER TABLE visits ADD COLUMN follow_up_date DATE`,
    `ALTER TABLE visits ADD COLUMN follow_up_notes TEXT`,
    `ALTER TABLE appointments ADD COLUMN status_changed_at DATETIME`,
    `ALTER TABLE appointments ADD COLUMN status_changed_by INTEGER`,
    `ALTER TABLE appointments ADD COLUMN updated_at DATETIME`,
  ];

  for (const migration of migrations) {
    try {
      db.exec(migration);
    } catch {
      // Column already exists, ignore
    }
  }

  // Create new indexes
  const indexMigrations = [
    `CREATE INDEX IF NOT EXISTS idx_patients_is_deleted ON patients(is_deleted)`,
    `CREATE INDEX IF NOT EXISTS idx_receipts_status ON receipts(status)`,
    `CREATE INDEX IF NOT EXISTS idx_visits_follow_up ON visits(follow_up_date)`,
  ];

  for (const index of indexMigrations) {
    try {
      db.exec(index);
    } catch {
      // Index already exists, ignore
    }
  }

  // Backfill status_changed_at for completed/no-show/cancelled appointments
  try {
    db.exec(`
      UPDATE appointments 
      SET status_changed_at = COALESCE(updated_at, created_at)
      WHERE status IN ('Completed', 'No-show', 'Cancelled') 
      AND status_changed_at IS NULL
    `);
  } catch {
    // Already backfilled or error
  }

  // Backfill updated_at with created_at for existing rows
  try {
    db.exec(`
      UPDATE appointments 
      SET updated_at = created_at 
      WHERE updated_at IS NULL
    `);
  } catch {
    // Already backfilled or error
  }
} catch (e) {
  console.log('Migration completed or already up to date');
}

export default db;

// Helper function to generate receipt number
export function generateReceiptNo(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const dateStr = `${year}${month}${day}`;
  const prefix = `DHCC-${dateStr}-`;

  // Find the highest sequence number for today
  const lastReceipt = db.prepare(`
    SELECT receipt_no FROM receipts 
    WHERE receipt_no LIKE ? 
    ORDER BY receipt_no DESC LIMIT 1
  `).get(`${prefix}%`) as { receipt_no: string } | undefined;

  let nextSeq = 1;
  if (lastReceipt) {
    const parts = lastReceipt.receipt_no.split('-');
    const lastSeq = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(lastSeq)) {
      nextSeq = lastSeq + 1;
    }
  }

  const sequence = nextSeq.toString().padStart(3, '0');
  return `${prefix}${sequence}`;
}
