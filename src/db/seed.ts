import { db, initializeDatabaseSchema, hashPassword } from './schema';
import fs from 'node:fs';
import path from 'node:path';
import { parseSamriddhiCsv, type ParsedSamriddhiTrip } from '../utils/samriddhiCsvParser';

const DEFAULT_AGENCY_ID = 'agency-default-001';

export function seedInitialData() {
  initializeDatabaseSchema();

  const count = db.prepare('SELECT COUNT(*) as cnt FROM agencies').get() as { cnt: number };
  if (count.cnt > 0) {
    return; // Already seeded
  }

  const createdAt = '2025-09-01T00:00:00.000Z';

  // 1. Seed Agency
  db.prepare('INSERT INTO agencies (id, name, created_at) VALUES (?, ?, ?)').run(
    DEFAULT_AGENCY_ID,
    'Samriddhi Travels',
    createdAt
  );

  // 2. Seed Agency Settings
  db.prepare(`
    INSERT INTO agency_settings (
      id, agency_id, agency_name, business_address, contact_number, whatsapp_number,
      email_address, website, gstin, pan, bank_name, account_holder, account_number,
      ifsc_code, upi_id, default_gst_rate, default_min_km_per_day, terms_and_conditions, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'set-001',
    DEFAULT_AGENCY_ID,
    'Samriddhi Travels',
    'Civil Lines, Near Hanuman Mandir, Gonda, Uttar Pradesh 271001',
    '+91 96827 98249 / +91 97183 83506',
    '+91 96827 98249 / +91 97183 83506',
    'alok@samriddhitravels.in',
    'https://samriddhitravels.in',
    '09AAGCS1234F1Z8',
    'AAGCS1234F',
    'State Bank of India - Gonda Branch',
    'Samriddhi Travels',
    '39120044812',
    'SBIN0000123',
    'samriddhi.travels@sbi',
    5,
    250,
    '1. Toll tax, parking, state permit, and interstate taxes are extra as actual.\n2. Driver night allowance applicable if duty extends beyond 10:00 PM.\n3. 50% advance required for booking confirmation.',
    createdAt
  );

  // 3. Seed Users (Owner / Super Admin + Staff & Drivers)
  const defaultHash = hashPassword('password123');
  const insertUser = db.prepare(`
    INSERT INTO users (id, agency_id, full_name, email, password_hash, role, driver_id, is_active, email_verified, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?)
  `);

  insertUser.run('usr-owner', DEFAULT_AGENCY_ID, 'Alok Misra', 'alok@samriddhitravels.in', defaultHash, 'owner', null, createdAt);
  insertUser.run('usr-admin', DEFAULT_AGENCY_ID, 'Pradeep Misra', 'pradeep@samriddhitravels.in', defaultHash, 'admin', null, createdAt);
  insertUser.run('usr-bm', DEFAULT_AGENCY_ID, 'Narsingh', 'narsingh@samriddhitravels.in', defaultHash, 'booking_manager', null, createdAt);
  insertUser.run('usr-acct', DEFAULT_AGENCY_ID, 'Ankur', 'ankur@samriddhitravels.in', defaultHash, 'accountant', null, createdAt);
  insertUser.run('usr-fleet', DEFAULT_AGENCY_ID, 'Suraj Manorama', 'suraj@samriddhitravels.in', defaultHash, 'fleet_manager', null, createdAt);
  insertUser.run('usr-drv1', DEFAULT_AGENCY_ID, 'Mukesh', 'mukesh.driver@samriddhitravels.in', defaultHash, 'driver', 'drv-002', createdAt);

  // 4. Seed Drivers & Vehicles from attached Samriddhi CSV
  const csvPath = path.resolve(process.cwd(), 'public/assets/aistudio/Samriddhi_Travels_Booking_Details_55c5e59d');
  let csvText = '';
  try {
    if (fs.existsSync(csvPath)) {
      csvText = fs.readFileSync(csvPath, 'utf8');
    }
  } catch {
    // ignore
  }

  const parsed = parseSamriddhiCsv(csvText);

  // Build unique driver list from parsed trips
  const driverNamesSet = new Set<string>();
  driverNamesSet.add('Self (Pradeep)');
  driverNamesSet.add('Mukesh');
  driverNamesSet.add('Suraj Manorama');
  driverNamesSet.add('Yuvraj');
  driverNamesSet.add('Guddu Upp');
  parsed.trips.forEach((t: ParsedSamriddhiTrip) => {
    if (t.driverName) driverNamesSet.add(t.driverName);
  });
  const driverList = Array.from(driverNamesSet);

  // Seed drivers
  const driverIdMap = new Map<string, string>();
  driverList.forEach((dName: string, idx: number) => {
    const drvId = `drv-${String(idx + 1).padStart(3, '0')}`;
    driverIdMap.set(dName, drvId);
    const isMukesh = dName.toLowerCase().includes('mukesh');
    db.prepare(`
      INSERT INTO drivers (
        id, agency_id, driver_code, full_name, mobile, licence_number, licence_expiry,
        emergency_contact, joining_date, salary_type, monthly_salary, daily_allowance,
        per_trip_rate, bank_details, status, user_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      drvId,
      DEFAULT_AGENCY_ID,
      `DRV-${String(idx + 1).padStart(2, '0')}`,
      dName,
      isMukesh ? '9718383506' : '94150' + String(10000 + idx * 37).slice(-5),
      `UP${43 + idx}2021${String(100000 + idx)}`,
      '2028-12-31',
      '48129034' + String(1000 + idx),
      '2024-01-15',
      idx === 0 ? 'Monthly' : 'Per Trip',
      idx === 0 ? 15000 : 0,
      300,
      500,
      'SBI / UPI Settlement',
      'Available',
      isMukesh ? 'usr-drv1' : null,
      createdAt
    );
  });

  // Seed vehicles
  const vehErtiga = 'veh-ertiga';
  const vehI20 = 'veh-i20';
  const insertVehicle = db.prepare(`
    INSERT INTO vehicles (
      id, agency_id, vehicle_code, registration_number, vehicle_name, category, seating_capacity,
      model_year, fuel_type, current_km, default_per_km_rate, insurance_expiry, fitness_expiry,
      permit_expiry, puc_expiry, assigned_driver_id, status, photo_url, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertVehicle.run(
    vehErtiga,
    DEFAULT_AGENCY_ID,
    'ST-01',
    'UP-43-AT-4821',
    'Maruti Suzuki Ertiga VXi CNG',
    'SUV',
    7,
    '2023',
    'CNG',
    48500,
    14,
    '2027-06-15',
    '2027-06-15',
    '2027-06-15',
    '2026-06-15',
    driverIdMap.get('Mukesh') || 'drv-002',
    'Available',
    '',
    'Primary agency fleet vehicle - Ertiga CNG',
    createdAt
  );

  insertVehicle.run(
    vehI20,
    DEFAULT_AGENCY_ID,
    'ST-02',
    'UP-43-BC-2190',
    'Hyundai i20 Asta CNG',
    'Sedan',
    5,
    '2022',
    'CNG',
    35200,
    11,
    '2026-11-20',
    '2026-11-20',
    '2026-11-20',
    '2026-05-20',
    null,
    'Available',
    '',
    'Secondary agency fleet vehicle - i20 CNG',
    createdAt
  );

  // Seed customers and bookings
  const custMap = new Map<string, string>();
  const insertCustomer = db.prepare(`
    INSERT INTO customers (id, agency_id, customer_code, full_name, mobile, whatsapp, email, address, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertBooking = db.prepare(`
    INSERT INTO bookings (
      id, agency_id, booking_number, customer_id, customer_name, mobile,
      pickup_location, destination, journey_start_date, journey_end_date,
      vehicle_category, assigned_vehicle_id, assigned_driver_id,
      pricing_mode, per_km_rate, min_km_per_day, fixed_package_amount,
      driver_allowance, toll_amount, parking_amount, state_tax_amount,
      gst_rate, gst_amount, total_amount, advance_amount, paid_amount, remaining_balance,
      status, special_instructions, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let custSeq = 1;
  parsed.trips.forEach((trip: ParsedSamriddhiTrip, idx: number) => {
    const custKey = `${trip.bookedBy}_${trip.customerMobile}`.trim();
    let cId = custMap.get(custKey);
    if (!cId) {
      cId = `cust-${String(custSeq++).padStart(3, '0')}`;
      custMap.set(custKey, cId);
      insertCustomer.run(
        cId,
        DEFAULT_AGENCY_ID,
        `CUST-${String(custSeq - 1).padStart(3, '0')}`,
        trip.bookedBy || trip.customerName || 'Walk-in Client',
        trip.customerMobile || '9682798249',
        trip.customerMobile || '',
        '',
        trip.destination ? `Gonda / ${trip.destination}` : 'Gonda, UP',
        'Imported from Samriddhi Travels Booking Register',
        createdAt
      );
    }

    const bId = `bk-${String(idx + 1).padStart(4, '0')}`;
    const vehicleChoice = idx % 2 === 0 ? vehErtiga : vehI20;
    const driverChoice = driverIdMap.get(trip.driverName) || 'drv-001';

    insertBooking.run(
      bId,
      DEFAULT_AGENCY_ID,
      `ST-${2025}-${String(idx + 1).padStart(3, '0')}`,
      cId,
      trip.bookedBy || trip.customerName || 'Client',
      trip.customerMobile || '9682798249',
      trip.source || 'Gonda',
      trip.destination || 'Lucknow',
      trip.startDate || '2025-09-01',
      trip.endDate || '2025-09-02',
      'SUV',
      vehicleChoice,
      driverChoice,
      trip.pricingMode === 'fixed_package' ? 'fixed' : 'per_km',
      trip.perKmRate || 14,
      250,
      trip.bookingAmount || 4500,
      trip.driverCharge || 300,
      trip.tollCost || 200,
      100,
      0,
      5,
      Math.round((trip.bookingAmount || 4500) * 0.05),
      (trip.bookingAmount || 4500) + Math.round((trip.bookingAmount || 4500) * 0.05),
      0,
      0,
      (trip.bookingAmount || 4500) + Math.round((trip.bookingAmount || 4500) * 0.05),
      'Confirmed',
      trip.settlementNote || '',
      createdAt,
      createdAt
    );
  });
}
