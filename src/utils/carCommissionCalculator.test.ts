import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCarCommission,
  DEFAULT_CAR_COMMISSION_INPUTS,
  sanitizeCarCommissionInputs,
  inputsToSearchParams,
  searchParamsToInputs,
  type CarCommissionInputs,
} from './carCommissionCalculator';

test('DEFAULT_CAR_COMMISSION_INPUTS are all non-negative', () => {
  for (const [key, value] of Object.entries(DEFAULT_CAR_COMMISSION_INPUTS)) {
    assert.ok(Number.isFinite(value) && value >= 0, `${key} should be a safe non-negative number, got ${value}`);
  }
});

test('computeCarCommission reproduces documented formulas', () => {
  const inputs: CarCommissionInputs = {
    bookingAmount: 15000,
    distanceKm: 400,
    mileageKmPerL: 12,
    fuelPricePerLitre: 105,
    driverAllowance: 500,
    tollCharges: 400,
    parkingCharges: 150,
    maintenanceReservePerKm: 1.5,
    tyreReservePerKm: 0.75,
    insurancePermitReservePerKm: 1.0,
    depreciationReservePerKm: 2.0,
    cleaningExpenses: 100,
    otherExpenses: 0,
    overheadAllocation: 200,
    taxAmount: 750,
    agentCommissionPercent: 10,
  };

  const r = computeCarCommission(inputs);

  const approx = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} !== ${b}`);

  // Fuel Cost = (Distance / Mileage) × Fuel Price = (400/12) × 105 = 3500
  approx(r.fuelCost, 3500);
  // Maintenance Reserve = 400 × 1.5 = 600
  assert.equal(r.maintenanceReserve, 600);
  // Tyre Reserve = 400 × 0.75 = 300
  assert.equal(r.tyreReserve, 300);
  // Insurance Reserve = 400 × 1.0 = 400
  assert.equal(r.insuranceReserve, 400);
  // Depreciation Reserve = 400 × 2.0 = 800
  assert.equal(r.depreciationReserve, 800);
  // Total Operating Expenses = sum of all above
  approx(
    r.totalOperatingExpenses,
    3500 + 500 + 400 + 150 + 600 + 300 + 400 + 800 + 100 + 0 + 200,
  );
  // Net Booking Revenue = Booking Amount − Tax = 15000 − 750 = 14250
  assert.equal(r.netBookingRevenue, 14250);
  // Operating Profit = 14250 − 6950 = 7300
  assert.equal(r.operatingProfit, 7300);
  // Agent Commission = MAX(0, 7300) × 10% = 730
  assert.equal(r.agentCommission, 730);
  // Retained Profit = 7300 − 730 = 6570
  assert.equal(r.retainedProfit, 6570);
  // Profit Margin = 6570 / 14250 × 100 ≈ 46.105...
  assert.ok(Math.abs(r.profitMarginPercent - 46.105263157894736) < 0.001);
  assert.equal(r.isLoss, false);
  assert.equal(r.invalidMileage, false);
});

test('operating loss yields zero agent commission and a loss warning flag', () => {
  const inputs: CarCommissionInputs = { ...DEFAULT_CAR_COMMISSION_INPUTS, bookingAmount: 1000, taxAmount: 0 };
  const r = computeCarCommission(inputs);
  assert.ok(r.operatingProfit < 0);
  assert.equal(r.agentCommission, 0);
  assert.equal(r.isLoss, true);
});

test('division by zero on mileage is guarded and flagged invalid', () => {
  const inputs: CarCommissionInputs = { ...DEFAULT_CAR_COMMISSION_INPUTS, mileageKmPerL: 0, distanceKm: 400 };
  const r = computeCarCommission(inputs);
  assert.equal(r.invalidMileage, true);
  assert.equal(r.fuelCost, 0); // flagged invalid, fuel cost reported as 0
  assert.ok(Number.isFinite(r.totalOperatingExpenses));
});

test('negative and non-finite inputs are sanitised to safe values', () => {
  const dirty = {
    ...DEFAULT_CAR_COMMISSION_INPUTS,
    bookingAmount: -5000,
    distanceKm: NaN as unknown as number,
    mileageKmPerL: -12,
    fuelPricePerLitre: Infinity as unknown as number,
    taxAmount: 'not-a-number' as unknown as number,
  };
  const clean = sanitizeCarCommissionInputs(dirty);
  assert.equal(clean.bookingAmount, 0);
  assert.equal(clean.distanceKm, 0);
  assert.equal(clean.mileageKmPerL, 0);
  assert.equal(clean.fuelPricePerLitre, 0);
  assert.equal(clean.taxAmount, 0);
  const r = computeCarCommission(clean);
  assert.equal(r.invalidMileage, true); // mileage 0 -> invalid
});

test('shareable URL round-trip preserves inputs', () => {
  const params = inputsToSearchParams(DEFAULT_CAR_COMMISSION_INPUTS);
  const restored = searchParamsToInputs(params.toString());
  assert.deepStrictEqual(restored, DEFAULT_CAR_COMMISSION_INPUTS);
});

test('searchParamsToInputs falls back to defaults for unknown/malformed params', () => {
  const restored = searchParamsToInputs('bookingAmount=abc&distanceKm=-50&mileageKmPerL=notanumber');
  assert.equal(restored.bookingAmount, DEFAULT_CAR_COMMISSION_INPUTS.bookingAmount);
  assert.equal(restored.distanceKm, DEFAULT_CAR_COMMISSION_INPUTS.distanceKm);
  assert.equal(restored.mileageKmPerL, DEFAULT_CAR_COMMISSION_INPUTS.mileageKmPerL);
});
