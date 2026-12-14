import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import Database from 'better-sqlite3';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import nodemailer from 'nodemailer';
import { db, initializeDatabaseSchema, hashPassword, verifyPassword } from './src/db/schema.ts';
import { claimInitialOwner, isOwnerSetupRequired, syncConfiguredOwnerFromEnv } from './src/db/ownerEnv.ts';
import { seedInitialData } from './src/db/seed.ts';
import {
  extractInitialAdvanceBookingsFromBookingCsv,
  extractInitialBalanceSheetFromBookingCsv,
  parseExcelWorkbookBuffer,
  type ParsedAdvanceBookingRow,
  type ParsedBalanceSheetRow,
} from './src/utils/workbookParser.ts';
import type { ParsedSamriddhiTrip } from './src/utils/samriddhiCsvParser.ts';
import {
  DEFAULT_WEBSITE_CONFIG,
  sanitizeWebsiteConfig,
  type WebsiteConfig,
} from './src/utils/websiteCatalog.ts';
import { isAllowedMobileCorsOrigin } from './src/utils/apiBase.ts';

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST?.trim() || '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';
const DEFAULT_AGENCY_ID = 'agency-default-001';

initializeDatabaseSchema();
seedInitialData();
syncConfiguredOwnerFromEnv(db, DEFAULT_AGENCY_ID, process.env);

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
    is_archived INTEGER NOT NULL DEFAULT 0,
    archived_at TEXT DEFAULT NULL,
    archived_by TEXT DEFAULT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_customers_agency ON customers(agency_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_customers_archived ON customers(agency_id, is_archived);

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
    created_at TEXT NOT NULL,
    is_archived INTEGER NOT NULL DEFAULT 0,
    archived_at TEXT DEFAULT NULL,
    archived_by TEXT DEFAULT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_drivers_agency ON drivers(agency_id, status);
  CREATE INDEX IF NOT EXISTS idx_drivers_archived ON drivers(agency_id, is_archived);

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
    created_at TEXT NOT NULL,
    is_archived INTEGER NOT NULL DEFAULT 0,
    archived_at TEXT DEFAULT NULL,
    archived_by TEXT DEFAULT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_vehicles_agency ON vehicles(agency_id, status);
  CREATE INDEX IF NOT EXISTS idx_vehicles_archived ON vehicles(agency_id, is_archived);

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
    data_source TEXT NOT NULL DEFAULT 'system',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    is_archived INTEGER NOT NULL DEFAULT 0,
    archived_at TEXT DEFAULT NULL,
    archived_by TEXT DEFAULT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_bookings_agency_status ON bookings(agency_id, status, journey_start_date DESC);
  CREATE INDEX IF NOT EXISTS idx_bookings_archived ON bookings(agency_id, is_archived);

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
    updated_at TEXT NOT NULL,
    is_archived INTEGER NOT NULL DEFAULT 0,
    archived_at TEXT DEFAULT NULL,
    archived_by TEXT DEFAULT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_trips_driver ON trips(agency_id, driver_id, status);
  CREATE INDEX IF NOT EXISTS idx_trips_archived ON trips(agency_id, is_archived);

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
    created_at TEXT NOT NULL,
    is_archived INTEGER NOT NULL DEFAULT 0,
    archived_at TEXT DEFAULT NULL,
    archived_by TEXT DEFAULT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_expenses_agency ON expenses(agency_id, expense_date DESC);
  CREATE INDEX IF NOT EXISTS idx_expenses_archived ON expenses(agency_id, is_archived);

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
    created_at TEXT NOT NULL,
    is_archived INTEGER NOT NULL DEFAULT 0,
    archived_at TEXT DEFAULT NULL,
    archived_by TEXT DEFAULT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_cust_payments_booking ON customer_payments(booking_id);
  CREATE INDEX IF NOT EXISTS idx_cust_payments_archived ON customer_payments(agency_id, is_archived);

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
    created_at TEXT NOT NULL,
    is_archived INTEGER NOT NULL DEFAULT 0,
    archived_at TEXT DEFAULT NULL,
    archived_by TEXT DEFAULT NULL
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
    created_at TEXT NOT NULL,
    is_archived INTEGER NOT NULL DEFAULT 0,
    archived_at TEXT DEFAULT NULL,
    archived_by TEXT DEFAULT NULL
  );

  CREATE TABLE IF NOT EXISTS balance_sheet_entries (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id),
    entry_date TEXT NOT NULL,
    month_label TEXT NOT NULL DEFAULT '',
    account_head TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Partner Settlement',
    description TEXT NOT NULL DEFAULT '',
    credit_amount REAL NOT NULL DEFAULT 0,
    debit_amount REAL NOT NULL DEFAULT 0,
    running_balance REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Settled',
    source_sheet TEXT NOT NULL DEFAULT 'Balance Sheet',
    data_source TEXT NOT NULL DEFAULT 'system',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_balance_sheet_agency ON balance_sheet_entries(agency_id, entry_date DESC);

  CREATE TABLE IF NOT EXISTS advance_bookings (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id),
    advance_ref TEXT NOT NULL,
    booking_date TEXT NOT NULL,
    travel_date TEXT NOT NULL,
    return_date TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_mobile TEXT NOT NULL DEFAULT '',
    booked_by TEXT NOT NULL DEFAULT 'Direct / Self',
    source_location TEXT NOT NULL,
    destination TEXT NOT NULL,
    vehicle_preference TEXT NOT NULL DEFAULT 'Ertiga',
    trip_type TEXT NOT NULL DEFAULT 'Round Trip',
    estimated_km REAL NOT NULL DEFAULT 0,
    estimated_fare REAL NOT NULL DEFAULT 0,
    advance_amount REAL NOT NULL DEFAULT 0,
    balance_amount REAL NOT NULL DEFAULT 0,
    payment_mode TEXT NOT NULL DEFAULT 'UPI',
    received_by TEXT NOT NULL DEFAULT 'Alok Misra',
    status TEXT NOT NULL DEFAULT 'Confirmed',
    notes TEXT NOT NULL DEFAULT '',
    converted_booking_id TEXT REFERENCES bookings(id) ON DELETE SET NULL,
    data_source TEXT NOT NULL DEFAULT 'system',
    created_at TEXT NOT NULL,
    is_archived INTEGER NOT NULL DEFAULT 0,
    archived_at TEXT DEFAULT NULL,
    archived_by TEXT DEFAULT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_advance_bookings_agency ON advance_bookings(agency_id, travel_date DESC);
  CREATE INDEX IF NOT EXISTS idx_advance_bookings_archived ON advance_bookings(agency_id, is_archived);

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

  CREATE TABLE IF NOT EXISTS website_config (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL UNIQUE REFERENCES agencies(id),
    theme_json TEXT NOT NULL,
    packages_json TEXT NOT NULL,
    site_meta_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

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
`);

// ---------------------------------------------------------------------------
// 2. SECURITY HELPERS (SHA-256 OTP, Session Tokens)
// ---------------------------------------------------------------------------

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

/**
 * Write a field-level audit log entry comparing previous vs new values.
 * The details column stores a JSON object: { changed_fields: { field: { previous, new } }, summary: string }
 */
function writeFieldAudit(
  agencyId: string,
  userEmail: string,
  userRole: string,
  action: string,
  entityType: string,
  entityId: string,
  previous: Record<string, unknown>,
  updated: Record<string, unknown>,
  summary?: string
) {
  const changedFields: Record<string, { previous: unknown; new: unknown }> = {};
  const allKeys = new Set([...Object.keys(previous || {}), ...Object.keys(updated || {})]);
  for (const key of allKeys) {
    const prev = previous?.[key];
    const next = updated?.[key];
    const prevStr = prev === undefined || prev === null ? '' : String(prev);
    const nextStr = next === undefined || next === null ? '' : String(next);
    if (prevStr !== nextStr) {
      changedFields[key] = { previous: prev, new: next };
    }
  }
  const details = JSON.stringify({
    changed_fields: changedFields,
    changed_count: Object.keys(changedFields).length,
    summary: summary || `${action} on ${entityType} ${entityId}`,
  });
  writeAudit(agencyId, userEmail, userRole, action, entityType, entityId, details);
}

// ---------------------------------------------------------------------------
// 3. OPEN-SOURCE GEOCODING HUBS (Gonda / UP / Nepal / India Corridors)
// ---------------------------------------------------------------------------
const INDIAN_HUBS: Record<string, { lat: number; lng: number; label: string }> = {
  // Samriddhi Travels Primary Hub & Regional Corridors (Gonda, Purvanchal, Awadh, Nepal)
  gonda: { lat: 27.1339, lng: 81.9619, label: 'Gonda, Uttar Pradesh' },
  shivala: { lat: 27.1412, lng: 81.9545, label: 'Shivala, Gonda' },
  'chini mill': { lat: 27.1185, lng: 81.9781, label: 'Chini Mill, Gonda' },
  'awas vikas': { lat: 27.1455, lng: 81.9698, label: 'Awas Vikas, Gonda' },
  belsar: { lat: 26.9765, lng: 81.8942, label: 'Belsar, Gonda' },
  ragadganj: { lat: 26.9241, lng: 81.8554, label: 'Ragadganj, Gonda' },
  nawabganj: { lat: 26.8632, lng: 82.1422, label: 'Nawabganj, Gonda' },
  tarabganj: { lat: 26.9522, lng: 81.9488, label: 'Tarabganj, Gonda' },
  colonelganj: { lat: 27.1328, lng: 81.6961, label: 'Colonelganj, Gonda' },
  itiyathok: { lat: 27.3264, lng: 82.0112, label: 'Itiyathok, Gonda' },
  mankapur: { lat: 27.0345, lng: 82.2261, label: 'Mankapur, Gonda' },
  maskinwa: { lat: 27.0012, lng: 82.3821, label: 'Maskinwa, Gonda' },
  khargupur: { lat: 27.3822, lng: 81.9942, label: 'Khargupur, Gonda' },
  balpur: { lat: 27.1362, lng: 81.8412, label: 'Balpur, Gonda' },
  'jarwal road': { lat: 27.1725, lng: 81.5522, label: 'Jarwal Road, Bahraich' },
  'gaura chauki': { lat: 27.1142, lng: 82.4412, label: 'Gaura Chauki, Gonda' },
  umribegum: { lat: 26.8712, lng: 81.8721, label: 'Umri Begumganj, Gonda' },
  ayodhya: { lat: 26.7922, lng: 82.1998, label: 'Ayodhya, Uttar Pradesh' },
  'ayodhya airport': { lat: 26.7495, lng: 82.1508, label: 'Maharishi Valmiki Airport, Ayodhya' },
  lucknow: { lat: 26.8467, lng: 80.9462, label: 'Lucknow, Uttar Pradesh' },
  'lucknow airport': { lat: 26.7606, lng: 80.8893, label: 'CCS International Airport, Lucknow' },
  'lucknow (charbagh)': { lat: 26.8318, lng: 80.9191, label: 'Charbagh, Lucknow' },
  'lucknow (gomti nagar)': { lat: 26.8496, lng: 81.0072, label: 'Gomti Nagar, Lucknow' },
  barabanki: { lat: 26.9239, lng: 81.1828, label: 'Barabanki, Uttar Pradesh' },
  balrampur: { lat: 27.4309, lng: 82.1811, label: 'Balrampur, Uttar Pradesh' },
  tulsipur: { lat: 27.5356, lng: 82.4119, label: 'Tulsipur, Balrampur' },
  'devi patan': { lat: 27.5422, lng: 82.4168, label: 'Devi Patan Temple, Tulsipur' },
  shravasti: { lat: 27.5152, lng: 82.0503, label: 'Shravasti, Uttar Pradesh' },
  ikauna: { lat: 27.5481, lng: 81.9712, label: 'Ikauna, Shravasti' },
  payagpur: { lat: 27.4052, lng: 81.7972, label: 'Payagpur, Bahraich' },
  bahraich: { lat: 27.5742, lng: 81.5944, label: 'Bahraich, Uttar Pradesh' },
  mahasi: { lat: 27.5788, lng: 81.4622, label: 'Mahasi, Bahraich' },
  rupaideha: { lat: 28.0172, lng: 81.6184, label: 'Rupaideha Border, UP' },
  nepalganj: { lat: 28.05, lng: 81.6167, label: 'Nepalgunj, Nepal' },
  kathmandu: { lat: 27.7172, lng: 85.324, label: 'Kathmandu, Nepal' },
  lumbini: { lat: 27.4833, lng: 83.2767, label: 'Lumbini, Nepal' },
  basti: { lat: 26.814, lng: 82.763, label: 'Basti, Uttar Pradesh' },
  vikramjot: { lat: 26.7885, lng: 82.4412, label: 'Vikramjot, Basti' },
  khalilabad: { lat: 26.7745, lng: 83.0712, label: 'Khalilabad, Sant Kabir Nagar' },
  'kabir nagar': { lat: 26.7801, lng: 83.0655, label: 'Sant Kabir Nagar, UP' },
  gorakhpur: { lat: 26.7606, lng: 83.3732, label: 'Gorakhpur, Uttar Pradesh' },
  'chauri chaura': { lat: 26.6481, lng: 83.5882, label: 'Chauri Chaura, Gorakhpur' },
  shoratgarh: { lat: 27.3752, lng: 82.9312, label: 'Shohratgarh, Siddharthnagar' },
  naugarh: { lat: 27.2745, lng: 83.0955, label: 'Naugarh, Siddharthnagar' },
  barhani: { lat: 27.5082, lng: 82.8152, label: 'Barhni Border, UP' },
  prayagraj: { lat: 25.4358, lng: 81.8463, label: 'Prayagraj, Uttar Pradesh' },
  akbarpur: { lat: 26.4307, lng: 82.5364, label: 'Akbarpur, Ambedkar Nagar' },
  haidergarh: { lat: 26.6095, lng: 81.3662, label: 'Haidergarh, Barabanki' },
  sitapur: { lat: 27.5619, lng: 80.6826, label: 'Sitapur, Uttar Pradesh' },
  lakhimpur: { lat: 27.9462, lng: 80.7787, label: 'Lakhimpur Kheri, UP' },
  mahmoodabad: { lat: 27.2952, lng: 81.1242, label: 'Mahmudabad, Sitapur' },
  ramnagar: { lat: 27.0942, lng: 81.4822, label: 'Ramnagar, Barabanki' },
  orai: { lat: 25.9898, lng: 79.45, label: 'Orai, Uttar Pradesh' },
  gwalior: { lat: 26.2183, lng: 78.1828, label: 'Gwalior, Madhya Pradesh' },
  puri: { lat: 19.8135, lng: 85.8312, label: 'Puri, Odisha' },
  'khatu shyam': { lat: 27.3676, lng: 75.4055, label: 'Khatu Shyam Ji, Rajasthan' },
  bettiah: { lat: 26.8028, lng: 84.5169, label: 'Bettiah, Bihar' },
  bhagalpur: { lat: 25.2425, lng: 86.9842, label: 'Bhagalpur, Bihar' },
  // Pan-India Hubs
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

function resolveLocalHubCoord(place: string): [number, number] {
  const clean = (place || '').trim().toLowerCase();
  if (INDIAN_HUBS[clean]) return [INDIAN_HUBS[clean].lat, INDIAN_HUBS[clean].lng];
  for (const [key, coord] of Object.entries(INDIAN_HUBS)) {
    if (clean.includes(key) || key.includes(clean)) {
      return [coord.lat, coord.lng];
    }
  }
  return [27.1339, 81.9619]; // Default to Gonda hub
}

// Legacy CSV-based demo workspace seeding removed; safe bootstrap runs above.



// Ensure existing phone records include +91 96827 98249 before +91 97183 83506
try {
  db.prepare(
    `UPDATE agency_settings
     SET contact_number = '+91 96827 98249 / +91 97183 83506',
         whatsapp_number = '+91 96827 98249 / +91 97183 83506'
     WHERE REPLACE(REPLACE(contact_number, ' ', ''), '+91', '') IN ('9839902483', '9718383506')`
  ).run();
  db.prepare(
    `UPDATE drivers
     SET emergency_contact = '9682798249 / 9718383506'
     WHERE emergency_contact IN ('9839902483', '9718383506')`
  ).run();

  const existingWebConfigs = db
    .prepare('SELECT id, site_meta_json FROM website_config')
    .all() as Array<{ id: string; site_meta_json: string }>;
  for (const cfg of existingWebConfigs) {
    try {
      const meta = JSON.parse(cfg.site_meta_json) as Record<string, unknown>;
      const rawPhone = typeof meta.contactPhone === 'string' ? meta.contactPhone : '';
      const digitsOnly = rawPhone.replace(/\D/g, '');
      if (!digitsOnly.includes('9682798249') && (digitsOnly.includes('9718383506') || !rawPhone.trim())) {
        meta.contactPhone = '+91 96827 98249 / +91 97183 83506';
        db.prepare('UPDATE website_config SET site_meta_json = ? WHERE id = ?').run(
          JSON.stringify(meta),
          cfg.id
        );
      }
    } catch {
      // ignore malformed JSON
    }
  }
} catch {
  // Ignore migration error if table missing
}

function getWebsiteConfigForAgency(agencyId: string): WebsiteConfig {
  const row = db
    .prepare('SELECT theme_json, packages_json, site_meta_json, updated_at FROM website_config WHERE agency_id = ?')
    .get(agencyId) as
    | { theme_json: string; packages_json: string; site_meta_json: string; updated_at: string }
    | undefined;

  if (!row) {
    const settingsRow = db
      .prepare('SELECT contact_number, email_address, business_address FROM agency_settings WHERE agency_id = ?')
      .get(agencyId) as { contact_number?: string; email_address?: string; business_address?: string } | undefined;
    return sanitizeWebsiteConfig({
      ...DEFAULT_WEBSITE_CONFIG,
      siteMeta: {
        ...DEFAULT_WEBSITE_CONFIG.siteMeta,
        contactPhone: settingsRow?.contact_number || DEFAULT_WEBSITE_CONFIG.siteMeta.contactPhone,
      },
    });
  }

  try {
    return sanitizeWebsiteConfig({
      theme: JSON.parse(row.theme_json),
      packages: JSON.parse(row.packages_json),
      siteMeta: JSON.parse(row.site_meta_json),
      updated_at: row.updated_at,
    });
  } catch {
    return sanitizeWebsiteConfig(DEFAULT_WEBSITE_CONFIG);
  }
}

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
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && isAllowedMobileCorsOrigin(origin, process.env.CORS_ORIGIN)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});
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
  if (IS_PROD && !(process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim())) {
    throw new Error('SMTP_REQUIRED: Production email OTP requires SMTP_HOST, SMTP_USER, and SMTP_PASS.');
  }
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
    ownerSetupRequired: isOwnerSetupRequired(db, DEFAULT_AGENCY_ID),
  });
});

app.get('/api/public/website-config', (_req, res) => {
  res.json({ config: getWebsiteConfigForAgency(DEFAULT_AGENCY_ID) });
});

app.post('/api/public/enquiry', (req, res) => {
  try {
    const fullName = String(req.body.full_name || '').trim();
    const rawMobile = String(req.body.mobile || '').trim();
    const mobileDigits = rawMobile.replace(/\D/g, '');
    const email = String(req.body.email || '').trim().toLowerCase();
    const packageTitle = String(req.body.package_title || '').trim();
    const destination = String(req.body.destination || packageTitle || 'Custom India Tour').trim();
    const pickup = String(req.body.pickup_location || 'Gonda / Lucknow / Customer City').trim();
    const travelDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.travel_date || ''))
      ? String(req.body.travel_date)
      : offsetDateIso(7);
    const returnDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.return_date || ''))
      ? String(req.body.return_date)
      : travelDate;
    const travelers = Math.max(1, Math.min(50, Number(req.body.travelers) || 4));
    const notes = String(req.body.notes || '').trim();

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (mobileDigits.length < 10) {
      res.status(400).json({ error: 'Please provide a valid 10-digit mobile or WhatsApp number.' });
      return;
    }

    const now = nowIso();
    const formattedDestination = packageTitle && !destination.toLowerCase().includes(packageTitle.toLowerCase())
      ? `${packageTitle} (${destination})`
      : destination;
    const bookingId = newId('bk');
    const bookingNumber = `ENQ-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;

    db.exec('BEGIN');
    try {
      const existingCust = db
        .prepare('SELECT id FROM customers WHERE agency_id = ? AND mobile = ? LIMIT 1')
        .get(DEFAULT_AGENCY_ID, rawMobile) as { id: string } | undefined;

      let customerId = existingCust?.id || '';
      if (!customerId) {
        customerId = newId('cust');
        const cCount = (db.prepare('SELECT COUNT(*) as cnt FROM customers WHERE agency_id = ?').get(DEFAULT_AGENCY_ID) as { cnt: number }).cnt;
        db.prepare(
          `INSERT INTO customers (id, agency_id, customer_code, full_name, mobile, whatsapp, email, category, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Individual', ?, ?)`
        ).run(
          customerId,
          DEFAULT_AGENCY_ID,
          `CUST-${String(cCount + 1).padStart(3, '0')}`,
          fullName,
          rawMobile,
          rawMobile,
          email,
          `Website enquiry: ${formattedDestination}`,
          now
        );
      }

      const vehicleCategory = travelers >= 12 ? 'Tempo Traveller' : travelers >= 6 ? 'Ertiga / Innova' : 'Sedan / SUV';
      const specialInstructions = [
        packageTitle ? `Package: ${packageTitle}` : '',
        `Travelers: ${travelers}`,
        notes ? `Notes: ${notes}` : '',
        'Lead Source: samriddhitravels.in website',
      ]
        .filter(Boolean)
        .join(' · ');

      db.prepare(
        `INSERT INTO bookings (
          id, agency_id, booking_number, customer_id, customer_name, mobile, whatsapp, email,
          pickup_location, destination, stops_json, journey_start_date, journey_start_time,
          journey_end_date, journey_end_time, is_return_journey, vehicle_category,
          passengers, booking_type, pricing_mode, status, special_instructions, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, '08:00', ?, '20:00', 1, ?, ?, 'Custom Tour Package', 'fixed_package', 'Enquiry', ?, ?, ?)`
      ).run(
        bookingId,
        DEFAULT_AGENCY_ID,
        bookingNumber,
        customerId,
        fullName,
        rawMobile,
        rawMobile,
        email,
        pickup,
        formattedDestination,
        travelDate,
        returnDate,
        vehicleCategory,
        travelers,
        specialInstructions,
        now,
        now
      );

      writeAudit(
        DEFAULT_AGENCY_ID,
        email || rawMobile,
        'public_lead',
        'PUBLIC_ENQUIRY_RECEIVED',
        'booking',
        bookingId,
        `${fullName} (${rawMobile}) requested ${formattedDestination} for ${travelers} traveler(s)`
      );
      db.exec('COMMIT');
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }

    // Optional non-blocking SMTP notification (never stalls lead capture response)
    const smtpHost = process.env.SMTP_HOST?.trim();
    const smtpUser = process.env.SMTP_USER?.trim();
    const smtpPass = process.env.SMTP_PASS?.trim();
    if (smtpHost && smtpUser && smtpPass) {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_SECURE === 'true',
        auth: { user: smtpUser, pass: smtpPass },
        connectionTimeout: 4000,
      });
      transporter
        .sendMail({
          from: process.env.SMTP_FROM || smtpUser,
          to: smtpUser,
          subject: `New Tour Enquiry ${bookingNumber}: ${formattedDestination}`,
          text: `Customer: ${fullName}\nMobile: ${rawMobile}\nEmail: ${email || 'N/A'}\nDestination: ${formattedDestination}\nTravel Date: ${travelDate}\nTravelers: ${travelers}\nNotes: ${notes || '-'}`,
        })
        .catch(() => {});
    }

    res.status(201).json({
      ok: true,
      reference: bookingNumber,
      message: `Dhanyawad ${fullName}! Your tour enquiry (${bookingNumber}) has been received. Our travel desk will call you shortly.`,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to submit enquiry right now.' });
  }
});

app.get('/api/auth/dev-inbox', (req, res) => {
  if (IS_PROD) {
    res.status(404).json({ error: 'Not found.' });
    return;
  }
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
         VALUES (?, ?, ?, ?, ?, 'booking_manager', 1, 0, ?)`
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

  const isValidPassword = verifyPassword(password, user?.password_hash || '');
  if (!user || !isValidPassword) {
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
  if (IS_PROD || process.env.DISABLE_PREVIEW_LOGIN === 'true') {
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

app.post('/api/auth/setup-owner', (req, res) => {
  const fullName = String(req.body.full_name || req.body.fullName || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  const result = claimInitialOwner(db, DEFAULT_AGENCY_ID, { fullName, email, password }, nowIso());
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  const user = db
    .prepare('SELECT id, agency_id, full_name, email, role, driver_id, is_active, email_verified FROM users WHERE id = ?')
    .get(result.userId) as {
    id: string;
    agency_id: string;
    full_name: string;
    email: string;
    role: string;
    driver_id: string | null;
    is_active: number;
    email_verified: number;
  };

  const token = createSessionToken(user.id, user.agency_id);
  writeAudit(user.agency_id, user.email, user.role, 'INITIAL_OWNER_CLAIMED', 'user', user.id, 'Initial Owner account claimed via first-run setup');
  res.status(201).json({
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
// SYSTEM CLEAN (Owner only) — wipes all transactional records except Owner/Super Admin
// ---------------------------------------------------------------------------
app.post('/api/system/clean', authenticate, requireRoles('owner'), (req: AuthedRequest, res) => {
  const agencyId = req.user!.agency_id;
  const performedBy = req.user!.id;
  const performedByEmail = req.user!.email;
  const performedByRole = req.user!.role;

  const tablesToCount = [
    'customers', 'drivers', 'vehicles', 'bookings', 'trips',
    'expenses', 'customer_payments', 'driver_payments', 'payments', 'documents',
    'advance_bookings', 'balance_sheet_entries', 'record_archives', 'archive_audit_history',
    'audit_logs', 'email_otps', 'sessions',
  ];

  const deletedCounts: Record<string, number> = {};

  // Count before deletion
  for (const table of tablesToCount) {
    try {
      const row = db.prepare(`SELECT COUNT(*) AS cnt FROM ${table}`).get() as { cnt: number };
      deletedCounts[table] = row.cnt;
    } catch {
      deletedCounts[table] = 0;
    }
  }

  // Count non-owner users to be deleted
  try {
    const row = db
      .prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role != 'owner'`)
      .get() as { cnt: number };
    deletedCounts['users_non_owner'] = row.cnt;
  } catch {
    deletedCounts['users_non_owner'] = 0;
  }

  db.exec('BEGIN');
  try {
    // Delete in FK-safe order (children before parents). Preserve Owner/Super Admin.
    db.prepare('DELETE FROM record_archives').run();
    db.prepare('DELETE FROM archive_audit_history').run();
    db.prepare('DELETE FROM audit_logs').run();
    db.prepare('DELETE FROM driver_payments').run();
    db.prepare('DELETE FROM customer_payments').run();
    db.prepare('DELETE FROM payments').run();
    db.prepare('DELETE FROM balance_sheet_entries WHERE agency_id = ?').run(agencyId);
    db.prepare('DELETE FROM expenses').run();
    db.prepare('DELETE FROM trips').run();
    db.prepare('DELETE FROM documents').run();
    db.prepare('DELETE FROM advance_bookings').run();
    db.prepare('DELETE FROM bookings').run();
    db.prepare('DELETE FROM vehicles').run();
    db.prepare('DELETE FROM drivers').run();
    db.prepare('DELETE FROM customers').run();
    // Remove sessions of non-owner users (cascade from user delete handles most, but clean orphans)
    db.prepare('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE role != \'owner\')').run();
    db.prepare('DELETE FROM email_otps').run();
    db.prepare('DELETE FROM users WHERE role != \'owner\'').run();

    // Re-insert the clean operation audit log as the sole audit trail entry
    writeAudit(
      agencyId,
      performedByEmail,
      performedByRole,
      'SYSTEM_CLEAN',
      'system',
      'all',
      `Wiped all transactional records except Owner/Super Admin. Deleted: ${JSON.stringify(deletedCounts)}`
    );

    db.exec('COMMIT');

    res.json({
      ok: true,
      message: 'System cleaned successfully. All transactional records removed except Owner/Super Admin.',
      deleted: deletedCounts,
    });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to clean system.' });
  }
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

app.put('/api/website-config', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const sanitized = sanitizeWebsiteConfig(req.body);
  const updatedAt = nowIso();
  const existing = db
    .prepare('SELECT id FROM website_config WHERE agency_id = ?')
    .get(req.user!.agency_id) as { id: string } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE website_config
       SET theme_json = ?, packages_json = ?, site_meta_json = ?, updated_at = ?
       WHERE agency_id = ?`
    ).run(
      JSON.stringify(sanitized.theme),
      JSON.stringify(sanitized.packages),
      JSON.stringify(sanitized.siteMeta),
      updatedAt,
      req.user!.agency_id
    );
  } else {
    db.prepare(
      `INSERT INTO website_config (id, agency_id, theme_json, packages_json, site_meta_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      newId('webcfg'),
      req.user!.agency_id,
      JSON.stringify(sanitized.theme),
      JSON.stringify(sanitized.packages),
      JSON.stringify(sanitized.siteMeta),
      updatedAt
    );
  }

  db.prepare(
    `UPDATE agency_settings
     SET contact_number = ?, whatsapp_number = ?, updated_at = ?
     WHERE agency_id = ?`
  ).run(sanitized.siteMeta.contactPhone, sanitized.siteMeta.contactPhone, updatedAt, req.user!.agency_id);

  const featuredCount = sanitized.packages.filter((p) => p.featured).length;
  writeAudit(
    req.user!.agency_id,
    req.user!.email,
    req.user!.role,
    'WEBSITE_CONFIG_UPDATED',
    'website_config',
    req.user!.agency_id,
    `Updated theme (${sanitized.theme.presetName}, ${sanitized.theme.primaryColor}), ${sanitized.packages.length} packages (${featuredCount} featured), phone ${sanitized.siteMeta.contactPhone}`
  );

  res.json({ config: { ...sanitized, updated_at: updatedAt } });
});

app.get('/api/users', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT id, agency_id, full_name, email, role, driver_id, is_active, email_verified, last_login_at, created_at
       FROM users WHERE agency_id = ? ORDER BY created_at DESC`
    )
    .all(req.user!.agency_id) as Array<Record<string, unknown>>;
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
// 8B. ARCHIVE & RESTORE MANAGEMENT (Owner + Admin only)
// ---------------------------------------------------------------------------

/**
 * Helper: Record an archive/restore event in the append-only audit history.
 */
function writeArchiveAudit(
  agencyId: string,
  module: string,
  recordId: string,
  recordName: string,
  action: 'ARCHIVED' | 'RESTORED',
  performedBy: string,
  performedByRole: string,
  reason: string,
  previousStatus: string,
  newStatus: string,
  details: string
) {
  db.prepare(
    `INSERT INTO archive_audit_history (id, agency_id, module, record_id, record_name, action, performed_by, performed_by_role, performed_at, reason, previous_status, new_status, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId('archaud'),
    agencyId,
    module,
    recordId,
    recordName,
    action,
    performedBy,
    performedByRole,
    nowIso(),
    reason,
    previousStatus,
    newStatus,
    details,
    nowIso()
  );
}

/**
 * Helper: Get record name for a given module and record ID.
 */
function getRecordName(module: string, recordId: string, agencyId: string): string {
  try {
    switch (module) {
      case 'customers':
        return (db.prepare('SELECT full_name FROM customers WHERE id = ? AND agency_id = ?').get(recordId, agencyId) as { full_name: string })?.full_name || recordId;
      case 'drivers':
        return (db.prepare('SELECT full_name FROM drivers WHERE id = ? AND agency_id = ?').get(recordId, agencyId) as { full_name: string })?.full_name || recordId;
      case 'vehicles':
        return (db.prepare('SELECT vehicle_name FROM vehicles WHERE id = ? AND agency_id = ?').get(recordId, agencyId) as { vehicle_name: string })?.vehicle_name || recordId;
      case 'bookings':
        return (db.prepare('SELECT booking_number FROM bookings WHERE id = ? AND agency_id = ?').get(recordId, agencyId) as { booking_number: string })?.booking_number || recordId;
      case 'trips':
        return (db.prepare('SELECT trip_number FROM trips WHERE id = ? AND agency_id = ?').get(recordId, agencyId) as { trip_number: string })?.trip_number || recordId;
      case 'expenses':
        return (db.prepare('SELECT description FROM expenses WHERE id = ? AND agency_id = ?').get(recordId, agencyId) as { description: string })?.description || recordId;
      case 'customer_payments':
        return (db.prepare('SELECT receipt_number FROM customer_payments WHERE id = ? AND agency_id = ?').get(recordId, agencyId) as { receipt_number: string })?.receipt_number || recordId;
      case 'driver_payments':
        return (db.prepare('SELECT voucher_number FROM driver_payments WHERE id = ? AND agency_id = ?').get(recordId, agencyId) as { voucher_number: string })?.voucher_number || recordId;
      case 'documents':
        return (db.prepare('SELECT doc_number FROM documents WHERE id = ? AND agency_id = ?').get(recordId, agencyId) as { doc_number: string })?.doc_number || recordId;
      case 'advance_bookings':
        return (db.prepare('SELECT advance_ref FROM advance_bookings WHERE id = ? AND agency_id = ?').get(recordId, agencyId) as { advance_ref: string })?.advance_ref || recordId;
      default:
        return recordId;
    }
  } catch {
    return recordId;
  }
}

/**
 * Helper: Check dependencies before archiving. Returns warning message if dependencies exist.
 */
function checkArchiveDependencies(module: string, recordId: string, agencyId: string): { hasDependencies: boolean; warning: string; details: string[] } {
  try {
    switch (module) {
      case 'customers': {
        const activeBookings = db
          .prepare(`SELECT id, booking_number, status, journey_start_date FROM bookings WHERE customer_id = ? AND agency_id = ? AND status NOT IN ('Cancelled', 'Completed') ORDER BY journey_start_date ASC`)
          .all(recordId, agencyId) as Array<{ id: string; booking_number: string; status: string; journey_start_date: string }>;
        if (activeBookings.length > 0) {
          const details = activeBookings.map((b) => `  • ${b.booking_number} (status: ${b.status}, journey: ${b.journey_start_date})`);
          return {
            hasDependencies: true,
            warning: `This customer has ${activeBookings.length} active/upcoming booking(s). Archiving will not cancel or modify these bookings.`,
            details,
          };
        }
        return { hasDependencies: false, warning: '', details: [] };
      }
      case 'drivers': {
        const activeTrips = db
          .prepare(`SELECT id, trip_number, status FROM trips WHERE driver_id = ? AND agency_id = ? AND status NOT IN ('Completed', 'Cancelled') ORDER BY created_at DESC`)
          .all(recordId, agencyId) as Array<{ id: string; trip_number: string; status: string }>;
        if (activeTrips.length > 0) {
          const details = activeTrips.map((t) => `  • ${t.trip_number} (status: ${t.status})`);
          return {
            hasDependencies: true,
            warning: `This driver is associated with ${activeTrips.length} active trip(s). Archiving will not cancel, reassign, or modify these trips.`,
            details,
          };
        }
        return { hasDependencies: false, warning: '', details: [] };
      }
      case 'vehicles': {
        const activeBookings = db
          .prepare(`SELECT id, booking_number, status, journey_start_date FROM bookings WHERE assigned_vehicle_id = ? AND agency_id = ? AND status NOT IN ('Cancelled', 'Completed') ORDER BY journey_start_date ASC`)
          .all(recordId, agencyId) as Array<{ id: string; booking_number: string; status: string; journey_start_date: string }>;
        if (activeBookings.length > 0) {
          const details = activeBookings.map((b) => `  • ${b.booking_number} (status: ${b.status}, journey: ${b.journey_start_date})`);
          return {
            hasDependencies: true,
            warning: `This vehicle has ${activeBookings.length} active/upcoming booking(s). Archiving will not cancel or modify these bookings.`,
            details,
          };
        }
        return { hasDependencies: false, warning: '', details: [] };
      }
      default:
        return { hasDependencies: false, warning: '', details: [] };
    }
  } catch {
    return { hasDependencies: false, warning: '', details: [] };
  }
}

// GET /api/archive/records — List all archived records (Owner + Admin)
app.get('/api/archive/records', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  try {
    const agencyId = req.user!.agency_id;
    const moduleFilter = String(req.query.module || '').trim();
    const search = String(req.query.search || '').trim().toLowerCase();
    const archivedBy = String(req.query.archived_by || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.page_size) || 20));
    const offset = (page - 1) * pageSize;

    let where = 'WHERE agency_id = ?';
    const params: Array<string | number> = [agencyId];

    if (moduleFilter) {
      where += ' AND module = ?';
      params.push(moduleFilter);
    }
    if (archivedBy) {
      where += ' AND archived_by = ?';
      params.push(archivedBy);
    }

    const countRow = db
      .prepare(`SELECT COUNT(*) as cnt FROM record_archives ${where}`)
      .get(...params) as { cnt: number };
    const total = countRow.cnt;

    let query = `
      SELECT id, module, record_id, record_name, archived_by, archived_by_role, archived_at, archive_reason, previous_status, restored_at, restored_by, restore_reason, created_at
      FROM record_archives ${where}
      ORDER BY archived_at DESC
      LIMIT ? OFFSET ?
    `;
    const rows = db.prepare(query).all(...params, pageSize, offset) as Array<{
      id: string;
      module: string;
      record_id: string;
      record_name: string;
      archived_by: string;
      archived_by_role: string;
      archived_at: string;
      archive_reason: string;
      previous_status: string;
      restored_at: string | null;
      restored_by: string | null;
      restore_reason: string;
      created_at: string;
    }>;

    // Enrich with archived user name
    const enriched = rows.map((r) => {
      const archivedByUser = db
        .prepare('SELECT full_name, email FROM users WHERE id = ?')
        .get(r.archived_by) as { full_name: string; email: string } | undefined;
      return {
        ...r,
        archived_by_name: archivedByUser ? `${archivedByUser.full_name} (${archivedByUser.email})` : r.archived_by,
        restored_by_name: r.restored_by
          ? (() => {
              const u = db.prepare('SELECT full_name, email FROM users WHERE id = ?').get(r.restored_by) as { full_name: string; email: string } | undefined;
              return u ? `${u.full_name} (${u.email})` : r.restored_by;
            })()
          : null,
      };
    });

    let filtered = enriched;
    if (search) {
      filtered = filtered.filter(
        (r) =>
          r.record_name.toLowerCase().includes(search) ||
          r.record_id.toLowerCase().includes(search) ||
          r.module.toLowerCase().includes(search) ||
          r.archived_by_name.toLowerCase().includes(search)
      );
    }

    res.json({
      records: filtered.slice(offset, offset + pageSize),
      total: filtered.length,
      page,
      page_size: pageSize,
      total_pages: Math.ceil(filtered.length / pageSize),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load archived records.' });
  }
});

// GET /api/archive/records/:id — View specific archived record (Owner + Admin)
app.get('/api/archive/records/:id', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  try {
    const archiveId = req.params.id;
    const agencyId = req.user!.agency_id;

    const archiveRow = db
      .prepare('SELECT * FROM record_archives WHERE id = ? AND agency_id = ?')
      .get(archiveId, agencyId) as {
        id: string;
        module: string;
        record_id: string;
        record_name: string;
        archived_by: string;
        archived_by_role: string;
        archived_at: string;
        archive_reason: string;
        previous_status: string;
        restored_at: string | null;
        restored_by: string | null;
        restore_reason: string;
        created_at: string;
      } | undefined;

    if (!archiveRow) {
      res.status(404).json({ error: 'Archived record not found.' });
      return;
    }

    // Fetch original record data from its module table
    let originalData: Record<string, unknown> | null = null;
    try {
      switch (archiveRow.module) {
        case 'customers':
          originalData = db.prepare('SELECT * FROM customers WHERE id = ? AND agency_id = ?').get(archiveRow.record_id, agencyId) as Record<string, unknown>;
          break;
        case 'drivers':
          originalData = db.prepare('SELECT * FROM drivers WHERE id = ? AND agency_id = ?').get(archiveRow.record_id, agencyId) as Record<string, unknown>;
          break;
        case 'vehicles':
          originalData = db.prepare('SELECT * FROM vehicles WHERE id = ? AND agency_id = ?').get(archiveRow.record_id, agencyId) as Record<string, unknown>;
          break;
        case 'bookings':
          originalData = db.prepare('SELECT * FROM bookings WHERE id = ? AND agency_id = ?').get(archiveRow.record_id, agencyId) as Record<string, unknown>;
          break;
        case 'trips':
          originalData = db.prepare('SELECT * FROM trips WHERE id = ? AND agency_id = ?').get(archiveRow.record_id, agencyId) as Record<string, unknown>;
          break;
        case 'expenses':
          originalData = db.prepare('SELECT * FROM expenses WHERE id = ? AND agency_id = ?').get(archiveRow.record_id, agencyId) as Record<string, unknown>;
          break;
        case 'customer_payments':
          originalData = db.prepare('SELECT * FROM customer_payments WHERE id = ? AND agency_id = ?').get(archiveRow.record_id, agencyId) as Record<string, unknown>;
          break;
        case 'driver_payments':
          originalData = db.prepare('SELECT * FROM driver_payments WHERE id = ? AND agency_id = ?').get(archiveRow.record_id, agencyId) as Record<string, unknown>;
          break;
        case 'documents':
          originalData = db.prepare('SELECT * FROM documents WHERE id = ? AND agency_id = ?').get(archiveRow.record_id, agencyId) as Record<string, unknown>;
          break;
        case 'advance_bookings':
          originalData = db.prepare('SELECT * FROM advance_bookings WHERE id = ? AND agency_id = ?').get(archiveRow.record_id, agencyId) as Record<string, unknown>;
          break;
      }
    } catch {
      // Original record may have been modified; still show archive metadata
    }

    // Get archive/audit history for this record
    const history = db
      .prepare(
        `SELECT action, performed_by, performed_by_role, performed_at, reason, previous_status, new_status, details, created_at
         FROM archive_audit_history
         WHERE record_id = ? AND agency_id = ?
         ORDER BY performed_at ASC`
      )
      .all(archiveRow.record_id, agencyId) as Array<{
        action: string;
        performed_by: string;
        performed_by_role: string;
        performed_at: string;
        reason: string;
        previous_status: string;
        new_status: string;
        details: string;
        created_at: string;
      }>;

    // Enrich history with user names
    const enrichedHistory = history.map((h) => {
      const u = db.prepare('SELECT full_name, email FROM users WHERE id = ?').get(h.performed_by) as { full_name: string; email: string } | undefined;
      return { ...h, performed_by_name: u ? `${u.full_name} (${u.email})` : h.performed_by };
    });

    const archivedByUser = db
      .prepare('SELECT full_name, email FROM users WHERE id = ?')
      .get(archiveRow.archived_by) as { full_name: string; email: string } | undefined;

    res.json({
      archive: {
        ...archiveRow,
        archived_by_name: archivedByUser ? `${archivedByUser.full_name} (${archivedByUser.email})` : archiveRow.archived_by,
        restored_by_name: archiveRow.restored_by
          ? (() => {
              const u = db.prepare('SELECT full_name, email FROM users WHERE id = ?').get(archiveRow.restored_by) as { full_name: string; email: string } | undefined;
              return u ? `${u.full_name} (${u.email})` : archiveRow.restored_by;
            })()
          : null,
      },
      original_data: originalData,
      history: enrichedHistory,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load archived record.' });
  }
});

// POST /api/archive/records/:id/restore — Restore an archived record (Owner + Admin)
app.post('/api/archive/records/:id/restore', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const archiveId = req.params.id;
  const agencyId = req.user!.agency_id;
  const performedBy = req.user!.id;
  const performedByRole = req.user!.role;
  const reason = String(req.body.reason || '').trim();

  db.exec('BEGIN');
  try {
    const archiveRow = db
      .prepare('SELECT * FROM record_archives WHERE id = ? AND agency_id = ? AND restored_at IS NULL')
      .get(archiveId, agencyId) as {
        id: string;
        module: string;
        record_id: string;
        record_name: string;
        archived_by: string;
        archived_by_role: string;
        archived_at: string;
        archive_reason: string;
        previous_status: string;
        created_at: string;
      } | undefined;

    if (!archiveRow) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Archived record not found or already restored.' });
      return;
    }

    // Check for duplicate unique constraints before restoring
    if (archiveRow.module === 'customers') {
      const existing = db
        .prepare('SELECT id FROM customers WHERE mobile = ? AND agency_id = ? AND id != ? AND is_archived = 0')
        .get(
          db.prepare('SELECT mobile FROM customers WHERE id = ?').get(archiveRow.record_id) as { mobile: string },
          agencyId,
          archiveRow.record_id
        );
      if (existing) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: 'Cannot restore: a customer with the same mobile number already exists.' });
        return;
      }
    } else if (archiveRow.module === 'drivers') {
      const existing = db
        .prepare('SELECT id FROM drivers WHERE mobile = ? AND agency_id = ? AND id != ? AND is_archived = 0')
        .get(
          db.prepare('SELECT mobile FROM drivers WHERE id = ?').get(archiveRow.record_id) as { mobile: string },
          agencyId,
          archiveRow.record_id
        );
      if (existing) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: 'Cannot restore: a driver with the same mobile number already exists.' });
        return;
      }
    } else if (archiveRow.module === 'vehicles') {
      const existing = db
        .prepare('SELECT id FROM vehicles WHERE registration_number = ? AND agency_id = ? AND id != ? AND is_archived = 0')
        .get(
          db.prepare('SELECT registration_number FROM vehicles WHERE id = ?').get(archiveRow.record_id) as { registration_number: string },
          agencyId,
          archiveRow.record_id
        );
      if (existing) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: 'Cannot restore: a vehicle with the same registration number already exists.' });
        return;
      }
    }

    // Restore: unarchive the record
    db.prepare(
      `UPDATE ${archiveRow.module} SET is_archived = 0, archived_at = NULL, archived_by = NULL WHERE id = ? AND agency_id = ?`
    ).run(archiveRow.record_id, agencyId);

    // Update archive metadata
    db.prepare(
      `UPDATE record_archives SET restored_at = ?, restored_by = ?, restore_reason = ? WHERE id = ?`
    ).run(nowIso(), performedBy, reason, archiveId);

    // Write archive audit history (append-only)
    writeArchiveAudit(
      agencyId,
      archiveRow.module,
      archiveRow.record_id,
      archiveRow.record_name,
      'RESTORED',
      performedBy,
      performedByRole,
      reason,
      'archived',
      'active',
      `Record restored from archive. Reason: ${reason || 'none provided'}`
    );

    writeAudit(
      agencyId,
      req.user!.email,
      req.user!.role,
      'RECORD_RESTORED',
      archiveRow.module,
      archiveRow.record_id,
      `Restored ${archiveRow.module} record ${archiveRow.record_name} from archive`
    );

    db.exec('COMMIT');
    res.json({ ok: true, message: 'Record successfully restored from archive.', record_id: archiveRow.record_id, module: archiveRow.module });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to restore record.' });
  }
});

// GET /api/archive/audit — Archive/restore audit history (Owner + Admin)
app.get('/api/archive/audit', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  try {
    const agencyId = req.user!.agency_id;
    const moduleFilter = String(req.query.module || '').trim();
    const actionFilter = String(req.query.action || '').trim();
    const userFilter = String(req.query.user || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.page_size) || 50));
    const offset = (page - 1) * pageSize;

    let where = 'WHERE agency_id = ?';
    const params: Array<string | number> = [agencyId];

    if (moduleFilter) {
      where += ' AND module = ?';
      params.push(moduleFilter);
    }
    if (actionFilter) {
      where += ' AND action = ?';
      params.push(actionFilter);
    }
    if (userFilter) {
      where += ' AND performed_by = ?';
      params.push(userFilter);
    }

    const countRow = db
      .prepare(`SELECT COUNT(*) as cnt FROM archive_audit_history ${where}`)
      .get(...params) as { cnt: number };
    const total = countRow.cnt;

    const rows = db
      .prepare(
        `SELECT id, module, record_id, record_name, action, performed_by, performed_by_role, performed_at, reason, previous_status, new_status, details, created_at
         FROM archive_audit_history ${where}
         ORDER BY performed_at DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset) as Array<{
        id: string;
        module: string;
        record_id: string;
        record_name: string;
        action: string;
        performed_by: string;
        performed_by_role: string;
        performed_at: string;
        reason: string;
        previous_status: string;
        new_status: string;
        details: string;
        created_at: string;
      }>;

    const enriched = rows.map((h) => {
      const u = db.prepare('SELECT full_name, email FROM users WHERE id = ?').get(h.performed_by) as { full_name: string; email: string } | undefined;
      return { ...h, performed_by_name: u ? `${u.full_name} (${u.email})` : h.performed_by };
    });

    res.json({
      logs: enriched,
      total,
      page,
      page_size: pageSize,
      total_pages: Math.ceil(total / pageSize),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load archive audit history.' });
  }
});

// ---------------------------------------------------------------------------
// 9. CUSTOMERS CRUD
// ---------------------------------------------------------------------------
app.get('/api/customers', authenticate, requireRoles('owner', 'admin', 'booking_manager', 'accountant'), (req: AuthedRequest, res) => {
  const rows = db.prepare('SELECT * FROM customers WHERE agency_id = ? AND is_archived = 0 ORDER BY created_at DESC').all(req.user!.agency_id);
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
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM customers WHERE agency_id = ? AND is_archived = 0').get(req.user!.agency_id) as { cnt: number }).cnt;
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
  const existing = db.prepare('SELECT * FROM customers WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }
  if (existing.is_archived) {
    res.status(400).json({ error: 'Cannot edit an archived customer. Restore it first from Archive Management.' });
    return;
  }
  const previous = existing;
  db.prepare(
    `UPDATE customers SET full_name = ?, mobile = ?, whatsapp = ?, email = ?, address = ?, gst_number = ?, company_name = ?, category = ?, notes = ?
     WHERE id = ? AND agency_id = ? AND is_archived = 0`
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
  writeFieldAudit(
    req.user!.agency_id,
    req.user!.email,
    req.user!.role,
    'CUSTOMER_UPDATED',
    'customer',
    id,
    previous,
    { ...previous, ...req.body },
    `Customer ${String(previous.full_name || id)} updated`
  );
  const row = db.prepare('SELECT * FROM customers WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id);
  res.json({ customer: row });
});

app.delete('/api/customers/:id/archive', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const agencyId = req.user!.agency_id;
  const performedBy = req.user!.id;
  const performedByRole = req.user!.role;
  const reason = String(req.body.reason || '').trim();

  db.exec('BEGIN');
  try {
    const row = db.prepare('SELECT * FROM customers WHERE id = ? AND agency_id = ? AND is_archived = 0').get(id, agencyId) as {
      id: string;
      full_name: string;
      mobile: string;
      status: string;
    } | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Customer not found or already archived.' });
      return;
    }

    // Dependency check
    const deps = checkArchiveDependencies('customers', id, agencyId);

    db.prepare('UPDATE customers SET is_archived = 1, archived_at = ?, archived_by = ? WHERE id = ? AND agency_id = ?').run(nowIso(), performedBy, id, agencyId);

    // Insert into record_archives
    db.prepare(
      `INSERT INTO record_archives (id, agency_id, module, record_id, record_name, archived_by, archived_by_role, archived_at, archive_reason, previous_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId('arch'),
      agencyId,
      'customers',
      id,
      row.full_name,
      performedBy,
      performedByRole,
      nowIso(),
      reason,
      row.status || '',
      nowIso()
    );

    // Write archive audit history
    writeArchiveAudit(
      agencyId,
      'customers',
      id,
      row.full_name,
      'ARCHIVED',
      performedBy,
      performedByRole,
      reason,
      row.status || '',
      'archived',
      deps.hasDependencies ? `Proceeded despite dependency warning: ${deps.warning}` : 'Archived without active dependencies.'
    );

    writeAudit(agencyId, req.user!.email, req.user!.role, 'CUSTOMER_ARCHIVED', 'customer', id, `${row.full_name} (${row.mobile})`);

    db.exec('COMMIT');
    res.json({
      ok: true,
      message: 'Customer successfully moved to Archive.',
      record_id: id,
      has_dependencies: deps.hasDependencies,
      dependency_warning: deps.warning,
      dependency_details: deps.details,
    });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to archive customer.' });
  }
});

// ---------------------------------------------------------------------------
// 10. VEHICLES & MAINTENANCE CRUD
// ---------------------------------------------------------------------------
app.get('/api/vehicles', authenticate, requireRoles('owner', 'admin', 'booking_manager', 'fleet_manager', 'accountant'), (req: AuthedRequest, res) => {
  const vehicles = db.prepare('SELECT * FROM vehicles WHERE agency_id = ? AND is_archived = 0 ORDER BY created_at DESC').all(req.user!.agency_id);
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
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM vehicles WHERE agency_id = ? AND is_archived = 0').get(req.user!.agency_id) as { cnt: number }).cnt;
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
  const existing = db.prepare('SELECT * FROM vehicles WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  if (existing.is_archived) {
    res.status(400).json({ error: 'Cannot edit an archived vehicle. Restore it first from Archive Management.' });
    return;
  }
  const previous = existing;
  db.prepare(
    `UPDATE vehicles SET
      registration_number = ?, vehicle_name = ?, category = ?, seating_capacity = ?, model_year = ?,
      fuel_type = ?, current_km = ?, default_per_km_rate = ?, insurance_expiry = ?, fitness_expiry = ?,
      permit_expiry = ?, puc_expiry = ?, assigned_driver_id = ?, status = ?, notes = ?
     WHERE id = ? AND agency_id = ? AND is_archived = 0`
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
  writeFieldAudit(
    req.user!.agency_id,
    req.user!.email,
    req.user!.role,
    'VEHICLE_UPDATED',
    'vehicle',
    id,
    previous,
    { ...previous, ...req.body },
    `Vehicle ${String(previous.vehicle_name || id)} updated`
  );
  const row = db.prepare('SELECT * FROM vehicles WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id);
  res.json({ vehicle: row });
});

app.delete('/api/vehicles/:id/archive', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const agencyId = req.user!.agency_id;
  const performedBy = req.user!.id;
  const performedByRole = req.user!.role;
  const reason = String(req.body.reason || '').trim();

  db.exec('BEGIN');
  try {
    const row = db.prepare('SELECT * FROM vehicles WHERE id = ? AND agency_id = ? AND is_archived = 0').get(id, agencyId) as {
      id: string;
      vehicle_name: string;
      registration_number: string;
      status: string;
    } | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Vehicle not found or already archived.' });
      return;
    }

    // Dependency check
    const deps = checkArchiveDependencies('vehicles', id, agencyId);

    db.prepare('UPDATE vehicles SET is_archived = 1, archived_at = ?, archived_by = ? WHERE id = ? AND agency_id = ?').run(nowIso(), performedBy, id, agencyId);

    // Insert into record_archives
    db.prepare(
      `INSERT INTO record_archives (id, agency_id, module, record_id, record_name, archived_by, archived_by_role, archived_at, archive_reason, previous_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId('arch'),
      agencyId,
      'vehicles',
      id,
      row.vehicle_name,
      performedBy,
      performedByRole,
      nowIso(),
      reason,
      row.status || '',
      nowIso()
    );

    // Write archive audit history
    writeArchiveAudit(
      agencyId,
      'vehicles',
      id,
      row.vehicle_name,
      'ARCHIVED',
      performedBy,
      performedByRole,
      reason,
      row.status || '',
      'archived',
      deps.hasDependencies ? `Proceeded despite dependency warning: ${deps.warning}` : 'Archived without active dependencies.'
    );

    writeAudit(agencyId, req.user!.email, req.user!.role, 'VEHICLE_ARCHIVED', 'vehicle', id, `${row.vehicle_name} (${row.registration_number})`);

    db.exec('COMMIT');
    res.json({
      ok: true,
      message: 'Vehicle successfully moved to Archive.',
      record_id: id,
      has_dependencies: deps.hasDependencies,
      dependency_warning: deps.warning,
      dependency_details: deps.details,
    });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to archive vehicle.' });
  }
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
        `INSERT INTO expenses (id, agency_id, expense_number, expense_date, category, scope, amount, payment_method, vehicle_id, description, created_by, paid_to, created_at)
         VALUES (?, ?, ?, ?, 'Vehicle Maintenance', 'business', ?, 'Bank Transfer', ?, ?, ?, ?, ?)`
      ).run(
        newId('exp'),
        req.user!.agency_id,
        `EXP-${new Date().getFullYear()}-${String(expCount + 1).padStart(3, '0')}`,
        serviceDate,
        cost,
        vehicleId,
        `${serviceType}${req.body.vendor ? ` — ${req.body.vendor}` : ''}`,
        req.user!.email,
        String(req.body.vendor || ''),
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
  const rows = db.prepare('SELECT * FROM drivers WHERE agency_id = ? AND is_archived = 0 ORDER BY created_at DESC').all(req.user!.agency_id);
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
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM drivers WHERE agency_id = ? AND is_archived = 0').get(req.user!.agency_id) as { cnt: number }).cnt;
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
  const existing = db.prepare('SELECT * FROM drivers WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Driver not found.' });
    return;
  }
  if (existing.is_archived) {
    res.status(400).json({ error: 'Cannot edit an archived driver. Restore it first from Archive Management.' });
    return;
  }
  const previous = existing;
  db.prepare(
    `UPDATE drivers SET
      full_name = ?, mobile = ?, email = ?, address = ?, licence_number = ?, licence_expiry = ?,
      emergency_contact = ?, salary_type = ?, monthly_salary = ?, per_trip_rate = ?, daily_allowance = ?,
      bank_details = ?, status = ?
     WHERE id = ? AND agency_id = ? AND is_archived = 0`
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
  writeFieldAudit(
    req.user!.agency_id,
    req.user!.email,
    req.user!.role,
    'DRIVER_UPDATED',
    'driver',
    id,
    previous,
    { ...previous, ...req.body },
    `Driver ${String(previous.full_name || id)} updated`
  );
  const row = db.prepare('SELECT * FROM drivers WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id);
  res.json({ driver: row });
});

app.delete('/api/drivers/:id/archive', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const agencyId = req.user!.agency_id;
  const performedBy = req.user!.id;
  const performedByRole = req.user!.role;
  const reason = String(req.body.reason || '').trim();

  db.exec('BEGIN');
  try {
    const row = db.prepare('SELECT * FROM drivers WHERE id = ? AND agency_id = ? AND is_archived = 0').get(id, agencyId) as {
      id: string;
      full_name: string;
      mobile: string;
      status: string;
    } | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Driver not found or already archived.' });
      return;
    }

    // Dependency check
    const deps = checkArchiveDependencies('drivers', id, agencyId);

    db.prepare('UPDATE drivers SET is_archived = 1, archived_at = ?, archived_by = ? WHERE id = ? AND agency_id = ?').run(nowIso(), performedBy, id, agencyId);

    // Insert into record_archives
    db.prepare(
      `INSERT INTO record_archives (id, agency_id, module, record_id, record_name, archived_by, archived_by_role, archived_at, archive_reason, previous_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId('arch'),
      agencyId,
      'drivers',
      id,
      row.full_name,
      performedBy,
      performedByRole,
      nowIso(),
      reason,
      row.status || '',
      nowIso()
    );

    // Write archive audit history
    writeArchiveAudit(
      agencyId,
      'drivers',
      id,
      row.full_name,
      'ARCHIVED',
      performedBy,
      performedByRole,
      reason,
      row.status || '',
      'archived',
      deps.hasDependencies ? `Proceeded despite dependency warning: ${deps.warning}` : 'Archived without active dependencies.'
    );

    writeAudit(agencyId, req.user!.email, req.user!.role, 'DRIVER_ARCHIVED', 'driver', id, `${row.full_name} (${row.mobile})`);

    db.exec('COMMIT');
    res.json({
      ok: true,
      message: 'Driver successfully moved to Archive.',
      record_id: id,
      has_dependencies: deps.hasDependencies,
      dependency_warning: deps.warning,
      dependency_details: deps.details,
    });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to archive driver.' });
  }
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
  const rows = db.prepare('SELECT * FROM bookings WHERE agency_id = ? AND is_archived = 0 ORDER BY created_at DESC').all(req.user!.agency_id) as Array<Record<string, unknown>>;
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
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM bookings WHERE agency_id = ? AND is_archived = 0').get(req.user!.agency_id) as { cnt: number }).cnt;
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
  if (existing.is_archived) {
    res.status(400).json({ error: 'Cannot edit an archived booking. Restore it first from Archive Management.' });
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

  writeFieldAudit(
    req.user!.agency_id,
    req.user!.email,
    req.user!.role,
    'BOOKING_UPDATED',
    'booking',
    id,
    existing,
    { ...existing, ...b },
    `Booking ${String(existing.booking_number || id)} updated · Status -> ${status}`
  );
  const row = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as Record<string, unknown>;
  res.json({ booking: hydrateBooking(row) });
});

app.delete('/api/bookings/:id/archive', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const agencyId = req.user!.agency_id;
  const performedBy = req.user!.id;
  const performedByRole = req.user!.role;
  const reason = String(req.body.reason || '').trim();

  db.exec('BEGIN');
  try {
    const row = db.prepare('SELECT * FROM bookings WHERE id = ? AND agency_id = ? AND is_archived = 0').get(id, agencyId) as {
      id: string;
      booking_number: string;
      customer_name: string;
      status: string;
    } | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Booking not found or already archived.' });
      return;
    }

    // Archive booking without cancelling it - preserve status and all financial data
    db.prepare('UPDATE bookings SET is_archived = 1, archived_at = ?, archived_by = ? WHERE id = ? AND agency_id = ?').run(nowIso(), performedBy, id, agencyId);

    // Insert into record_archives
    db.prepare(
      `INSERT INTO record_archives (id, agency_id, module, record_id, record_name, archived_by, archived_by_role, archived_at, archive_reason, previous_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId('arch'),
      agencyId,
      'bookings',
      id,
      row.booking_number,
      performedBy,
      performedByRole,
      nowIso(),
      reason,
      row.status || '',
      nowIso()
    );

    // Write archive audit history
    writeArchiveAudit(
      agencyId,
      'bookings',
      id,
      row.booking_number,
      'ARCHIVED',
      performedBy,
      performedByRole,
      reason,
      row.status || '',
      'archived',
      'Booking archived. All payment and invoice history preserved.'
    );

    writeAudit(agencyId, req.user!.email, req.user!.role, 'BOOKING_ARCHIVED', 'booking', id, `${row.booking_number} (${row.customer_name})`);

    db.exec('COMMIT');
    res.json({
      ok: true,
      message: 'Booking successfully moved to Archive.',
      record_id: id,
    });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to archive booking.' });
  }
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
  let tripNumber = `TRP-${new Date().getFullYear()}-${501 + count}`;
  let trpTry = 0;
  while (db.prepare('SELECT id FROM trips WHERE trip_number = ?').get(tripNumber)) {
    trpTry += 1;
    tripNumber = `TRP-${new Date().getFullYear()}-${501 + count + trpTry}`;
  }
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
           WHERE t.agency_id = ? AND t.driver_id = ? AND t.is_archived = 0
           ORDER BY t.created_at DESC`
        )
        .all(req.user!.agency_id, req.user!.driver_id || '') as Array<Record<string, unknown>>)
    : (db
        .prepare(
          `SELECT t.*, b.booking_number, b.customer_name, b.mobile as customer_mobile
           FROM trips t JOIN bookings b ON b.id = t.booking_id
           WHERE t.agency_id = ? AND t.is_archived = 0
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

app.put('/api/trips/:id', authenticate, requireRoles('owner', 'admin', 'fleet_manager'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT is_archived FROM trips WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as { is_archived: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Trip not found.' });
    return;
  }
  if (existing.is_archived) {
    res.status(400).json({ error: 'Cannot edit an archived trip. Restore it first from Archive Management.' });
    return;
  }
  const t = req.body;
  const previous = db.prepare('SELECT * FROM trips WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as Record<string, unknown>;

  db.prepare(
    `UPDATE trips SET
      vehicle_id = ?, driver_id = ?, starting_location = ?, destination = ?, stops_json = ?,
      planned_distance_km = ?, estimated_duration_mins = ?, route_coords_json = ?,
      departure_at = ?, arrival_at = ?, starting_odometer = ?, closing_odometer = ?,
      total_km = ?, extra_km = ?, fuel_litres = ?, fuel_cost = ?, toll_cost = ?,
      parking_cost = ?, driver_allowance = ?, other_expenses = ?, status = ?, notes = ?,
      updated_at = ?
     WHERE id = ? AND agency_id = ? AND is_archived = 0`
  ).run(
    t.vehicle_id || null,
    t.driver_id || null,
    String(t.starting_location ?? previous.starting_location),
    String(t.destination ?? previous.destination),
    t.stops ? JSON.stringify(t.stops) : String(previous.stops_json || '[]'),
    Number(t.planned_distance_km ?? previous.planned_distance_km) || 0,
    Number(t.estimated_duration_mins ?? previous.estimated_duration_mins) || 0,
    t.route_coords ? JSON.stringify(t.route_coords) : String(previous.route_coords_json || '[]'),
    t.departure_at !== undefined ? String(t.departure_at) : (previous.departure_at || null),
    t.arrival_at !== undefined ? String(t.arrival_at) : (previous.arrival_at || null),
    Number(t.starting_odometer ?? previous.starting_odometer) || 0,
    Number(t.closing_odometer ?? previous.closing_odometer) || 0,
    Number(t.total_km ?? previous.total_km) || 0,
    Math.max(0, Number(t.extra_km ?? previous.extra_km) || 0),
    Number(t.fuel_litres ?? previous.fuel_litres) || 0,
    Number(t.fuel_cost ?? previous.fuel_cost) || 0,
    Number(t.toll_cost ?? previous.toll_cost) || 0,
    Number(t.parking_cost ?? previous.parking_cost) || 0,
    Number(t.driver_allowance ?? previous.driver_allowance) || 0,
    Number(t.other_expenses ?? previous.other_expenses) || 0,
    String(t.status ?? previous.status),
    String(t.notes ?? previous.notes),
    nowIso(),
    id,
    req.user!.agency_id
  );

  writeFieldAudit(
    req.user!.agency_id,
    req.user!.email,
    req.user!.role,
    'TRIP_UPDATED',
    'trip',
    id,
    previous,
    { ...previous, ...t },
    `Trip ${String(previous.trip_number || id)} updated`
  );
  const row = db
    .prepare(
      `SELECT t.*, b.booking_number, b.customer_name, b.mobile as customer_mobile
       FROM trips t JOIN bookings b ON b.id = t.booking_id WHERE t.id = ?`
    )
    .get(id) as Record<string, unknown>;
  res.json({ trip: hydrateTrip(row) });
});

app.delete('/api/trips/:id/archive', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const agencyId = req.user!.agency_id;
  const performedBy = req.user!.id;
  const performedByRole = req.user!.role;
  const reason = String(req.body.reason || '').trim();

  db.exec('BEGIN');
  try {
    const row = db.prepare('SELECT * FROM trips WHERE id = ? AND agency_id = ? AND is_archived = 0').get(id, agencyId) as {
      id: string;
      trip_number: string;
      status: string;
    } | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Trip not found or already archived.' });
      return;
    }

    db.prepare('UPDATE trips SET is_archived = 1, archived_at = ?, archived_by = ? WHERE id = ? AND agency_id = ?').run(nowIso(), performedBy, id, agencyId);

    db.prepare(
      `INSERT INTO record_archives (id, agency_id, module, record_id, record_name, archived_by, archived_by_role, archived_at, archive_reason, previous_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId('arch'),
      agencyId,
      'trips',
      id,
      row.trip_number,
      performedBy,
      performedByRole,
      nowIso(),
      reason,
      row.status || '',
      nowIso()
    );

    writeArchiveAudit(
      agencyId,
      'trips',
      id,
      row.trip_number,
      'ARCHIVED',
      performedBy,
      performedByRole,
      reason,
      row.status || '',
      'archived',
      'Trip archived. Booking and payment history preserved.'
    );

    writeAudit(agencyId, req.user!.email, req.user!.role, 'TRIP_ARCHIVED', 'trip', id, `${row.trip_number}`);

    db.exec('COMMIT');
    res.json({
      ok: true,
      message: 'Trip successfully moved to Archive.',
      record_id: id,
    });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to archive trip.' });
  }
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
        `INSERT INTO expenses (id, agency_id, expense_number, expense_date, category, scope, amount, payment_method, booking_id, trip_id, vehicle_id, driver_id, description, receipt_name, created_by, idempotency_key, paid_to, created_at)
         VALUES (?, ?, ?, ?, ?, 'trip', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
        '',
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
      .prepare('SELECT * FROM expenses WHERE agency_id = ? AND driver_id = ? AND is_archived = 0 ORDER BY expense_date DESC, created_at DESC')
      .all(req.user!.agency_id, req.user!.driver_id || '');
    res.json({ expenses: rows });
    return;
  }
  const rows = db
    .prepare('SELECT * FROM expenses WHERE agency_id = ? AND is_archived = 0 ORDER BY expense_date DESC, created_at DESC')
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
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM expenses WHERE agency_id = ? AND is_archived = 0').get(req.user!.agency_id) as { cnt: number }).cnt;
  const expNo = `EXP-${new Date().getFullYear()}-${String(count + 1).padStart(3, '0')}`;

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO expenses (
        id, agency_id, expense_number, expense_date, category, scope, amount, payment_method,
        booking_id, trip_id, vehicle_id, driver_id, description, receipt_name, created_by, idempotency_key, paid_to, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
      String(e.paid_to || ''),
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

app.put('/api/expenses/:id', authenticate, requireRoles('owner', 'admin', 'accountant'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT is_archived FROM expenses WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as { is_archived: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Expense not found.' });
    return;
  }
  if (existing.is_archived) {
    res.status(400).json({ error: 'Cannot edit an archived expense. Restore it first from Archive Management.' });
    return;
  }
  const e = req.body;
  const amount = Number(e.amount);
  const category = String(e.category || '').trim();
  if (!category || !(amount > 0)) {
    res.status(400).json({ error: 'Category and a positive expense amount are required.' });
    return;
  }

  const previous = db.prepare('SELECT * FROM expenses WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as Record<string, unknown>;
  const oldTripId = previous.trip_id ? String(previous.trip_id) : null;
  const oldCategory = String(previous.category || '');
  const oldAmount = Number(previous.amount) || 0;

  db.prepare(
    `UPDATE expenses SET
      expense_date = ?, category = ?, scope = ?, amount = ?, payment_method = ?,
      booking_id = ?, trip_id = ?, vehicle_id = ?, driver_id = ?, description = ?, receipt_name = ?
     WHERE id = ? AND agency_id = ? AND is_archived = 0`
  ).run(
    String(e.expense_date || todayIso()),
    category,
    String(e.scope || 'trip'),
    amount,
    String(e.payment_method || 'UPI'),
    e.booking_id || null,
    e.trip_id || null,
    e.vehicle_id || null,
    e.driver_id || null,
    String(e.description || ''),
    String(e.receipt_name || ''),
    id,
    req.user!.agency_id
  );

  // If amount or trip/category changed, reverse old trip aggregates and apply new ones
  if (oldTripId && (oldCategory || oldAmount > 0)) {
    if (oldCategory === 'Fuel') db.prepare('UPDATE trips SET fuel_cost = MAX(0, fuel_cost - ?) WHERE id = ?').run(oldAmount, oldTripId);
    else if (oldCategory === 'Toll') db.prepare('UPDATE trips SET toll_cost = MAX(0, toll_cost - ?) WHERE id = ?').run(oldAmount, oldTripId);
    else if (oldCategory === 'Parking') db.prepare('UPDATE trips SET parking_cost = MAX(0, parking_cost - ?) WHERE id = ?').run(oldAmount, oldTripId);
    else if (oldCategory === 'Driver Allowance') db.prepare('UPDATE trips SET driver_allowance = MAX(0, driver_allowance - ?) WHERE id = ?').run(oldAmount, oldTripId);
    else db.prepare('UPDATE trips SET other_expenses = MAX(0, other_expenses - ?) WHERE id = ?').run(oldAmount, oldTripId);
  }
  const newTripId = e.trip_id ? String(e.trip_id) : null;
  if (newTripId && newTripId !== oldTripId) {
    if (category === 'Fuel') db.prepare('UPDATE trips SET fuel_cost = fuel_cost + ? WHERE id = ?').run(amount, newTripId);
    else if (category === 'Toll') db.prepare('UPDATE trips SET toll_cost = toll_cost + ? WHERE id = ?').run(amount, newTripId);
    else if (category === 'Parking') db.prepare('UPDATE trips SET parking_cost = parking_cost + ? WHERE id = ?').run(amount, newTripId);
    else if (category === 'Driver Allowance') db.prepare('UPDATE trips SET driver_allowance = driver_allowance + ? WHERE id = ?').run(amount, newTripId);
    else db.prepare('UPDATE trips SET other_expenses = other_expenses + ? WHERE id = ?').run(amount, newTripId);
  }

  writeFieldAudit(
    req.user!.agency_id,
    req.user!.email,
    req.user!.role,
    'EXPENSE_UPDATED',
    'expense',
    id,
    previous,
    { ...previous, ...e },
    `Expense ${String(e.expense_number || id)} updated`
  );
  const updated = db.prepare('SELECT * FROM expenses WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id);
  res.json({ expense: updated });
});

app.delete('/api/expenses/:id/archive', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const agencyId = req.user!.agency_id;
  const performedBy = req.user!.id;
  const performedByRole = req.user!.role;
  const reason = String(req.body.reason || '').trim();

  db.exec('BEGIN');
  try {
    const row = db.prepare('SELECT * FROM expenses WHERE id = ? AND agency_id = ? AND is_archived = 0').get(id, agencyId) as {
      id: string;
      expense_number: string;
      description: string;
      amount: number;
    } | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Expense not found or already archived.' });
      return;
    }

    db.prepare('UPDATE expenses SET is_archived = 1, archived_at = ?, archived_by = ? WHERE id = ? AND agency_id = ?').run(nowIso(), performedBy, id, agencyId);

    db.prepare(
      `INSERT INTO record_archives (id, agency_id, module, record_id, record_name, archived_by, archived_by_role, archived_at, archive_reason, previous_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId('arch'),
      agencyId,
      'expenses',
      id,
      row.expense_number,
      performedBy,
      performedByRole,
      nowIso(),
      reason,
      '',
      nowIso()
    );

    writeArchiveAudit(
      agencyId,
      'expenses',
      id,
      row.expense_number,
      'ARCHIVED',
      performedBy,
      performedByRole,
      reason,
      '',
      'archived',
      'Expense archived. Financial history preserved.'
    );

    writeAudit(agencyId, req.user!.email, req.user!.role, 'EXPENSE_ARCHIVED', 'expense', id, `${row.expense_number} — INR ${row.amount}`);

    db.exec('COMMIT');
    res.json({
      ok: true,
      message: 'Expense successfully moved to Archive.',
      record_id: id,
    });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to archive expense.' });
  }
});

// ---------------------------------------------------------------------------
// 15. ACCOUNTS, CUSTOMER PAYMENTS, DRIVER PAYMENTS & DOCUMENTS
// ---------------------------------------------------------------------------
app.get('/api/payments', authenticate, (req: AuthedRequest, res) => {
  if (req.user!.role === 'driver') {
    const driverPayments = db
      .prepare('SELECT * FROM driver_payments WHERE agency_id = ? AND driver_id = ? AND is_archived = 0 ORDER BY payment_date DESC')
      .all(req.user!.agency_id, req.user!.driver_id || '');
    res.json({ customer_payments: [], driver_payments: driverPayments });
    return;
  }
  const customerPayments = db
    .prepare('SELECT * FROM customer_payments WHERE agency_id = ? AND is_archived = 0 ORDER BY payment_date DESC, created_at DESC')
    .all(req.user!.agency_id);
  const driverPayments = db
    .prepare('SELECT * FROM driver_payments WHERE agency_id = ? AND is_archived = 0 ORDER BY payment_date DESC, created_at DESC')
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
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM customer_payments WHERE agency_id = ? AND is_archived = 0').get(req.user!.agency_id) as { cnt: number }).cnt;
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

app.put('/api/payments/customer/:id', authenticate, requireRoles('owner', 'admin', 'accountant', 'booking_manager'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT is_archived FROM customer_payments WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as { is_archived: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Customer payment not found.' });
    return;
  }
  if (existing.is_archived) {
    res.status(400).json({ error: 'Cannot edit an archived customer payment.' });
    return;
  }
  const p = req.body;
  const amount = Number(p.amount);
  if (!(amount > 0)) {
    res.status(400).json({ error: 'A positive payment amount is required.' });
    return;
  }

  const previous = db.prepare('SELECT * FROM customer_payments WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as Record<string, unknown>;
  const bookingId = String(previous.booking_id);

  db.prepare(
    `UPDATE customer_payments SET
      payment_date = ?, payment_type = ?, amount = ?, payment_method = ?, reference_no = ?, notes = ?
     WHERE id = ? AND agency_id = ? AND is_archived = 0`
  ).run(
    String(p.payment_date || todayIso()),
    String(p.payment_type || 'Partial'),
    amount,
    String(p.payment_method || 'UPI'),
    String(p.reference_no || ''),
    String(p.notes || ''),
    id,
    req.user!.agency_id
  );

  // Recompute booking paid_amount / remaining_balance from immutable ledger
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ? AND agency_id = ?').get(bookingId, req.user!.agency_id) as Record<string, unknown> | undefined;
  if (booking) {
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
  }

  writeFieldAudit(
    req.user!.agency_id,
    req.user!.email,
    req.user!.role,
    'CUSTOMER_PAYMENT_UPDATED',
    'customer_payment',
    id,
    previous,
    { ...previous, ...p },
    `Receipt ${String(previous.receipt_number || id)} updated`
  );
  const updated = db.prepare('SELECT * FROM customer_payments WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id);
  res.json({ payment: updated });
});

app.delete('/api/payments/customer/:id/archive', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const agencyId = req.user!.agency_id;
  const performedBy = req.user!.id;
  const performedByRole = req.user!.role;
  const reason = String(req.body.reason || '').trim();

  db.exec('BEGIN');
  try {
    const row = db.prepare('SELECT * FROM customer_payments WHERE id = ? AND agency_id = ? AND is_archived = 0').get(id, agencyId) as {
      id: string;
      receipt_number: string;
      amount: number;
    } | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Customer payment not found or already archived.' });
      return;
    }

    db.prepare('UPDATE customer_payments SET is_archived = 1, archived_at = ?, archived_by = ? WHERE id = ? AND agency_id = ?').run(nowIso(), performedBy, id, agencyId);

    db.prepare(
      `INSERT INTO record_archives (id, agency_id, module, record_id, record_name, archived_by, archived_by_role, archived_at, archive_reason, previous_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId('arch'),
      agencyId,
      'customer_payments',
      id,
      row.receipt_number,
      performedBy,
      performedByRole,
      nowIso(),
      reason,
      '',
      nowIso()
    );

    writeArchiveAudit(
      agencyId,
      'customer_payments',
      id,
      row.receipt_number,
      'ARCHIVED',
      performedBy,
      performedByRole,
      reason,
      '',
      'archived',
      'Customer payment archived.'
    );

    writeAudit(agencyId, req.user!.email, req.user!.role, 'CUSTOMER_PAYMENT_ARCHIVED', 'customer_payment', id, `${row.receipt_number} INR ${row.amount}`);

    db.exec('COMMIT');
    res.json({ ok: true, message: 'Customer payment successfully moved to Archive.', record_id: id });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to archive customer payment.' });
  }
});

app.post('/api/payments/driver', authenticate, requireRoles('owner', 'admin', 'accountant'), (req: AuthedRequest, res) => {
  const driverId = String(req.body.driver_id || '');
  const amount = Number(req.body.amount);
  if (!driverId || !(amount > 0)) {
    res.status(400).json({ error: 'Driver and positive amount are required.' });
    return;
  }
  const id = newId('dpay');
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM driver_payments WHERE agency_id = ? AND is_archived = 0').get(req.user!.agency_id) as { cnt: number }).cnt;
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

app.put('/api/payments/driver/:id', authenticate, requireRoles('owner', 'admin', 'accountant'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT is_archived FROM driver_payments WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as { is_archived: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Driver payment not found.' });
    return;
  }
  if (existing.is_archived) {
    res.status(400).json({ error: 'Cannot edit an archived driver payment.' });
    return;
  }
  const p = req.body;
  const amount = Number(p.amount);
  if (!(amount > 0)) {
    res.status(400).json({ error: 'A positive payment amount is required.' });
    return;
  }

  const previous = db.prepare('SELECT * FROM driver_payments WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as Record<string, unknown>;

  db.prepare(
    `UPDATE driver_payments SET
      driver_id = ?, trip_id = ?, payment_date = ?, payment_type = ?, amount = ?, payment_method = ?, reference_no = ?, notes = ?
     WHERE id = ? AND agency_id = ? AND is_archived = 0`
  ).run(
    String(p.driver_id || previous.driver_id),
    p.trip_id || null,
    String(p.payment_date || todayIso()),
    String(p.payment_type || 'Allowance'),
    amount,
    String(p.payment_method || 'UPI'),
    String(p.reference_no || ''),
    String(p.notes || ''),
    id,
    req.user!.agency_id
  );

  writeFieldAudit(
    req.user!.agency_id,
    req.user!.email,
    req.user!.role,
    'DRIVER_PAYMENT_UPDATED',
    'driver_payment',
    id,
    previous,
    { ...previous, ...p },
    `Voucher ${String(previous.voucher_number || id)} updated`
  );
  const updated = db.prepare('SELECT * FROM driver_payments WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id);
  res.json({ payment: updated });
});

app.delete('/api/payments/driver/:id/archive', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const agencyId = req.user!.agency_id;
  const performedBy = req.user!.id;
  const performedByRole = req.user!.role;
  const reason = String(req.body.reason || '').trim();

  db.exec('BEGIN');
  try {
    const row = db.prepare('SELECT * FROM driver_payments WHERE id = ? AND agency_id = ? AND is_archived = 0').get(id, agencyId) as {
      id: string;
      voucher_number: string;
      amount: number;
    } | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Driver payment not found or already archived.' });
      return;
    }

    db.prepare('UPDATE driver_payments SET is_archived = 1, archived_at = ?, archived_by = ? WHERE id = ? AND agency_id = ?').run(nowIso(), performedBy, id, agencyId);

    db.prepare(
      `INSERT INTO record_archives (id, agency_id, module, record_id, record_name, archived_by, archived_by_role, archived_at, archive_reason, previous_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId('arch'),
      agencyId,
      'driver_payments',
      id,
      row.voucher_number,
      performedBy,
      performedByRole,
      nowIso(),
      reason,
      '',
      nowIso()
    );

    writeArchiveAudit(
      agencyId,
      'driver_payments',
      id,
      row.voucher_number,
      'ARCHIVED',
      performedBy,
      performedByRole,
      reason,
      '',
      'archived',
      'Driver payment archived.'
    );

    writeAudit(agencyId, req.user!.email, req.user!.role, 'DRIVER_PAYMENT_ARCHIVED', 'driver_payment', id, `${row.voucher_number} INR ${row.amount}`);

    db.exec('COMMIT');
    res.json({ ok: true, message: 'Driver payment successfully moved to Archive.', record_id: id });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to archive driver payment.' });
  }
});

app.get('/api/documents', authenticate, requireRoles('owner', 'admin', 'booking_manager', 'accountant'), (req: AuthedRequest, res) => {
  const rows = db.prepare('SELECT * FROM documents WHERE agency_id = ? AND is_archived = 0 ORDER BY created_at DESC').all(req.user!.agency_id);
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

app.put('/api/documents/:id', authenticate, requireRoles('owner', 'admin', 'booking_manager', 'accountant'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT is_archived FROM documents WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as { is_archived: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  if (existing.is_archived) {
    res.status(400).json({ error: 'Cannot edit an archived document.' });
    return;
  }
  const d = req.body;
  const docType = d.doc_type === 'invoice' ? 'invoice' : 'quotation';
  const subtotal = Math.max(0, Number(d.subtotal) || 0);
  const gstRate = Math.max(0, Number(d.gst_rate) || 0);
  const gstAmount = Math.round((subtotal * gstRate) / 100);
  const totalAmount = subtotal + gstAmount;

  const previous = db.prepare('SELECT * FROM documents WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as Record<string, unknown>;

  db.prepare(
    `UPDATE documents SET
      doc_type = ?, issue_date = ?, subtotal = ?, gst_rate = ?, gst_amount = ?, total_amount = ?, status = ?
     WHERE id = ? AND agency_id = ? AND is_archived = 0`
  ).run(
    docType,
    String(d.issue_date || todayIso()),
    subtotal,
    gstRate,
    gstAmount,
    totalAmount,
    String(d.status || 'Sent'),
    id,
    req.user!.agency_id
  );

  writeFieldAudit(
    req.user!.agency_id,
    req.user!.email,
    req.user!.role,
    'DOCUMENT_UPDATED',
    'document',
    id,
    previous,
    { ...previous, ...d },
    `Document ${String(previous.doc_number || id)} updated`
  );
  const updated = db.prepare('SELECT * FROM documents WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id);
  res.json({ document: updated });
});

app.delete('/api/documents/:id/archive', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const agencyId = req.user!.agency_id;
  const performedBy = req.user!.id;
  const performedByRole = req.user!.role;
  const reason = String(req.body.reason || '').trim();

  db.exec('BEGIN');
  try {
    const row = db.prepare('SELECT * FROM documents WHERE id = ? AND agency_id = ? AND is_archived = 0').get(id, agencyId) as {
      id: string;
      doc_number: string;
      doc_type: string;
      status: string;
    } | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Document not found or already archived.' });
      return;
    }

    db.prepare('UPDATE documents SET is_archived = 1, archived_at = ?, archived_by = ? WHERE id = ? AND agency_id = ?').run(nowIso(), performedBy, id, agencyId);

    db.prepare(
      `INSERT INTO record_archives (id, agency_id, module, record_id, record_name, archived_by, archived_by_role, archived_at, archive_reason, previous_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId('arch'),
      agencyId,
      'documents',
      id,
      row.doc_number,
      performedBy,
      performedByRole,
      nowIso(),
      reason,
      row.status || '',
      nowIso()
    );

    writeArchiveAudit(
      agencyId,
      'documents',
      id,
      row.doc_number,
      'ARCHIVED',
      performedBy,
      performedByRole,
      reason,
      row.status || '',
      'archived',
      `${row.doc_type} archived.`
    );

    writeAudit(agencyId, req.user!.email, req.user!.role, 'DOCUMENT_ARCHIVED', 'document', id, `${row.doc_number}`);

    db.exec('COMMIT');
    res.json({ ok: true, message: 'Document successfully moved to Archive.', record_id: id });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to archive document.' });
  }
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
    const driver = db.prepare('SELECT * FROM drivers WHERE id = ? AND agency_id = ? AND is_archived = 0').get(driverId, agencyId);
    const trips = (
      db
        .prepare(
          `SELECT t.*, b.booking_number, b.customer_name, b.mobile as customer_mobile
           FROM trips t JOIN bookings b ON b.id = t.booking_id
           WHERE t.agency_id = ? AND t.driver_id = ? AND t.is_archived = 0
           ORDER BY t.created_at DESC`
        )
        .all(agencyId, driverId) as Array<Record<string, unknown>>
    ).map(hydrateTrip);
    const expenses = db
      .prepare('SELECT * FROM expenses WHERE agency_id = ? AND driver_id = ? AND is_archived = 0 ORDER BY expense_date DESC')
      .all(agencyId, driverId);
    const driverPayments = db
      .prepare('SELECT * FROM driver_payments WHERE agency_id = ? AND driver_id = ? AND is_archived = 0 ORDER BY payment_date DESC')
      .all(agencyId, driverId);

    res.json({
      settings,
      customers: [],
      vehicles: db
        .prepare('SELECT id, vehicle_code, registration_number, vehicle_name, category, current_km, status, photo_url FROM vehicles WHERE agency_id = ? AND is_archived = 0')
        .all(agencyId),
      maintenance: [],
      drivers: driver ? [driver] : [],
      bookings: [],
      trips,
      expenses,
      customer_payments: [],
      driver_payments: driverPayments,
      documents: [],
      balance_sheet_entries: [],
      advance_bookings: [],
      users: [],
      audit_logs: [],
    });
    return;
  }

  const bookings = (
    db.prepare('SELECT * FROM bookings WHERE agency_id = ? AND is_archived = 0 ORDER BY created_at DESC').all(agencyId) as Array<Record<string, unknown>>
  ).map(hydrateBooking);
  const trips = (
    db
      .prepare(
        `SELECT t.*, b.booking_number, b.customer_name, b.mobile as customer_mobile
         FROM trips t JOIN bookings b ON b.id = t.booking_id
         WHERE t.agency_id = ? AND t.is_archived = 0 ORDER BY t.created_at DESC`
      )
      .all(agencyId) as Array<Record<string, unknown>>
  ).map(hydrateTrip);

  const canSeeUsers = role === 'owner' || role === 'admin';
  const users = canSeeUsers
    ? (db
        .prepare('SELECT id, agency_id, full_name, email, role, driver_id, is_active, email_verified, last_login_at, created_at FROM users WHERE agency_id = ? ORDER BY created_at DESC')
        .all(agencyId) as Array<Record<string, unknown>>)
        .map((u) => ({ ...u, is_active: Boolean(u.is_active), email_verified: Boolean(u.email_verified) }))
    : [];
  const auditLogs = canSeeUsers
    ? db.prepare('SELECT * FROM audit_logs WHERE agency_id = ? ORDER BY created_at DESC LIMIT 60').all(agencyId)
    : [];

  res.json({
    settings,
    customers: db.prepare('SELECT * FROM customers WHERE agency_id = ? AND is_archived = 0 ORDER BY created_at DESC').all(agencyId),
    vehicles: db.prepare('SELECT * FROM vehicles WHERE agency_id = ? AND is_archived = 0 ORDER BY created_at DESC').all(agencyId),
    maintenance: db.prepare('SELECT * FROM vehicle_maintenance WHERE agency_id = ? ORDER BY service_date DESC').all(agencyId),
    drivers: db.prepare('SELECT * FROM drivers WHERE agency_id = ? AND is_archived = 0 ORDER BY created_at DESC').all(agencyId),
    bookings,
    trips,
    expenses: db.prepare('SELECT * FROM expenses WHERE agency_id = ? AND is_archived = 0 ORDER BY expense_date DESC, created_at DESC').all(agencyId),
    customer_payments: db.prepare('SELECT * FROM customer_payments WHERE agency_id = ? AND is_archived = 0 ORDER BY payment_date DESC, created_at DESC').all(agencyId),
    driver_payments: db.prepare('SELECT * FROM driver_payments WHERE agency_id = ? AND is_archived = 0 ORDER BY payment_date DESC, created_at DESC').all(agencyId),
    documents: db.prepare('SELECT * FROM documents WHERE agency_id = ? AND is_archived = 0 ORDER BY created_at DESC').all(agencyId),
    balance_sheet_entries: db
      .prepare('SELECT * FROM balance_sheet_entries WHERE agency_id = ? ORDER BY entry_date DESC, created_at DESC')
      .all(agencyId),
    advance_bookings: db
      .prepare('SELECT * FROM advance_bookings WHERE agency_id = ? AND is_archived = 0 ORDER BY CASE status WHEN \'Confirmed\' THEN 0 WHEN \'Converted\' THEN 1 ELSE 2 END, travel_date DESC')
      .all(agencyId),
    users,
    audit_logs: auditLogs,
  });
});

// ---------------------------------------------------------------------------
// 16B. BALANCE SHEET, ADVANCE BOOKINGS & 3-SHEET EXCEL WORKBOOK IMPORT ROUTES
// ---------------------------------------------------------------------------
app.post('/api/balance-sheet', authenticate, requireRoles('owner', 'admin', 'accountant'), (req: AuthedRequest, res) => {
  const b = req.body;
  const accountHead = String(b.account_head || '').trim();
  const description = String(b.description || '').trim();
  const credit = Math.max(0, Number(b.credit_amount) || 0);
  const debit = Math.max(0, Number(b.debit_amount) || 0);
  if (!accountHead || (!description && credit === 0 && debit === 0)) {
    res.status(400).json({ error: 'Account head and amount/description are required.' });
    return;
  }

  const entryDate = String(b.entry_date || new Date().toISOString().slice(0, 10));
  const dt = new Date(`${entryDate}T00:00:00`);
  const monthLabel = Number.isNaN(dt.getTime())
    ? 'General'
    : dt.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

  const lastBal = db
    .prepare('SELECT running_balance FROM balance_sheet_entries WHERE agency_id = ? ORDER BY entry_date DESC, created_at DESC LIMIT 1')
    .get(req.user!.agency_id) as { running_balance: number } | undefined;
  const runningBalance = Math.round(((lastBal?.running_balance || 0) + credit - debit) * 100) / 100;

  const id = newId('bs');
  db.prepare(
    `INSERT INTO balance_sheet_entries (
      id, agency_id, entry_date, month_label, account_head, category, description,
      credit_amount, debit_amount, running_balance, status, source_sheet, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.agency_id,
    entryDate,
    monthLabel,
    accountHead,
    String(b.category || 'Partner Settlement'),
    description,
    credit,
    debit,
    runningBalance,
    b.status === 'Pending' ? 'Pending' : 'Settled',
    String(b.source_sheet || 'Manual'),
    nowIso()
  );

  writeAudit(
    req.user!.agency_id,
    req.user!.email,
    req.user!.role,
    'BALANCE_SHEET_ENTRY_CREATED',
    'balance_sheet',
    id,
    `${accountHead}: +₹${credit} / -₹${debit}`
  );
  const entry = db.prepare('SELECT * FROM balance_sheet_entries WHERE id = ?').get(id);
  res.status(201).json({ entry });
});

app.put('/api/balance-sheet/:id', authenticate, requireRoles('owner', 'admin', 'accountant'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const b = req.body;
  const accountHead = String(b.account_head || '').trim();
  const description = String(b.description || '').trim();
  const credit = Math.max(0, Number(b.credit_amount) || 0);
  const debit = Math.max(0, Number(b.debit_amount) || 0);
  if (!accountHead || (!description && credit === 0 && debit === 0)) {
    res.status(400).json({ error: 'Account head and amount/description are required.' });
    return;
  }

  const previous = db.prepare('SELECT * FROM balance_sheet_entries WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as Record<string, unknown> | undefined;
  if (!previous) {
    res.status(404).json({ error: 'Balance sheet entry not found.' });
    return;
  }

  const entryDate = String(b.entry_date || previous.entry_date);
  const dt = new Date(`${entryDate}T00:00:00`);
  const monthLabel = Number.isNaN(dt.getTime()) ? 'General' : dt.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

  db.prepare(
    `UPDATE balance_sheet_entries SET
      entry_date = ?, month_label = ?, account_head = ?, category = ?, description = ?,
      credit_amount = ?, debit_amount = ?, status = ?, source_sheet = ?
     WHERE id = ? AND agency_id = ?`
  ).run(
    entryDate,
    monthLabel,
    accountHead,
    String(b.category || previous.category),
    description,
    credit,
    debit,
    b.status === 'Pending' ? 'Pending' : 'Settled',
    String(b.source_sheet || previous.source_sheet),
    id,
    req.user!.agency_id
  );

  // Recompute running balances for all entries from this entry forward (same agency, ordered by entry_date/created_at)
  const allEntries = db
    .prepare(
      `SELECT id, entry_date, created_at, credit_amount, debit_amount FROM balance_sheet_entries WHERE agency_id = ? ORDER BY entry_date ASC, created_at ASC`
    )
    .all(req.user!.agency_id) as Array<{ id: string; entry_date: string; created_at: string; credit_amount: number; debit_amount: number }>;
  let running = 0;
  const updateBal = db.prepare('UPDATE balance_sheet_entries SET running_balance = ? WHERE id = ? AND agency_id = ?');
  for (const e of allEntries) {
    running = Math.round((running + Number(e.credit_amount || 0) - Number(e.debit_amount || 0)) * 100) / 100;
    updateBal.run(running, e.id, req.user!.agency_id);
  }

  writeFieldAudit(
    req.user!.agency_id,
    req.user!.email,
    req.user!.role,
    'BALANCE_SHEET_ENTRY_UPDATED',
    'balance_sheet',
    id,
    previous,
    { ...previous, ...b },
    `Ledger entry ${accountHead} updated`
  );
  const updated = db.prepare('SELECT * FROM balance_sheet_entries WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id);
  res.json({ entry: updated });
});

app.delete('/api/balance-sheet/:id', authenticate, requireRoles('owner', 'admin', 'accountant'), (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM balance_sheet_entries WHERE id = ? AND agency_id = ?').run(req.params.id, req.user!.agency_id);
  res.json({ ok: true });
});

app.post('/api/advance-bookings', authenticate, requireRoles('owner', 'admin', 'booking_manager'), (req: AuthedRequest, res) => {
  const b = req.body;
  const customerName = String(b.customer_name || '').trim();
  const sourceLocation = String(b.source_location || 'Gonda').trim();
  const destination = String(b.destination || '').trim();
  const travelDate = String(b.travel_date || '').trim();
  if (!customerName || !destination || !travelDate) {
    res.status(400).json({ error: 'Customer name, destination, and travel date are required.' });
    return;
  }

  const estimatedFare = Math.max(0, Number(b.estimated_fare) || 0);
  const advanceAmount = Math.max(0, Number(b.advance_amount) || 0);
  const balanceAmount = Math.max(0, estimatedFare - advanceAmount);
  const id = newId('adv');
  const countRow = db
    .prepare('SELECT COUNT(*) as cnt FROM advance_bookings WHERE agency_id = ? AND is_archived = 0')
    .get(req.user!.agency_id) as { cnt: number };
  const advanceRef = String(b.advance_ref || `ADV-${String(countRow.cnt + 1).padStart(3, '0')}`);

  db.prepare(
    `INSERT INTO advance_bookings (
      id, agency_id, advance_ref, booking_date, travel_date, return_date, customer_name,
      customer_mobile, booked_by, source_location, destination, vehicle_preference, trip_type,
      estimated_km, estimated_fare, advance_amount, balance_amount, payment_mode, received_by,
      status, notes, converted_booking_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
  ).run(
    id,
    req.user!.agency_id,
    advanceRef,
    String(b.booking_date || new Date().toISOString().slice(0, 10)),
    travelDate,
    String(b.return_date || travelDate),
    customerName,
    String(b.customer_mobile || ''),
    String(b.booked_by || 'Direct / Self'),
    sourceLocation,
    destination,
    String(b.vehicle_preference || 'Ertiga'),
    b.trip_type === 'One Way' ? 'One Way' : 'Round Trip',
    Math.max(0, Number(b.estimated_km) || 150),
    estimatedFare,
    advanceAmount,
    balanceAmount,
    String(b.payment_mode || 'UPI'),
    String(b.received_by || req.user!.full_name),
    'Confirmed',
    String(b.notes || ''),
    nowIso()
  );

  writeAudit(
    req.user!.agency_id,
    req.user!.email,
    req.user!.role,
    'ADVANCE_BOOKING_CREATED',
    'advance_booking',
    id,
    `${advanceRef} · ${customerName} (${sourceLocation} → ${destination})`
  );
  const record = db.prepare('SELECT * FROM advance_bookings WHERE id = ?').get(id);
  res.status(201).json({ advance_booking: record });
});

app.put('/api/advance-bookings/:id', authenticate, requireRoles('owner', 'admin', 'booking_manager'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT * FROM advance_bookings WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Advance booking not found.' });
    return;
  }
  if (existing.is_archived) {
    res.status(400).json({ error: 'Cannot edit an archived advance booking. Restore it first from Archive Management.' });
    return;
  }
  const b = req.body;
  const status = String(b.status || existing.status || 'Confirmed');
  if (!['Confirmed', 'Converted', 'Cancelled'].includes(status)) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  const estimatedFare = Math.max(0, Number(b.estimated_fare !== undefined ? b.estimated_fare : existing.estimated_fare) || 0);
  const advanceAmount = Math.max(0, Number(b.advance_amount !== undefined ? b.advance_amount : existing.advance_amount) || 0);
  const balanceAmount = Math.max(0, estimatedFare - advanceAmount);

  const previous = db.prepare('SELECT * FROM advance_bookings WHERE id = ? AND agency_id = ?').get(id, req.user!.agency_id) as Record<string, unknown>;

  db.prepare(
    `UPDATE advance_bookings SET
      booking_date = ?, travel_date = ?, return_date = ?, customer_name = ?, customer_mobile = ?,
      booked_by = ?, source_location = ?, destination = ?, vehicle_preference = ?, trip_type = ?,
      estimated_km = ?, estimated_fare = ?, advance_amount = ?, balance_amount = ?,
      payment_mode = ?, received_by = ?, status = ?, notes = ?
     WHERE id = ? AND agency_id = ? AND is_archived = 0`
  ).run(
    String(b.booking_date || previous.booking_date),
    String(b.travel_date || previous.travel_date),
    String(b.return_date || previous.return_date),
    String(b.customer_name || previous.customer_name),
    String(b.customer_mobile || previous.customer_mobile),
    String(b.booked_by || previous.booked_by),
    String(b.source_location || previous.source_location),
    String(b.destination || previous.destination),
    String(b.vehicle_preference || previous.vehicle_preference),
    b.trip_type === 'One Way' ? 'One Way' : 'Round Trip',
    Math.max(0, Number(b.estimated_km !== undefined ? b.estimated_km : previous.estimated_km) || 0),
    estimatedFare,
    advanceAmount,
    balanceAmount,
    String(b.payment_mode || previous.payment_mode),
    String(b.received_by || previous.received_by),
    status,
    String(b.notes || previous.notes),
    id,
    req.user!.agency_id
  );

  writeFieldAudit(
    req.user!.agency_id,
    req.user!.email,
    req.user!.role,
    'ADVANCE_BOOKING_UPDATED',
    'advance_booking',
    id,
    previous,
    { ...previous, ...b },
    `Advance ${String(previous.advance_ref || id)} updated`
  );
  const record = db.prepare('SELECT * FROM advance_bookings WHERE id = ?').get(id);
  res.json({ advance_booking: record });
});

app.get('/api/advance-bookings', authenticate, requireRoles('owner', 'admin', 'booking_manager'), (req: AuthedRequest, res) => {
  const rows = db.prepare('SELECT * FROM advance_bookings WHERE agency_id = ? AND is_archived = 0 ORDER BY created_at DESC').all(req.user!.agency_id);
  res.json({ advance_bookings: rows });
});

app.post('/api/advance-bookings/:id/convert', authenticate, requireRoles('owner', 'admin', 'booking_manager'), (req: AuthedRequest, res) => {
  const adv = db
    .prepare('SELECT * FROM advance_bookings WHERE id = ? AND agency_id = ?')
    .get(req.params.id, req.user!.agency_id) as Record<string, unknown> | undefined;
  if (!adv) {
    res.status(404).json({ error: 'Advance booking not found.' });
    return;
  }
  if (adv.status === 'Converted' && adv.converted_booking_id) {
    res.json({ booking_id: adv.converted_booking_id, alreadyConverted: true });
    return;
  }

  const agencyId = req.user!.agency_id;
  const now = nowIso();
  const custName = String(adv.customer_name || 'Guest');
  const custMobile = String(adv.customer_mobile || '');

  db.exec('BEGIN');
  try {
    let customer = db
      .prepare('SELECT id FROM customers WHERE agency_id = ? AND LOWER(full_name) = LOWER(?) LIMIT 1')
      .get(agencyId, custName) as { id: string } | undefined;
    if (!customer) {
      const custId = newId('cust');
      const cCount = (db.prepare('SELECT COUNT(*) as c FROM customers WHERE agency_id = ?').get(agencyId) as { c: number }).c;
      db.prepare(
        `INSERT INTO customers (id, agency_id, customer_code, full_name, mobile, whatsapp, email, address, gst_number, company_name, category, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, '', ?, '', '', 'Individual', ?, ?)`
      ).run(
        custId,
        agencyId,
        `ST-C${String(cCount + 1).padStart(3, '0')}`,
        custName,
        custMobile,
        custMobile,
        `${String(adv.source_location || 'Gonda')}, UP`,
        `Converted from ${String(adv.advance_ref)}`,
        now
      );
      customer = { id: custId };
    }

    const vehPref = String(adv.vehicle_preference || 'Ertiga').toLowerCase();
    const veh = db
      .prepare(
        `SELECT id, category FROM vehicles WHERE agency_id = ? AND LOWER(vehicle_name) LIKE ? LIMIT 1`
      )
      .get(agencyId, vehPref.includes('i20') ? '%i20%' : '%ertiga%') as { id: string; category: string } | undefined;

    const bkCount = (db.prepare('SELECT COUNT(*) as c FROM bookings WHERE agency_id = ?').get(agencyId) as { c: number }).c;
    const bkId = newId('bk');
    let bkNum = `ST-${String(bkCount + 1).padStart(3, '0')}`;
    let bkTry = 0;
    while (db.prepare('SELECT id FROM bookings WHERE booking_number = ?').get(bkNum)) {
      bkTry += 1;
      bkNum = `ST-${String(bkCount + 1 + bkTry).padStart(3, '0')}`;
    }
    const totalAmount = Number(adv.estimated_fare) || 0;
    const advanceAmount = Number(adv.advance_amount) || 0;
    const remainingBalance = Math.max(0, totalAmount - advanceAmount);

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
      ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, '[]', ?, '08:00', ?, '20:00', ?, ?, ?, NULL, 4, ?, ?, ?, 'fixed_package', 13, 250, ?, 0, 0, 0, 0, 0, 0, 0, 0, ?, ?, ?, ?, 'Confirmed', ?, ?, ?)`
    ).run(
      bkId,
      agencyId,
      bkNum,
      customer.id,
      custName,
      custMobile,
      custMobile,
      String(adv.source_location || 'Gonda'),
      String(adv.destination || 'Lucknow'),
      String(adv.travel_date),
      String(adv.return_date || adv.travel_date),
      adv.trip_type === 'Round Trip' ? 1 : 0,
      veh?.category || 'MUV',
      veh?.id || null,
      Number(adv.estimated_km) || 150,
      Math.round(((Number(adv.estimated_km) || 150) / 48) * 60),
      adv.trip_type === 'One Way' ? 'One Way' : 'Round Trip',
      totalAmount,
      totalAmount,
      advanceAmount,
      advanceAmount,
      remainingBalance,
      `Booked By: ${String(adv.booked_by || 'Direct / Self')} · Advance Ref ${String(adv.advance_ref)}${adv.notes ? ` · ${String(adv.notes)}` : ''}`,
      now,
      now
    );

    if (advanceAmount > 0) {
      db.prepare(
        `INSERT INTO customer_payments (id, agency_id, receipt_number, booking_id, customer_id, payment_date, payment_type, amount, payment_method, reference_no, notes, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Advance', ?, ?, ?, ?, ?, ?)`
      ).run(
        newId('cpay'),
        agencyId,
        `RCP-${Date.now().toString().slice(-6)}`,
        bkId,
        customer.id,
        String(adv.booking_date || now.slice(0, 10)),
        advanceAmount,
        String(adv.payment_mode || 'UPI'),
        String(adv.advance_ref),
        `Advance token collected by ${String(adv.received_by || req.user!.full_name)}`,
        req.user!.email,
        now
      );
    }

    const trpId = newId('trp');
    const pickupCoord = resolveLocalHubCoord(String(adv.source_location || 'Gonda'));
    const destCoord = resolveLocalHubCoord(String(adv.destination || 'Lucknow'));
    let tripNumber = `TRP-${String(bkCount + 1).padStart(3, '0')}`;
    let trpTry = 0;
    while (db.prepare('SELECT id FROM trips WHERE trip_number = ?').get(tripNumber)) {
      trpTry += 1;
      tripNumber = `TRP-${String(bkCount + 1 + trpTry).padStart(3, '0')}`;
    }
    db.prepare(
      `INSERT INTO trips (
        id, agency_id, trip_number, booking_id, vehicle_id, driver_id, starting_location, destination,
        stops_json, planned_distance_km, estimated_duration_mins, route_coords_json, departure_at,
        arrival_at, starting_odometer, closing_odometer, total_km, extra_km, fuel_litres, fuel_cost,
        toll_cost, parking_cost, driver_allowance, other_expenses, status, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, '[]', ?, ?, ?, NULL, NULL, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'Scheduled', ?, ?, ?)`
    ).run(
      trpId,
      agencyId,
      tripNumber,
      bkId,
      veh?.id || null,
      String(adv.source_location || 'Gonda'),
      String(adv.destination || 'Lucknow'),
      Number(adv.estimated_km) || 150,
      Math.round(((Number(adv.estimated_km) || 150) / 48) * 60),
      JSON.stringify([pickupCoord, destCoord]),
      `Dispatched from Advance Booking ${String(adv.advance_ref)}`,
      now,
      now
    );

    db.prepare(`UPDATE advance_bookings SET status = 'Converted', converted_booking_id = ? WHERE id = ?`).run(bkId, req.params.id);
    db.exec('COMMIT');

    writeAudit(
      agencyId,
      req.user!.email,
      req.user!.role,
      'ADVANCE_BOOKING_CONVERTED',
      'advance_booking',
      String(req.params.id),
      `Converted ${String(adv.advance_ref)} into Booking ${bkNum}`
    );

    res.json({ ok: true, booking_id: bkId, booking_number: bkNum, trip_id: trpId });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Conversion failed.' });
  }
});

app.delete('/api/advance-bookings/:id/archive', authenticate, requireRoles('owner', 'admin'), (req: AuthedRequest, res) => {
  const id = req.params.id;
  const agencyId = req.user!.agency_id;
  const performedBy = req.user!.id;
  const performedByRole = req.user!.role;
  const reason = String(req.body.reason || '').trim();

  db.exec('BEGIN');
  try {
    const row = db.prepare('SELECT * FROM advance_bookings WHERE id = ? AND agency_id = ? AND is_archived = 0').get(id, agencyId) as {
      id: string;
      advance_ref: string;
      customer_name: string;
      status: string;
    } | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Advance booking not found or already archived.' });
      return;
    }

    db.prepare('UPDATE advance_bookings SET is_archived = 1, archived_at = ?, archived_by = ? WHERE id = ? AND agency_id = ?').run(nowIso(), performedBy, id, agencyId);

    db.prepare(
      `INSERT INTO record_archives (id, agency_id, module, record_id, record_name, archived_by, archived_by_role, archived_at, archive_reason, previous_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId('arch'),
      agencyId,
      'advance_bookings',
      id,
      row.advance_ref,
      performedBy,
      performedByRole,
      nowIso(),
      reason,
      row.status || '',
      nowIso()
    );

    writeArchiveAudit(
      agencyId,
      'advance_bookings',
      id,
      row.advance_ref,
      'ARCHIVED',
      performedBy,
      performedByRole,
      reason,
      row.status || '',
      'archived',
      'Advance booking archived.'
    );

    writeAudit(agencyId, req.user!.email, req.user!.role, 'ADVANCE_BOOKING_ARCHIVED', 'advance_booking', id, `${row.advance_ref} (${row.customer_name})`);

    db.exec('COMMIT');
    res.json({ ok: true, message: 'Advance booking successfully moved to Archive.', record_id: id });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to archive advance booking.' });
  }
});

function normalizeGoogleSheetExportUrl(input: string): string {
  const raw = String(input || '').trim();
  if (!raw) throw new Error('Google Sheet URL is required.');
  const m = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!m) throw new Error('Invalid Google Sheets URL.');
  const id = m[1];
  return `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`;
}

app.post('/api/workbook/fetch-google-sheet', authenticate, requireRoles('owner', 'admin', 'accountant'), async (req: AuthedRequest, res) => {
  try {
    const url = String(req.body.url || '').trim();
    const exportUrl = normalizeGoogleSheetExportUrl(url);
    const response = await fetch(exportUrl, { redirect: 'follow' });
    if (!response.ok) {
      res.status(400).json({ error: `Failed to fetch Google Sheet (${response.status}). Make sure the sheet is shared as "Anyone with the link can view".` });
      return;
    }
    const arrayBuffer = await response.arrayBuffer();
    const parsed = parseExcelWorkbookBuffer(arrayBuffer);
    res.json({ ok: true, source_url: exportUrl, ...parsed });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch Google Sheet.' });
  }
});

app.post('/api/workbook/import', authenticate, requireRoles('owner', 'admin', 'accountant'), (req: AuthedRequest, res) => {
  const agencyId = req.user!.agency_id;
  const mode: 'merge' | 'replace' = req.body.mode === 'replace' ? 'replace' : 'merge';
  const importSource: 'system' | 'excel_import' | 'google_sheet' =
    req.body.source === 'google_sheet' ? 'google_sheet' : (req.body.source === 'system' ? 'system' : 'excel_import');
  const bookingInfoRows: ParsedSamriddhiTrip[] = Array.isArray(req.body.bookingInfoRows) ? req.body.bookingInfoRows : [];
  const balanceSheetRows: ParsedBalanceSheetRow[] = Array.isArray(req.body.balanceSheetRows) ? req.body.balanceSheetRows : [];
  const advanceBookingRows: ParsedAdvanceBookingRow[] = Array.isArray(req.body.advanceBookingRows) ? req.body.advanceBookingRows : [];
  const ignoredSheets: Array<{ name: string; reason: string }> = Array.isArray(req.body.ignoredSheets) ? req.body.ignoredSheets : [];

  if (bookingInfoRows.length === 0 && balanceSheetRows.length === 0 && advanceBookingRows.length === 0) {
    res.status(400).json({ error: 'No rows found in Booking Info, Balance Sheet, or Advance booking sheets.' });
    return;
  }

  const now = nowIso();
  let importedBookings = 0;
  let importedBalance = 0;
  let importedAdvance = 0;

  db.exec('BEGIN');
  try {
    // 1. Balance Sheet rows (Sheet 2)
    if (balanceSheetRows.length > 0) {
      if (mode === 'replace') {
        db.prepare('DELETE FROM balance_sheet_entries WHERE agency_id = ?').run(agencyId);
      }
      const existsBs = db.prepare(
        `SELECT id FROM balance_sheet_entries
         WHERE agency_id = ? AND entry_date = ? AND month_label = ? AND account_head = ? AND category = ?
           AND description = ? AND credit_amount = ? AND debit_amount = ? AND running_balance = ? AND status = ?
         LIMIT 1`
      );
      const insertBs = db.prepare(
        `INSERT INTO balance_sheet_entries (
          id, agency_id, entry_date, month_label, account_head, category, description,
          credit_amount, debit_amount, running_balance, status, source_sheet, data_source, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const row of balanceSheetRows) {
        const entryDate = String(row.entry_date || now.slice(0, 10));
        const monthLabel = String(row.month_label || 'General');
        const accountHead = String(row.account_head || 'Samriddhi General Ledger');
        const category = String(row.category || 'Partner Settlement');
        const description = String(row.description || '');
        const credit = Math.max(0, Number(row.credit_amount) || 0);
        const debit = Math.max(0, Number(row.debit_amount) || 0);
        const running = Number(row.running_balance) || 0;
        const status = row.status === 'Pending' ? 'Pending' : 'Settled';
        const dup = existsBs.get(agencyId, entryDate, monthLabel, accountHead, category, description, credit, debit, running, status);
        if (dup) continue;
        insertBs.run(
          newId('bs'),
          agencyId,
          entryDate,
          monthLabel,
          accountHead,
          category,
          description,
          credit,
          debit,
          running,
          status,
          'Balance Sheet',
          importSource,
          now
        );
        importedBalance++;
      }
    }

    // 2. Advance Booking rows (Sheet 3)
    if (advanceBookingRows.length > 0) {
      if (mode === 'replace') {
        db.prepare('DELETE FROM advance_bookings WHERE agency_id = ?').run(agencyId);
      }
      const existsAdvByRef = db.prepare(
        `SELECT id FROM advance_bookings WHERE agency_id = ? AND advance_ref = ? LIMIT 1`
      );
      const existsAdvFp = db.prepare(
        `SELECT id FROM advance_bookings
         WHERE agency_id = ? AND booking_date = ? AND travel_date = ? AND customer_name = ? AND customer_mobile = ?
           AND source_location = ? AND destination = ? AND advance_amount = ? AND estimated_fare = ?
         LIMIT 1`
      );
      const insertAdv = db.prepare(
        `INSERT INTO advance_bookings (
          id, agency_id, advance_ref, booking_date, travel_date, return_date, customer_name,
          customer_mobile, booked_by, source_location, destination, vehicle_preference, trip_type,
          estimated_km, estimated_fare, advance_amount, balance_amount, payment_mode, received_by,
          status, notes, converted_booking_id, data_source, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
      );
      for (const row of advanceBookingRows) {
        const advanceRef = String(row.advance_ref || '').trim();
        const bookingDate = String(row.booking_date || now.slice(0, 10));
        const travelDate = String(row.travel_date || now.slice(0, 10));
        const returnDate = String(row.return_date || row.travel_date || now.slice(0, 10));
        const customerName = String(row.customer_name || 'Guest');
        const customerMobile = String(row.customer_mobile || '');
        const bookedBy = String(row.booked_by || 'Direct / Self');
        const sourceLocation = String(row.source_location || 'Gonda');
        const destination = String(row.destination || 'Lucknow');
        const vehiclePreference = String(row.vehicle_preference || 'Ertiga');
        const tripType = row.trip_type === 'One Way' ? 'One Way' : 'Round Trip';
        const estimatedKm = Math.max(0, Number(row.estimated_km) || 0);
        const estimatedFare = Math.max(0, Number(row.estimated_fare) || 0);
        const advanceAmount = Math.max(0, Number(row.advance_amount) || 0);
        const balanceAmount = Math.max(0, Number(row.balance_amount) || 0);
        const paymentMode = String(row.payment_mode || 'UPI');
        const receivedBy = String(row.received_by || 'Alok Misra');
        const status = ['Confirmed', 'Converted', 'Cancelled'].includes(row.status) ? row.status : 'Confirmed';
        const notes = String(row.notes || '');
        const dup = (advanceRef ? existsAdvByRef.get(agencyId, advanceRef) : null)
          || existsAdvFp.get(agencyId, bookingDate, travelDate, customerName, customerMobile, sourceLocation, destination, advanceAmount, estimatedFare);
        if (dup) continue;
        insertAdv.run(
          newId('adv'),
          agencyId,
          advanceRef || `ADV-${Date.now().toString().slice(-6)}`,
          bookingDate,
          travelDate,
          returnDate,
          customerName,
          customerMobile,
          bookedBy,
          sourceLocation,
          destination,
          vehiclePreference,
          tripType,
          estimatedKm,
          estimatedFare,
          advanceAmount,
          balanceAmount,
          paymentMode,
          receivedBy,
          status,
          notes,
          importSource,
          now
        );
        importedAdvance++;
      }
    }

    // 3. Booking Info rows (Sheet 1)
    if (bookingInfoRows.length > 0) {
      if (mode === 'replace') {
        db.prepare('DELETE FROM expenses WHERE agency_id = ? AND scope = \'trip\'').run(agencyId);
        db.prepare('DELETE FROM customer_payments WHERE agency_id = ?').run(agencyId);
        db.prepare('DELETE FROM driver_payments WHERE agency_id = ?').run(agencyId);
        db.prepare('DELETE FROM documents WHERE agency_id = ?').run(agencyId);
        db.prepare('DELETE FROM trips WHERE agency_id = ?').run(agencyId);
        db.prepare('DELETE FROM bookings WHERE agency_id = ?').run(agencyId);
      }

      const ertigaVeh = db
        .prepare("SELECT id FROM vehicles WHERE agency_id = ? AND LOWER(vehicle_name) LIKE '%ertiga%' LIMIT 1")
        .get(agencyId) as { id: string } | undefined;
      const i20Veh = db
        .prepare("SELECT id FROM vehicles WHERE agency_id = ? AND LOWER(vehicle_name) LIKE '%i20%' LIMIT 1")
        .get(agencyId) as { id: string } | undefined;

      const existingBkCount = (
        db.prepare('SELECT COUNT(*) as c FROM bookings WHERE agency_id = ?').get(agencyId) as { c: number }
      ).c;

      let seqOffset = mode === 'replace' ? 0 : existingBkCount;
      const existsBkByNumber = db.prepare('SELECT id FROM bookings WHERE agency_id = ? AND booking_number = ? LIMIT 1');
      const existsBkFingerprint = db.prepare(
        `SELECT id FROM bookings
         WHERE agency_id = ? AND journey_start_date = ? AND LOWER(customer_name) = LOWER(?) AND mobile = ?
           AND LOWER(pickup_location) = LOWER(?) AND LOWER(destination) = LOWER(?)
         LIMIT 1`
      );

      for (const t of bookingInfoRows) {
        seqOffset++;
        const sheetBkNum = `ST-${String(t.sno || seqOffset).padStart(3, '0')}`;
        // Dedupe: skip if same booking number already exists, or same trip fingerprint exists
        const bkNum = sheetBkNum;
        const existingByNum = existsBkByNumber.get(agencyId, bkNum) as { id: string } | undefined;
        const existingByFp = !existingByNum
          ? existsBkFingerprint.get(
              agencyId,
              t.startDate || now.slice(0, 10),
              t.customerName || 'Guest',
              t.customerMobile || '',
              t.source || 'Gonda',
              t.destination || 'Lucknow'
            ) as { id: string } | undefined
          : undefined;
        if (existingByNum || existingByFp) {
          continue;
        }
        const existingCheck = db.prepare('SELECT id FROM bookings WHERE booking_number = ?').get(bkNum);
        const finalBkNum = existingCheck ? `${bkNum}-${Date.now().toString().slice(-4)}` : bkNum;

        let cust = db
          .prepare('SELECT id FROM customers WHERE agency_id = ? AND LOWER(full_name) = LOWER(?) LIMIT 1')
          .get(agencyId, t.customerName || 'Guest') as { id: string } | undefined;
        if (!cust) {
          const cid = newId('cust');
          const cCnt = (db.prepare('SELECT COUNT(*) as c FROM customers WHERE agency_id = ?').get(agencyId) as { c: number }).c;
          db.prepare(
            `INSERT INTO customers (id, agency_id, customer_code, full_name, mobile, whatsapp, email, address, gst_number, company_name, category, notes, created_at)
             VALUES (?, ?, ?, ?, ?, ?, '', ?, '', '', 'Individual', ?, ?)`
          ).run(
            cid,
            agencyId,
            `ST-C${String(cCnt + 1).padStart(3, '0')}`,
            t.customerName || 'Guest',
            t.customerMobile || '',
            t.customerMobile || '',
            `${t.source || 'Gonda'}, UP`,
            `Imported from Booking Info (${t.bookedBy || 'Direct / Self'})`,
            now
          );
          cust = { id: cid };
        }

        let drv = db
          .prepare('SELECT id FROM drivers WHERE agency_id = ? AND LOWER(full_name) = LOWER(?) LIMIT 1')
          .get(agencyId, t.driverName || 'Self (Pradeep)') as { id: string } | undefined;
        if (!drv) {
          const did = newId('drv');
          const dCnt = (db.prepare('SELECT COUNT(*) as c FROM drivers WHERE agency_id = ?').get(agencyId) as { c: number }).c;
          db.prepare(
            `INSERT INTO drivers (id, agency_id, driver_code, full_name, mobile, email, address, licence_number, licence_expiry, emergency_contact, joining_date, salary_type, monthly_salary, per_trip_rate, daily_allowance, bank_details, status, created_at)
             VALUES (?, ?, ?, ?, ?, '', 'Gonda, UP', '', '', '', ?, 'Per Trip', 0, 600, 500, '', 'Available', ?)`
          ).run(
            did,
            agencyId,
            `DRV-${String(101 + dCnt)}`,
            t.driverName || 'Self (Pradeep)',
            t.driverMobile || '',
            now.slice(0, 10),
            now
          );
          drv = { id: did };
        }

        const vehId = t.vehicleKey === 'i20' ? i20Veh?.id || ertigaVeh?.id || null : ertigaVeh?.id || null;
        const bkId = newId('bk');
        const trpId = newId('trp');
        const paidAmt = Math.max(0, (Number(t.bookingAmount) || 0) - (Number(t.pendingAmount) || 0));
        const remBal = Math.max(0, Number(t.pendingAmount) || 0);

        db.prepare(
          `INSERT INTO bookings (
            id, agency_id, booking_number, customer_id, customer_name, mobile, whatsapp, email,
            pickup_location, destination, stops_json, journey_start_date, journey_start_time,
            journey_end_date, journey_end_time, is_return_journey, vehicle_category,
            assigned_vehicle_id, assigned_driver_id, passengers, estimated_distance_km,
            estimated_duration_mins, booking_type, pricing_mode, per_km_rate, min_km_per_day,
            fixed_package_amount, driver_allowance, toll_amount, parking_amount, state_tax_amount,
            extra_charges, discount_amount, gst_rate, gst_amount, total_amount, advance_amount,
            paid_amount, remaining_balance, status, special_instructions, data_source, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, '[]', ?, ?, ?, ?, ?, ?, ?, ?, 4, ?, ?, ?, ?, ?, 250, ?, ?, ?, ?, 0, 0, 0, 0, 0, ?, 0, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          bkId,
          agencyId,
          finalBkNum,
          cust.id,
          t.customerName || 'Guest',
          t.customerMobile || '',
          t.customerMobile || '',
          t.source || 'Gonda',
          t.destination || 'Lucknow',
          t.startDate || now.slice(0, 10),
          t.startTime || '08:00',
          t.endDate || t.startDate || now.slice(0, 10),
          t.endTime || '20:00',
          t.tripType === 'Round Trip' ? 1 : 0,
          t.vehicleKey === 'i20' ? 'Hatchback' : 'MUV',
          vehId,
          drv.id,
          Number(t.actualKm || t.estimateKm) || 100,
          Math.round(((Number(t.actualKm || t.estimateKm) || 100) / 48) * 60),
          t.tripType === 'One Way' ? 'One Way' : 'Round Trip',
          t.pricingMode === 'per_km' ? 'per_km' : 'fixed_package',
          Number(t.perKmRate) || 13,
          Number(t.bookingAmount) || 0,
          Number(t.driverCharge) || 0,
          Number(t.tollCost) || 0,
          Number(t.otherCost) || 0,
          Number(t.bookingAmount) || 0,
          paidAmt,
          remBal,
          t.status || 'Completed',
          `Booked By: ${t.bookedBy || 'Direct / Self'} · Fuel: ${t.fuelRaw || 'CNG'}${t.finalStatusNote ? ` · ${t.finalStatusNote}` : ''}`,
          importSource,
          now,
          now
        );

        const sCoord = resolveLocalHubCoord(t.source || 'Gonda');
        const dCoord = resolveLocalHubCoord(t.destination || 'Lucknow');
        db.prepare(
          `INSERT INTO trips (
            id, agency_id, trip_number, booking_id, vehicle_id, driver_id, starting_location, destination,
            stops_json, planned_distance_km, estimated_duration_mins, route_coords_json, departure_at,
            arrival_at, starting_odometer, closing_odometer, total_km, extra_km, fuel_litres, fuel_cost,
            toll_cost, parking_cost, driver_allowance, other_expenses, status, notes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, 0, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          trpId,
          agencyId,
          `TRP-${finalBkNum.replace(/^ST-/, '')}`,
          bkId,
          vehId,
          drv.id,
          t.source || 'Gonda',
          t.destination || 'Lucknow',
          Number(t.estimateKm || t.actualKm) || 100,
          Math.round(((Number(t.actualKm || t.estimateKm) || 100) / 48) * 60),
          JSON.stringify([sCoord, dCoord]),
          `${t.startDate}T${t.startTime || '08:00'}:00`,
          t.status === 'Completed' ? `${t.endDate}T${t.endTime || '20:00'}:00` : null,
          Number(t.actualKm) || 0,
          Number(t.actualKm) || 0,
          Number(t.fuelCost) || 0,
          Number(t.tollCost) || 0,
          Number(t.otherCost) || 0,
          Number(t.driverCharge) || 0,
          Number(t.brokerCharge) || 0,
          t.status === 'Completed' ? 'Completed' : 'Started',
          t.finalStatusNote || '',
          now,
          now
        );

        if (paidAmt > 0) {
          db.prepare(
            `INSERT INTO customer_payments (id, agency_id, receipt_number, booking_id, customer_id, payment_date, payment_type, amount, payment_method, reference_no, notes, created_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'UPI', ?, ?, ?, ?)`
          ).run(
            newId('cpay'),
            agencyId,
            `RCP-${finalBkNum}-${Date.now().toString().slice(-3)}`,
            bkId,
            cust.id,
            t.endDate || t.startDate || now.slice(0, 10),
            remBal > 0 ? 'Partial' : 'Final',
            paidAmt,
            finalBkNum,
            `Imported from Booking Info`,
            req.user!.email,
            now
          );
        }

        const addExp = (cat: string, amt: number, desc: string) => {
          if (!(amt > 0)) return;
          db.prepare(
            `INSERT INTO expenses (id, agency_id, expense_number, expense_date, category, scope, amount, payment_method, booking_id, trip_id, vehicle_id, driver_id, description, receipt_name, created_by, paid_to, created_at)
             VALUES (?, ?, ?, ?, ?, 'trip', ?, 'Cash', ?, ?, ?, ?, ?, '', ?, ?, ?)`
          ).run(
            newId('exp'),
            agencyId,
            `EXP-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 900 + 100)}`,
            t.startDate || now.slice(0, 10),
            cat,
            amt,
            bkId,
            trpId,
            vehId,
            drv.id,
            desc,
            req.user!.email,
            '',
            now
          );
        };
        addExp('Fuel', Number(t.fuelCost) || 0, `Fuel · ${t.source} → ${t.destination}`);
        addExp('Driver Allowance', Number(t.driverCharge) || 0, `Driver charge (${t.driverName}) · ${t.source} → ${t.destination}`);
        addExp('Toll', Number(t.tollCost) || 0, `Toll · ${t.source} → ${t.destination}`);
        addExp('Commission', Number(t.brokerCharge) || 0, `Broker (${t.bookedBy}) · ${finalBkNum}`);
        addExp('Miscellaneous', Number(t.otherCost) || 0, `Other cost · ${t.source} → ${t.destination}`);

        importedBookings++;
      }
    }

    db.exec('COMMIT');

    writeAudit(
      agencyId,
      req.user!.email,
      req.user!.role,
      'THREE_SHEET_WORKBOOK_IMPORTED',
      'workbook',
      agencyId,
      `Mode=${mode} · Booking Info=${importedBookings}, Balance Sheet=${importedBalance}, Advance booking=${importedAdvance}; Ignored=[${ignoredSheets.map((s) => s.name).join(', ')}]`
    );

    res.json({
      ok: true,
      mode,
      imported: {
        booking_info: importedBookings,
        balance_sheet: importedBalance,
        advance_booking: importedAdvance,
      },
      ignored_sheets: ignoredSheets,
    });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Workbook import failed.' });
  }
});

app.patch('/api/users/:id/role', authenticate, requireRoles('owner'), (req: AuthedRequest, res) => {
  const targetId = req.params.id;
  const newRole = String(req.body.role || '').trim();
  const validRoles = ['owner', 'admin', 'booking_manager', 'accountant', 'fleet_manager', 'driver'];
  if (!validRoles.includes(newRole)) {
    res.status(400).json({ error: 'Invalid user role specified.' });
    return;
  }
  if (targetId === req.user!.id && newRole !== 'owner') {
    res.status(400).json({ error: 'You cannot downgrade your own owner role.' });
    return;
  }
  db.prepare('UPDATE users SET role = ? WHERE id = ? AND agency_id = ?').run(newRole, targetId, req.user!.agency_id);
  writeAudit(req.user!.agency_id, req.user!.email, req.user!.role, 'USER_ROLE_UPDATED', 'user', targetId, `Changed role to ${newRole}`);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// 17. VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING ON PORT 3000
// ---------------------------------------------------------------------------
async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { ws: false } : {}),
      },
      appType: 'spa',
    });
    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed) {
            next();
            return;
          }
          const patchedCode = transformed.code
            .replace(/async connect\(handlers\)\s*\{/, 'async connect(handlers) { return;')
            .replace(/send\(data\)\s*\{\s*wsTransport\.send\(data\);\s*\}/, 'send() {}')
            .replace(/async disconnect\(\)\s*\{\s*await wsTransport\.disconnect\(\);\s*\}/, 'async disconnect() {}');
          res
            .status(200)
            .setHeader('Content-Type', 'application/javascript; charset=utf-8')
            .setHeader('Cache-Control', 'no-cache')
            .send(patchedCode);
        } catch (err) {
          next(err);
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Service-Worker-Allowed', '/');
          } else if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`OpenRoute TMS server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start OpenRoute TMS server:', err);
  process.exit(1);
});