-- =============================================================================
-- OpenRoute TMS — Production PostgreSQL / Supabase Migration (001_init_tms.sql)
-- 100% Free & Open-Source Compatible (PostgreSQL 15+ / Self-Hosted Supabase)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS agencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agency_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL UNIQUE REFERENCES agencies(id) ON DELETE CASCADE,
  agency_name TEXT NOT NULL,
  logo_url TEXT DEFAULT '',
  business_address TEXT DEFAULT '',
  contact_number TEXT DEFAULT '',
  whatsapp_number TEXT DEFAULT '',
  email_address TEXT DEFAULT '',
  website TEXT DEFAULT '',
  gstin TEXT DEFAULT '',
  pan TEXT DEFAULT '',
  bank_name TEXT DEFAULT '',
  account_holder TEXT DEFAULT '',
  account_number TEXT DEFAULT '',
  ifsc_code TEXT DEFAULT '',
  upi_id TEXT DEFAULT '',
  default_gst_rate NUMERIC(5,2) NOT NULL DEFAULT 5.00,
  default_min_km_per_day INT NOT NULL DEFAULT 250,
  terms_and_conditions TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('owner','admin','booking_manager','accountant','fleet_manager','driver')),
  driver_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  customer_code TEXT NOT NULL,
  full_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  whatsapp TEXT DEFAULT '',
  email TEXT DEFAULT '',
  address TEXT DEFAULT '',
  gst_number TEXT DEFAULT '',
  company_name TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Individual',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS drivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  driver_code TEXT NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT DEFAULT '',
  address TEXT DEFAULT '',
  licence_number TEXT DEFAULT '',
  licence_expiry DATE,
  emergency_contact TEXT DEFAULT '',
  joining_date DATE,
  salary_type TEXT NOT NULL DEFAULT 'Monthly',
  monthly_salary NUMERIC(12,2) NOT NULL DEFAULT 0,
  per_trip_rate NUMERIC(12,2) NOT NULL DEFAULT 0,
  daily_allowance NUMERIC(12,2) NOT NULL DEFAULT 400,
  bank_details TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Available',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  vehicle_code TEXT NOT NULL,
  registration_number TEXT NOT NULL,
  vehicle_name TEXT NOT NULL,
  category TEXT NOT NULL,
  seating_capacity INT NOT NULL DEFAULT 4,
  model_year TEXT DEFAULT '',
  fuel_type TEXT NOT NULL DEFAULT 'Diesel',
  current_km INT NOT NULL DEFAULT 0,
  default_per_km_rate NUMERIC(10,2) NOT NULL DEFAULT 16,
  insurance_expiry DATE,
  fitness_expiry DATE,
  permit_expiry DATE,
  puc_expiry DATE,
  assigned_driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'Available',
  photo_url TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  booking_number TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES customers(id),
  pickup_location TEXT NOT NULL,
  destination TEXT NOT NULL,
  stops_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  journey_start_date DATE NOT NULL,
  journey_start_time TEXT NOT NULL DEFAULT '08:00',
  journey_end_date DATE NOT NULL,
  journey_end_time TEXT NOT NULL DEFAULT '20:00',
  vehicle_category TEXT NOT NULL,
  assigned_vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  assigned_driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
  booking_type TEXT NOT NULL DEFAULT 'Outstation',
  pricing_mode TEXT NOT NULL DEFAULT 'per_km',
  per_km_rate NUMERIC(10,2) NOT NULL DEFAULT 0,
  min_km_per_day INT NOT NULL DEFAULT 250,
  fixed_package_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  driver_allowance NUMERIC(12,2) NOT NULL DEFAULT 0,
  toll_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  parking_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  state_tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  extra_charges NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 5,
  gst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  paid_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  remaining_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Enquiry',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  trip_number TEXT NOT NULL UNIQUE,
  booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
  starting_location TEXT NOT NULL,
  destination TEXT NOT NULL,
  planned_distance_km NUMERIC(10,2) NOT NULL DEFAULT 0,
  route_coords_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  starting_odometer INT NOT NULL DEFAULT 0,
  closing_odometer INT NOT NULL DEFAULT 0,
  total_km INT NOT NULL DEFAULT 0,
  fuel_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  toll_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  parking_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  driver_allowance NUMERIC(12,2) NOT NULL DEFAULT 0,
  other_expenses NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Scheduled',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  expense_number TEXT NOT NULL,
  expense_date DATE NOT NULL,
  category TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('trip','business')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
  description TEXT DEFAULT '',
  receipt_url TEXT DEFAULT '',
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customer_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  receipt_number TEXT NOT NULL UNIQUE,
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id),
  payment_date DATE NOT NULL,
  payment_type TEXT NOT NULL CHECK (payment_type IN ('Advance','Partial','Final','Refund')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL,
  reference_no TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS driver_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  voucher_number TEXT NOT NULL UNIQUE,
  driver_id UUID NOT NULL REFERENCES drivers(id),
  trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
  payment_date DATE NOT NULL,
  payment_type TEXT NOT NULL CHECK (payment_type IN ('Advance','Allowance','Per Trip','Salary')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  user_email TEXT NOT NULL,
  user_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for fast agency-scoped queries
CREATE INDEX IF NOT EXISTS idx_bookings_agency_dates ON bookings(agency_id, journey_start_date, journey_end_date);
CREATE INDEX IF NOT EXISTS idx_trips_agency_driver ON trips(agency_id, driver_id, status);
CREATE INDEX IF NOT EXISTS idx_expenses_agency_date ON expenses(agency_id, expense_date DESC);

-- Row Level Security (Multi-Tenant + Strict Driver Isolation)
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_payments ENABLE ROW LEVEL SECURITY;

-- Example RLS policy for Driver Isolation on trips
CREATE POLICY driver_assigned_trips_only ON trips
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM users u
      WHERE u.id = auth.uid()
        AND u.agency_id = trips.agency_id
        AND (u.role <> 'driver' OR u.driver_id = trips.driver_id)
    )
  );
