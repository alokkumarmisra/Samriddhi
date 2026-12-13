export type UserRole =
  | 'owner'
  | 'admin'
  | 'booking_manager'
  | 'accountant'
  | 'fleet_manager'
  | 'driver';

export type NavSection =
  | 'dashboard'
  | 'bookings'
  | 'advance_bookings'
  | 'balance_sheet'
  | 'customers'
  | 'vehicles'
  | 'drivers'
  | 'trips'
  | 'expenses'
  | 'accounts'
  | 'reports'
  | 'driver_mode'
  | 'website_admin'
  | 'settings'
  | 'archive_management';

export type BookingCategory =
  | 'One Way'
  | 'Round Trip'
  | 'Local Rental'
  | 'Outstation'
  | 'Airport Transfer'
  | 'Railway Station Transfer'
  | 'Corporate Booking'
  | 'Custom Tour Package';

export type BookingStatus =
  | 'Enquiry'
  | 'Quotation Sent'
  | 'Confirmed'
  | 'Vehicle Assigned'
  | 'Driver Assigned'
  | 'Ongoing'
  | 'Completed'
  | 'Cancelled';

export type PricingMode = 'per_km' | 'fixed_package';

export type ExpenseCategory =
  | 'Fuel'
  | 'Toll'
  | 'Parking'
  | 'Driver Allowance'
  | 'Driver Salary'
  | 'Vehicle Maintenance'
  | 'Tyres'
  | 'Repairs'
  | 'Insurance'
  | 'Permit'
  | 'Tax'
  | 'Office Rent'
  | 'Staff Salary'
  | 'Marketing'
  | 'Commission'
  | 'Miscellaneous';

export type PaymentMethod = 'Cash' | 'UPI' | 'Bank Transfer' | 'Card' | 'Other';
export type CustomerPaymentType = 'Advance' | 'Partial' | 'Final' | 'Refund';
export type DriverPaymentType = 'Advance' | 'Allowance' | 'Per Trip' | 'Salary';

export interface AgencySettings {
  id: string;
  agency_name: string;
  logo_url: string;
  business_address: string;
  contact_number: string;
  whatsapp_number: string;
  email_address: string;
  website: string;
  gstin: string;
  pan: string;
  bank_name: string;
  account_holder: string;
  account_number: string;
  ifsc_code: string;
  upi_id: string;
  default_gst_rate: number;
  default_min_km_per_day: number;
  terms_and_conditions: string;
  updated_at: string;
}

export interface AuthUser {
  id: string;
  agency_id: string;
  full_name: string;
  email: string;
  role: UserRole;
  driver_id?: string | null;
  is_active: boolean;
  email_verified: boolean;
  last_login_at?: string | null;
  created_at: string;
}

export interface Customer {
  id: string;
  agency_id: string;
  customer_code: string;
  full_name: string;
  mobile: string;
  whatsapp: string;
  email: string;
  address: string;
  gst_number: string;
  company_name: string;
  category: 'Individual' | 'Corporate' | 'Travel Agent' | 'VIP';
  notes: string;
  created_at: string;
  is_archived?: number;
  archived_at?: string | null;
  archived_by?: string | null;
}

export interface Vehicle {
  id: string;
  agency_id: string;
  vehicle_code: string;
  registration_number: string;
  vehicle_name: string;
  category: string;
  seating_capacity: number;
  model_year: string;
  fuel_type: 'Diesel' | 'Petrol' | 'CNG' | 'Electric' | 'Hybrid';
  current_km: number;
  default_per_km_rate: number;
  insurance_expiry: string;
  fitness_expiry: string;
  permit_expiry: string;
  puc_expiry: string;
  assigned_driver_id: string | null;
  status: 'Available' | 'On Trip' | 'Maintenance' | 'Inactive';
  photo_url: string;
  notes: string;
  created_at: string;
  is_archived?: number;
  archived_at?: string | null;
  archived_by?: string | null;
}

export interface VehicleMaintenance {
  id: string;
  agency_id: string;
  vehicle_id: string;
  service_date: string;
  service_type: string;
  odometer_km: number;
  cost: number;
  next_due_date: string;
  vendor: string;
  notes: string;
  created_at: string;
}

export interface Driver {
  id: string;
  agency_id: string;
  driver_code: string;
  user_id?: string | null;
  full_name: string;
  mobile: string;
  email: string;
  address: string;
  licence_number: string;
  licence_expiry: string;
  emergency_contact: string;
  joining_date: string;
  salary_type: 'Monthly' | 'Per Trip' | 'Hybrid';
  monthly_salary: number;
  per_trip_rate: number;
  daily_allowance: number;
  bank_details: string;
  status: 'Available' | 'On Trip' | 'On Leave' | 'Inactive';
  created_at: string;
  is_archived?: number;
  archived_at?: string | null;
  archived_by?: string | null;
}

export interface BookingStop {
  id?: string;
  sequence: number;
  location: string;
  lat?: number | null;
  lng?: number | null;
}

export interface Booking {
  id: string;
  agency_id: string;
  booking_number: string;
  customer_id: string;
  customer_name: string;
  mobile: string;
  whatsapp: string;
  email: string;
  pickup_location: string;
  destination: string;
  stops: BookingStop[];
  journey_start_date: string;
  journey_start_time: string;
  journey_end_date: string;
  journey_end_time: string;
  is_return_journey: boolean;
  vehicle_category: string;
  assigned_vehicle_id: string | null;
  assigned_driver_id: string | null;
  passengers: number;
  estimated_distance_km: number;
  estimated_duration_mins: number;
  booking_type: BookingCategory;
  pricing_mode: PricingMode;
  per_km_rate: number;
  min_km_per_day: number;
  fixed_package_amount: number;
  driver_allowance: number;
  toll_amount: number;
  parking_amount: number;
  state_tax_amount: number;
  extra_charges: number;
  discount_amount: number;
  gst_rate: number;
  gst_amount: number;
  total_amount: number;
  advance_amount: number;
  paid_amount: number;
  remaining_balance: number;
  status: BookingStatus;
  special_instructions: string;
  created_at: string;
  updated_at: string;
  is_archived?: number;
  archived_at?: string | null;
  archived_by?: string | null;
}

export interface Trip {
  id: string;
  agency_id: string;
  trip_number: string;
  booking_id: string;
  booking_number?: string;
  customer_name?: string;
  customer_mobile?: string;
  vehicle_id: string | null;
  driver_id: string | null;
  starting_location: string;
  destination: string;
  stops: BookingStop[];
  planned_distance_km: number;
  estimated_duration_mins: number;
  route_coordinates: [number, number][];
  departure_at: string | null;
  arrival_at: string | null;
  starting_odometer: number;
  closing_odometer: number;
  total_km: number;
  extra_km: number;
  fuel_litres: number;
  fuel_cost: number;
  toll_cost: number;
  parking_cost: number;
  driver_allowance: number;
  other_expenses: number;
  status: 'Scheduled' | 'Started' | 'In Transit' | 'Completed' | 'Cancelled';
  notes: string;
  created_at: string;
  updated_at: string;
  is_archived?: number;
  archived_at?: string | null;
  archived_by?: string | null;
}

export interface Expense {
  id: string;
  agency_id: string;
  expense_number: string;
  expense_date: string;
  category: ExpenseCategory;
  scope: 'trip' | 'business';
  amount: number;
  payment_method: PaymentMethod;
  booking_id: string | null;
  trip_id: string | null;
  vehicle_id: string | null;
  driver_id: string | null;
  description: string;
  receipt_name: string;
  created_by: string;
  idempotency_key?: string | null;
  created_at: string;
  is_archived?: number;
  archived_at?: string | null;
  archived_by?: string | null;
}

export interface CustomerPayment {
  id: string;
  agency_id: string;
  receipt_number: string;
  booking_id: string;
  customer_id: string;
  payment_date: string;
  payment_type: CustomerPaymentType;
  amount: number;
  payment_method: PaymentMethod;
  reference_no: string;
  notes: string;
  created_by: string;
  created_at: string;
  is_archived?: number;
  archived_at?: string | null;
  archived_by?: string | null;
}

export interface DriverPayment {
  id: string;
  agency_id: string;
  voucher_number: string;
  driver_id: string;
  trip_id: string | null;
  payment_date: string;
  payment_type: DriverPaymentType;
  amount: number;
  payment_method: PaymentMethod;
  reference_no: string;
  notes: string;
  created_by: string;
  created_at: string;
  is_archived?: number;
  archived_at?: string | null;
  archived_by?: string | null;
}

export interface DocumentRecord {
  id: string;
  agency_id: string;
  doc_type: 'quotation' | 'invoice';
  doc_number: string;
  booking_id: string;
  customer_id: string;
  issue_date: string;
  subtotal: number;
  gst_rate: number;
  gst_amount: number;
  total_amount: number;
  status: 'Draft' | 'Sent' | 'Accepted' | 'Paid' | 'Cancelled';
  created_at: string;
}

export type BalanceSheetCategory =
  | 'Asset'
  | 'Liability'
  | 'Partner Settlement'
  | 'Income'
  | 'Expense'
  | 'Capital'
  | 'Maintenance';

export interface BalanceSheetEntry {
  id: string;
  agency_id: string;
  entry_date: string;
  month_label: string;
  account_head: string;
  category: BalanceSheetCategory;
  description: string;
  credit_amount: number;
  debit_amount: number;
  running_balance: number;
  status: 'Settled' | 'Pending';
  source_sheet: string;
  created_at: string;
}

export interface AdvanceBooking {
  id: string;
  agency_id: string;
  advance_ref: string;
  booking_date: string;
  travel_date: string;
  return_date: string;
  customer_name: string;
  customer_mobile: string;
  booked_by: string;
  source_location: string;
  destination: string;
  vehicle_preference: string;
  trip_type: 'One Way' | 'Round Trip';
  estimated_km: number;
  estimated_fare: number;
  advance_amount: number;
  balance_amount: number;
  payment_mode: PaymentMethod;
  received_by: string;
  status: 'Confirmed' | 'Converted' | 'Cancelled';
  notes: string;
  converted_booking_id?: string | null;
  created_at: string;
  is_archived?: number;
  archived_at?: string | null;
  archived_by?: string | null;
}

export interface AuditLog {
  id: string;
  agency_id: string;
  user_email: string;
  user_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  category: 'booking' | 'payment' | 'expiry' | 'maintenance' | 'trip';
  created_at: string;
}

export interface OfflineSyncItem {
  idempotency_key: string;
  action: 'trip_start' | 'trip_odometer' | 'trip_expense' | 'trip_complete';
  trip_id: string;
  payload: Record<string, unknown>;
  created_at: string;
  status: 'PENDING' | 'SYNCED' | 'CONFLICT';
  error?: string;
}

export interface DevEmailMessage {
  id: string;
  to: string;
  subject: string;
  purpose: string;
  code: string;
  body: string;
  created_at: string;
}

export interface ArchiveRecord {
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
  archived_by_name?: string;
  restored_by_name?: string;
}

export interface ArchiveAuditEntry {
  id: string;
  module: string;
  record_id: string;
  record_name: string;
  action: 'ARCHIVED' | 'RESTORED';
  performed_by: string;
  performed_by_role: string;
  performed_at: string;
  reason: string;
  previous_status: string;
  new_status: string;
  details: string;
  created_at: string;
  performed_by_name?: string;
}

export interface ArchiveRecordsResponse {
  records: ArchiveRecord[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ArchiveAuditResponse {
  logs: ArchiveAuditEntry[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Owner / Super Admin',
  admin: 'Administrator',
  booking_manager: 'Booking Manager',
  accountant: 'Accountant',
  fleet_manager: 'Fleet Manager',
  driver: 'Driver',
};

export const ROLE_NAV_ACCESS: Record<UserRole, NavSection[]> = {
  owner: [
    'dashboard',
    'bookings',
    'advance_bookings',
    'balance_sheet',
    'customers',
    'vehicles',
    'drivers',
    'trips',
    'expenses',
    'accounts',
    'reports',
    'driver_mode',
    'website_admin',
    'settings',
    'archive_management',
  ],
  admin: [
    'dashboard',
    'bookings',
    'advance_bookings',
    'balance_sheet',
    'customers',
    'vehicles',
    'drivers',
    'trips',
    'expenses',
    'accounts',
    'reports',
    'website_admin',
    'settings',
    'archive_management',
  ],
  booking_manager: ['dashboard', 'bookings', 'advance_bookings', 'customers', 'trips', 'reports'],
  accountant: ['dashboard', 'balance_sheet', 'expenses', 'accounts', 'reports'],
  fleet_manager: ['dashboard', 'vehicles', 'drivers', 'trips', 'expenses', 'reports'],
  driver: ['driver_mode'],
};
