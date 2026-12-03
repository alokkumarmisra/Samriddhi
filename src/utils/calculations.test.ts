import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBookingPricing,
  calculateFinancialSummary,
  calculateNetCustomerReceived,
  computeTripDays,
  detectScheduleConflict,
  estimateRoadDistanceKm,
  filterBookingsList,
  getExpiryStatus,
} from './calculations';
import type { Booking } from '../types/tms';

test('computeTripDays calculates inclusive multi-day spans accurately', () => {
  assert.equal(computeTripDays('2026-11-23', '2026-11-23'), 1);
  assert.equal(computeTripDays('2026-11-23', '2026-11-25'), 3);
  assert.equal(computeTripDays('2026-11-25', '2026-11-23'), 1);
});

test('calculateBookingPricing enforces minimum KM per day and splits GST correctly', () => {
  const breakdown = calculateBookingPricing({
    pricingMode: 'per_km',
    estimatedDistanceKm: 420,
    tripDays: 2,
    perKmRate: 18,
    minKmPerDay: 250, // 2 days * 250 = 500 billable km
    fixedPackageAmount: 0,
    driverAllowance: 800,
    tollAmount: 450,
    parkingAmount: 150,
    stateTaxAmount: 300,
    extraCharges: 0,
    discountAmount: 200,
    gstRate: 5,
    advanceAmount: 3000,
  });

  assert.equal(breakdown.billableKm, 500);
  assert.equal(breakdown.baseFare, 9000);
  assert.equal(breakdown.ancillaryTotal, 1700);
  assert.equal(breakdown.taxableSubtotal, 10500);
  assert.equal(breakdown.gstAmount, 525);
  assert.equal(breakdown.cgstAmount + breakdown.sgstAmount, 525);
  assert.equal(breakdown.totalAmount, 11025);
  assert.equal(breakdown.remainingBalance, 8025);
});

test('calculateBookingPricing handles fixed package mode without KM override', () => {
  const breakdown = calculateBookingPricing({
    pricingMode: 'fixed_package',
    estimatedDistanceKm: 90,
    tripDays: 1,
    perKmRate: 20,
    minKmPerDay: 300,
    fixedPackageAmount: 4500,
    driverAllowance: 300,
    tollAmount: 200,
    parkingAmount: 0,
    stateTaxAmount: 0,
    extraCharges: 0,
    discountAmount: 0,
    gstRate: 5,
    advanceAmount: 1000,
  });

  assert.equal(breakdown.baseFare, 4500);
  assert.equal(breakdown.taxableSubtotal, 5000);
  assert.equal(breakdown.gstAmount, 250);
  assert.equal(breakdown.totalAmount, 5250);
  assert.equal(breakdown.remainingBalance, 4250);
});

test('detectScheduleConflict blocks overlapping vehicle and driver assignments while ignoring cancelled bookings', () => {
  const existing: Booking[] = [
    {
      id: 'b-1',
      agency_id: 'a-1',
      booking_number: 'BK-2026-0001',
      customer_id: 'c-1',
      customer_name: 'Aarav Sharma',
      mobile: '9876543210',
      whatsapp: '9876543210',
      email: 'aarav@example.com',
      pickup_location: 'Jaipur',
      destination: 'Udaipur',
      stops: [],
      journey_start_date: '2026-11-24',
      journey_start_time: '08:00',
      journey_end_date: '2026-11-26',
      journey_end_time: '20:00',
      is_return_journey: true,
      vehicle_category: 'Innova',
      assigned_vehicle_id: 'veh-1',
      assigned_driver_id: 'drv-1',
      passengers: 5,
      estimated_distance_km: 800,
      estimated_duration_mins: 780,
      booking_type: 'Round Trip',
      pricing_mode: 'per_km',
      per_km_rate: 18,
      min_km_per_day: 250,
      fixed_package_amount: 0,
      driver_allowance: 1200,
      toll_amount: 600,
      parking_amount: 200,
      state_tax_amount: 0,
      extra_charges: 0,
      discount_amount: 0,
      gst_rate: 5,
      gst_amount: 820,
      total_amount: 17220,
      advance_amount: 5000,
      paid_amount: 5000,
      remaining_balance: 12220,
      status: 'Confirmed',
      special_instructions: '',
      created_at: '2026-11-23T08:00:00Z',
      updated_at: '2026-11-23T08:00:00Z',
    },
    {
      id: 'b-2',
      agency_id: 'a-1',
      booking_number: 'BK-2026-0002',
      customer_id: 'c-2',
      customer_name: 'Neha Verma',
      mobile: '9876543211',
      whatsapp: '9876543211',
      email: 'neha@example.com',
      pickup_location: 'Delhi',
      destination: 'Agra',
      stops: [],
      journey_start_date: '2026-11-28',
      journey_start_time: '06:00',
      journey_end_date: '2026-11-28',
      journey_end_time: '22:00',
      is_return_journey: true,
      vehicle_category: 'Innova',
      assigned_vehicle_id: 'veh-1',
      assigned_driver_id: 'drv-1',
      passengers: 4,
      estimated_distance_km: 450,
      estimated_duration_mins: 420,
      booking_type: 'Round Trip',
      pricing_mode: 'fixed_package',
      per_km_rate: 0,
      min_km_per_day: 250,
      fixed_package_amount: 8500,
      driver_allowance: 0,
      toll_amount: 0,
      parking_amount: 0,
      state_tax_amount: 0,
      extra_charges: 0,
      discount_amount: 0,
      gst_rate: 5,
      gst_amount: 425,
      total_amount: 8925,
      advance_amount: 0,
      paid_amount: 0,
      remaining_balance: 8925,
      status: 'Cancelled',
      special_instructions: '',
      created_at: '2026-11-23T08:00:00Z',
      updated_at: '2026-11-23T08:00:00Z',
    },
  ];

  const overlapVehicle = detectScheduleConflict(
    {
      startDate: '2026-11-25',
      startTime: '09:00',
      endDate: '2026-11-25',
      endTime: '18:00',
      vehicleId: 'veh-1',
      driverId: 'drv-2',
    },
    existing
  );
  assert.equal(overlapVehicle.hasVehicleConflict, true);
  assert.equal(overlapVehicle.hasDriverConflict, false);
  assert.equal(overlapVehicle.conflictBookingNo, 'BK-2026-0001');

  const noOverlapCancelled = detectScheduleConflict(
    {
      startDate: '2026-11-28',
      startTime: '09:00',
      endDate: '2026-11-28',
      endTime: '17:00',
      vehicleId: 'veh-1',
      driverId: 'drv-1',
    },
    existing
  );
  assert.equal(noOverlapCancelled.hasVehicleConflict, false);
  assert.equal(noOverlapCancelled.hasDriverConflict, false);
});

test('financial ledger calculations prevent advance double-counting and separate trip vs business profit', () => {
  const netReceived = calculateNetCustomerReceived([
    { payment_type: 'Advance', amount: 5000 },
    { payment_type: 'Final', amount: 12000 },
    { payment_type: 'Refund', amount: 1000 },
  ]);
  assert.equal(netReceived, 16000);

  const summary = calculateFinancialSummary(
    [
      { status: 'Completed', total_amount: 20000, paid_amount: 16000 },
      { status: 'Enquiry', total_amount: 15000, paid_amount: 0 },
      { status: 'Cancelled', total_amount: 8000, paid_amount: 0 },
    ],
    [
      { scope: 'trip', amount: 5500 },
      { scope: 'business', amount: 3500 },
    ],
    [{ amount: 2500 }]
  );

  assert.equal(summary.totalRevenue, 20000);
  assert.equal(summary.pendingCustomerPayments, 4000);
  assert.equal(summary.tripProfit, 14500);
  assert.equal(summary.operatingProfit, 11000);
});

test('getExpiryStatus classifies expired, expiring soon, and valid dates', () => {
  const ref = new Date('2026-11-23T12:00:00Z');
  assert.equal(getExpiryStatus('2026-11-10', ref).status, 'expired');
  assert.equal(getExpiryStatus('2026-12-10', ref).status, 'expiring_soon');
  assert.equal(getExpiryStatus('2027-06-01', ref).status, 'valid');
});

test('estimateRoadDistanceKm computes realistic Jaipur to Udaipur road distance', () => {
  const result = estimateRoadDistanceKm([
    [26.9124, 75.7873], // Jaipur
    [24.5854, 73.7125], // Udaipur
  ]);
  assert.ok(result.distanceKm >= 350 && result.distanceKm <= 480);
  assert.ok(result.durationMins >= 360);
});

test('filterBookingsList keeps rows pinned after status change visible even when statusFilter is active', () => {
  const base: Booking = {
    id: 'bk-1',
    agency_id: 'a-1',
    booking_number: 'ST-101',
    customer_id: 'c-1',
    customer_name: 'Suresh',
    mobile: '9682798249',
    whatsapp: '9682798249',
    email: '',
    pickup_location: 'Gonda',
    destination: 'Lucknow',
    stops: [],
    journey_start_date: '2026-11-24',
    journey_start_time: '08:00',
    journey_end_date: '2026-11-24',
    journey_end_time: '20:00',
    is_return_journey: true,
    vehicle_category: 'SUV',
    assigned_vehicle_id: null,
    assigned_driver_id: null,
    passengers: 4,
    estimated_distance_km: 240,
    estimated_duration_mins: 300,
    booking_type: 'Round Trip',
    pricing_mode: 'per_km',
    per_km_rate: 13,
    min_km_per_day: 250,
    fixed_package_amount: 0,
    driver_allowance: 500,
    toll_amount: 0,
    parking_amount: 0,
    state_tax_amount: 0,
    extra_charges: 0,
    discount_amount: 0,
    gst_rate: 0,
    gst_amount: 0,
    total_amount: 3500,
    advance_amount: 0,
    paid_amount: 0,
    remaining_balance: 3500,
    status: 'Ongoing',
    special_instructions: '',
    created_at: '2026-11-24T08:00:00Z',
    updated_at: '2026-11-24T08:00:00Z',
  };
  const second: Booking = { ...base, id: 'bk-2', booking_number: 'ST-102', status: 'Confirmed' };

  const keptAfterStatusChange = filterBookingsList([base, second], {
    search: '',
    statusFilter: 'Confirmed',
    monthFilter: 'All',
    channelFilter: 'All',
    pendingOnly: false,
    pinnedIds: ['bk-1'],
  });
  assert.deepEqual(
    keptAfterStatusChange.map((b) => b.id),
    ['bk-1', 'bk-2']
  );

  const withoutPins = filterBookingsList([base, second], {
    search: '',
    statusFilter: 'Confirmed',
    monthFilter: 'All',
    channelFilter: 'All',
    pendingOnly: false,
    pinnedIds: [],
  });
  assert.deepEqual(
    withoutPins.map((b) => b.id),
    ['bk-2']
  );
});
