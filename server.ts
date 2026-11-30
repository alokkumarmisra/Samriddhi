import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import nodemailer from 'nodemailer';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DB_PATH = path.resolve(process.cwd(), process.env.DATABASE_PATH || './data/tms.sqlite');
const DEFAULT_AGENCY_ID = 'agency-default-001';

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

// ---------------------------------------------------------------------------
// 1. DATABASE SCHEMA (Normalized, Multi-Tenant Ready, Indexed, Transactional)
// ---------------------------------------------------------------------------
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
    email_verified INTEGER NOT NULL DEFAULT 0,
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
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_customers_agency ON customers(agency_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS drivers (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id),
    driver_code TEXT NOT NULL,
    user_id TEXT,
    full_name TEXT NOT NULL,
    mobile TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    licence_number TEXT NOT NULL DEFAULT '',
    licence_expiry TEXT NOT NULL DEFAULT '',
    emergency_contact TEXT NOT NULL DEFAULT '',
    joining_date TEXT NOT NULL DEFAULT '',
    salary_type TEXT NOT NULL DEFAULT 'Monthly',
    monthly_salary REAL NOT NULL DEFAULT 0,
    per_trip_rate REAL NOT NULL DEFAULT 0,
    daily_allowance REAL NOT NULL DEFAULT 400,
    bank_details TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Available',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_drivers_agency ON drivers(agency_id, status);

  CREATE TABLE IF NOT EXISTS vehicles (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id),
    vehicle_code TEXT NOT NULL,
    registration_number TEXT NOT NULL,
    vehicle_name TEXT NOT NULL,
    category TEXT NOT NULL,
    seating_capacity INTEGER NOT NULL DEFAULT 4,
    model_year TEXT NOT NULL DEFAULT '',
    fuel_type TEXT NOT NULL DEFAULT 'Diesel',
    current_km INTEGER NOT NULL DEFAULT 0,
    default_per_km_rate REAL NOT NULL DEFAULT 16,
    insurance_expiry TEXT NOT NULL DEFAULT '',
    fitness_expiry TEXT NOT NULL DEFAULT '',
    permit_expiry TEXT NOT NULL DEFAULT '',
    puc_expiry TEXT NOT NULL DEFAULT '',
    assigned_driver_id TEXT REFERENCES drivers(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'Available',
    photo_url TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_vehicles_agency ON vehicles(agency_id, status);

  CREATE TABLE IF NOT EXISTS vehicle_maintenance (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id),
    vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    service_date TEXT NOT NULL,
    service_type TEXT NOT NULL,
    odometer_km INTEGER NOT NULL DEFAULT 0,
    cost REAL NOT NULL DEFAULT 0,
    next_due_date TEXT NOT NULL DEFAULT '',
    vendor TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id),
    booking_number TEXT NOT NULL UNIQUE,
    customer_id TEXT NOT NULL REFERENCES customers(id),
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
    vehicle_category TEXT NOT NULL,
    assigned_vehicle_id TEXT REFERENCES vehicles(id) ON DELETE SET NULL,
    assigned_driver_id TEXT REFERENCES drivers(id) ON DELETE SET NULL,
    passengers INTEGER NOT NULL DEFAULT 4,
    estimated_distance_km REAL NOT NULL DEFAULT 0,
    estimated_duration_mins INTEGER NOT NULL DEFAULT 0,
    booking_type TEXT NOT NULL DEFAULT 'Outstation',
    pricing_mode TEXT NOT NULL DEFAULT 'per_km',
    per_km_rate REAL NOT NULL DEFAULT 16,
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
    status TEXT NOT NULL DEFAULT 'Enquiry',
    special_instructions TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_bookings_agency_status ON bookings(agency_id, status, journey_start_date DESC);

  CREATE TABLE IF NOT EXISTS trips (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id),
    trip_number TEXT NOT NULL UNIQUE,
    booking_id TEXT NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
    vehicle_id TEXT REFERENCES vehicles(id) ON DELETE SET NULL,
    driver_id TEXT REFERENCES drivers(id) ON DELETE SET NULL,
    starting_location TEXT NOT NULL,
    destination TEXT NOT NULL,
    stops_json TEXT NOT NULL DEFAULT '[]',
    planned_distance_km REAL NOT NULL DEFAULT 0,
    estimated_duration_mins INTEGER NOT NULL DEFAULT 0,
    route_coords_json TEXT NOT NULL DEFAULT '[]',
    departure_at TEXT,
    arrival_at TEXT,
    starting_odometer INTEGER NOT NULL DEFAULT 0,
    closing_odometer INTEGER NOT NULL DEFAULT 0,
    total_km INTEGER NOT NULL DEFAULT 0,
    extra_km INTEGER NOT NULL DEFAULT 0,
    fuel_litres REAL NOT NULL DEFAULT 0,
    fuel_cost REAL NOT NULL DEFAULT 0,
    toll_cost REAL NOT NULL DEFAULT 0,
    parking_cost REAL NOT NULL DEFAULT 0,
    driver_allowance REAL NOT NULL DEFAULT 0,
    other_expenses REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Scheduled',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_trips_driver ON trips(agency_id, driver_id, status);

  CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id),
    expense_number TEXT NOT NULL,
    expense_date TEXT NOT NULL,
    category TEXT NOT NULL,
    scope TEXT NOT NULL DEFAULT 'trip',
    amount REAL NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'UPI',
    booking_id TEXT REFERENCES bookings(id) ON DELETE SET NULL,
    trip_id TEXT REFERENCES trips(id) ON DELETE SET NULL,
    vehicle_id TEXT REFERENCES vehicles(id) ON DELETE SET NULL,
    driver_id TEXT REFERENCES drivers(id) ON DELETE SET NULL,
    description TEXT NOT NULL DEFAULT '',
    receipt_name TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL,
    idempotency_key TEXT UNIQUE,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_expenses_agency ON expenses(agency_id, expense_date DESC);

  CREATE TABLE IF NOT EXISTS customer_payments (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id),
    receipt_number TEXT NOT NULL UNIQUE,
    booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    customer_id TEXT NOT NULL REFERENCES customers(id),
    payment_date TEXT NOT NULL,
    payment_type TEXT NOT NULL,
    amount REAL NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'UPI',
    reference_no TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_cust_payments_booking ON customer_payments(booking_id);

  CREATE TABLE IF NOT EXISTS driver_payments (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id),
    voucher_number TEXT NOT NULL UNIQUE,
    driver_id TEXT NOT NULL REFERENCES drivers(id),
    trip_id TEXT REFERENCES trips(id) ON DELETE SET NULL,
    payment_date TEXT NOT NULL,
    payment_type TEXT NOT NULL,
    amount REAL NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'UPI',
    reference_no TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id),
    doc_type TEXT NOT NULL,
    doc_number TEXT NOT NULL UNIQUE,
    booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    customer_id TEXT NOT NULL REFERENCES customers(id),
    issue_date TEXT NOT NULL,
    subtotal REAL NOT NULL,
    gst_rate REAL NOT NULL,
    gst_amount REAL NOT NULL,
    total_amount REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'Sent',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id),
    user_email TEXT NOT NULL,
    user_role TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_audit_logs_agency ON audit_logs(agency_id, created_at DESC);
`);

// ---------------------------------------------------------------------------
// 2. SECURITY HELPERS (scrypt Password Hashing, SHA-256 OTP, Session Tokens)
// ---------------------------------------------------------------------------
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function offsetDateIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// In-memory preview inbox used ONLY when SMTP_HOST is not configured
interface DevEmail {
  id: string;
  to: string;
  subject: string;
  purpose: string;
  code: string;
  body: string;
  created_at: string;
}
const devInbox: DevEmail[] = [];

async function dispatchOtpEmail(to: string, subject: string, purpose: string, code: string, body: string) {
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();

  if (smtpHost && smtpUser && smtpPass) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true',
      auth: { user: smtpUser, pass: smtpPass },
    });
    await transporter.sendMail({
      from: process.env.SMTP_FROM || smtpUser,
      to,
      subject,
      text: body,
    });
    return { mode: 'smtp' as const };
  }

  // Zero-cost local preview inbox (never logged to stdout)
  devInbox.unshift({
    id: newId('mail'),
    to,
    subject,
    purpose,
    code,
    body,
    created_at: nowIso(),
  });
  if (devInbox.length > 30) devInbox.length = 30;
  return { mode: 'preview_inbox' as const };
}

function writeAudit(
  agencyId: string,
  userEmail: string,
  userRole: string,
  action: string,
  entityType: string,
  entityId: string,
  details: string
) {
  db.prepare(
    `INSERT INTO audit_logs (id, agency_id, user_email, user_role, action, entity_type, entity_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(newId('aud'), agencyId, userEmail, userRole, action, entityType, entityId, details, nowIso());
}

// ---------------------------------------------------------------------------
// 3. SEED INITIAL WORKSPACE DATA (Only when DB is empty; zero hardcoded brand)
// ---------------------------------------------------------------------------
function seedInitialDataIfEmpty() {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM agencies').get() as { cnt: number };
  if (existing.cnt > 0) return;

  const createdAt = nowIso();
  db.prepare('INSERT INTO agencies (id, name, created_at) VALUES (?, ?, ?)').run(
    DEFAULT_AGENCY_ID,
    'My Travel Agency',
    createdAt
  );

  db.prepare(
    `INSERT INTO agency_settings (
      id, agency_id, agency_name, logo_url, business_address, contact_number, whatsapp_number,
      email_address, website, gstin, pan, bank_name, account_holder, account_number, ifsc_code,
      upi_id, default_gst_rate, default_min_km_per_day, terms_and_conditions, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'set-default-001',
    DEFAULT_AGENCY_ID,
    'My Travel Agency',
    '/src/assets/images/agency_default_emblem_1795459461912.jpg',
    'Plot 42, Transport Hub Road, MI Road, Jaipur, Rajasthan 302001',
    '9829012345',
    '9829012345',
    'dispatch@mytravelagency.in',
    'https://mytravelagency.in',
    '08AABCM1234F1Z5',
    'AABCM1234F',
    'State Bank of India',
    'My Travel Agency',
    '309812457891',
    'SBIN0004321',
    'mytravelagency@sbi',
    5,
    250,
    '1. Minimum 250 km/day billed on outstation trips. 2. Toll, parking, and state border permits charged at actuals. 3. Night driving allowance applies between 10:00 PM and 5:00 AM. 4. Cancellation within 24 hours incurs 20% retention.',
    createdAt
  );

  // Seed Drivers first so driver user can reference driver_id
  const drv1 = 'drv-001';
  const drv2 = 'drv-002';
  const drv3 = 'drv-003';

  const insertDriver = db.prepare(
    `INSERT INTO drivers (
      id, agency_id, driver_code, full_name, mobile, email, address, licence_number, licence_expiry,
      emergency_contact, joining_date, salary_type, monthly_salary, per_trip_rate, daily_allowance,
      bank_details, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertDriver.run(
    drv1,
    DEFAULT_AGENCY_ID,
    'DRV-101',
    'Ramesh Kumar Yadav',
    '9829112233',
    'ramesh.driver@demo-agency.in',
    'Vaishali Nagar, Jaipur',
    'RJ14-20190045821',
    offsetDateIso(410),
    '9829112200',
    '2023-04-12',
    'Hybrid',
    18000,
    600,
    400,
    'SBI A/C ****7721 · IFSC SBIN0004321',
    'On Trip',
    createdAt
  );
  insertDriver.run(
    drv2,
    DEFAULT_AGENCY_ID,
    'DRV-102',
    'Suresh Singh Rathore',
    '9784556677',
    'suresh.driver@demo-agency.in',
    'Mansarovar, Jaipur',
    'RJ14-20180032194',
    offsetDateIso(18),
    '9784556600',
    '2022-09-01',
    'Monthly',
    21000,
    0,
    450,
    'HDFC A/C ****3412 · IFSC HDFC0001092',
    'Available',
    createdAt
  );
  insertDriver.run(
    drv3,
    DEFAULT_AGENCY_ID,
    'DRV-103',
    'Imran Khan',
    '9636778899',
    'imran.driver@demo-agency.in',
    'Jagatpura, Jaipur',
    'RJ14-20200088142',
    offsetDateIso(290),
    '9636778811',
    '2024-01-15',
    'Per Trip',
    0,
    1200,
    400,
    'ICICI A/C ****9081 · IFSC ICIC0000412',
    'Available',
    createdAt
  );

  // Seed initial demo staff & driver accounts (authenticated via OTP or preview launcher)
  const insertUser = db.prepare(
    `INSERT INTO users (id, agency_id, full_name, email, password_hash, role, driver_id, is_active, email_verified, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`
  );
  // Note: Users sign in via Email OTP, newly registered credentials, or the preview-role switcher in dev mode
  const initialHash = hashPassword(crypto.randomBytes(24).toString('hex'));
  insertUser.run('usr-owner', DEFAULT_AGENCY_ID, 'Agency Owner', 'owner@demo-agency.in', initialHash, 'owner', null, createdAt);
  insertUser.run('usr-bm', DEFAULT_AGENCY_ID, 'Priya Nair', 'bookings@demo-agency.in', initialHash, 'booking_manager', null, createdAt);
  insertUser.run('usr-acct', DEFAULT_AGENCY_ID, 'Vikram Joshi', 'accounts@demo-agency.in', initialHash, 'accountant', null, createdAt);
  insertUser.run('usr-fleet', DEFAULT_AGENCY_ID, 'Deepak Mehta', 'fleet@demo-agency.in', initialHash, 'fleet_manager', null, createdAt);
  insertUser.run('usr-drv1', DEFAULT_AGENCY_ID, 'Ramesh Kumar Yadav', 'ramesh.driver@demo-agency.in', initialHash, 'driver', drv1, createdAt);

  db.prepare('UPDATE drivers SET user_id = ? WHERE id = ?').run('usr-drv1', drv1);

  // Seed Vehicles
  const veh1 = 'veh-001';
  const veh2 = 'veh-002';
  const veh3 = 'veh-003';
  const veh4 = 'veh-004';

  const insertVehicle = db.prepare(
    `INSERT INTO vehicles (
      id, agency_id, vehicle_code, registration_number, vehicle_name, category, seating_capacity,
      model_year, fuel_type, current_km, default_per_km_rate, insurance_expiry, fitness_expiry,
      permit_expiry, puc_expiry, assigned_driver_id, status, photo_url, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertVehicle.run(
    veh1,
    DEFAULT_AGENCY_ID,
    'VEH-01',
    'RJ-14-TD-4821',
    'Toyota Innova Crysta GX',
    'Innova',
    7,
    '2024',
    'Diesel',
    48210,
    19,
    offsetDateIso(145),
    offsetDateIso(310),
    offsetDateIso(22),
    offsetDateIso(95),
    drv1,
    'On Trip',
    '/src/assets/images/fleet_mpv_tourer_1795459462936.jpg',
    'All-India tourist permit active',
    createdAt
  );
  insertVehicle.run(
    veh2,
    DEFAULT_AGENCY_ID,
    'VEH-02',
    'RJ-14-TC-9104',
    'Maruti Suzuki Dzire Tour S',
    'Sedan',
    4,
    '2023',
    'CNG',
    63400,
    13,
    offsetDateIso(12),
    offsetDateIso(190),
    offsetDateIso(260),
    offsetDateIso(45),
    drv2,
    'Available',
    '/src/assets/images/fleet_executive_sedan_1795459462486.jpg',
    'Ideal for airport transfers and corporate rentals',
    createdAt
  );
  insertVehicle.run(
    veh3,
    DEFAULT_AGENCY_ID,
    'VEH-03',
    'RJ-14-PB-7732',
    'Force Urbania 17-Seater Luxury',
    'Force Urbania',
    17,
    '2025',
    'Diesel',
    21850,
    34,
    offsetDateIso(270),
    offsetDateIso(340),
    offsetDateIso(185),
    offsetDateIso(140),
    drv3,
    'Available',
    '/src/assets/images/fleet_luxury_van_1795459462939.jpg',
    'Pushback seats, dual AC, USB charging',
    createdAt
  );
  insertVehicle.run(
    veh4,
    DEFAULT_AGENCY_ID,
    'VEH-04',
    'RJ-14-TD-6190',
    'Toyota Innova Hycross Hybrid',
    'Innova',
    7,
    '2025',
    'Hybrid',
    15400,
    22,
    offsetDateIso(300),
    offsetDateIso(365),
    offsetDateIso(290),
    offsetDateIso(-4),
    null,
    'Maintenance',
    '/src/assets/images/fleet_mpv_tourer_1795459462936.jpg',
    'Scheduled 15,000 km service & PUC renewal',
    createdAt
  );

  // Seed Maintenance
  db.prepare(
    `INSERT INTO vehicle_maintenance (id, agency_id, vehicle_id, service_date, service_type, odometer_km, cost, next_due_date, vendor, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'mnt-001',
    DEFAULT_AGENCY_ID,
    veh4,
    offsetDateIso(-1),
    '15,000 km Periodic Service & Oil Change',
    15400,
    6850,
    offsetDateIso(90),
    'Jaipur Toyota Authorized Service',
    'Synthetic oil, filter replacement, wheel balancing',
    createdAt
  );

  // Seed Customers
  const cust1 = 'cust-001';
  const cust2 = 'cust-002';
  const cust3 = 'cust-003';
  const cust4 = 'cust-004';

  const insertCustomer = db.prepare(
    `INSERT INTO customers (id, agency_id, customer_code, full_name, mobile, whatsapp, email, address, gst_number, company_name, category, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertCustomer.run(cust1, DEFAULT_AGENCY_ID, 'CUST-001', 'Aarav Sharma', '9810234567', '9810234567', 'aarav.sharma@example.com', 'C-Scheme, Jaipur', '', '', 'Individual', 'Prefers Innova Crysta for family trips', createdAt);
  insertCustomer.run(cust2, DEFAULT_AGENCY_ID, 'CUST-002', 'Meera Deshmukh', '9820456789', '9820456789', 'meera@horizoninfra.in', 'Bandra East, Mumbai', '27AABCH8821K1Z9', 'Horizon Infra Pvt Ltd', 'Corporate', 'Monthly corporate GST billing', createdAt);
  insertCustomer.run(cust3, DEFAULT_AGENCY_ID, 'CUST-003', 'Rajeshwar Kulkarni', '9900112233', '9900112233', 'rkulkarni@example.com', 'Indiranagar, Bengaluru', '', '', 'VIP', 'Group pilgrimage & Rajasthan heritage circuits', createdAt);
  insertCustomer.run(cust4, DEFAULT_AGENCY_ID, 'CUST-004', 'Ananya Chatterjee', '9830998877', '9830998877', 'ananya@bengaltours.in', 'Salt Lake, Kolkata', '19AAACB4412D1Z2', 'Eastern Trails B2B', 'Travel Agent', 'B2B agent partner, net 15 settlement', createdAt);

  // Seed Bookings (spanning past completed, today ongoing, upcoming confirmed, quotation)
  const insertBooking = db.prepare(
    `INSERT INTO bookings (
      id, agency_id, booking_number, customer_id, customer_name, mobile, whatsapp, email,
      pickup_location, destination, stops_json, journey_start_date, journey_start_time,
      journey_end_date, journey_end_time, is_return_journey, vehicle_category,
      assigned_vehicle_id, assigned_driver_id, passengers, estimated_distance_km,
      estimated_duration_mins, booking_type, pricing_mode, per_km_rate, min_km_per_day,
      fixed_package_amount, driver_allowance, toll_amount, parking_amount, state_tax_amount,
      extra_charges, discount_amount, gst_rate, gst_amount, total_amount, advance_amount,
      paid_amount, remaining_balance, status, special_instructions, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  // 1. Ongoing Trip Today (Jaipur -> Ajmer -> Udaipur)
  insertBooking.run(
    'bk-001',
    DEFAULT_AGENCY_ID,
    'BK-2026-1001',
    cust1,
    'Aarav Sharma',
    '9810234567',
    '9810234567',
    'aarav.sharma@example.com',
    'Jaipur',
    'Udaipur',
    JSON.stringify([{ sequence: 1, location: 'Ajmer', lat: 26.4499, lng: 74.6399 }]),
    todayIso(),
    '07:30',
    offsetDateIso(2),
    '20:00',
    1,
    'Innova',
    veh1,
    drv1,
    5,
    840,
    890,
    'Round Trip',
    'per_km',
    19,
    250,
    0,
    1200,
    950,
    300,
    0,
    0,
    500,
    5,
    896,
    18806,
    8000,
    8000,
    10806,
    'Ongoing',
    'Pickup from C-Scheme Gate 2; child seat requested',
    offsetDateIso(-2) + 'T09:15:00.000Z',
    createdAt
  );

  // 2. Upcoming Confirmed Corporate Booking (Jaipur Airport -> Neemrana -> Delhi)
  insertBooking.run(
    'bk-002',
    DEFAULT_AGENCY_ID,
    'BK-2026-1002',
    cust2,
    'Meera Deshmukh',
    '9820456789',
    '9820456789',
    'meera@horizoninfra.in',
    'Jaipur',
    'Delhi',
    JSON.stringify([{ sequence: 1, location: 'Neemrana', lat: 27.9889, lng: 76.3883 }]),
    offsetDateIso(2),
    '09:00',
    offsetDateIso(3),
    '19:00',
    1,
    'Sedan',
    veh2,
    drv2,
    3,
    560,
    540,
    'Corporate Booking',
    'per_km',
    13,
    250,
    0,
    800,
    720,
    250,
    400,
    0,
    0,
    5,
    473,
    9923,
    4000,
    4000,
    5923,
    'Driver Assigned',
    'GST invoice required in company name',
    offsetDateIso(-1) + 'T11:30:00.000Z',
    createdAt
  );

  // 3. Completed Group Tour Last Month (Jaipur -> Jodhpur -> Jaisalmer)
  insertBooking.run(
    'bk-003',
    DEFAULT_AGENCY_ID,
    'BK-2026-1003',
    cust3,
    'Rajeshwar Kulkarni',
    '9900112233',
    '9900112233',
    'rkulkarni@example.com',
    'Jaipur',
    'Jaisalmer',
    JSON.stringify([{ sequence: 1, location: 'Jodhpur', lat: 26.2389, lng: 73.0243 }]),
    offsetDateIso(-36),
    '06:30',
    offsetDateIso(-32),
    '21:00',
    1,
    'Force Urbania',
    veh3,
    drv3,
    14,
    1250,
    1320,
    'Custom Tour Package',
    'fixed_package',
    0,
    250,
    48000,
    2500,
    1800,
    600,
    0,
    0,
    1000,
    5,
    2595,
    54495,
    20000,
    54495,
    0,
    'Completed',
    'Senior citizens in group; frequent tea halts',
    offsetDateIso(-40) + 'T10:00:00.000Z',
    createdAt
  );

  // 6. Completed Historical Corporate Tour Two Months Ago (Jaipur -> Mount Abu)
  insertBooking.run(
    'bk-006',
    DEFAULT_AGENCY_ID,
    'BK-2026-1000',
    cust2,
    'Meera Deshmukh',
    '9820456789',
    '9820456789',
    'meera@horizoninfra.in',
    'Jaipur',
    'Mount Abu',
    JSON.stringify([{ sequence: 1, location: 'Udaipur', lat: 24.5854, lng: 73.7125 }]),
    offsetDateIso(-68),
    '06:00',
    offsetDateIso(-65),
    '20:30',
    1,
    'Innova',
    veh1,
    drv1,
    5,
    1020,
    1080,
    'Corporate Booking',
    'fixed_package',
    0,
    250,
    36000,
    1600,
    1200,
    400,
    0,
    0,
    0,
    5,
    1960,
    41160,
    15000,
    41160,
    0,
    'Completed',
    'Quarterly leadership offsite transport',
    offsetDateIso(-72) + 'T09:00:00.000Z',
    createdAt
  );

  // 4. Completed Agra One-Way Transfer (last week)
  insertBooking.run(
    'bk-004',
    DEFAULT_AGENCY_ID,
    'BK-2026-1004',
    cust4,
    'Ananya Chatterjee',
    '9830998877',
    '9830998877',
    'ananya@bengaltours.in',
    'Jaipur',
    'Agra',
    JSON.stringify([]),
    offsetDateIso(-4),
    '08:00',
    offsetDateIso(-4),
    '16:00',
    0,
    'Innova',
    veh1,
    drv1,
    4,
    245,
    270,
    'One Way',
    'fixed_package',
    0,
    250,
    6800,
    400,
    550,
    150,
    250,
    0,
    0,
    5,
    408,
    8558,
    3000,
    6000,
    2558,
    'Completed',
    'Drop near Taj East Gate Hotel',
    offsetDateIso(-6) + 'T14:20:00.000Z',
    createdAt
  );

  // 5. Quotation Sent (Upcoming Airport + Outstation)
  insertBooking.run(
    'bk-005',
    DEFAULT_AGENCY_ID,
    'BK-2026-1005',
    cust2,
    'Meera Deshmukh',
    '9820456789',
    '9820456789',
    'meera@horizoninfra.in',
    'Delhi',
    'Rishikesh',
    JSON.stringify([{ sequence: 1, location: 'Haridwar', lat: 29.9457, lng: 78.1642 }]),
    offsetDateIso(6),
    '06:00',
    offsetDateIso(8),
    '20:00',
    1,
    'Force Urbania',
    null,
    null,
    12,
    540,
    620,
    'Outstation',
    'per_km',
    34,
    250,
    0,
    1500,
    1100,
    400,
    800,
    0,
    0,
    5,
    1465,
    30765,
    0,
    0,
    30765,
    'Quotation Sent',
    'Awaiting management approval',
    todayIso() + 'T07:00:00.000Z',
    createdAt
  );

  // Seed Trips linked to Bookings
  const insertTrip = db.prepare(
    `INSERT INTO trips (
      id, agency_id, trip_number, booking_id, vehicle_id, driver_id, starting_location, destination,
      stops_json, planned_distance_km, estimated_duration_mins, route_coords_json, departure_at,
      arrival_at, starting_odometer, closing_odometer, total_km, extra_km, fuel_litres, fuel_cost,
      toll_cost, parking_cost, driver_allowance, other_expenses, status, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertTrip.run(
    'trp-001',
    DEFAULT_AGENCY_ID,
    'TRP-2026-501',
    'bk-001',
    veh1,
    drv1,
    'Jaipur',
    'Udaipur',
    JSON.stringify([{ sequence: 1, location: 'Ajmer', lat: 26.4499, lng: 74.6399 }]),
    840,
    890,
    JSON.stringify([
      [26.9124, 75.7873],
      [26.4499, 74.6399],
      [25.3407, 74.6313],
      [24.5854, 73.7125],
    ]),
    todayIso() + 'T07:35:00.000Z',
    null,
    47980,
    0,
    230,
    0,
    42,
    3850,
    540,
    120,
    400,
    0,
    'Started',
    'Crossed Ajmer bypass on schedule',
    todayIso() + 'T07:30:00.000Z',
    createdAt
  );

  insertTrip.run(
    'trp-002',
    DEFAULT_AGENCY_ID,
    'TRP-2026-502',
    'bk-002',
    veh2,
    drv2,
    'Jaipur',
    'Delhi',
    JSON.stringify([{ sequence: 1, location: 'Neemrana', lat: 27.9889, lng: 76.3883 }]),
    560,
    540,
    JSON.stringify([
      [26.9124, 75.7873],
      [27.9889, 76.3883],
      [28.4595, 77.0266],
      [28.6139, 77.209],
    ]),
    null,
    null,
    63400,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    800,
    0,
    'Scheduled',
    'Driver briefed with corporate pickup placard',
    createdAt,
    createdAt
  );

  insertTrip.run(
    'trp-003',
    DEFAULT_AGENCY_ID,
    'TRP-2026-503',
    'bk-003',
    veh3,
    drv3,
    'Jaipur',
    'Jaisalmer',
    JSON.stringify([{ sequence: 1, location: 'Jodhpur', lat: 26.2389, lng: 73.0243 }]),
    1250,
    1320,
    JSON.stringify([
      [26.9124, 75.7873],
      [26.2389, 73.0243],
      [26.9157, 70.9083],
    ]),
    offsetDateIso(-36) + 'T06:40:00.000Z',
    offsetDateIso(-32) + 'T20:45:00.000Z',
    20570,
    21850,
    1280,
    30,
    165,
    15200,
    1820,
    550,
    2500,
    400,
    'Completed',
    'Completed cleanly with 5/5 guest feedback',
    offsetDateIso(-36) + 'T06:30:00.000Z',
    offsetDateIso(-32) + 'T21:00:00.000Z'
  );

  insertTrip.run(
    'trp-004',
    DEFAULT_AGENCY_ID,
    'TRP-2026-504',
    'bk-004',
    veh1,
    drv1,
    'Jaipur',
    'Agra',
    JSON.stringify([]),
    245,
    270,
    JSON.stringify([
      [26.9124, 75.7873],
      [27.2152, 77.4928],
      [27.1767, 78.0081],
    ]),
    offsetDateIso(-4) + 'T08:05:00.000Z',
    offsetDateIso(-4) + 'T15:50:00.000Z',
    47730,
    47980,
    250,
    5,
    22,
    2050,
    550,
    150,
    400,
    0,
    'Completed',
    'Smooth Yamuna highway transit',
    offsetDateIso(-4) + 'T08:00:00.000Z',
    offsetDateIso(-4) + 'T16:00:00.000Z'
  );

  // Seed Customer Payments (accurately summing to booking paid_amount — no double counting)
  const insertCustPay = db.prepare(
    `INSERT INTO customer_payments (id, agency_id, receipt_number, booking_id, customer_id, payment_date, payment_type, amount, payment_method, reference_no, notes, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertCustPay.run('pay-001', DEFAULT_AGENCY_ID, 'RCP-2026-001', 'bk-001', cust1, offsetDateIso(-2), 'Advance', 8000, 'UPI', 'UPI43219801', 'Booking confirmation advance', 'owner@demo-agency.in', createdAt);
  insertCustPay.run('pay-002', DEFAULT_AGENCY_ID, 'RCP-2026-002', 'bk-002', cust2, offsetDateIso(-1), 'Advance', 4000, 'Bank Transfer', 'NEFT882301', 'Corporate advance', 'accounts@demo-agency.in', createdAt);
  insertCustPay.run('pay-003', DEFAULT_AGENCY_ID, 'RCP-2026-003', 'bk-003', cust3, offsetDateIso(-39), 'Advance', 20000, 'Bank Transfer', 'IMPS661209', 'Initial tour booking advance', 'owner@demo-agency.in', createdAt);
  insertCustPay.run('pay-004', DEFAULT_AGENCY_ID, 'RCP-2026-004', 'bk-003', cust3, offsetDateIso(-32), 'Final', 34495, 'UPI', 'UPI99124577', 'Final settlement on completion', 'accounts@demo-agency.in', createdAt);
  insertCustPay.run('pay-005', DEFAULT_AGENCY_ID, 'RCP-2026-005', 'bk-004', cust4, offsetDateIso(-6), 'Advance', 3000, 'UPI', 'UPI55312098', 'Agent advance', 'bookings@demo-agency.in', createdAt);
  insertCustPay.run('pay-006', DEFAULT_AGENCY_ID, 'RCP-2026-006', 'bk-004', cust4, offsetDateIso(-3), 'Partial', 3000, 'Bank Transfer', 'NEFT719044', 'Partial agent remittance', 'accounts@demo-agency.in', createdAt);
  insertCustPay.run('pay-007', DEFAULT_AGENCY_ID, 'RCP-2026-000', 'bk-006', cust2, offsetDateIso(-65), 'Final', 41160, 'Bank Transfer', 'NEFT500121', 'Corporate tour full settlement', 'accounts@demo-agency.in', createdAt);

  // Seed Expenses (Trip Expenses + General Business Expenses clearly separated)
  const insertExp = db.prepare(
    `INSERT INTO expenses (id, agency_id, expense_number, expense_date, category, scope, amount, payment_method, booking_id, trip_id, vehicle_id, driver_id, description, receipt_name, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertExp.run('exp-001', DEFAULT_AGENCY_ID, 'EXP-2026-001', todayIso(), 'Fuel', 'trip', 3850, 'UPI', 'bk-001', 'trp-001', veh1, drv1, 'Diesel refill NH-48 Kishangarh IOCL', 'iocl-slip-001.jpg', 'ramesh.driver@demo-agency.in', createdAt);
  insertExp.run('exp-002', DEFAULT_AGENCY_ID, 'EXP-2026-002', todayIso(), 'Toll', 'trip', 540, 'UPI', 'bk-001', 'trp-001', veh1, drv1, 'FASTag Jaipur-Ajmer-Bhilwara', 'fastag-501.pdf', 'ramesh.driver@demo-agency.in', createdAt);
  insertExp.run('exp-003', DEFAULT_AGENCY_ID, 'EXP-2026-003', offsetDateIso(-35), 'Fuel', 'trip', 15200, 'Card', 'bk-003', 'trp-003', veh3, drv3, 'Diesel for Jaisalmer circuit (165 L)', 'fuel-jaisalmer.pdf', 'fleet@demo-agency.in', createdAt);
  insertExp.run('exp-004', DEFAULT_AGENCY_ID, 'EXP-2026-004', offsetDateIso(-34), 'Toll', 'trip', 1820, 'UPI', 'bk-003', 'trp-003', veh3, drv3, 'FASTag tolls Jaipur-Jodhpur-Jaisalmer', 'fastag-503.pdf', 'accounts@demo-agency.in', createdAt);
  insertExp.run('exp-005', DEFAULT_AGENCY_ID, 'EXP-2026-005', offsetDateIso(-4), 'Fuel', 'trip', 2050, 'Cash', 'bk-004', 'trp-004', veh1, drv1, 'Diesel Agra highway', 'bpcl-004.jpg', 'ramesh.driver@demo-agency.in', createdAt);
  insertExp.run('exp-006', DEFAULT_AGENCY_ID, 'EXP-2026-006', offsetDateIso(-1), 'Vehicle Maintenance', 'business', 6850, 'Bank Transfer', null, null, veh4, null, '15,000 km scheduled servicing Hycross', 'toyota-inv-412.pdf', 'fleet@demo-agency.in', createdAt);
  insertExp.run('exp-007', DEFAULT_AGENCY_ID, 'EXP-2026-007', offsetDateIso(-10), 'Office Rent', 'business', 14000, 'Bank Transfer', null, null, null, null, 'Monthly dispatch office rent', 'rent-receipt.pdf', 'accounts@demo-agency.in', createdAt);
  insertExp.run('exp-008', DEFAULT_AGENCY_ID, 'EXP-2026-008', offsetDateIso(-66), 'Fuel', 'trip', 11400, 'Card', 'bk-006', null, veh1, drv1, 'Mount Abu corporate circuit diesel', 'iocl-abu.pdf', 'fleet@demo-agency.in', createdAt);
  insertExp.run('exp-009', DEFAULT_AGENCY_ID, 'EXP-2026-009', offsetDateIso(-64), 'Office Rent', 'business', 14000, 'Bank Transfer', null, null, null, null, 'Monthly dispatch office rent', 'rent-prev.pdf', 'accounts@demo-agency.in', createdAt);
  insertExp.run('exp-010', DEFAULT_AGENCY_ID, 'EXP-2026-010', offsetDateIso(-33), 'Office Rent', 'business', 14000, 'Bank Transfer', null, null, null, null, 'Monthly dispatch office rent', 'rent-last.pdf', 'accounts@demo-agency.in', createdAt);

  // Seed Driver Payments
  const insertDrvPay = db.prepare(
    `INSERT INTO driver_payments (id, agency_id, voucher_number, driver_id, trip_id, payment_date, payment_type, amount, payment_method, reference_no, notes, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertDrvPay.run('dpay-001', DEFAULT_AGENCY_ID, 'VCH-2026-001', drv1, 'trp-001', todayIso(), 'Advance', 1500, 'Cash', 'CASH-01', 'Trip route advance for Udaipur', 'owner@demo-agency.in', createdAt);
  insertDrvPay.run('dpay-002', DEFAULT_AGENCY_ID, 'VCH-2026-002', drv3, 'trp-003', offsetDateIso(-5), 'Per Trip', 4500, 'UPI', 'UPI77654321', 'Jaisalmer 5-day tour bata & trip fee', 'accounts@demo-agency.in', createdAt);
  insertDrvPay.run('dpay-003', DEFAULT_AGENCY_ID, 'VCH-2026-003', drv1, 'trp-004', offsetDateIso(-4), 'Allowance', 400, 'UPI', 'UPI77654399', 'Agra trip daily allowance', 'accounts@demo-agency.in', createdAt);

  // Seed Quotation & Invoice History
  const insertDoc = db.prepare(
    `INSERT INTO documents (id, agency_id, doc_type, doc_number, booking_id, customer_id, issue_date, subtotal, gst_rate, gst_amount, total_amount, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertDoc.run('doc-001', DEFAULT_AGENCY_ID, 'invoice', 'INV-2026-001', 'bk-003', cust3, offsetDateIso(-5), 51900, 5, 2595, 54495, 'Paid', createdAt);
  insertDoc.run('doc-002', DEFAULT_AGENCY_ID, 'quotation', 'QTN-2026-002', 'bk-005', cust2, todayIso(), 29300, 5, 1465, 30765, 'Sent', createdAt);

  writeAudit(DEFAULT_AGENCY_ID, 'system', 'owner', 'WORKSPACE_INITIALIZED', 'agency', DEFAULT_AGENCY_ID, 'Initialized open-source SQLite TMS workspace');
}

seedInitialDataIfEmpty();

// ---------------------------------------------------------------------------
// 4. OPEN-SOURCE GEOCODING & ROUTING (OSRM + Nominatim + Indian Hubs Fallback)
// ---------------------------------------------------------------------------
const INDIAN_HUBS: Record<string, { lat: number; lng: number; label: string }> = {
  jaipur: { lat: 26.9124, lng: 75.7873, label: 'Jaipur, Rajasthan' },
  udaipur: { lat: 24.5854, lng: 73.7125, label: 'Udaipur, Rajasthan' },
  jodhpur: { lat: 26.2389, lng: 73.0243, label: 'Jodhpur, Rajasthan' },
  jaisalmer: { lat: 26.9157, lng: 70.9083, label: 'Jaisalmer, Rajasthan' },
  ajmer: { lat: 26.4499, lng: 74.6399, label: 'Ajmer, Rajasthan' },
  pushkar: { lat: 26.4897, lng: 74.5511, label: 'Pushkar, Rajasthan' },
  bikaner: { lat: 28.0229, lng: 73.3119, label: 'Bikaner, Rajasthan' },
  kota: { lat: 25.2138, lng: 75.8648, label: 'Kota, Rajasthan' },
  neemrana: { lat: 27.9889, lng: 76.3883, label: 'Neemrana, Rajasthan' },
  delhi: { lat: 28.6139, lng: 77.209, label: 'New Delhi, Delhi' },
  'new delhi': { lat: 28.6139, lng: 77.209, label: 'New Delhi, Delhi' },
  gurugram: { lat: 28.4595, lng: 77.0266, label: 'Gurugram, Haryana' },
  noida: { lat: 28.5355, lng: 77.391, label: 'Noida, Uttar Pradesh' },
  agra: { lat: 27.1767, lng: 78.0081, label: 'Agra, Uttar Pradesh' },
  mathura: { lat: 27.4924, lng: 77.6737, label: 'Mathura, Uttar Pradesh' },
  varanasi: { lat: 25.3176, lng: 82.9739, label: 'Varanasi, Uttar Pradesh' },
  lucknow: { lat: 26.8467, lng: 80.9462, label: 'Lucknow, Uttar Pradesh' },
  ayodhya: { lat: 26.7922, lng: 82.1998, label: 'Ayodhya, Uttar Pradesh' },
  haridwar: { lat: 29.9457, lng: 78.1642, label: 'Haridwar, Uttarakhand' },
  rishikesh: { lat: 30.0869, lng: 78.2676, label: 'Rishikesh, Uttarakhand' },
  dehradun: { lat: 30.3165, lng: 78.0322, label: 'Dehradun, Uttarakhand' },
  nainital: { lat: 29.3919, lng: 79.4542, label: 'Nainital, Uttarakhand' },
  shimla: { lat: 31.1048, lng: 77.1734, label: 'Shimla, Himachal Pradesh' },
  manali: { lat: 32.2432, lng: 77.1892, label: 'Manali, Himachal Pradesh' },
  chandigarh: { lat: 30.7333, lng: 76.7794, label: 'Chandigarh' },
  amritsar: { lat: 31.634, lng: 74.8723, label: 'Amritsar, Punjab' },
  mumbai: { lat: 19.076, lng: 72.8777, label: 'Mumbai, Maharashtra' },
  pune: { lat: 18.5204, lng: 73.8567, label: 'Pune, Maharashtra' },
  lonavala: { lat: 18.7557, lng: 73.4091, label: 'Lonavala, Maharashtra' },
  nashik: { lat: 19.9975, lng: 73.7898, label: 'Nashik, Maharashtra' },
  shirdi: { lat: 19.7645, lng: 74.4762, label: 'Shirdi, Maharashtra' },
  goa: { lat: 15.2993, lng: 74.124, label: 'Panaji, Goa' },
  ahmedabad: { lat: 23.0225, lng: 72.5714, label: 'Ahmedabad, Gujarat' },
  surat: { lat: 21.1702, lng: 72.8311, label: 'Surat, Gujarat' },
  vadodara: { lat: 22.3072, lng: 73.1812, label: 'Vadodara, Gujarat' },
  bengaluru: { lat: 12.9716, lng: 77.5946, label: 'Bengaluru, Karnataka' },
  bangalore: { lat: 12.9716, lng: 77.5946, label: 'Bengaluru, Karnataka' },
  mysuru: { lat: 12.2958, lng: 76.6394, label: 'Mysuru, Karnataka' },
  coorg: { lat: 12.3375, lng: 75.8069, label: 'Madikeri (Coorg), Karnataka' },
  hyderabad: { lat: 17.385, lng: 78.4867, label: 'Hyderabad, Telangana' },
  chennai: { lat: 13.0827, lng: 80.2707, label: 'Chennai, Tamil Nadu' },
  ooty: { lat: 11.4102, lng: 76.695, label: 'Ooty, Tamil Nadu' },
  kochi: { lat: 9.9312, lng: 76.2673, label: 'Kochi, Kerala' },
  munnar: { lat: 10.0889, lng: 77.0595, label: 'Munnar, Kerala' },
  kolkata: { lat: 22.5726, lng: 88.3639, label: 'Kolkata, West Bengal' },
  indore: { lat: 22.7196, lng: 75.8577, label: 'Indore, Madhya Pradesh' },
  bhopal: { lat: 23.2599, lng: 77.4126, label: 'Bhopal, Madhya Pradesh' },
};

async function geocodePlace(query: string): Promise<{ lat: number; lng: number; label: string }> {
  const clean = query.trim().toLowerCase();
  for (const [key, coord] of Object.entries(INDIAN_HUBS)) {
    if (clean === key || clean.includes(key)) {
      return coord;
    }
  }
  try {
    const base = process.env.NOMINATIM_BASE_URL || 'https://nominatim.openstreetmap.org';
    const url = new URL('/search', base);
    url.searchParams.set('q', `${query}, India`);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', '1');
    const resp = await fetch(url.toString(), {
      headers: { 'User-Agent': 'OpenRouteTMS/1.0 (open-source travel dispatch)' },
      signal: AbortSignal.timeout(3500),
    });
    if (resp.ok) {
      const data = (await resp.json()) as Array<{ lat: string; lon: string; display_name: string }>;
      if (data.length > 0) {
        return {
          lat: Number(data[0].lat),
          lng: Number(data[0].lon),
          label: data[0].display_name.split(',').slice(0, 2).join(', '),
        };
      }
    }
  } catch {
    // Fallback to Jaipur central hub if Nominatim is rate-limited/offline
  }
  return { lat: 26.9124, lng: 75.7873, label: query };
}

function haversineRoadFallback(points: [number, number][]) {
  const R = 6371;
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [lat1, lon1] = points[i];
    const [lat2, lon2] = points[i + 1];
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    total += R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  const distanceKm = Math.max(8, Math.round(total * 1.24));
  const durationMins = Math.max(20, Math.round((distanceKm / 52) * 60));
  return { distanceKm, durationMins };
}

async function computeOpenSourceRoute(places: string[]) {
  const resolved = [];
  for (const place of places) {
    if (!place.trim()) continue;
    resolved.push(await geocodePlace(place));
  }
  if (resolved.length < 2) {
    return { waypoints: resolved, coordinates: resolved.map((p) => [p.lat, p.lng] as [number, number]), distanceKm: 0, durationMins: 0, provider: 'fallback' };
  }

  try {
    const osrmBase = process.env.OSRM_BASE_URL || 'https://router.project-osrm.org';
    const coordsPath = resolved.map((p) => `${p.lng},${p.lat}`).join(';');
    const url = `${osrmBase}/route/v1/driving/${coordsPath}?overview=full&geometries=geojson`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (resp.ok) {
      const json = (await resp.json()) as {
        code: string;
        routes?: Array<{ distance: number; duration: number; geometry: { coordinates: [number, number][] } }>;
      };
      if (json.code === 'Ok' && json.routes && json.routes[0]) {
        const r = json.routes[0];
        const latLngCoords: [number, number][] = r.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
        return {
          waypoints: resolved,
          coordinates: latLngCoords,
          distanceKm: Math.max(1, Math.round(r.distance / 1000)),
          durationMins: Math.max(5, Math.round(r.duration / 60)),
          provider: 'osrm-openstreetmap',
        };
      }
    }
  } catch {
    // Graceful fallback
  }

  const straightCoords: [number, number][] = resolved.map((p) => [p.lat, p.lng]);
  const est = haversineRoadFallback(straightCoords);
  return {
    waypoints: resolved,
    coordinates: straightCoords,
    distanceKm: est.distanceKm,
    durationMins: est.durationMins,
    provider: 'openroute-offline-estimate',
  };
}

// ---------------------------------------------------------------------------
// 5. EXPRESS SERVER + AUTH & RBAC MIDDLEWARE
// ---------------------------------------------------------------------------
interface AuthedRequest extends Request {
  user?: {
    id: string;
    agency_id: string;
    full_name: string;
    email: string;
    role: string;
    driver_id: string | null;
  };
}

const app = express();
app.use(express.json({ limit: '5mb' }));

function createSessionToken(userId: string, agencyId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, agency_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(tokenHash, userId, agencyId, expiresAt, nowIso());
  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(nowIso(), userId);
  return rawToken;
}

function authenticate(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing bearer token.' });
    return;
  }
  const row = db
    .prepare(
      `SELECT u.id, u.agency_id, u.full_name, u.email, u.role, u.driver_id, u.is_active, u.email_verified, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(sha256(token)) as
    | {
        id: string;
        agency_id: string;
        full_name: string;
        email: string;
        role: string;
        driver_id: string | null;
        is_active: number;
        email_verified: number;
        expires_at: string;
      }
    | undefined;

  if (!row || new Date(row.expires_at).getTime() < Date.now()) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  if (!row.is_active || !row.email_verified) {
    res.status(403).json({ error: 'Account is inactive or email is unverified.' });
    return;
  }
  req.user = {
    id: row.id,
    agency_id: row.agency_id,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    driver_id: row.driver_id,
  };
  next();
}

function requireRoles(...allowed: string[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !allowed.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient role permissions for this action.' });
      return;
    }
    next();
  };
}

// Helper: Issue 6-digit OTP with 60s cooldown & rate limit
async function issueOtp(email: string, purpose: 'register' | 'login' | 'reset' | 'invite', subject: string) {
  const cleanEmail = email.trim().toLowerCase();
  const recent = db
    .prepare(
      `SELECT created_at FROM email_otps WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1`
    )
    .get(cleanEmail, purpose) as { created_at: string } | undefined;

  if (recent) {
    const elapsedSec = (Date.now() - new Date(recent.created_at).getTime()) / 1000;
    if (elapsedSec < 60) {
      const wait = Math.ceil(60 - elapsedSec);
      throw new Error(`COOLDOWN:${wait}`);
    }
  }

  const hourlyCount = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM email_otps WHERE email = ? AND created_at > ?`
    )
    .get(cleanEmail, new Date(Date.now() - 60 * 60 * 1000).toISOString()) as { cnt: number };

  if (hourlyCount.cnt >= 8) {
    throw new Error('RATE_LIMIT:Too many OTP requests in the last hour. Please try again later.');
  }

  const code = String(crypto.randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  db.prepare(
    `INSERT INTO email_otps (id, email, purpose, code_hash, expires_at, attempts, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(newId('otp'), cleanEmail, purpose, sha256(code), expiresAt, nowIso());

  const delivery = await dispatchOtpEmail(
    cleanEmail,
    subject,
    purpose,
    code,
    `Your 6-digit verification code is ${code}. It expires in 5 minutes and is single-use.`
  );
  return delivery;
}

function verifyOtpRecord(email: string, purpose: string, code: string): { ok: boolean; error?: string } {
  const cleanEmail = email.trim().toLowerCase();
  const row = db
    .prepare(
      `SELECT id, code_hash, expires_at, attempts, used_at
       FROM email_otps
       WHERE email = ? AND purpose = ?
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(cleanEmail, purpose) as
    | { id: string; code_hash: string; expires_at: string; attempts: number; used_at: string | null }
    | undefined;

  if (!row) return { ok: false, error: 'No active OTP found. Please request a new code.' };
  if (row.used_at) return { ok: false, error: 'This OTP has already been used. Please request a new one.' };
  if (row.attempts >= 5) return { ok: false, error: 'Maximum failed OTP attempts exceeded. Request a new code.' };
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false, error: 'OTP has expired (5-minute validity). Please resend.' };
  }

  const incomingHash = sha256(code.trim());
  const matches = crypto.timingSafeEqual(Buffer.from(incomingHash, 'hex'), Buffer.from(row.code_hash, 'hex'));
  if (!matches) {
    db.prepare('UPDATE email_otps SET attempts = attempts + 1 WHERE id = ?').run(row.id);
    const left = Math.max(0, 4 - row.attempts);
    return { ok: false, error: `Invalid 6-digit OTP. ${left} attempt(s) remaining.` };
  }

  db.prepare('UPDATE email_otps SET used_at = ? WHERE id = ?').run(nowIso(), row.id);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// 6. AUTHENTICATION & EMAIL OTP ROUTES
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, database: 'sqlite', maps: 'leaflet-osm-osrm' });
});

app.get('/api/public/branding', (_req, res) => {
  const settings = db.prepare('SELECT agency_name, logo_url, contact_number, email_address FROM agency_settings WHERE agency_id = ?').get(DEFAULT_AGENCY_ID);
  res.json({
    branding: settings,
    smtpConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
    previewLoginEnabled: !IS_PROD && process.env.DISABLE_PREVIEW_LOGIN !== 'true',
  });
});

app.get('/api/auth/dev-inbox', (req, res) => {
  if (process.env.SMTP_HOST && process.env.SMTP_USER) {
    res.json({ messages: [], mode: 'smtp' });
    return;
  }
  const emailFilter = String(req.query.email || '').trim().toLowerCase();
  const messages = emailFilter ? devInbox.filter((m) => m.to === emailFilter) : devInbox;
  res.json({ messages, mode: 'preview_inbox' });
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const fullName = String(req.body.full_name || req.body.fullName || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!fullName || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid full name and email address are required.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const existing = db.prepare('SELECT id, email_verified FROM users WHERE email = ?').get(email) as
      | { id: string; email_verified: number }
      | undefined;
    if (existing && existing.email_verified) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const userId = existing ? existing.id : newId('usr');
    if (existing) {
      db.prepare('UPDATE users SET full_name = ?, password_hash = ? WHERE id = ?').run(fullName, hashPassword(password), userId);
    } else {
      db.prepare(
        `INSERT INTO users (id, agency_id, full_name, email, password_hash, role, is_active, email_verified, created_at)
         VALUES (?, ?, ?, ?, ?, 'owner', 1, 0, ?)`
      ).run(userId, DEFAULT_AGENCY_ID, fullName, email, hashPassword(password), nowIso());
    }

    const delivery = await issueOtp(email, 'register', 'Verify your TMS account — 6-digit OTP');
    res.json({
      message: 'A 6-digit verification OTP has been sent to your email. Valid for 5 minutes.',
      deliveryMode: delivery.mode,
      cooldownSeconds: 60,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Registration failed.';
    if (msg.startsWith('COOLDOWN:')) {
      res.status(429).json({ error: `Please wait ${msg.split(':')[1]}s before requesting another OTP.` });
      return;
    }
    if (msg.startsWith('RATE_LIMIT:')) {
      res.status(429).json({ error: msg.slice('RATE_LIMIT:'.length) });
      return;
    }
    res.status(500).json({ error: 'Failed to register user.' });
  }
});

app.post('/api/auth/verify-otp', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const code = String(req.body.code || '').trim();
  const purpose = String(req.body.purpose || 'register');

  if (!email || !/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'Enter a valid email and 6-digit numeric OTP.' });
    return;
  }

  const check = verifyOtpRecord(email, purpose, code);
  if (!check.ok) {
    res.status(400).json({ error: check.error });
    return;
  }

  const user = db.prepare('SELECT id, agency_id, full_name, email, role, driver_id, is_active FROM users WHERE email = ?').get(email) as
    | { id: string; agency_id: string; full_name: string; email: string; role: string; driver_id: string | null; is_active: number }
    | undefined;

  if (!user || !user.is_active) {
    res.status(404).json({ error: 'Active account not found for this email.' });
    return;
  }

  db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(user.id);
  const token = createSessionToken(user.id, user.agency_id);
  writeAudit(user.agency_id, user.email, user.role, `OTP_VERIFIED_${purpose.toUpperCase()}`, 'user', user.id, 'Email OTP verified and session issued');
  res.json({ token, user: { ...user, is_active: true, email_verified: true } });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const user = db
    .prepare('SELECT id, agency_id, full_name, email, password_hash, role, driver_id, is_active, email_verified FROM users WHERE email = ?')
    .get(email) as
    | {
        id: string;
        agency_id: string;
        full_name: string;
        email: string;
        password_hash: string;
        role: string;
        driver_id: string | null;
        is_active: number;
        email_verified: number;
      }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (!user.email_verified) {
    res.status(403).json({ error: 'Email verification is required before signing in. Please verify your 6-digit OTP.' });
    return;
  }
  if (!user.is_active) {
    res.status(403).json({ error: 'Your account has been deactivated by the agency owner.' });
    return;
  }

  const token = createSessionToken(user.id, user.agency_id);
  writeAudit(user.agency_id, user.email, user.role, 'USER_LOGIN', 'user', user.id, 'Password sign-in');
  res.json({
    token,
    user: {
      id: user.id,
      agency_id: user.agency_id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      driver_id: user.driver_id,
      is_active: true,
      email_verified: true,
    },
  });
});

app.post('/api/auth/request-otp', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const purpose = (String(req.body.purpose || 'login') as 'register' | 'login' | 'reset');
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const user = db.prepare('SELECT id, is_active FROM users WHERE email = ?').get(email) as
      | { id: string; is_active: number }
      | undefined;
    if (!user) {
      res.status(404).json({ error: 'No registered user found with this email address.' });
      return;
    }
    if (!user.is_active) {
      res.status(403).json({ error: 'Account is deactivated.' });
      return;
    }

    const subject =
      purpose === 'reset'
        ? 'Password Recovery — 6-digit OTP'
        : purpose === 'register'
        ? 'Account Verification — 6-digit OTP'
        : 'Passwordless Sign-In — 6-digit OTP';
    const delivery = await issueOtp(email, purpose, subject);
    res.json({
      message: '6-digit OTP dispatched. Expires in 5 minutes.',
      deliveryMode: delivery.mode,
      cooldownSeconds: 60,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to send OTP.';
    if (msg.startsWith('COOLDOWN:')) {
      res.status(429).json({ error: `Please wait ${msg.split(':')[1]}s before resending OTP.` });
      return;
    }
    res.status(429).json({ error: msg.replace('RATE_LIMIT:', '') });
  }
});

app.post('/api/auth/reset-password', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const code = String(req.body.code || '').trim();
  const newPassword = String(req.body.new_password || '');
  if (!email || !/^\d{6}$/.test(code) || newPassword.length < 8) {
    res.status(400).json({ error: 'Valid email, 6-digit OTP, and password (8+ chars) are required.' });
    return;
  }

  const check = verifyOtpRecord(email, 'reset', code);
  if (!check.ok) {
    res.status(400).json({ error: check.error });
    return;
  }

  const user = db.prepare('SELECT id, agency_id, role FROM users WHERE email = ?').get(email) as
    | { id: string; agency_id: string; role: string }
    | undefined;
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ?, email_verified = 1 WHERE id = ?').run(hashPassword(newPassword), user.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
  writeAudit(user.agency_id, email, user.role, 'PASSWORD_RESET', 'user', user.id, 'Password recovered via verified 6-digit OTP');
  res.json({ message: 'Password updated successfully. You may now sign in.' });
});

app.post('/api/auth/preview-session', (req, res) => {
  if (IS_PROD && process.env.DISABLE_PREVIEW_LOGIN === 'true') {
    res.status(403).json({ error: 'Preview sign-in is disabled in hardened production mode.' });
    return;
  }
  const role = String(req.body.role || 'owner');
  const user = db
    .prepare(
      `SELECT id, agency_id, full_name, email, role, driver_id, is_active, email_verified
       FROM users WHERE agency_id = ? AND role = ? AND is_active = 1 LIMIT 1`
    )
    .get(DEFAULT_AGENCY_ID, role) as
    | {
        id: string;
        agency_id: string;
        full_name: string;
        email: string;
        role: string;
        driver_id: string | null;
        is_active: number;
        email_verified: number;
      }
    | undefined;

  if (!user) {
    res.status(404).json({ error: `No active user with role "${role}" found.` });
    return;
  }
  const token = createSessionToken(user.id, user.agency_id);
  writeAudit(user.agency_id, user.email, user.role, 'ROLE_SESSION_STARTED', 'user', user.id, `Signed into ${role} workspace`);
  res.json({
    token,
    user: { ...user, is_active: true, email_verified: true },
  });
});

app.post('/api/auth/logout', authenticate, (req: AuthedRequest, res) => {
  const token = (req.headers.authorization || '').slice(7).trim();
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', authenticate, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

// ---------------------------------------------------------------------------
// 7. OPEN-SOURCE MAPS / OSRM ROUTING ENDPOINTS
// ---------------------------------------------------------------------------
app.post('/api/maps/route', authenticate, async (req: AuthedRequest, res) => {
  const rawPlaces = Array.isArray(req.body.places) ? req.body.places.map((p: unknown) => String(p || '').trim()).filter(Boolean) : [];
  if (rawPlaces.length < 2) {
    res.status(400).json({ error: 'At least pickup and destination are required.' });
    return;
  }
  const result = await computeOpenSourceRoute(rawPlaces);
  res.json(result);
});

// ---------------------------------------------------------------------------
// 8. SETTINGS, USERS & AUDIT LOGS
// ---------------------------------------------------------------------------
app.get('/api/settings', authenticate, (req: AuthedRequest, res) => {
  const row = db.prepare('SELECT * FROM agency_settings WHERE agency_id = ?').get(req.user!.agency_id);
  res.json({ settings: row });
});

app.put('/api/settings', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const s = req.body;
  const agencyName = String(s.agency_name || '').trim();
  if (!agencyName) {
    res.status(400).json({ error: 'Agency name cannot be empty.' });
    return;
  }
  const updatedAt = nowIso();
  db.prepare(
    `UPDATE agency_settings SET
      agency_name = ?, logo_url = ?, business_address = ?, contact_number = ?, whatsapp_number = ?,
      email_address = ?, website = ?, gstin = ?, pan = ?, bank_name = ?, account_holder = ?,
      account_number = ?, ifsc_code = ?, upi_id = ?, default_gst_rate = ?, default_min_km_per_day = ?,
      terms_and_conditions = ?, updated_at = ?
     WHERE agency_id = ?`
  ).run(
    agencyName,
    String(s.logo_url || ''),
    String(s.business_address || ''),
    String(s.contact_number || ''),
    String(s.whatsapp_number || ''),
    String(s.email_address || ''),
    String(s.website || ''),
    String(s.gstin || ''),
    String(s.pan || ''),
    String(s.bank_name || ''),
    String(s.account_holder || ''),
    String(s.account_number || ''),
    String(s.ifsc_code || ''),
    String(s.upi_id || ''),
    Number(s.default_gst_rate) || 0,
    Number(s.default_min_km_per_day) || 250,
    String(s.terms_and_conditions || ''),
    updatedAt,
    req.user!.agency_id
  );
  db.prepare('UPDATE agencies SET name = ? WHERE id = ?').run(agencyName, req.user!.agency_id);
  writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, 'SETTINGS_UPDATED', 'agency_settings', req.user!.agency_id, `Updated branding to "${agencyName}"`);
  const row = db.prepare('SELECT * FROM agency_settings WHERE agency_id = ?').get(req.user!.agency_id);
  res.json({ settings: row });
});

app.get('/api/users', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT id, agency_id, full_name, email, role, driver_id, is_active, email_verified, last_login_at, created_at
       FROM users WHERE agency_id = ? ORDER BY created_at DESC`
    )
    .all(req.user!.agency_id);
  res.json({
    users: rows.map((r) => ({ ...r, is_active: Boolean(r.is_active), email_verified: Boolean(r.email_verified) })),
  });
});

app.post('/api/users/invite', authenticate, requireRoles('owner', 'admin'), async (req: AuthedRequest, res) => {
  try {
    const fullName = String(req.body.full_name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const role = String(req.body.role || 'booking_manager');
    const driverId = req.body.driver_id ? String(req.body.driver_id) : null;
    if (!fullName || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid full name and email are required.' });
      return;
    }
    const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (exists) {
      res.status(409).json({ error: 'A user with this email already exists.' });
      return;
    }

    const userId = newId('usr');
    db.prepare(
      `INSERT INTO users (id, agency_id, full_name, email, password_hash, role, driver_id, is_active, email_verified, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`
    ).run(userId, req.user!.agency_id, fullName, email, hashPassword(crypto.randomBytes(16).toString('hex')), role, driverId, nowIso());

    const delivery = await issueOtp(email, 'register', `You are invited to TMS as ${role} — 6-digit OTP`);
    writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, 'STAFF_INVITED', 'user', userId, `Invited ${email} as ${role}`);
    res.status(201).json({ message: 'Invitation OTP sent. User must verify email before signing in.', deliveryMode: delivery.mode });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invitation failed.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/users/:id/status', authenticate, requireRoles('owner'), (req: AuthedRequest, res) => {
  const targetId = req.params.id;
  if (targetId === req.user!.id) {
    res.status(400).json({ error: 'You cannot deactivate your own owner account.' });
    return;
  }
  const isActive = req.body.is_active ? 1 : 0;
  db.prepare('UPDATE users SET is_active = ? WHERE id = ? AND agency_id = ?').run(isActive, targetId, req.user!.agency_id);
  if (!isActive) {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
  }
  writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED', 'user', targetId, '');
  res.json({ ok: true });
});

app.get('/api/audit-logs', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM audit_logs WHERE agency_id = ? ORDER BY created_at DESC LIMIT 80')
    .all(req.user!.agency_id);
  res.json({ logs: rows });
});

app.get('/api/admin/backup', authenticate, requireRoles('owner'), (req: AuthedRequest, res) => {
  const agencyId = req.user!.agency_id;
  const snapshot = {
    exported_at: nowIso(),
    agency_settings: db.prepare('SELECT * FROM agency_settings WHERE agency_id = ?').all(agencyId),
    customers: db.prepare('SELECT * FROM customers WHERE agency_id = ?').all(agencyId),
    vehicles: db.prepare('SELECT * FROM vehicles WHERE agency_id = ?').all(agencyId),
    drivers: db.prepare('SELECT * FROM drivers WHERE agency_id = ?').all(agencyId),
    bookings: db.prepare('SELECT * FROM bookings WHERE agency_id = ?').all(agencyId),
    trips: db.prepare('SELECT * FROM trips WHERE agency_id = ?').all(agencyId),
    expenses: db.prepare('SELECT * FROM expenses WHERE agency_id = ?').all(agencyId),
    customer_payments: db.prepare('SELECT * FROM customer_payments WHERE agency_id = ?').all(agencyId),
    driver_payments: db.prepare('SELECT * FROM driver_payments WHERE agency_id = ?').all(agencyId),
    documents: db.prepare('SELECT * FROM documents WHERE agency_id = ?').all(agencyId),
  };
  writeAudit(agencyId, req.user!.email, req.user!.role, 'BACKUP_EXPORTED', 'database', agencyId, 'Downloaded full agency JSON backup');
  res.json(snapshot);
});

// ---------------------------------------------------------------------------
// 9. CUSTOMERS CRUD
// ---------------------------------------------------------------------------
app.get('/api/customers', authenticate, requireRoles('owner', 'admin', 'booking_manager', 'accountant'), (req: AuthedRequest, res) => {
  const rows = db.prepare('SELECT * FROM customers WHERE agency_id = ? ORDER BY created_at DESC').all(req.user!.agency_id);
  res.json({ customers: rows });
});

app.post('/api/customers', authenticate, requireRoles('owner', 'admin', 'booking_manager'), (req: AuthedRequest, res) => {
  const fullName = String(req.body.full_name || '').trim();
  const mobile = String(req.body.mobile || '').trim();
  if (!fullName || !mobile) {
    res.status(400).json({ error: 'Customer full name and mobile number are required.' });
    return;
  }
  const id = newId('cust');
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM customers WHERE agency_id = ?').get(req.user!.agency_id) as { cnt: number }).cnt;
  const code = `CUST-${String(count + 1).padStart(3, '0')}`;
  db.prepare(
    `INSERT INTO customers (id, agency_id, customer_code, full_name, mobile, whatsapp, email, address, gst_number, company_name, category, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.agency_id,
    code,
    fullName,
    mobile,
    String(req.body.whatsapp || mobile),
    String(req.body.email || ''),
    String(req.body.address || ''),
    String(req.body.gst_number || ''),
    String(req.body.company_name || ''),
    String(req.body.category || 'Individual'),
    String(req.body.notes || ''),
    nowIso()
  );
  writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, 'CUSTOMER_CREATED', 'customer', id, fullName);
  const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  res.status(201).json({ customer: row });
});

app.put('/api/customers/:id', authenticate, requireRoles('owner', 'admin', 'booking_manager'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  db.prepare(
    `UPDATE customers SET full_name = ?, mobile = ?, whatsapp = ?, email = ?, address = ?, gst_number = ?, company_name = ?, category = ?, notes = ?
     WHERE id = ? AND agency_id = ?`
  ).run(
    String(req.body.full_name || ''),
    String(req.body.mobile || ''),
    String(req.body.whatsapp || ''),
    String(req.body.email || ''),
    String(req.body.address || ''),
    String(req.body.gst_number || ''),
    String(req.body.company_name || ''),
    String(req.body.category || 'Individual'),
    String(req.body.notes || ''),
    id,
    req.user!.agency_id
  );
  const row = db.prepare('SELECT * FROM customers WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id);
  res.json({ customer: row });
});

// ---------------------------------------------------------------------------
// 10. VEHICLES & MAINTENANCE CRUD
// ---------------------------------------------------------------------------
app.get('/api/vehicles', authenticate, requireRoles('owner', 'admin', 'booking_manager', 'fleet_manager', 'accountant'), (req: AuthedRequest, res) => {
  const vehicles = db.prepare('SELECT * FROM vehicles WHERE agency_id = ? ORDER BY created_at DESC').all(req.user!.agency_id);
  const maintenance = db.prepare('SELECT * FROM vehicle_maintenance WHERE agency_id = ? ORDER BY service_date DESC').all(req.user!.agency_id);
  res.json({ vehicles, maintenance });
});

app.post('/api/vehicles', authenticate, requireRoles('owner', 'admin', 'fleet_manager'), (req: AuthedRequest, res) => {
  const regNo = String(req.body.registration_number || '').trim().toUpperCase();
  const name = String(req.body.vehicle_name || '').trim();
  if (!regNo || !name) {
    res.status(400).json({ error: 'Registration number and vehicle name are required.' });
    return;
  }
  const id = newId('veh');
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM vehicles WHERE agency_id = ?').get(req.user!.agency_id) as { cnt: number }).cnt;
  const code = `VEH-${String(count + 1).padStart(2, '0')}`;
  const cat = String(req.body.category || 'Sedan');
  const defaultPhoto = cat.toLowerCase().includes('traveller') || cat.toLowerCase().includes('urbania') || cat.toLowerCase().includes('bus')
    ? '/src/assets/images/fleet_luxury_van_1795459462939.jpg'
    : cat.toLowerCase().includes('sedan') || cat.toLowerCase().includes('hatch')
    ? '/src/assets/images/fleet_executive_sedan_1795459462486.jpg'
    : '/src/assets/images/fleet_mpv_tourer_1795459462936.jpg';

  db.prepare(
    `INSERT INTO vehicles (
      id, agency_id, vehicle_code, registration_number, vehicle_name, category, seating_capacity,
      model_year, fuel_type, current_km, default_per_km_rate, insurance_expiry, fitness_expiry,
      permit_expiry, puc_expiry, assigned_driver_id, status, photo_url, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.agency_id,
    code,
    regNo,
    name,
    cat,
    Number(req.body.seating_capacity) || 4,
    String(req.body.model_year || '2025'),
    String(req.body.fuel_type || 'Diesel'),
    Number(req.body.current_km) || 0,
    Number(req.body.default_per_km_rate) || 16,
    String(req.body.insurance_expiry || ''),
    String(req.body.fitness_expiry || ''),
    String(req.body.permit_expiry || ''),
    String(req.body.puc_expiry || ''),
    req.body.assigned_driver_id || null,
    String(req.body.status || 'Available'),
    String(req.body.photo_url || defaultPhoto),
    String(req.body.notes || ''),
    nowIso()
  );
  writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, 'VEHICLE_CREATED', 'vehicle', id, `${name} (${regNo})`);
  const row = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
  res.status(201).json({ vehicle: row });
});

app.put('/api/vehicles/:id', authenticate, requireRoles('owner', 'admin', 'fleet_manager'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  db.prepare(
    `UPDATE vehicles SET
      registration_number = ?, vehicle_name = ?, category = ?, seating_capacity = ?, model_year = ?,
      fuel_type = ?, current_km = ?, default_per_km_rate = ?, insurance_expiry = ?, fitness_expiry = ?,
      permit_expiry = ?, puc_expiry = ?, assigned_driver_id = ?, status = ?, notes = ?
     WHERE id = ? AND agency_id = ?`
  ).run(
    String(req.body.registration_number || '').toUpperCase(),
    String(req.body.vehicle_name || ''),
    String(req.body.category || 'Sedan'),
    Number(req.body.seating_capacity) || 4,
    String(req.body.model_year || ''),
    String(req.body.fuel_type || 'Diesel'),
    Number(req.body.current_km) || 0,
    Number(req.body.default_per_km_rate) || 16,
    String(req.body.insurance_expiry || ''),
    String(req.body.fitness_expiry || ''),
    String(req.body.permit_expiry || ''),
    String(req.body.puc_expiry || ''),
    req.body.assigned_driver_id || null,
    String(req.body.status || 'Available'),
    String(req.body.notes || ''),
    id,
    req.user!.agency_id
  );
  const row = db.prepare('SELECT * FROM vehicles WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id);
  res.json({ vehicle: row });
});

app.post('/api/vehicles/:id/maintenance', authenticate, requireRoles('owner', 'admin', 'fleet_manager'), (req: AuthedRequest, res) => {
  const vehicleId = req.params.id;
  const id = newId('mnt');
  const cost = Number(req.body.cost) || 0;
  const serviceDate = String(req.body.service_date || todayIso());
  const serviceType = String(req.body.service_type || 'Periodic Service');

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO vehicle_maintenance (id, agency_id, vehicle_id, service_date, service_type, odometer_km, cost, next_due_date, vendor, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.agency_id,
      vehicleId,
      serviceDate,
      serviceType,
      Number(req.body.odometer_km) || 0,
      cost,
      String(req.body.next_due_date || ''),
      String(req.body.vendor || ''),
      String(req.body.notes || ''),
      nowIso()
    );

    if (cost > 0) {
      const expCount = (db.prepare('SELECT COUNT(*) as cnt FROM expenses WHERE agency_id = ?').get(req.user!.agency_id) as { cnt: number }).cnt;
      db.prepare(
        `INSERT INTO expenses (id, agency_id, expense_number, expense_date, category, scope, amount, payment_method, vehicle_id, description, created_by, created_at)
         VALUES (?, ?, ?, ?, 'Vehicle Maintenance', 'business', ?, 'Bank Transfer', ?, ?, ?, ?)`
      ).run(
        newId('exp'),
        req.user!.agency_id,
        `EXP-${new Date().getFullYear()}-${String(expCount + 1).padStart(3, '0')}`,
        serviceDate,
        cost,
        vehicleId,
        `${serviceType}${req.body.vendor ? ` — ${req.body.vendor}` : ''}`,
        req.user!.email,
        nowIso()
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const row = db.prepare('SELECT * FROM vehicle_maintenance WHERE id = ?').get(id);
  res.status(201).json({ record: row });
});

// ---------------------------------------------------------------------------
// 11. DRIVERS CRUD
// ---------------------------------------------------------------------------
app.get('/api/drivers', authenticate, requireRoles('owner', 'admin', 'booking_manager', 'fleet_manager', 'accountant'), (req: AuthedRequest, res) => {
  const rows = db.prepare('SELECT * FROM drivers WHERE agency_id = ? ORDER BY created_at DESC').all(req.user!.agency_id);
  res.json({ drivers: rows });
});

app.post('/api/drivers', authenticate, requireRoles('owner', 'admin', 'fleet_manager'), (req: AuthedRequest, res) => {
  const fullName = String(req.body.full_name || '').trim();
  const mobile = String(req.body.mobile || '').trim();
  if (!fullName || !mobile) {
    res.status(400).json({ error: 'Driver full name and mobile number are required.' });
    return;
  }
  const id = newId('drv');
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM drivers WHERE agency_id = ?').get(req.user!.agency_id) as { cnt: number }).cnt;
  const code = `DRV-${101 + count}`;
  db.prepare(
    `INSERT INTO drivers (
      id, agency_id, driver_code, full_name, mobile, email, address, licence_number, licence_expiry,
      emergency_contact, joining_date, salary_type, monthly_salary, per_trip_rate, daily_allowance,
      bank_details, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.agency_id,
    code,
    fullName,
    mobile,
    String(req.body.email || ''),
    String(req.body.address || ''),
    String(req.body.licence_number || ''),
    String(req.body.licence_expiry || ''),
    String(req.body.emergency_contact || ''),
    String(req.body.joining_date || todayIso()),
    String(req.body.salary_type || 'Monthly'),
    Number(req.body.monthly_salary) || 0,
    Number(req.body.per_trip_rate) || 0,
    Number(req.body.daily_allowance) || 400,
    String(req.body.bank_details || ''),
    String(req.body.status || 'Available'),
    nowIso()
  );
  writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, 'DRIVER_CREATED', 'driver', id, fullName);
  const row = db.prepare('SELECT * FROM drivers WHERE id = ?').get(id);
  res.status(201).json({ driver: row });
});

app.put('/api/drivers/:id', authenticate, requireRoles('owner', 'admin', 'fleet_manager'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  db.prepare(
    `UPDATE drivers SET
      full_name = ?, mobile = ?, email = ?, address = ?, licence_number = ?, licence_expiry = ?,
      emergency_contact = ?, salary_type = ?, monthly_salary = ?, per_trip_rate = ?, daily_allowance = ?,
      bank_details = ?, status = ?
     WHERE id = ? AND agency_id = ?`
  ).run(
    String(req.body.full_name || ''),
    String(req.body.mobile || ''),
    String(req.body.email || ''),
    String(req.body.address || ''),
    String(req.body.licence_number || ''),
    String(req.body.licence_expiry || ''),
    String(req.body.emergency_contact || ''),
    String(req.body.salary_type || 'Monthly'),
    Number(req.body.monthly_salary) || 0,
    Number(req.body.per_trip_rate) || 0,
    Number(req.body.daily_allowance) || 400,
    String(req.body.bank_details || ''),
    String(req.body.status || 'Available'),
    id,
    req.user!.agency_id
  );
  const row = db.prepare('SELECT * FROM drivers WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id);
  res.json({ driver: row });
});

// ---------------------------------------------------------------------------
// 12. BOOKINGS CRUD + DOUBLE-BOOKING OVERLAP GUARD
// ---------------------------------------------------------------------------
function hydrateBooking(row: Record<string, unknown>) {
  let stops = [];
  try {
    stops = JSON.parse(String(row.stops_json || '[]'));
  } catch {
    stops = [];
  }
  return {
    ...row,
    is_return_journey: Boolean(row.is_return_journey),
    stops,
  };
}

function checkOverlapOnServer(
  agencyId: string,
  excludeBookingId: string | null,
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string,
  vehicleId: string | null,
  driverId: string | null
): string | null {
  if (!vehicleId && !driverId) return null;
  const candStart = new Date(`${startDate}T${startTime || '00:00'}:00`).getTime();
  const candEnd = new Date(`${endDate || startDate}T${endTime || '23:59'}:00`).getTime();

  const rows = db
    .prepare(
      `SELECT id, booking_number, journey_start_date, journey_start_time, journey_end_date, journey_end_time,
              assigned_vehicle_id, assigned_driver_id, status
       FROM bookings WHERE agency_id = ? AND status NOT IN ('Cancelled', 'Completed')`
    )
    .all(agencyId) as Array<Record<string, unknown>>;

  for (const b of rows) {
    if (excludeBookingId && b.id === excludeBookingId) continue;
    const existStart = new Date(`${b.journey_start_date}T${b.journey_start_time || '00:00'}:00`).getTime();
    const existEnd = new Date(`${b.journey_end_date || b.journey_start_date}T${b.journey_end_time || '23:59'}:00`).getTime();
    if (candStart <= existEnd && candEnd >= existStart) {
      if (vehicleId && b.assigned_vehicle_id === vehicleId) {
        return `Vehicle is already assigned to overlapping booking ${b.booking_number} (${b.journey_start_date} to ${b.journey_end_date}).`;
      }
      if (driverId && b.assigned_driver_id === driverId) {
        return `Driver is already assigned to overlapping booking ${b.booking_number} (${b.journey_start_date} to ${b.journey_end_date}).`;
      }
    }
  }
  return null;
}

app.get('/api/bookings', authenticate, requireRoles('owner', 'admin', 'booking_manager', 'accountant', 'fleet_manager'), (req: AuthedRequest, res) => {
  const rows = db.prepare('SELECT * FROM bookings WHERE agency_id = ? ORDER BY created_at DESC').all(req.user!.agency_id) as Array<Record<string, unknown>>;
  res.json({ bookings: rows.map(hydrateBooking) });
});

app.post('/api/bookings', authenticate, requireRoles('owner', 'admin', 'booking_manager'), (req: AuthedRequest, res) => {
  const b = req.body;
  const customerName = String(b.customer_name || '').trim();
  const mobile = String(b.mobile || '').trim();
  const pickup = String(b.pickup_location || '').trim();
  const destination = String(b.destination || '').trim();
  const startDate = String(b.journey_start_date || '');
  const endDate = String(b.journey_end_date || startDate);

  if (!customerName || !mobile || !pickup || !destination || !startDate) {
    res.status(400).json({ error: 'Customer name, mobile, pickup, destination, and journey start date are required.' });
    return;
  }

  const assignedVehicleId = b.assigned_vehicle_id ? String(b.assigned_vehicle_id) : null;
  const assignedDriverId = b.assigned_driver_id ? String(b.assigned_driver_id) : null;

  const conflict = checkOverlapOnServer(
    req.user!.agency_id,
    null,
    startDate,
    String(b.journey_start_time || '08:00'),
    endDate,
    String(b.journey_end_time || '20:00'),
    assignedVehicleId,
    assignedDriverId
  );
  if (conflict) {
    res.status(409).json({ error: conflict });
    return;
  }

  const id = newId('bk');
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM bookings WHERE agency_id = ?').get(req.user!.agency_id) as { cnt: number }).cnt;
  const bookingNumber = `BK-${new Date().getFullYear()}-${String(1001 + count)}`;
  const now = nowIso();

  // Compute financials cleanly on server
  const days = Math.max(
    1,
    Math.floor((new Date(`${endDate}T00:00:00`).getTime() - new Date(`${startDate}T00:00:00`).getTime()) / 86400000) + 1
  );
  const pricingMode = b.pricing_mode === 'fixed_package' ? 'fixed_package' : 'per_km';
  const estKm = Math.max(0, Number(b.estimated_distance_km) || 0);
  const minKmPerDay = Math.max(0, Number(b.min_km_per_day) || 250);
  const perKmRate = Math.max(0, Number(b.per_km_rate) || 0);
  const fixedPackage = Math.max(0, Number(b.fixed_package_amount) || 0);
  const billableKm = pricingMode === 'per_km' ? Math.max(estKm, days * minKmPerDay) : estKm;
  const baseFare = pricingMode === 'fixed_package' ? fixedPackage : Math.round(billableKm * perKmRate);
  const driverAllowance = Math.max(0, Number(b.driver_allowance) || 0);
  const toll = Math.max(0, Number(b.toll_amount) || 0);
  const parking = Math.max(0, Number(b.parking_amount) || 0);
  const stateTax = Math.max(0, Number(b.state_tax_amount) || 0);
  const extra = Math.max(0, Number(b.extra_charges) || 0);
  const discount = Math.max(0, Number(b.discount_amount) || 0);
  const gstRate = Math.max(0, Number(b.gst_rate) || 0);
  const taxable = Math.max(0, baseFare + driverAllowance + toll + parking + stateTax + extra - discount);
  const gstAmount = Math.round((taxable * gstRate) / 100);
  const totalAmount = taxable + gstAmount;
  const advanceAmount = Math.max(0, Number(b.advance_amount) || 0);
  const remainingBalance = Math.max(0, totalAmount - advanceAmount);

  db.exec('BEGIN');
  try {
    // Resolve or create customer
    let customerId = b.customer_id ? String(b.customer_id) : '';
    if (!customerId) {
      const existingCust = db
        .prepare('SELECT id FROM customers WHERE agency_id = ? AND mobile = ? LIMIT 1')
        .get(req.user!.agency_id, mobile) as { id: string } | undefined;
      if (existingCust) {
        customerId = existingCust.id;
      } else {
        customerId = newId('cust');
        const cCount = (db.prepare('SELECT COUNT(*) as cnt FROM customers WHERE agency_id = ?').get(req.user!.agency_id) as { cnt: number }).cnt;
        db.prepare(
          `INSERT INTO customers (id, agency_id, customer_code, full_name, mobile, whatsapp, email, category, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Individual', ?)`
        ).run(customerId, req.user!.agency_id, `CUST-${String(cCount + 1).padStart(3, '0')}`, customerName, mobile, String(b.whatsapp || mobile), String(b.email || ''), now);
      }
    }

    db.prepare(
      `INSERT INTO bookings (
        id, agency_id, booking_number, customer_id, customer_name, mobile, whatsapp, email,
        pickup_location, destination, stops_json, journey_start_date, journey_start_time,
        journey_end_date, journey_end_time, is_return_journey, vehicle_category,
        assigned_vehicle_id, assigned_driver_id, passengers, estimated_distance_km,
        estimated_duration_mins, booking_type, pricing_mode, per_km_rate, min_km_per_day,
        fixed_package_amount, driver_allowance, toll_amount, parking_amount, state_tax_amount,
        extra_charges, discount_amount, gst_rate, gst_amount, total_amount, advance_amount,
        paid_amount, remaining_balance, status, special_instructions, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.agency_id,
      bookingNumber,
      customerId,
      customerName,
      mobile,
      String(b.whatsapp || mobile),
      String(b.email || ''),
      pickup,
      destination,
      JSON.stringify(Array.isArray(b.stops) ? b.stops : []),
      startDate,
      String(b.journey_start_time || '08:00'),
      endDate,
      String(b.journey_end_time || '20:00'),
      b.is_return_journey ? 1 : 0,
      String(b.vehicle_category || 'Innova'),
      assignedVehicleId,
      assignedDriverId,
      Number(b.passengers) || 4,
      estKm,
      Number(b.estimated_duration_mins) || 0,
      String(b.booking_type || 'Outstation'),
      pricingMode,
      perKmRate,
      minKmPerDay,
      fixedPackage,
      driverAllowance,
      toll,
      parking,
      stateTax,
      extra,
      discount,
      gstRate,
      gstAmount,
      totalAmount,
      advanceAmount,
      advanceAmount,
      remainingBalance,
      String(b.status || (assignedDriverId ? 'Driver Assigned' : assignedVehicleId ? 'Vehicle Assigned' : 'Confirmed')),
      String(b.special_instructions || ''),
      now,
      now
    );

    // Record advance payment cleanly in immutable ledger (never double-counted!)
    if (advanceAmount > 0) {
      const pCount = (db.prepare('SELECT COUNT(*) as cnt FROM customer_payments WHERE agency_id = ?').get(req.user!.agency_id) as { cnt: number }).cnt;
      db.prepare(
        `INSERT INTO customer_payments (id, agency_id, receipt_number, booking_id, customer_id, payment_date, payment_type, amount, payment_method, reference_no, notes, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Advance', ?, ?, ?, 'Advance recorded at booking creation', ?, ?)`
      ).run(
        newId('pay'),
        req.user!.agency_id,
        `RCP-${new Date().getFullYear()}-${String(pCount + 1).padStart(3, '0')}`,
        id,
        customerId,
        todayIso(),
        advanceAmount,
        String(b.advance_method || 'UPI'),
        String(b.advance_reference || ''),
        req.user!.email,
        now
      );
    }

    writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, 'BOOKING_CREATED', 'booking', id, `${bookingNumber}: ${pickup} -> ${destination}`);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const row = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ booking: hydrateBooking(row) });
});

app.put('/api/bookings/:id', authenticate, requireRoles('owner', 'admin', 'booking_manager', 'fleet_manager'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT * FROM bookings WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  const b = req.body;
  const startDate = String(b.journey_start_date || existing.journey_start_date);
  const endDate = String(b.journey_end_date || existing.journey_end_date);
  const startTime = String(b.journey_start_time || existing.journey_start_time);
  const endTime = String(b.journey_end_time || existing.journey_end_time);
  const vehicleId = b.assigned_vehicle_id !== undefined ? (b.assigned_vehicle_id || null) : (existing.assigned_vehicle_id as string | null);
  const driverId = b.assigned_driver_id !== undefined ? (b.assigned_driver_id || null) : (existing.assigned_driver_id as string | null);
  const status = String(b.status || existing.status);

  if (status !== 'Cancelled' && status !== 'Completed') {
    const conflict = checkOverlapOnServer(req.user!.agency_id, id, startDate, startTime, endDate, endTime, vehicleId, driverId);
    if (conflict) {
      res.status(409).json({ error: conflict });
      return;
    }
  }

  const totalAmount = b.total_amount !== undefined ? Number(b.total_amount) : Number(existing.total_amount);
  const paidAmount = Number(existing.paid_amount) || 0;
  const remaining = Math.max(0, totalAmount - paidAmount);

  db.prepare(
    `UPDATE bookings SET
      pickup_location = ?, destination = ?, stops_json = ?, journey_start_date = ?, journey_start_time = ?,
      journey_end_date = ?, journey_end_time = ?, vehicle_category = ?, assigned_vehicle_id = ?,
      assigned_driver_id = ?, passengers = ?, estimated_distance_km = ?, estimated_duration_mins = ?,
      booking_type = ?, pricing_mode = ?, per_km_rate = ?, min_km_per_day = ?, fixed_package_amount = ?,
      driver_allowance = ?, toll_amount = ?, parking_amount = ?, state_tax_amount = ?, extra_charges = ?,
      discount_amount = ?, gst_rate = ?, gst_amount = ?, total_amount = ?, remaining_balance = ?,
      status = ?, special_instructions = ?, updated_at = ?
     WHERE id = ? AND agency_id = ?`
  ).run(
    String(b.pickup_location ?? existing.pickup_location),
    String(b.destination ?? existing.destination),
    b.stops ? JSON.stringify(b.stops) : String(existing.stops_json || '[]'),
    startDate,
    startTime,
    endDate,
    endTime,
    String(b.vehicle_category ?? existing.vehicle_category),
    vehicleId,
    driverId,
    Number(b.passengers ?? existing.passengers),
    Number(b.estimated_distance_km ?? existing.estimated_distance_km),
    Number(b.estimated_duration_mins ?? existing.estimated_duration_mins),
    String(b.booking_type ?? existing.booking_type),
    String(b.pricing_mode ?? existing.pricing_mode),
    Number(b.per_km_rate ?? existing.per_km_rate),
    Number(b.min_km_per_day ?? existing.min_km_per_day),
    Number(b.fixed_package_amount ?? existing.fixed_package_amount),
    Number(b.driver_allowance ?? existing.driver_allowance),
    Number(b.toll_amount ?? existing.toll_amount),
    Number(b.parking_amount ?? existing.parking_amount),
    Number(b.state_tax_amount ?? existing.state_tax_amount),
    Number(b.extra_charges ?? existing.extra_charges),
    Number(b.discount_amount ?? existing.discount_amount),
    Number(b.gst_rate ?? existing.gst_rate),
    Number(b.gst_amount ?? existing.gst_amount),
    totalAmount,
    remaining,
    status,
    String(b.special_instructions ?? existing.special_instructions),
    nowIso(),
    id,
    req.user!.agency_id
  );

  // Sync vehicle/driver on linked trip if it exists
  db.prepare('UPDATE trips SET vehicle_id = ?, driver_id = ?, updated_at = ? WHERE booking_id = ?').run(vehicleId, driverId, nowIso(), id);

  writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, 'BOOKING_UPDATED', 'booking', id, `Status -> ${status}`);
  const row = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as Record<string, unknown>;
  res.json({ booking: hydrateBooking(row) });
});

// Convert Confirmed Booking to Trip (with OpenStreetMap/OSRM Route computation)
app.post('/api/bookings/:id/convert-trip', authenticate, requireRoles('owner', 'admin', 'booking_manager', 'fleet_manager'), async (req: AuthedRequest, res) => {
  const bookingId = req.params.id;
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ? AND agency_id = ?').get(bookingId, req.user!.agency_id) as Record<string, unknown> | undefined;
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  const existingTrip = db.prepare('SELECT * FROM trips WHERE booking_id = ?').get(bookingId) as Record<string, unknown> | undefined;
  if (existingTrip) {
    res.json({ trip: hydrateTrip(existingTrip), alreadyExisted: true });
    return;
  }

  let stops: Array<{ location: string }> = [];
  try {
    stops = JSON.parse(String(booking.stops_json || '[]'));
  } catch {
    stops = [];
  }
  const routePlaces = [String(booking.pickup_location), ...stops.map((s) => s.location), String(booking.destination)];
  const route = await computeOpenSourceRoute(routePlaces);

  const vehicle = booking.assigned_vehicle_id
    ? (db.prepare('SELECT current_km FROM vehicles WHERE id = ?').get(String(booking.assigned_vehicle_id)) as { current_km: number } | undefined)
    : undefined;

  const tripId = newId('trp');
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM trips WHERE agency_id = ?').get(req.user!.agency_id) as { cnt: number }).cnt;
  const tripNumber = `TRP-${new Date().getFullYear()}-${501 + count}`;
  const now = nowIso();

  db.prepare(
    `INSERT INTO trips (
      id, agency_id, trip_number, booking_id, vehicle_id, driver_id, starting_location, destination,
      stops_json, planned_distance_km, estimated_duration_mins, route_coords_json, starting_odometer,
      driver_allowance, status, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled', ?, ?, ?)`
  ).run(
    tripId,
    req.user!.agency_id,
    tripNumber,
    bookingId,
    booking.assigned_vehicle_id ? String(booking.assigned_vehicle_id) : null,
    booking.assigned_driver_id ? String(booking.assigned_driver_id) : null,
    String(booking.pickup_location),
    String(booking.destination),
    String(booking.stops_json || '[]'),
    Number(booking.estimated_distance_km) || route.distanceKm,
    Number(booking.estimated_duration_mins) || route.durationMins,
    JSON.stringify(route.coordinates),
    vehicle?.current_km || 0,
    Number(booking.driver_allowance) || 0,
    String(booking.special_instructions || ''),
    now,
    now
  );

  writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, 'TRIP_CREATED', 'trip', tripId, `Converted ${booking.booking_number} to ${tripNumber}`);
  const row = db
    .prepare(
      `SELECT t.*, b.booking_number, b.customer_name, b.mobile as customer_mobile
       FROM trips t JOIN bookings b ON b.id = t.booking_id WHERE t.id = ?`
    )
    .get(tripId) as Record<string, unknown>;
  res.status(201).json({ trip: hydrateTrip(row) });
});

// ---------------------------------------------------------------------------
// 13. TRIPS & ROUTES OPERATIONS (Admin + Scoped Driver Mode)
// ---------------------------------------------------------------------------
function hydrateTrip(row: Record<string, unknown>) {
  let stops = [];
  let route_coordinates = [];
  try {
    stops = JSON.parse(String(row.stops_json || '[]'));
  } catch {
    stops = [];
  }
  try {
    route_coordinates = JSON.parse(String(row.route_coords_json || '[]'));
  } catch {
    route_coordinates = [];
  }
  return { ...row, stops, route_coordinates };
}

app.get('/api/trips', authenticate, (req: AuthedRequest, res) => {
  const isDriver = req.user!.role === 'driver';
  const rows = isDriver
    ? (db
        .prepare(
          `SELECT t.*, b.booking_number, b.customer_name, b.mobile as customer_mobile
           FROM trips t JOIN bookings b ON b.id = t.booking_id
           WHERE t.agency_id = ? AND t.driver_id = ?
           ORDER BY t.created_at DESC`
        )
        .all(req.user!.agency_id, req.user!.driver_id || '') as Array<Record<string, unknown>>)
    : (db
        .prepare(
          `SELECT t.*, b.booking_number, b.customer_name, b.mobile as customer_mobile
           FROM trips t JOIN bookings b ON b.id = t.booking_id
           WHERE t.agency_id = ?
           ORDER BY t.created_at DESC`
        )
        .all(req.user!.agency_id) as Array<Record<string, unknown>>);

  res.json({ trips: rows.map(hydrateTrip) });
});

app.patch('/api/trips/:id/operate', authenticate, (req: AuthedRequest, res) => {
  const tripId = req.params.id;
  const trip = db.prepare('SELECT * FROM trips WHERE id = ? AND agency_id = ?').get(tripId, req.user!.agency_id) as Record<string, unknown> | undefined;
  if (!trip) {
    res.status(404).json({ error: 'Trip not found.' });
    return;
  }
  if (req.user!.role === 'driver' && trip.driver_id !== req.user!.driver_id) {
    res.status(403).json({ error: 'Drivers may only update their own assigned trips.' });
    return;
  }

  const action = String(req.body.action || 'update');
  const now = nowIso();
  const startOdo = req.body.starting_odometer !== undefined ? Number(req.body.starting_odometer) : Number(trip.starting_odometer);
  const closeOdo = req.body.closing_odometer !== undefined ? Number(req.body.closing_odometer) : Number(trip.closing_odometer);
  const totalKm = closeOdo > startOdo ? closeOdo - startOdo : Number(req.body.total_km ?? trip.total_km);
  const extraKm = Math.max(0, totalKm - Number(trip.planned_distance_km || 0));

  let nextStatus = String(req.body.status || trip.status);
  let departureAt = trip.departure_at ? String(trip.departure_at) : null;
  let arrivalAt = trip.arrival_at ? String(trip.arrival_at) : null;

  if (action === 'start') {
    nextStatus = 'Started';
    departureAt = departureAt || now;
  } else if (action === 'complete') {
    if (closeOdo > 0 && closeOdo < startOdo) {
      res.status(400).json({ error: 'Closing odometer must be greater than or equal to starting odometer.' });
      return;
    }
    nextStatus = 'Completed';
    arrivalAt = now;
  }

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE trips SET
        status = ?, departure_at = ?, arrival_at = ?, starting_odometer = ?, closing_odometer = ?,
        total_km = ?, extra_km = ?, fuel_litres = ?, fuel_cost = ?, toll_cost = ?, parking_cost = ?,
        driver_allowance = ?, other_expenses = ?, notes = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      nextStatus,
      departureAt,
      arrivalAt,
      startOdo,
      closeOdo,
      totalKm,
      extraKm,
      Number(req.body.fuel_litres ?? trip.fuel_litres),
      Number(req.body.fuel_cost ?? trip.fuel_cost),
      Number(req.body.toll_cost ?? trip.toll_cost),
      Number(req.body.parking_cost ?? trip.parking_cost),
      Number(req.body.driver_allowance ?? trip.driver_allowance),
      Number(req.body.other_expenses ?? trip.other_expenses),
      String(req.body.notes ?? trip.notes),
      now,
      tripId
    );

    if (nextStatus === 'Started' || nextStatus === 'In Transit') {
      db.prepare('UPDATE bookings SET status = ?, updated_at = ? WHERE id = ?').run('Ongoing', now, String(trip.booking_id));
      if (trip.vehicle_id) db.prepare('UPDATE vehicles SET status = ? WHERE id = ?').run('On Trip', String(trip.vehicle_id));
      if (trip.driver_id) db.prepare('UPDATE drivers SET status = ? WHERE id = ?').run('On Trip', String(trip.driver_id));
    } else if (nextStatus === 'Completed') {
      db.prepare('UPDATE bookings SET status = ?, updated_at = ? WHERE id = ?').run('Completed', now, String(trip.booking_id));
      if (trip.vehicle_id) {
        db.prepare('UPDATE vehicles SET status = ?, current_km = MAX(current_km, ?) WHERE id = ?').run(
          'Available',
          closeOdo || startOdo,
          String(trip.vehicle_id)
        );
      }
      if (trip.driver_id) db.prepare('UPDATE drivers SET status = ? WHERE id = ?').run('Available', String(trip.driver_id));
    }

    writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, `TRIP_${action.toUpperCase()}`, 'trip', tripId, `Status: ${nextStatus}, Total KM: ${totalKm}`);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updated = db
    .prepare(
      `SELECT t.*, b.booking_number, b.customer_name, b.mobile as customer_mobile
       FROM trips t JOIN bookings b ON b.id = t.booking_id WHERE t.id = ?`
    )
    .get(tripId) as Record<string, unknown>;
  res.json({ trip: hydrateTrip(updated) });
});

// Idempotent Offline Sync Endpoint for Flutter SQLite / Driver Mode PWA
app.post('/api/driver/sync', authenticate, (req: AuthedRequest, res) => {
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  const results: Array<{ idempotency_key: string; status: 'SYNCED' | 'CONFLICT'; message?: string }> = [];

  for (const item of items) {
    const key = String(item.idempotency_key || '');
    const action = String(item.action || '');
    const tripId = String(item.trip_id || '');
    const payload = (item.payload || {}) as Record<string, unknown>;

    const trip = db.prepare('SELECT * FROM trips WHERE id = ? AND agency_id = ?').get(tripId, req.user!.agency_id) as Record<string, unknown> | undefined;
    if (!trip) {
      results.push({ idempotency_key: key, status: 'CONFLICT', message: 'Trip not found' });
      continue;
    }
    if (req.user!.role === 'driver' && trip.driver_id !== req.user!.driver_id) {
      results.push({ idempotency_key: key, status: 'CONFLICT', message: 'Unauthorized trip' });
      continue;
    }

    if (action === 'trip_expense') {
      const existingExp = db.prepare('SELECT id FROM expenses WHERE idempotency_key = ?').get(key);
      if (existingExp) {
        results.push({ idempotency_key: key, status: 'SYNCED', message: 'Duplicate prevented via idempotency key' });
        continue;
      }
      const amount = Math.max(0, Number(payload.amount) || 0);
      const category = String(payload.category || 'Fuel');
      const expCount = (db.prepare('SELECT COUNT(*) as cnt FROM expenses WHERE agency_id = ?').get(req.user!.agency_id) as { cnt: number }).cnt;
      db.prepare(
        `INSERT INTO expenses (id, agency_id, expense_number, expense_date, category, scope, amount, payment_method, booking_id, trip_id, vehicle_id, driver_id, description, receipt_name, created_by, idempotency_key, created_at)
         VALUES (?, ?, ?, ?, ?, 'trip', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newId('exp'),
        req.user!.agency_id,
        `EXP-${new Date().getFullYear()}-${String(expCount + 1).padStart(3, '0')}`,
        String(payload.expense_date || todayIso()),
        category,
        amount,
        String(payload.payment_method || 'Cash'),
        String(trip.booking_id),
        tripId,
        trip.vehicle_id ? String(trip.vehicle_id) : null,
        trip.driver_id ? String(trip.driver_id) : null,
        String(payload.description || 'Driver offline expense'),
        String(payload.receipt_name || ''),
        req.user!.email,
        key,
        nowIso()
      );
      if (category === 'Fuel') db.prepare('UPDATE trips SET fuel_cost = fuel_cost + ? WHERE id = ?').run(amount, tripId);
      else if (category === 'Toll') db.prepare('UPDATE trips SET toll_cost = toll_cost + ? WHERE id = ?').run(amount, tripId);
      else if (category === 'Parking') db.prepare('UPDATE trips SET parking_cost = parking_cost + ? WHERE id = ?').run(amount, tripId);
      else db.prepare('UPDATE trips SET other_expenses = other_expenses + ? WHERE id = ?').run(amount, tripId);

      results.push({ idempotency_key: key, status: 'SYNCED' });
    } else if (action === 'trip_odometer' || action === 'trip_start' || action === 'trip_complete') {
      // Conflict check: never revert a completed trip back to Started
      if (trip.status === 'Completed' && action === 'trip_start') {
        results.push({ idempotency_key: key, status: 'CONFLICT', message: 'Trip already completed on server' });
        continue;
      }
      const startOdo = payload.starting_odometer !== undefined ? Number(payload.starting_odometer) : Number(trip.starting_odometer);
      const closeOdo = payload.closing_odometer !== undefined ? Number(payload.closing_odometer) : Number(trip.closing_odometer);
      const totalKm = closeOdo > startOdo ? closeOdo - startOdo : Number(trip.total_km);
      const nextStatus = action === 'trip_start' ? 'Started' : action === 'trip_complete' ? 'Completed' : String(trip.status);
      db.prepare(
        `UPDATE trips SET starting_odometer = ?, closing_odometer = ?, total_km = ?, status = ?, updated_at = ? WHERE id = ?`
      ).run(startOdo, closeOdo, totalKm, nextStatus, nowIso(), tripId);
      results.push({ idempotency_key: key, status: 'SYNCED' });
    }
  }

  writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, 'OFFLINE_SYNC_COMPLETED', 'trip', 'batch', `Processed ${results.length} offline records`);
  res.json({ results });
});

// ---------------------------------------------------------------------------
// 14. EXPENSES CRUD (Driver can view/add own trip expenses only)
// ---------------------------------------------------------------------------
app.get('/api/expenses', authenticate, (req: AuthedRequest, res) => {
  if (req.user!.role === 'driver') {
    const rows = db
      .prepare('SELECT * FROM expenses WHERE agency_id = ? AND driver_id = ? ORDER BY expense_date DESC, created_at DESC')
      .all(req.user!.agency_id, req.user!.driver_id || '');
    res.json({ expenses: rows });
    return;
  }
  const rows = db
    .prepare('SELECT * FROM expenses WHERE agency_id = ? ORDER BY expense_date DESC, created_at DESC')
    .all(req.user!.agency_id);
  res.json({ expenses: rows });
});

app.post('/api/expenses', authenticate, (req: AuthedRequest, res) => {
  const e = req.body;
  const amount = Number(e.amount);
  const category = String(e.category || '').trim();
  if (!category || !(amount > 0)) {
    res.status(400).json({ error: 'Category and a positive expense amount are required.' });
    return;
  }

  const isDriver = req.user!.role === 'driver';
  const scope = isDriver ? 'trip' : (e.scope === 'business' ? 'business' : 'trip');
  const driverId = isDriver ? req.user!.driver_id : (e.driver_id || null);
  const idempotencyKey = e.idempotency_key ? String(e.idempotency_key) : null;

  if (idempotencyKey) {
    const dup = db.prepare('SELECT * FROM expenses WHERE idempotency_key = ?').get(idempotencyKey);
    if (dup) {
      res.json({ expense: dup, duplicatePrevented: true });
      return;
    }
  }

  const id = newId('exp');
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM expenses WHERE agency_id = ?').get(req.user!.agency_id) as { cnt: number }).cnt;
  const expNo = `EXP-${new Date().getFullYear()}-${String(count + 1).padStart(3, '0')}`;

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO expenses (
        id, agency_id, expense_number, expense_date, category, scope, amount, payment_method,
        booking_id, trip_id, vehicle_id, driver_id, description, receipt_name, created_by, idempotency_key, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.agency_id,
      expNo,
      String(e.expense_date || todayIso()),
      category,
      scope,
      amount,
      String(e.payment_method || 'UPI'),
      e.booking_id || null,
      e.trip_id || null,
      e.vehicle_id || null,
      driverId,
      String(e.description || ''),
      String(e.receipt_name || ''),
      req.user!.email,
      idempotencyKey,
      nowIso()
    );

    if (e.trip_id) {
      if (category === 'Fuel') db.prepare('UPDATE trips SET fuel_cost = fuel_cost + ? WHERE id = ?').run(amount, String(e.trip_id));
      else if (category === 'Toll') db.prepare('UPDATE trips SET toll_cost = toll_cost + ? WHERE id = ?').run(amount, String(e.trip_id));
      else if (category === 'Parking') db.prepare('UPDATE trips SET parking_cost = parking_cost + ? WHERE id = ?').run(amount, String(e.trip_id));
      else if (category === 'Driver Allowance') db.prepare('UPDATE trips SET driver_allowance = driver_allowance + ? WHERE id = ?').run(amount, String(e.trip_id));
      else db.prepare('UPDATE trips SET other_expenses = other_expenses + ? WHERE id = ?').run(amount, String(e.trip_id));
    }
    writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, 'EXPENSE_RECORDED', 'expense', id, `${category} — INR ${amount}`);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const row = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
  res.status(201).json({ expense: row });
});

// ---------------------------------------------------------------------------
// 15. ACCOUNTS, CUSTOMER PAYMENTS, DRIVER PAYMENTS & DOCUMENTS
// ---------------------------------------------------------------------------
app.get('/api/payments', authenticate, (req: AuthedRequest, res) => {
  if (req.user!.role === 'driver') {
    const driverPayments = db
      .prepare('SELECT * FROM driver_payments WHERE agency_id = ? AND driver_id = ? ORDER BY payment_date DESC')
      .all(req.user!.agency_id, req.user!.driver_id || '');
    res.json({ customer_payments: [], driver_payments: driverPayments });
    return;
  }
  const customerPayments = db
    .prepare('SELECT * FROM customer_payments WHERE agency_id = ? ORDER BY payment_date DESC, created_at DESC')
    .all(req.user!.agency_id);
  const driverPayments = db
    .prepare('SELECT * FROM driver_payments WHERE agency_id = ? ORDER BY payment_date DESC, created_at DESC')
    .all(req.user!.agency_id);
  res.json({ customer_payments: customerPayments, driver_payments: driverPayments });
});

app.post('/api/payments/customer', authenticate, requireRoles('owner', 'admin', 'accountant', 'booking_manager'), (req: AuthedRequest, res) => {
  const bookingId = String(req.body.booking_id || '');
  const paymentType = String(req.body.payment_type || 'Partial');
  const amount = Number(req.body.amount);
  if (!bookingId || !(amount > 0)) {
    res.status(400).json({ error: 'Booking and positive payment amount are required.' });
    return;
  }
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ? AND agency_id = ?').get(bookingId, req.user!.agency_id) as Record<string, unknown> | undefined;
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }

  const id = newId('pay');
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM customer_payments WHERE agency_id = ?').get(req.user!.agency_id) as { cnt: number }).cnt;
  const receiptNo = `RCP-${new Date().getFullYear()}-${String(count + 1).padStart(3, '0')}`;

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO customer_payments (id, agency_id, receipt_number, booking_id, customer_id, payment_date, payment_type, amount, payment_method, reference_no, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.agency_id,
      receiptNo,
      bookingId,
      String(booking.customer_id),
      String(req.body.payment_date || todayIso()),
      paymentType,
      amount,
      String(req.body.payment_method || 'UPI'),
      String(req.body.reference_no || ''),
      String(req.body.notes || ''),
      req.user!.email,
      nowIso()
    );

    // Recompute paid_amount strictly from immutable ledger rows (zero advance double-counting!)
    const ledger = db
      .prepare('SELECT payment_type, amount FROM customer_payments WHERE booking_id = ?')
      .all(bookingId) as Array<{ payment_type: string; amount: number }>;
    const netPaid = Math.max(
      0,
      ledger.reduce((sum, r) => (r.payment_type === 'Refund' ? sum - Number(r.amount) : sum + Number(r.amount)), 0)
    );
    const remaining = Math.max(0, Number(booking.total_amount) - netPaid);

    db.prepare('UPDATE bookings SET paid_amount = ?, remaining_balance = ?, updated_at = ? WHERE id = ?').run(
      netPaid,
      remaining,
      nowIso(),
      bookingId
    );
    writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, 'CUSTOMER_PAYMENT_RECORDED', 'customer_payment', id, `${receiptNo} (${paymentType}) INR ${amount}`);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const row = db.prepare('SELECT * FROM customer_payments WHERE id = ?').get(id);
  res.status(201).json({ payment: row });
});

app.post('/api/payments/driver', authenticate, requireRoles('owner', 'admin', 'accountant'), (req: AuthedRequest, res) => {
  const driverId = String(req.body.driver_id || '');
  const amount = Number(req.body.amount);
  if (!driverId || !(amount > 0)) {
    res.status(400).json({ error: 'Driver and positive amount are required.' });
    return;
  }
  const id = newId('dpay');
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM driver_payments WHERE agency_id = ?').get(req.user!.agency_id) as { cnt: number }).cnt;
  const voucherNo = `VCH-${new Date().getFullYear()}-${String(count + 1).padStart(3, '0')}`;

  db.prepare(
    `INSERT INTO driver_payments (id, agency_id, voucher_number, driver_id, trip_id, payment_date, payment_type, amount, payment_method, reference_no, notes, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.agency_id,
    voucherNo,
    driverId,
    req.body.trip_id || null,
    String(req.body.payment_date || todayIso()),
    String(req.body.payment_type || 'Allowance'),
    amount,
    String(req.body.payment_method || 'UPI'),
    String(req.body.reference_no || ''),
    String(req.body.notes || ''),
    req.user!.email,
    nowIso()
  );

  writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, 'DRIVER_PAYMENT_RECORDED', 'driver_payment', id, `${voucherNo} INR ${amount}`);
  const row = db.prepare('SELECT * FROM driver_payments WHERE id = ?').get(id);
  res.status(201).json({ payment: row });
});

app.get('/api/documents', authenticate, requireRoles('owner', 'admin', 'booking_manager', 'accountant'), (req: AuthedRequest, res) => {
  const rows = db.prepare('SELECT * FROM documents WHERE agency_id = ? ORDER BY created_at DESC').all(req.user!.agency_id);
  res.json({ documents: rows });
});

app.post('/api/documents', authenticate, requireRoles('owner', 'admin', 'booking_manager', 'accountant'), (req: AuthedRequest, res) => {
  const docType = req.body.doc_type === 'invoice' ? 'invoice' : 'quotation';
  const bookingId = String(req.body.booking_id || '');
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ? AND agency_id = ?').get(bookingId, req.user!.agency_id) as Record<string, unknown> | undefined;
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  const id = newId('doc');
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM documents WHERE agency_id = ? AND doc_type = ?').get(req.user!.agency_id, docType) as { cnt: number }).cnt;
  const docNumber = `${docType === 'invoice' ? 'INV' : 'QTN'}-${new Date().getFullYear()}-${String(count + 1).padStart(3, '0')}`;
  const total = Number(booking.total_amount) || 0;
  const gstAmt = Number(booking.gst_amount) || 0;
  const subtotal = Math.max(0, total - gstAmt);

  db.prepare(
    `INSERT INTO documents (id, agency_id, doc_type, doc_number, booking_id, customer_id, issue_date, subtotal, gst_rate, gst_amount, total_amount, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.agency_id,
    docType,
    docNumber,
    bookingId,
    String(booking.customer_id),
    todayIso(),
    subtotal,
    Number(booking.gst_rate) || 0,
    gstAmt,
    total,
    docType === 'invoice' && Number(booking.remaining_balance) === 0 ? 'Paid' : 'Sent',
    nowIso()
  );

  writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, `${docType.toUpperCase()}_GENERATED`, 'document', id, docNumber);
  const row = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
  res.status(201).json({ document: row });
});

// ---------------------------------------------------------------------------
// 16. UNIFIED WORKSPACE BOOTSTRAP (Strictly Role-Scoped on Server!)
// ---------------------------------------------------------------------------
app.get('/api/workspace', authenticate, (req: AuthedRequest, res) => {
  const agencyId = req.user!.agency_id;
  const role = req.user!.role;
  const settings = db.prepare('SELECT * FROM agency_settings WHERE agency_id = ?').get(agencyId);

  if (role === 'driver') {
    const driverId = req.user!.driver_id || '';
    const driver = db.prepare('SELECT * FROM drivers WHERE id = ? AND agency_id = ?').get(driverId, agencyId);
    const trips = (
      db
        .prepare(
          `SELECT t.*, b.booking_number, b.customer_name, b.mobile as customer_mobile
           FROM trips t JOIN bookings b ON b.id = t.booking_id
           WHERE t.agency_id = ? AND t.driver_id = ?
           ORDER BY t.created_at DESC`
        )
        .all(agencyId, driverId) as Array<Record<string, unknown>>
    ).map(hydrateTrip);
    const expenses = db
      .prepare('SELECT * FROM expenses WHERE agency_id = ? AND driver_id = ? ORDER BY expense_date DESC')
      .all(agencyId, driverId);
    const driverPayments = db
      .prepare('SELECT * FROM driver_payments WHERE agency_id = ? AND driver_id = ? ORDER BY payment_date DESC')
      .all(agencyId, driverId);

    res.json({
      settings,
      customers: [],
      vehicles: db
        .prepare('SELECT id, vehicle_code, registration_number, vehicle_name, category, current_km, status, photo_url FROM vehicles WHERE agency_id = ?')
        .all(agencyId),
      maintenance: [],
      drivers: driver ? [driver] : [],
      bookings: [],
      trips,
      expenses,
      customer_payments: [],
      driver_payments: driverPayments,
      documents: [],
      users: [],
      audit_logs: [],
    });
    return;
  }

  const bookings = (
    db.prepare('SELECT * FROM bookings WHERE agency_id = ? ORDER BY created_at DESC').all(agencyId) as Array<Record<string, unknown>>
  ).map(hydrateBooking);
  const trips = (
    db
      .prepare(
        `SELECT t.*, b.booking_number, b.customer_name, b.mobile as customer_mobile
         FROM trips t JOIN bookings b ON b.id = t.booking_id
         WHERE t.agency_id = ? ORDER BY t.created_at DESC`
      )
      .all(agencyId) as Array<Record<string, unknown>>
  ).map(hydrateTrip);

  const canSeeUsers = role === 'owner' || role === 'admin';
  const users = canSeeUsers
    ? db
        .prepare('SELECT id, agency_id, full_name, email, role, driver_id, is_active, email_verified, last_login_at, created_at FROM users WHERE agency_id = ? ORDER BY created_at DESC')
        .all(agencyId)
        .map((u) => ({ ...u, is_active: Boolean(u.is_active), email_verified: Boolean(u.email_verified) }))
    : [];
  const auditLogs = canSeeUsers
    ? db.prepare('SELECT * FROM audit_logs WHERE agency_id = ? ORDER BY created_at DESC LIMIT 60').all(agencyId)
    : [];

  res.json({
    settings,
    customers: db.prepare('SELECT * FROM customers WHERE agency_id = ? ORDER BY created_at DESC').all(agencyId),
    vehicles: db.prepare('SELECT * FROM vehicles WHERE agency_id = ? ORDER BY created_at DESC').all(agencyId),
    maintenance: db.prepare('SELECT * FROM vehicle_maintenance WHERE agency_id = ? ORDER BY service_date DESC').all(agencyId),
    drivers: db.prepare('SELECT * FROM drivers WHERE agency_id = ? ORDER BY created_at DESC').all(agencyId),
    bookings,
    trips,
    expenses: db.prepare('SELECT * FROM expenses WHERE agency_id = ? ORDER BY expense_date DESC, created_at DESC').all(agencyId),
    customer_payments: db.prepare('SELECT * FROM customer_payments WHERE agency_id = ? ORDER BY payment_date DESC, created_at DESC').all(agencyId),
    driver_payments: db.prepare('SELECT * FROM driver_payments WHERE agency_id = ? ORDER BY payment_date DESC, created_at DESC').all(agencyId),
    documents: db.prepare('SELECT * FROM documents WHERE agency_id = ? ORDER BY created_at DESC').all(agencyId),
    users,
    audit_logs: auditLogs,
  });
});

// ---------------------------------------------------------------------------
// 17. VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING ON PORT 3000
// ---------------------------------------------------------------------------
async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OpenRoute TMS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start OpenRoute TMS server:', err);
  process.exit(1);
});
