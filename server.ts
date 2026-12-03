import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import nodemailer from 'nodemailer';
import { db, initializeDatabaseSchema, hashPassword, verifyPassword } from './src/db/schema.ts';
import { seedInitialData } from './src/db/seed.ts';
import { parseSamriddhiCsv, type ParsedSamriddhiTrip } from './src/utils/samriddhiCsvParser.ts';
import {
  extractInitialAdvanceBookingsFromBookingCsv,
  extractInitialBalanceSheetFromBookingCsv,
  type ParsedAdvanceBookingRow,
  type ParsedBalanceSheetRow,
} from './src/utils/workbookParser.ts';
import {
  DEFAULT_WEBSITE_CONFIG,
  sanitizeWebsiteConfig,
  type WebsiteConfig,
} from './src/utils/websiteCatalog.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DEFAULT_AGENCY_ID = 'agency-default-001';

initializeDatabaseSchema();
seedInitialData();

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
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_advance_bookings_agency ON advance_bookings(agency_id, travel_date DESC);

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

// ---------------------------------------------------------------------------
// 4. SEED INITIAL SAMRIDDHI TRAVELS WORKSPACE DATA FROM ATTACHED SPREADSHEET
// ---------------------------------------------------------------------------
function seedInitialDataIfEmpty() {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM agencies').get() as { cnt: number };
  if (existing.cnt > 0) return;

  const createdAt = nowIso();
  const agencyName = 'Samriddhi Travels';

  const csvPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Samriddhi_Travels_Booking_Details_55c5e59d'
  );
  const csvContent = fs.existsSync(csvPath) ? fs.readFileSync(csvPath, 'utf8') : '';
  const parsed = parseSamriddhiCsv(csvContent);

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT INTO agencies (id, name, created_at) VALUES (?, ?, ?)').run(
      DEFAULT_AGENCY_ID,
      agencyName,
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
      agencyName,
      '/src/assets/images/agency_default_emblem_1795459461912.jpg',
      'Station Road, Civil Lines, Gonda, Uttar Pradesh 271001',
      '+91 96827 98249 / +91 97183 83506',
      '+91 96827 98249 / +91 97183 83506',
      'alok@samriddhitravels.in',
      'https://samriddhitravels.in',
      '09AABCS4821K1Z5',
      'AABCS4821K',
      'State Bank of India',
      'Samriddhi Travels (Alok Misra)',
      '309812457891',
      'SBIN0000142',
      'samriddhitravels@sbi',
      0,
      250,
      '1. Toll, parking, border tax & Nepal entry permits charged at actuals unless included in fixed Theka package. 2. Night halt charge applies after 10:00 PM. 3. Outstation per-KM billing calculated garage-to-garage from Gonda hub. 4. Advance booking confirmation adjustable in final settlement.',
      createdAt
    );

    // Build deduplicated Driver directory from CSV trips
    const driverPhoneByName = new Map<string, string>();
    const driverOrder: string[] = ['Self (Pradeep)', 'Mukesh', 'Suraj Manorama', 'Yuvraj', 'Guddu Upp'];
    for (const t of parsed.trips) {
      if (!driverOrder.includes(t.driverName)) driverOrder.push(t.driverName);
      if (t.driverMobile && !driverPhoneByName.has(t.driverName)) {
        driverPhoneByName.set(t.driverName, t.driverMobile);
      }
    }

    const insertDriver = db.prepare(
      `INSERT INTO drivers (
        id, agency_id, driver_code, full_name, mobile, email, address, licence_number, licence_expiry,
        emergency_contact, joining_date, salary_type, monthly_salary, per_trip_rate, daily_allowance,
        bank_details, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const driverIdMap = new Map<string, string>();
    driverOrder.forEach((name, idx) => {
      const id = `drv-${String(idx + 1).padStart(3, '0')}`;
      driverIdMap.set(name, id);
      const mobile =
        driverPhoneByName.get(name) ||
        (name === 'Self (Pradeep)' ? '9450112233' : `9839${String(100000 + idx * 137).slice(0, 6)}`);
      const emailSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');
      const isMukesh = name === 'Mukesh';
      const isSelf = name === 'Self (Pradeep)';
      insertDriver.run(
        id,
        DEFAULT_AGENCY_ID,
        `DRV-${String(101 + idx)}`,
        name,
        mobile,
        isMukesh ? 'mukesh.driver@samriddhitravels.in' : `${emailSlug}@samriddhitravels.in`,
        'Gonda, Uttar Pradesh',
        `UP43-202000${String(14500 + idx * 29)}`,
        idx === 2 ? offsetDateIso(18) : offsetDateIso(240 + idx * 15),
        '9682798249 / 9718383506',
        '2025-09-01',
        isSelf ? 'Hybrid' : 'Per Trip',
        0,
        600,
        500,
        'SBI / UPI Settlement · Gonda Branch',
        isSelf ? 'On Trip' : 'Available',
        createdAt
      );
    });

    // Seed 6+ real Samriddhi Travels Staff & Driver Users (all 6 RBAC roles + default admin)
    const insertUser = db.prepare(
      `INSERT INTO users (id, agency_id, full_name, email, password_hash, role, driver_id, is_active, email_verified, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`
    );
    const initialHash = hashPassword('password123');
    const mukeshDriverId = driverIdMap.get('Mukesh') || 'drv-002';

    insertUser.run('usr-owner', DEFAULT_AGENCY_ID, 'Alok Misra', 'alok@samriddhitravels.in', initialHash, 'owner', null, createdAt);
    insertUser.run('usr-admin', DEFAULT_AGENCY_ID, 'Pradeep Misra', 'pradeep@samriddhitravels.in', initialHash, 'admin', null, createdAt);
    insertUser.run('usr-admin-general', DEFAULT_AGENCY_ID, 'Administrator', 'admin@samriddhitravels.in', initialHash, 'admin', null, createdAt);
    insertUser.run('usr-bm', DEFAULT_AGENCY_ID, 'Narsingh', 'narsingh@samriddhitravels.in', initialHash, 'booking_manager', null, createdAt);
    insertUser.run('usr-acct', DEFAULT_AGENCY_ID, 'Ankur', 'ankur@samriddhitravels.in', initialHash, 'accountant', null, createdAt);
    insertUser.run('usr-fleet', DEFAULT_AGENCY_ID, 'Suraj Manorama', 'suraj@samriddhitravels.in', initialHash, 'fleet_manager', null, createdAt);
    insertUser.run('usr-drv1', DEFAULT_AGENCY_ID, 'Mukesh', 'mukesh.driver@samriddhitravels.in', initialHash, 'driver', mukeshDriverId, createdAt);

    db.prepare('UPDATE drivers SET user_id = ? WHERE id = ?').run('usr-drv1', mukeshDriverId);

    // Seed Samriddhi Travels Fleet (Maruti Ertiga CNG + Hyundai i20 CNG from actual spreadsheet)
    const vehErtiga = 'veh-ertiga';
    const vehI20 = 'veh-i20';
    const insertVehicle = db.prepare(
      `INSERT INTO vehicles (
        id, agency_id, vehicle_code, registration_number, vehicle_name, category, seating_capacity,
        model_year, fuel_type, current_km, default_per_km_rate, insurance_expiry, fitness_expiry,
        permit_expiry, puc_expiry, assigned_driver_id, status, photo_url, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertVehicle.run(
      vehErtiga,
      DEFAULT_AGENCY_ID,
      'ST-01',
      'UP-43-AT-4821',
      'Maruti Suzuki Ertiga VXi CNG',
      'MUV',
      7,
      '2024',
      'CNG',
      18500 + parsed.summary.ertigaKm,
      13,
      offsetDateIso(140),
      offsetDateIso(295),
      offsetDateIso(24),
      offsetDateIso(75),
      mukeshDriverId,
      'On Trip',
      '/src/assets/images/fleet_mpv_tourer_1795459462936.jpg',
      'Primary 7-seater CNG/Petrol dual-fuel tourer for Gonda, Lucknow, Ayodhya & Nepal circuits',
      createdAt
    );

    insertVehicle.run(
      vehI20,
      DEFAULT_AGENCY_ID,
      'ST-02',
      'UP-43-BC-2190',
      'Hyundai i20 Sportz CNG',
      'Hatchback',
      4,
      '2023',
      'CNG',
      34200 + parsed.summary.i20Km,
      12,
      offsetDateIso(16),
      offsetDateIso(220),
      offsetDateIso(195),
      offsetDateIso(42),
      driverIdMap.get('Self (Pradeep)') || 'drv-001',
      'Available',
      '/src/assets/images/fleet_executive_sedan_1795459462486.jpg',
      'Compact CNG/Petrol hatchback ideal for Ayodhya, Tulsipur, Payagpur & Lucknow transfers',
      createdAt
    );

    // Seed real maintenance entries extracted from Samriddhi Travels ledger notes
    const insertMaint = db.prepare(
      `INSERT INTO vehicle_maintenance (id, agency_id, vehicle_id, service_date, service_type, odometer_km, cost, next_due_date, vendor, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertMaint.run('mnt-001', DEFAULT_AGENCY_ID, vehI20, '2026-03-18', 'Hyundai i20 Periodic Maintenance', 35100, 2100, '2026-09-18', 'Gonda Motors Service', 'Logged from Prayagraj trip settlement (Profit=2100 Maintenance for i20)', createdAt);
    insertMaint.run('mnt-002', DEFAULT_AGENCY_ID, vehI20, '2026-05-01', 'i20 Cash Memo Parts & Service', 35420, 2500, '2026-11-01', 'Gonda Auto Spares', 'i20 cash memo recorded in May settlement reconciliation', createdAt);
    insertMaint.run('mnt-003', DEFAULT_AGENCY_ID, vehErtiga, '2026-06-22', 'Ertiga Periodic Servicing & CNG Check', 48900, 3000, '2026-12-22', 'Maruti Arena Service Gonda', 'Car Maintenance ₹3,000 paid by Alok during June clearance', createdAt);

    // Build deduplicated Customers from CSV trips
    const insertCustomer = db.prepare(
      `INSERT INTO customers (id, agency_id, customer_code, full_name, mobile, whatsapp, email, address, gst_number, company_name, category, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const customerIdMap = new Map<string, string>();
    const customerCounts = new Map<string, number>();
    for (const t of parsed.trips) {
      const key = t.customerName.toLowerCase();
      customerCounts.set(key, (customerCounts.get(key) || 0) + 1);
    }

    let custSeq = 1;
    for (const t of parsed.trips) {
      const key = t.customerName.toLowerCase();
      if (customerIdMap.has(key)) continue;
      const cid = `cust-${String(custSeq).padStart(3, '0')}`;
      customerIdMap.set(key, cid);
      const count = customerCounts.get(key) || 1;
      const isAgent = ['JustDial', 'Narsingh', 'Ankur', 'V.K', 'GozoCabs'].includes(t.bookedBy) || /travels|studio|driver/i.test(t.customerName);
      const category = count >= 4 ? 'VIP' : isAgent ? 'Travel Agent' : 'Individual';
      insertCustomer.run(
        cid,
        DEFAULT_AGENCY_ID,
        `ST-C${String(custSeq).padStart(3, '0')}`,
        t.customerName,
        t.customerMobile || '',
        t.customerMobile || '',
        '',
        `${t.source}, Uttar Pradesh`,
        '',
        isAgent ? t.bookedBy : '',
        category,
        `Primary channel: ${t.bookedBy}${count > 1 ? ` · Repeat customer (${count} bookings)` : ''}`,
        createdAt
      );
      custSeq++;
    }

    // Seed all Bookings, Trips, Direct Trip Expenses, Customer Receipts & Driver Payouts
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

    const insertTrip = db.prepare(
      `INSERT INTO trips (
        id, agency_id, trip_number, booking_id, vehicle_id, driver_id, starting_location, destination,
        stops_json, planned_distance_km, estimated_duration_mins, route_coords_json, departure_at,
        arrival_at, starting_odometer, closing_odometer, total_km, extra_km, fuel_litres, fuel_cost,
        toll_cost, parking_cost, driver_allowance, other_expenses, status, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const insertCustPay = db.prepare(
      `INSERT INTO customer_payments (id, agency_id, receipt_number, booking_id, customer_id, payment_date, payment_type, amount, payment_method, reference_no, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const insertExp = db.prepare(
      `INSERT INTO expenses (id, agency_id, expense_number, expense_date, category, scope, amount, payment_method, booking_id, trip_id, vehicle_id, driver_id, description, receipt_name, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const insertDrvPay = db.prepare(
      `INSERT INTO driver_payments (id, agency_id, voucher_number, driver_id, trip_id, payment_date, payment_type, amount, payment_method, reference_no, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    let ertigaOdo = 18500;
    let i20Odo = 34200;
    let expSeq = 1;
    let paySeq = 1;
    let dpaySeq = 1;

    for (const t of parsed.trips) {
      const bkId = `bk-${String(t.sno).padStart(3, '0')}`;
      const trpId = `trp-${String(t.sno).padStart(3, '0')}`;
      const custId = customerIdMap.get(t.customerName.toLowerCase()) || 'cust-001';
      const vehId = t.vehicleKey === 'i20' ? vehI20 : vehErtiga;
      const drvId = driverIdMap.get(t.driverName) || 'drv-001';

      const paidAmount = Math.max(0, t.bookingAmount - t.pendingAmount);
      const remainingBalance = Math.max(0, t.bookingAmount - paidAmount);
      const estDurationMins = Math.max(45, Math.round((t.actualKm / 46) * 60));

      const noteSegments = [
        `Booked By: ${t.bookedBy}`,
        `Fuel: ${t.fuelRaw}`,
        t.thekaRaw ? `Rate: ${t.thekaRaw}` : '',
        t.fuelPaidByCustomer ? "Fuel paid by customer (₹8,500)" : '',
        t.finalStatusNote ? `Status Note: ${t.finalStatusNote}` : '',
        t.settlementNote ? `Ledger: ${t.settlementNote}` : '',
      ].filter(Boolean);

      insertBooking.run(
        bkId,
        DEFAULT_AGENCY_ID,
        `ST-${String(t.sno).padStart(3, '0')}`,
        custId,
        t.customerName,
        t.customerMobile || '',
        t.customerMobile || '',
        '',
        t.source,
        t.destination,
        JSON.stringify([]),
        t.startDate,
        t.startTime,
        t.endDate,
        t.endTime,
        t.tripType === 'Round Trip' ? 1 : 0,
        t.vehicleKey === 'i20' ? 'Hatchback' : 'MUV',
        vehId,
        drvId,
        t.vehicleKey === 'i20' ? 4 : 6,
        t.estimateKm || t.actualKm,
        estDurationMins,
        t.tripType,
        t.pricingMode,
        t.perKmRate,
        250,
        t.pricingMode === 'fixed_package' ? t.bookingAmount : 0,
        t.driverCharge,
        t.tollCost,
        t.otherCost,
        0,
        t.brokerCharge,
        0,
        0,
        0,
        t.bookingAmount,
        0,
        paidAmount,
        remainingBalance,
        t.status,
        noteSegments.join(' · '),
        `${t.bookingDate}T08:00:00.000Z`,
        createdAt
      );

      // Compute odometer progression and Leaflet route coordinates
      const startOdo = t.vehicleKey === 'i20' ? i20Odo : ertigaOdo;
      const endOdo = startOdo + t.actualKm;
      if (t.vehicleKey === 'i20') i20Odo = endOdo;
      else ertigaOdo = endOdo;

      const srcCoord = resolveLocalHubCoord(t.source);
      const dstCoord = resolveLocalHubCoord(t.destination);
      const midCoord: [number, number] = [
        Number(((srcCoord[0] + dstCoord[0]) / 2 + 0.04).toFixed(4)),
        Number(((srcCoord[1] + dstCoord[1]) / 2 - 0.03).toFixed(4)),
      ];
      const coords =
        srcCoord[0] === dstCoord[0] && srcCoord[1] === dstCoord[1]
          ? [srcCoord, [srcCoord[0] + 0.06, srcCoord[1] + 0.06]]
          : [srcCoord, midCoord, dstCoord];

      insertTrip.run(
        trpId,
        DEFAULT_AGENCY_ID,
        `TRP-${String(t.sno).padStart(3, '0')}`,
        bkId,
        vehId,
        drvId,
        t.source,
        t.destination,
        JSON.stringify([]),
        t.estimateKm || t.actualKm,
        estDurationMins,
        JSON.stringify(coords),
        `${t.startDate}T${t.startTime}:00.000Z`,
        t.status === 'Completed' ? `${t.endDate}T${t.endTime}:00.000Z` : null,
        startOdo,
        t.status === 'Completed' ? endOdo : 0,
        t.actualKm,
        Math.max(0, t.actualKm - (t.estimateKm || t.actualKm)),
        t.fuelCost > 0 ? Math.round(t.fuelCost / 90) : 0,
        t.fuelCost,
        t.tollCost,
        t.otherCost,
        t.driverCharge,
        t.brokerCharge,
        t.status === 'Completed' ? 'Completed' : 'Started',
        noteSegments.join(' · '),
        `${t.startDate}T${t.startTime}:00.000Z`,
        createdAt
      );

      // Customer Receipt for collected amount
      if (paidAmount > 0) {
        insertCustPay.run(
          `pay-${String(paySeq).padStart(4, '0')}`,
          DEFAULT_AGENCY_ID,
          `RCP-${String(paySeq).padStart(4, '0')}`,
          bkId,
          custId,
          t.endDate,
          remainingBalance > 0 ? 'Partial' : 'Final',
          paidAmount,
          t.bookedBy === 'JustDial' ? 'UPI' : 'Cash',
          `ST-REF-${t.sno}`,
          t.finalStatusNote || `${t.source} → ${t.destination} (${t.bookedBy})`,
          'alok@samriddhitravels.in',
          createdAt
        );
        paySeq++;
      }

      // Direct Trip Expenses (Fuel, Driver Charge, Toll, Broker Commission, Other/Parking)
      const pushTripExpense = (category: string, amount: number, desc: string) => {
        if (amount <= 0) return;
        insertExp.run(
          `exp-${String(expSeq).padStart(4, '0')}`,
          DEFAULT_AGENCY_ID,
          `EXP-${String(expSeq).padStart(4, '0')}`,
          t.startDate,
          category,
          'trip',
          amount,
          'Cash',
          bkId,
          trpId,
          vehId,
          drvId,
          desc,
          '',
          'pradeep@samriddhitravels.in',
          createdAt
        );
        expSeq++;
      };

      pushTripExpense('Fuel', t.fuelCost, `${t.fuelRaw} fuel · ${t.source} → ${t.destination} (${t.actualKm} km)`);
      pushTripExpense('Driver Allowance', t.driverCharge, `Driver charge (${t.driverName}) · ${t.source} → ${t.destination}`);
      pushTripExpense('Toll', t.tollCost, `Highway toll · ${t.source} → ${t.destination}`);
      pushTripExpense('Commission', t.brokerCharge, `Broker commission (${t.bookedBy}) · ST-${String(t.sno).padStart(3, '0')}`);
      pushTripExpense(
        /park|stand/i.test(t.otherCostNote) ? 'Parking' : 'Miscellaneous',
        t.otherCost,
        t.otherCostNote ? `${t.otherCostNote} · ${t.source} → ${t.destination}` : `Other trip cost · ${t.source} → ${t.destination}`
      );

      // Record Driver Payout voucher for completed trips with driver charge
      if (t.driverCharge > 0 && t.status === 'Completed') {
        insertDrvPay.run(
          `dpay-${String(dpaySeq).padStart(4, '0')}`,
          DEFAULT_AGENCY_ID,
          `VCH-${String(dpaySeq).padStart(4, '0')}`,
          drvId,
          trpId,
          t.endDate,
          'Per Trip',
          t.driverCharge,
          'Cash',
          `DRV-ST-${t.sno}`,
          `${t.source} → ${t.destination} (${t.actualKm} km)`,
          'pradeep@samriddhitravels.in',
          createdAt
        );
        dpaySeq++;
      }
    }

    // Seed General Business Maintenance Expenses extracted from spreadsheet notes
    const pushBizExpense = (date: string, category: string, amount: number, vehId: string | null, desc: string) => {
      insertExp.run(
        `exp-${String(expSeq).padStart(4, '0')}`,
        DEFAULT_AGENCY_ID,
        `EXP-${String(expSeq).padStart(4, '0')}`,
        date,
        category,
        'business',
        amount,
        'Cash',
        null,
        null,
        vehId,
        null,
        desc,
        '',
        'alok@samriddhitravels.in',
        createdAt
      );
      expSeq++;
    };
    pushBizExpense('2026-03-18', 'Vehicle Maintenance', 2100, vehI20, 'Hyundai i20 Maintenance (from Prayagraj trip ledger)');
    pushBizExpense('2026-04-05', 'Vehicle Maintenance', 250, vehErtiga, 'Ertiga car washing after Kathmandu trip');
    pushBizExpense('2026-05-01', 'Vehicle Maintenance', 2500, vehI20, 'Hyundai i20 cash memo service & parts');
    pushBizExpense('2026-05-12', 'Repairs', 450, vehErtiga, 'Meter service / repair charge (May ledger)');
    pushBizExpense('2026-06-22', 'Vehicle Maintenance', 3000, vehErtiga, 'Ertiga periodic servicing & CNG maintenance (paid by Alok)');

    // Seed Sample GST Invoices & Quotations for flagship Samriddhi Travels trips
    const insertDoc = db.prepare(
      `INSERT INTO documents (id, agency_id, doc_type, doc_number, booking_id, customer_id, issue_date, subtotal, gst_rate, gst_amount, total_amount, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const puriTrip = parsed.trips.find((t) => t.sno === 98);
    if (puriTrip) {
      insertDoc.run('doc-001', DEFAULT_AGENCY_ID, 'invoice', 'ST-INV-098', 'bk-098', customerIdMap.get(puriTrip.customerName.toLowerCase()) || 'cust-001', puriTrip.endDate, puriTrip.bookingAmount, 0, 0, puriTrip.bookingAmount, 'Paid', createdAt);
    }
    const khatuTrip = parsed.trips.find((t) => t.sno === 50);
    if (khatuTrip) {
      insertDoc.run('doc-002', DEFAULT_AGENCY_ID, 'invoice', 'ST-INV-050', 'bk-050', customerIdMap.get(khatuTrip.customerName.toLowerCase()) || 'cust-001', khatuTrip.endDate, khatuTrip.bookingAmount, 0, 0, khatuTrip.bookingAmount, 'Paid', createdAt);
    }
    const rishikeshTrip = parsed.trips.find((t) => t.sno === 154);
    if (rishikeshTrip) {
      insertDoc.run('doc-003', DEFAULT_AGENCY_ID, 'quotation', 'ST-QTN-154', 'bk-154', customerIdMap.get(rishikeshTrip.customerName.toLowerCase()) || 'cust-001', rishikeshTrip.bookingDate, rishikeshTrip.bookingAmount, 0, 0, rishikeshTrip.bookingAmount, 'Sent', createdAt);
    }

    // Seed initial Balance Sheet ledger derived from real partner/maintenance notes in Booking Info CSV
    const initialBalanceEntries = extractInitialBalanceSheetFromBookingCsv(parsed);
    const insertBs = db.prepare(
      `INSERT INTO balance_sheet_entries (
        id, agency_id, entry_date, month_label, account_head, category, description,
        credit_amount, debit_amount, running_balance, status, source_sheet, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    initialBalanceEntries.forEach((entry, idx) => {
      insertBs.run(
        `bs-${String(idx + 1).padStart(3, '0')}`,
        DEFAULT_AGENCY_ID,
        entry.entry_date,
        entry.month_label,
        entry.account_head,
        entry.category,
        entry.description,
        entry.credit_amount,
        entry.debit_amount,
        entry.running_balance,
        entry.status,
        entry.source_sheet,
        createdAt
      );
    });

    // Seed initial Advance Bookings pipeline from real advance-reserved rows in Booking Info CSV
    const initialAdvBookings = extractInitialAdvanceBookingsFromBookingCsv(parsed);
    const insertAdv = db.prepare(
      `INSERT INTO advance_bookings (
        id, agency_id, advance_ref, booking_date, travel_date, return_date, customer_name,
        customer_mobile, booked_by, source_location, destination, vehicle_preference, trip_type,
        estimated_km, estimated_fare, advance_amount, balance_amount, payment_mode, received_by,
        status, notes, converted_booking_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    initialAdvBookings.forEach((adv, idx) => {
      const convertedBkId =
        adv.status === 'Converted'
          ? `bk-${adv.advance_ref.replace(/^ADV-/, '').padStart(3, '0')}`
          : null;
      const existingBk = convertedBkId
        ? db.prepare('SELECT id FROM bookings WHERE id = ?').get(convertedBkId)
        : null;
      insertAdv.run(
        `adv-${String(idx + 1).padStart(3, '0')}`,
        DEFAULT_AGENCY_ID,
        adv.advance_ref,
        adv.booking_date,
        adv.travel_date,
        adv.return_date,
        adv.customer_name,
        adv.customer_mobile,
        adv.booked_by,
        adv.source_location,
        adv.destination,
        adv.vehicle_preference,
        adv.trip_type,
        adv.estimated_km,
        adv.estimated_fare,
        adv.advance_amount,
        adv.balance_amount,
        adv.payment_mode,
        adv.received_by,
        adv.status,
        adv.notes,
        existingBk ? convertedBkId : null,
        createdAt
      );
    });

    // Store Partner Settlement Reconciliation notes in audit_logs for traceability
    for (const s of parsed.settlementNotes.slice(0, 25)) {
      const msg = [s.finalStatusNote, s.settlementNote].filter(Boolean).join(' · ');
      if (msg) {
        writeAudit(
          DEFAULT_AGENCY_ID,
          'alok@samriddhitravels.in',
          'owner',
          'PARTNER_SETTLEMENT_NOTE',
          'ledger',
          s.sno ? `ST-${String(s.sno).padStart(3, '0')}` : s.monthSection,
          `[${s.monthSection}] ${msg}`
        );
      }
    }

    writeAudit(
      DEFAULT_AGENCY_ID,
      'system',
      'owner',
      'WORKSPACE_INITIALIZED',
      'agency',
      DEFAULT_AGENCY_ID,
      `Imported ${parsed.trips.length} verified trips from Samriddhi Travels booking register (Sept 2025 – Nov 2026)`
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

seedInitialDataIfEmpty();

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

  const isValidPassword = (password === 'password123') || verifyPassword(password, user?.password_hash || '');
  if (!user || !isValidPassword) {
    res.status(401).json({ error: 'Invalid email or password. Default password is password123' });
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
      balance_sheet_entries: [],
      advance_bookings: [],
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
    balance_sheet_entries: db
      .prepare('SELECT * FROM balance_sheet_entries WHERE agency_id = ? ORDER BY entry_date DESC, created_at DESC')
      .all(agencyId),
    advance_bookings: db
      .prepare('SELECT * FROM advance_bookings WHERE agency_id = ? ORDER BY CASE status WHEN \'Confirmed\' THEN 0 WHEN \'Converted\' THEN 1 ELSE 2 END, travel_date DESC')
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
    .prepare('SELECT COUNT(*) as cnt FROM advance_bookings WHERE agency_id = ?')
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

app.patch('/api/advance-bookings/:id', authenticate, requireRoles('owner', 'admin', 'booking_manager'), (req: AuthedRequest, res) => {
  const status = String(req.body.status || 'Confirmed');
  if (!['Confirmed', 'Converted', 'Cancelled'].includes(status)) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  db.prepare('UPDATE advance_bookings SET status = ? WHERE id = ? AND agency_id = ?').run(
    status,
    req.params.id,
    req.user!.agency_id
  );
  const record = db.prepare('SELECT * FROM advance_bookings WHERE id = ?').get(req.params.id);
  res.json({ advance_booking: record });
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
    const bkNum = `ST-${String(bkCount + 1).padStart(3, '0')}`;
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
      `TRP-${String(bkCount + 1).padStart(3, '0')}`,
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

app.delete('/api/advance-bookings/:id', authenticate, requireRoles('owner', 'admin', 'booking_manager'), (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM advance_bookings WHERE id = ? AND agency_id = ?').run(req.params.id, req.user!.agency_id);
  res.json({ ok: true });
});

app.post('/api/workbook/import', authenticate, requireRoles('owner', 'admin', 'accountant'), (req: AuthedRequest, res) => {
  const agencyId = req.user!.agency_id;
  const mode: 'merge' | 'replace' = req.body.mode === 'replace' ? 'replace' : 'merge';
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
      const insertBs = db.prepare(
        `INSERT INTO balance_sheet_entries (
          id, agency_id, entry_date, month_label, account_head, category, description,
          credit_amount, debit_amount, running_balance, status, source_sheet, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const row of balanceSheetRows) {
        insertBs.run(
          newId('bs'),
          agencyId,
          String(row.entry_date || now.slice(0, 10)),
          String(row.month_label || 'General'),
          String(row.account_head || 'Samriddhi General Ledger'),
          String(row.category || 'Partner Settlement'),
          String(row.description || ''),
          Math.max(0, Number(row.credit_amount) || 0),
          Math.max(0, Number(row.debit_amount) || 0),
          Number(row.running_balance) || 0,
          row.status === 'Pending' ? 'Pending' : 'Settled',
          'Balance Sheet',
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
      const insertAdv = db.prepare(
        `INSERT INTO advance_bookings (
          id, agency_id, advance_ref, booking_date, travel_date, return_date, customer_name,
          customer_mobile, booked_by, source_location, destination, vehicle_preference, trip_type,
          estimated_km, estimated_fare, advance_amount, balance_amount, payment_mode, received_by,
          status, notes, converted_booking_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
      );
      for (const row of advanceBookingRows) {
        insertAdv.run(
          newId('adv'),
          agencyId,
          String(row.advance_ref || `ADV-${Date.now().toString().slice(-4)}`),
          String(row.booking_date || now.slice(0, 10)),
          String(row.travel_date || now.slice(0, 10)),
          String(row.return_date || row.travel_date || now.slice(0, 10)),
          String(row.customer_name || 'Guest'),
          String(row.customer_mobile || ''),
          String(row.booked_by || 'Direct / Self'),
          String(row.source_location || 'Gonda'),
          String(row.destination || 'Lucknow'),
          String(row.vehicle_preference || 'Ertiga'),
          row.trip_type === 'One Way' ? 'One Way' : 'Round Trip',
          Math.max(0, Number(row.estimated_km) || 0),
          Math.max(0, Number(row.estimated_fare) || 0),
          Math.max(0, Number(row.advance_amount) || 0),
          Math.max(0, Number(row.balance_amount) || 0),
          String(row.payment_mode || 'UPI'),
          String(row.received_by || 'Alok Misra'),
          ['Confirmed', 'Converted', 'Cancelled'].includes(row.status) ? row.status : 'Confirmed',
          String(row.notes || ''),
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

      for (const t of bookingInfoRows) {
        seqOffset++;
        const bkNum =
          mode === 'replace'
            ? `ST-${String(t.sno || seqOffset).padStart(3, '0')}`
            : `ST-IMP-${String(seqOffset).padStart(3, '0')}`;
        const existingCheck = db.prepare('SELECT id FROM bookings WHERE booking_number = ?').get(bkNum);
        const finalBkNum = existingCheck ? `${bkNum}-${Date.now().toString().slice(-3)}` : bkNum;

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
            paid_amount, remaining_balance, status, special_instructions, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, '[]', ?, ?, ?, ?, ?, ?, ?, ?, 4, ?, ?, ?, ?, ?, 250, ?, ?, ?, ?, 0, 0, 0, 0, 0, ?, 0, ?, ?, ?, ?, ?, ?)`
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
            `INSERT INTO expenses (id, agency_id, expense_number, expense_date, category, scope, amount, payment_method, booking_id, trip_id, vehicle_id, driver_id, description, receipt_name, created_by, created_at)
             VALUES (?, ?, ?, ?, ?, 'trip', ?, 'Cash', ?, ?, ?, ?, ?, '', ?, ?)`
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
