import 'dotenv/config';
import { openDatabaseWithFallback } from './dbPath.ts';
import { hashPassword, verifyPassword } from './password';

export { hashPassword, verifyPassword };

const { db, dbPath: DB_PATH } = openDatabaseWithFallback(process.env.DATABASE_PATH);
export { db, DB_PATH };

export function initializeDatabaseSchema() {
  try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agencies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agency_settings (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL UNIQUE REFERENCES agencies(id),
      agency_name TEXT NOT NULL,
      logo_url TEXT NOT NULL DEFAULT '',
      business_address TEXT NOT NULL DEFAULT '',
      contact_number TEXT NOT NULL DEFAULT '',
      whatsapp_number TEXT NOT NULL DEFAULT '',
      email_address TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '',
      gstin TEXT NOT NULL DEFAULT '',
      pan TEXT NOT NULL DEFAULT '',
      bank_name TEXT NOT NULL DEFAULT '',
      account_holder TEXT NOT NULL DEFAULT '',
      account_number TEXT NOT NULL DEFAULT '',
      ifsc_code TEXT NOT NULL DEFAULT '',
      upi_id TEXT NOT NULL DEFAULT '',
      default_gst_rate REAL NOT NULL DEFAULT 5,
      default_min_km_per_day INTEGER NOT NULL DEFAULT 250,
      terms_and_conditions TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL REFERENCES agencies(id),
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      driver_id TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      email_verified INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS email_otps (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      purpose TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      used_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_email_otps_lookup ON email_otps(email, purpose, created_at DESC);

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      agency_id TEXT NOT NULL REFERENCES agencies(id),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL REFERENCES agencies(id),
      customer_code TEXT NOT NULL,
      full_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      whatsapp TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      gst_number TEXT NOT NULL DEFAULT '',
      company_name TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Individual',
      notes TEXT NOT NULL DEFAULT '',
      is_archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT DEFAULT NULL,
      archived_by TEXT DEFAULT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_customers_agency ON customers(agency_id, customer_code);

    CREATE TABLE IF NOT EXISTS drivers (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL REFERENCES agencies(id),
      driver_code TEXT NOT NULL,
      full_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      licence_number TEXT NOT NULL,
      licence_expiry TEXT NOT NULL,
      emergency_contact TEXT NOT NULL DEFAULT '',
      joining_date TEXT NOT NULL,
      salary_type TEXT NOT NULL DEFAULT 'Monthly',
      monthly_salary REAL NOT NULL DEFAULT 0,
      daily_allowance REAL NOT NULL DEFAULT 300,
      per_trip_rate REAL NOT NULL DEFAULT 500,
      bank_details TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Available',
      user_id TEXT,
      is_archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT DEFAULT NULL,
      archived_by TEXT DEFAULT NULL,
      created_at TEXT NOT NULL
    );


    CREATE TABLE IF NOT EXISTS vehicles (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL REFERENCES agencies(id),
      vehicle_code TEXT NOT NULL,
      registration_number TEXT NOT NULL,
      vehicle_name TEXT NOT NULL,
      category TEXT NOT NULL,
      seating_capacity INTEGER NOT NULL,
      model_year TEXT NOT NULL,
      fuel_type TEXT NOT NULL,
      current_km REAL NOT NULL DEFAULT 0,
      default_per_km_rate REAL NOT NULL DEFAULT 14,
      insurance_expiry TEXT NOT NULL,
      fitness_expiry TEXT NOT NULL,
      permit_expiry TEXT NOT NULL,
      puc_expiry TEXT NOT NULL,
      assigned_driver_id TEXT REFERENCES drivers(id),
      status TEXT NOT NULL DEFAULT 'Available',
      photo_url TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      is_archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT DEFAULT NULL,
      archived_by TEXT DEFAULT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_vehicles_agency ON vehicles(agency_id, status);

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL REFERENCES agencies(id),
      booking_number TEXT NOT NULL,
      booking_date TEXT NOT NULL DEFAULT '2025-09-01',
      customer_id TEXT REFERENCES customers(id),
      customer_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      whatsapp TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      pickup_location TEXT NOT NULL,
      destination TEXT NOT NULL,
      stops_json TEXT NOT NULL DEFAULT '[]',
      journey_start_date TEXT NOT NULL,
      journey_start_time TEXT NOT NULL DEFAULT '08:00',
      journey_end_date TEXT NOT NULL,
      journey_end_time TEXT NOT NULL DEFAULT '20:00',
      is_return_journey INTEGER NOT NULL DEFAULT 0,
      vehicle_category TEXT NOT NULL DEFAULT 'SUV',
      assigned_vehicle_id TEXT REFERENCES vehicles(id),
      assigned_driver_id TEXT REFERENCES drivers(id),
      passengers INTEGER NOT NULL DEFAULT 4,
      estimated_distance_km REAL NOT NULL DEFAULT 0,
      estimated_duration_mins INTEGER NOT NULL DEFAULT 0,
      booking_type TEXT NOT NULL DEFAULT 'Outstation',
      pricing_mode TEXT NOT NULL DEFAULT 'fixed',
      per_km_rate REAL NOT NULL DEFAULT 14,
      min_km_per_day INTEGER NOT NULL DEFAULT 250,
      fixed_package_amount REAL NOT NULL DEFAULT 0,
      driver_allowance REAL NOT NULL DEFAULT 0,
      toll_amount REAL NOT NULL DEFAULT 0,
      parking_amount REAL NOT NULL DEFAULT 0,
      state_tax_amount REAL NOT NULL DEFAULT 0,
      extra_charges REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      gst_rate REAL NOT NULL DEFAULT 5,
      gst_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      advance_amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      remaining_balance REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Confirmed',
      special_instructions TEXT NOT NULL DEFAULT '',
      data_source TEXT NOT NULL DEFAULT 'system',
      is_archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT DEFAULT NULL,
      archived_by TEXT DEFAULT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_bookings_agency ON bookings(agency_id, journey_start_date DESC);

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL REFERENCES agencies(id),
      expense_date TEXT NOT NULL,
      category TEXT NOT NULL,
      amount REAL NOT NULL,
      vehicle_id TEXT REFERENCES vehicles(id),
      driver_id TEXT REFERENCES drivers(id),
      booking_id TEXT REFERENCES bookings(id),
      paid_to TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      reference_no TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      is_archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT DEFAULT NULL,
      archived_by TEXT DEFAULT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_expenses_agency ON expenses(agency_id, expense_date DESC);

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL REFERENCES agencies(id),
      payment_date TEXT NOT NULL,
      booking_id TEXT REFERENCES bookings(id),
      customer_id TEXT REFERENCES customers(id),
      amount REAL NOT NULL,
      payment_mode TEXT NOT NULL,
      reference_no TEXT NOT NULL DEFAULT '',
      collected_by TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      is_archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT DEFAULT NULL,
      archived_by TEXT DEFAULT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_payments_agency ON payments(agency_id, payment_date DESC);

    CREATE TABLE IF NOT EXISTS record_archives (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL REFERENCES agencies(id),
      module TEXT NOT NULL,
      record_id TEXT NOT NULL,
      record_name TEXT NOT NULL,
      archived_by TEXT NOT NULL,
      archived_by_role TEXT NOT NULL,
      archived_at TEXT NOT NULL,
      archive_reason TEXT NOT NULL DEFAULT '',
      previous_status TEXT NOT NULL DEFAULT '',
      restored_at TEXT DEFAULT NULL,
      restored_by TEXT DEFAULT NULL,
      restore_reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_record_archives_agency_module ON record_archives(agency_id, module, archived_at DESC);
    CREATE INDEX IF NOT EXISTS idx_record_archives_record ON record_archives(record_id);

    CREATE TABLE IF NOT EXISTS archive_audit_history (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL REFERENCES agencies(id),
      module TEXT NOT NULL,
      record_id TEXT NOT NULL,
      record_name TEXT NOT NULL,
      action TEXT NOT NULL,
      performed_by TEXT NOT NULL,
      performed_by_role TEXT NOT NULL,
      performed_at TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      previous_status TEXT NOT NULL DEFAULT '',
      new_status TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_archive_audit_agency ON archive_audit_history(agency_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_archive_audit_record ON archive_audit_history(record_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL REFERENCES agencies(id),
      user_email TEXT NOT NULL,
      user_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_logs_agency ON audit_logs(agency_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS website_config (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL UNIQUE REFERENCES agencies(id),
      theme_json TEXT NOT NULL,
      packages_json TEXT NOT NULL,
      site_meta_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  } catch (err) {
    console.warn('[db] Schema bootstrap had a non-fatal issue (will continue with migrations):', err instanceof Error ? err.message : err);
  }

  const safeMigrations = [
    `ALTER TABLE customers ADD COLUMN gst_number TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE customers ADD COLUMN company_name TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE customers ADD COLUMN category TEXT NOT NULL DEFAULT 'Individual'`,
    `ALTER TABLE bookings ADD COLUMN whatsapp TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE bookings ADD COLUMN email TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE bookings ADD COLUMN stops_json TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE bookings ADD COLUMN journey_start_time TEXT NOT NULL DEFAULT '08:00'`,
    `ALTER TABLE bookings ADD COLUMN journey_end_time TEXT NOT NULL DEFAULT '20:00'`,
    `ALTER TABLE bookings ADD COLUMN is_return_journey INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE bookings ADD COLUMN passengers INTEGER NOT NULL DEFAULT 4`,
    `ALTER TABLE bookings ADD COLUMN estimated_distance_km REAL NOT NULL DEFAULT 0`,
    `ALTER TABLE bookings ADD COLUMN estimated_duration_mins INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE bookings ADD COLUMN booking_type TEXT NOT NULL DEFAULT 'Outstation'`,
    `ALTER TABLE bookings ADD COLUMN extra_charges REAL NOT NULL DEFAULT 0`,
    `ALTER TABLE bookings ADD COLUMN discount_amount REAL NOT NULL DEFAULT 0`,
    `ALTER TABLE drivers ADD COLUMN email TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE drivers ADD COLUMN address TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE drivers ADD COLUMN licence_number TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE drivers ADD COLUMN licence_expiry TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE drivers ADD COLUMN emergency_contact TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE drivers ADD COLUMN joining_date TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE drivers ADD COLUMN salary_type TEXT NOT NULL DEFAULT 'Monthly'`,
    `ALTER TABLE drivers ADD COLUMN monthly_salary REAL NOT NULL DEFAULT 0`,
    `ALTER TABLE drivers ADD COLUMN per_trip_rate REAL NOT NULL DEFAULT 0`,
    `ALTER TABLE drivers ADD COLUMN daily_allowance REAL NOT NULL DEFAULT 400`,
    `ALTER TABLE drivers ADD COLUMN bank_details TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE customers ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE customers ADD COLUMN archived_at TEXT DEFAULT NULL`,
    `ALTER TABLE customers ADD COLUMN archived_by TEXT DEFAULT NULL`,
    `ALTER TABLE drivers ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE drivers ADD COLUMN archived_at TEXT DEFAULT NULL`,
    `ALTER TABLE drivers ADD COLUMN archived_by TEXT DEFAULT NULL`,
    `ALTER TABLE vehicles ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE vehicles ADD COLUMN archived_at TEXT DEFAULT NULL`,
    `ALTER TABLE vehicles ADD COLUMN archived_by TEXT DEFAULT NULL`,
    `ALTER TABLE bookings ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE bookings ADD COLUMN archived_at TEXT DEFAULT NULL`,
    `ALTER TABLE bookings ADD COLUMN archived_by TEXT DEFAULT NULL`,
    `ALTER TABLE expenses ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE expenses ADD COLUMN archived_at TEXT DEFAULT NULL`,
    `ALTER TABLE expenses ADD COLUMN archived_by TEXT DEFAULT NULL`,
    `ALTER TABLE payments ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE payments ADD COLUMN archived_at TEXT DEFAULT NULL`,
    `ALTER TABLE payments ADD COLUMN archived_by TEXT DEFAULT NULL`,
    `ALTER TABLE customer_payments ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE customer_payments ADD COLUMN archived_at TEXT DEFAULT NULL`,
    `ALTER TABLE customer_payments ADD COLUMN archived_by TEXT DEFAULT NULL`,
    `ALTER TABLE driver_payments ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE driver_payments ADD COLUMN archived_at TEXT DEFAULT NULL`,
    `ALTER TABLE driver_payments ADD COLUMN archived_by TEXT DEFAULT NULL`,
    `ALTER TABLE trips ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE trips ADD COLUMN archived_at TEXT DEFAULT NULL`,
    `ALTER TABLE trips ADD COLUMN archived_by TEXT DEFAULT NULL`,
    `ALTER TABLE documents ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE documents ADD COLUMN archived_at TEXT DEFAULT NULL`,
    `ALTER TABLE documents ADD COLUMN archived_by TEXT DEFAULT NULL`,
    `ALTER TABLE advance_bookings ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE advance_bookings ADD COLUMN archived_at TEXT DEFAULT NULL`,
    `ALTER TABLE advance_bookings ADD COLUMN archived_by TEXT DEFAULT NULL`,
    `ALTER TABLE bookings ADD COLUMN data_source TEXT NOT NULL DEFAULT 'system'`,
    `ALTER TABLE advance_bookings ADD COLUMN data_source TEXT NOT NULL DEFAULT 'system'`,
    `ALTER TABLE balance_sheet_entries ADD COLUMN data_source TEXT NOT NULL DEFAULT 'system'`,
    `ALTER TABLE expenses ADD COLUMN expense_number TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE expenses ADD COLUMN scope TEXT NOT NULL DEFAULT 'trip'`,
    `ALTER TABLE expenses ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'Cash'`,
    `ALTER TABLE expenses ADD COLUMN trip_id TEXT REFERENCES trips(id) ON DELETE SET NULL`,
    `ALTER TABLE expenses ADD COLUMN description TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE expenses ADD COLUMN receipt_name TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE expenses ADD COLUMN created_by TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE expenses ADD COLUMN idempotency_key TEXT`,
  ];
  for (const sql of safeMigrations) {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  }

  const safeIndexes = [
    `CREATE INDEX IF NOT EXISTS idx_customers_archived ON customers(agency_id, is_archived)`,
    `CREATE INDEX IF NOT EXISTS idx_drivers_archived ON drivers(agency_id, is_archived)`,
    `CREATE INDEX IF NOT EXISTS idx_vehicles_archived ON vehicles(agency_id, is_archived)`,
    `CREATE INDEX IF NOT EXISTS idx_bookings_archived ON bookings(agency_id, is_archived)`,
    `CREATE INDEX IF NOT EXISTS idx_expenses_archived ON expenses(agency_id, is_archived)`,
    `CREATE INDEX IF NOT EXISTS idx_payments_archived ON payments(agency_id, is_archived)`,
    `CREATE INDEX IF NOT EXISTS idx_customer_payments_archived ON customer_payments(agency_id, is_archived)`,
    `CREATE INDEX IF NOT EXISTS idx_driver_payments_archived ON driver_payments(agency_id, is_archived)`,
    `CREATE INDEX IF NOT EXISTS idx_trips_archived ON trips(agency_id, is_archived)`,
    `CREATE INDEX IF NOT EXISTS idx_documents_archived ON documents(agency_id, is_archived)`,
    `CREATE INDEX IF NOT EXISTS idx_advance_bookings_archived ON advance_bookings(agency_id, is_archived)`,
  ];
  for (const sql of safeIndexes) {
    try {
      db.exec(sql);
    } catch {
      // Table/column may not exist in this DB shape
    }
  }
}
