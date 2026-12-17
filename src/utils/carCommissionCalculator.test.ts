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

test('DEFAULT_CAR_COMMISSION_INPUTS are sane and non-negative where numeric', () => {
  assert.equal(DEFAULT_CAR_COMMISSION_INPUTS.bookingDays, 1);
  assert.equal(DEFAULT_CAR_COMMISSION_INPUTS.numberOfVehicles, 1);
  assert.equal(DEFAULT_CAR_COMMISSION_INPUTS.agentCommissionPercent, 10);
  for (const [key, value] of Object.entries(DEFAULT_CAR_COMMISSION_INPUTS)) {
    if (typeof value === 'number') {
      assert.ok(Number.isFinite(value) && value >= 0, `${key} should be a safe non-negative number, got ${value}`);
    }
  }
});

test('computeCarCommission reproduces core formulas', () => {
  const inputs: CarCommissionInputs = {
    ...DEFAULT_CAR_COMMISSION_INPUTS,
    bookingDays: 1,
    actualKm: 400,
    customerBookingAmount: 15000,
    taxAmount: 750,
    refundableDeposit: 0,
    numberOfVehicles: 1,
    pricingMode: 'per_day_with_km',
    dailyRentalRate: 3500,
    includedKmPerDay: 250,
    extraKmRate: 12,
    mileageKmPerL: 12,
    fuelPricePerLitre: 105,
    driverDailyAllowance: 500,
    driverNightCharge: 300,
    driverNightCount: 0,
    numberOfDriverNights: 0,
    driverFoodExpenses: 0,
    driverAccommodation: 0,
    driverOvertime: 0,
    otherDriverExpenses: 0,
    driverAllowanceIncludedInRental: false,
    tollCharges: 400,
    parkingCharges: 150,
    statePermits: 0,
    cleaningExpenses: 100,
    repairs: 0,
    otherExpenses: 0,
    overheadAllocation: 200,
    maintenanceReservePerKm: 1.5,
    tyreReservePerKm: 0.75,
    insurancePermitReservePerKm: 1.0,
    depreciationReservePerKm: 2.0,
    insuranceReservePerTrip: 0,
    fitnessPermitExpenses: 0,
    roadTaxAllocation: 0,
    commissionType: 'percentage',
    agentCommissionPercent: 10,
    fixedCommissionAmount: 0,
  };

  const r = computeCarCommission(inputs);

  const approx = (a: number, b: number, msg = '') => assert.ok(Math.abs(a - b) < 0.01, `${msg} ${a} !== ${b}`);

  // Fuel Cost = (Distance / Mileage) * Fuel Price = (400/12) * 105 = 3500
  approx(r.fuelCost, 3500, 'fuel');
  // Maintenance Reserve = 400 * 1.5 = 600
  assert.equal(r.maintenanceReserve, 600);
  // Tyre Reserve = 400 * 0.75 = 300
  assert.equal(r.tyreReserve, 300);
  // Insurance Reserve = 400 * 1.0 = 400
  assert.equal(r.insuranceReserve, 400);
  // Depreciation Reserve = 400 * 2.0 = 800
  assert.equal(r.depreciationReserve, 800);
  // Total Operating Expenses
  approx(r.totalOperatingExpenses, 3500 + 500 + 400 + 150 + 600 + 300 + 400 + 800 + 100 + 0 + 200, 'total expenses');
  // Net Booking Revenue = Booking Amount - Tax - Deposit = 15000 - 750 = 14250
  assert.equal(r.netBookingRevenue, 14250);
  // Operating Profit = 14250 - 6950 = 7300
  assert.equal(r.operatingProfit, 7300);
  // Agent Commission = MAX(0, 7300) * 10% = 730
  assert.equal(r.agentCommission, 730);
  // Retained Profit = 7300 - 730 = 6570
  assert.equal(r.retainedProfit, 6570);
  assert.ok(Math.abs(r.profitMarginPercent - 46.105263157894736) < 0.01);
  assert.equal(r.isLoss, false);
  assert.equal(r.invalidMileage, false);
  // KM metrics
  assert.equal(r.includedKm, 250);
  assert.equal(r.extraKm, 150);
  assert.equal(r.unusedKm, 0);
});

test('operating loss yields zero profit-based commission and a loss warning flag', () => {
  const inputs: CarCommissionInputs = { ...DEFAULT_CAR_COMMISSION_INPUTS, customerBookingAmount: 1000, taxAmount: 0, actualKm: 400 };
  const r = computeCarCommission(inputs);
  assert.ok(r.operatingProfit < 0);
  assert.equal(r.agentCommission, 0);
  assert.equal(r.isLoss, true);
});

test('division by zero on mileage is guarded and flagged invalid', () => {
  const inputs: CarCommissionInputs = { ...DEFAULT_CAR_COMMISSION_INPUTS, mileageKmPerL: 0, actualKm: 400 };
  const r = computeCarCommission(inputs);
  assert.equal(r.invalidMileage, true);
  assert.equal(r.fuelCost, 0);
  assert.ok(Number.isFinite(r.totalOperatingExpenses));
});

test('negative and non-finite inputs are sanitised to safe values', () => {
  const dirty: any = {
    ...DEFAULT_CAR_COMMISSION_INPUTS,
    customerBookingAmount: -5000,
    actualKm: NaN,
    mileageKmPerL: -12,
    fuelPricePerLitre: Infinity,
    taxAmount: 'not-a-number',
    bookingDays: -2,
  };
  const clean = sanitizeCarCommissionInputs(dirty);
  assert.equal(clean.customerBookingAmount, 0);
  assert.equal(clean.actualKm, 0);
  assert.equal(clean.mileageKmPerL, 0);
  assert.equal(clean.fuelPricePerLitre, 0);
  assert.equal(clean.taxAmount, 0);
  assert.equal(clean.bookingDays, 0);
  const r = computeCarCommission(clean);
  assert.equal(r.invalidMileage, true);
});

test('shareable URL round-trip preserves inputs', () => {
  const params = inputsToSearchParams(DEFAULT_CAR_COMMISSION_INPUTS);
  const restored = searchParamsToInputs(params.toString());
  assert.equal(restored.customerBookingAmount, DEFAULT_CAR_COMMISSION_INPUTS.customerBookingAmount);
  assert.equal(restored.actualKm, DEFAULT_CAR_COMMISSION_INPUTS.actualKm);
  assert.equal(restored.bookingDays, DEFAULT_CAR_COMMISSION_INPUTS.bookingDays);
  assert.equal(restored.pricingMode, DEFAULT_CAR_COMMISSION_INPUTS.pricingMode);
  assert.equal(restored.includedKmPerDay, DEFAULT_CAR_COMMISSION_INPUTS.includedKmPerDay);
  assert.equal(restored.driverNightCharge, DEFAULT_CAR_COMMISSION_INPUTS.driverNightCharge);
  assert.equal(restored.commissionType, DEFAULT_CAR_COMMISSION_INPUTS.commissionType);
  assert.equal(restored.targetProfitMarginPercent, DEFAULT_CAR_COMMISSION_INPUTS.targetProfitMarginPercent);
});

test('legacy URL params (bookingAmount/distanceKm/driverAllowance) are mapped', () => {
  const restored = searchParamsToInputs('bookingAmount=12345&distanceKm=333&driverAllowance=777&mileageKmPerL=10&fuelPricePerLitre=100&taxAmount=0');
  assert.equal(restored.customerBookingAmount, 12345);
  assert.equal(restored.actualKm, 333);
  assert.equal(restored.driverDailyAllowance, 777);
});

test('searchParamsToInputs falls back to defaults for unknown/malformed params', () => {
  const restored = searchParamsToInputs('customerBookingAmount=abc&actualKm=-50&mileageKmPerL=notanumber');
  assert.equal(restored.customerBookingAmount, DEFAULT_CAR_COMMISSION_INPUTS.customerBookingAmount);
  assert.equal(restored.actualKm, DEFAULT_CAR_COMMISSION_INPUTS.actualKm);
  assert.equal(restored.mileageKmPerL, DEFAULT_CAR_COMMISSION_INPUTS.mileageKmPerL);
});

// --- Required scenario tests ---

function baseScenario(overrides: Partial<CarCommissionInputs>): CarCommissionInputs {
  return {
    ...DEFAULT_CAR_COMMISSION_INPUTS,
    // neutral defaults for scenario clarity
    taxAmount: 0,
    refundableDeposit: 0,
    numberOfVehicles: 1,
    additionalCharges: 0,
    discounts: 0,
    minimumBookingCharge: 0,
    driverDailyAllowance: 0,
    driverNightCharge: 0,
    driverNightCount: 0,
    driverFoodExpenses: 0,
    driverAccommodation: 0,
    driverOvertime: 0,
    otherDriverExpenses: 0,
    tollCharges: 0,
    parkingCharges: 0,
    statePermits: 0,
    cleaningExpenses: 0,
    repairs: 0,
    otherExpenses: 0,
    overheadAllocation: 0,
    maintenanceReservePerKm: 0,
    tyreReservePerKm: 0,
    insurancePermitReservePerKm: 0,
    depreciationReservePerKm: 0,
    insuranceReservePerTrip: 0,
    fitnessPermitExpenses: 0,
    roadTaxAllocation: 0,
    fuelPricePerLitre: 100,
    mileageKmPerL: 10, // 10 INR/km fuel
    commissionType: 'percentage',
    agentCommissionPercent: 7,
    ...overrides,
  };
}

test('scenario: 5 days, more than 1500 KM (1600km) - dynamic KM calc', () => {
  const r = computeCarCommission(baseScenario({
    bookingDays: 5, actualKm: 1600, customerBookingAmount: 30000,
    pricingMode: 'per_day_with_km', dailyRentalRate: 3000, includedKmPerDay: 250, extraKmRate: 12,
  }));
  assert.equal(r.includedKm, 1250);
  assert.equal(r.extraKm, 350);
  assert.equal(r.unusedKm, 0);
  // fuel = 1600/10*100 = 16000
  assert.equal(r.fuelCost, 16000);
  assert.equal(r.netBookingRevenue, 30000);
  assert.equal(r.operatingProfit, 14000);
  assert.equal(r.agentCommission, 980); // 7%
  assert.equal(r.retainedProfit, 13020);
});

test('scenario: 5 days, 400 KM - unused KM shown', () => {
  const r = computeCarCommission(baseScenario({
    bookingDays: 5, actualKm: 400, customerBookingAmount: 18000,
    pricingMode: 'per_day_with_km', dailyRentalRate: 3000, includedKmPerDay: 250, extraKmRate: 12,
  }));
  assert.equal(r.includedKm, 1250);
  assert.equal(r.extraKm, 0);
  assert.equal(r.unusedKm, 850);
  assert.equal(r.fuelCost, 4000); // 400/10*100
});

test('scenario: 2 days, 1000 KM', () => {
  const r = computeCarCommission(baseScenario({
    bookingDays: 2, actualKm: 1000, customerBookingAmount: 15000,
    pricingMode: 'per_day_with_km', dailyRentalRate: 3000, includedKmPerDay: 250, extraKmRate: 12,
  }));
  assert.equal(r.includedKm, 500);
  assert.equal(r.extraKm, 500);
  assert.equal(r.fuelCost, 10000);
});

test('scenario: 2 days, 200 KM', () => {
  const r = computeCarCommission(baseScenario({
    bookingDays: 2, actualKm: 200, customerBookingAmount: 8000,
    pricingMode: 'per_day_with_km', dailyRentalRate: 3000, includedKmPerDay: 250, extraKmRate: 12,
  }));
  assert.equal(r.includedKm, 500);
  assert.equal(r.extraKm, 0);
  assert.equal(r.unusedKm, 300);
});

test('negotiated: ₹2,000 for 100 KM - uses customer amount, shows loss/profit realistically', () => {
  const r = computeCarCommission(baseScenario({
    bookingDays: 1, actualKm: 100, customerBookingAmount: 2000,
    pricingMode: 'negotiated_flat', dailyRentalRate: 3000, includedKmPerDay: 250, extraKmRate: 12,
  }));
  assert.equal(r.customerBookingAmount, 2000);
  assert.equal(r.netBookingRevenue, 2000);
  // fuel 100/10*100 = 1000
  assert.equal(r.fuelCost, 1000);
  assert.equal(r.totalOperatingExpenses, 1000);
  assert.equal(r.operatingProfit, 1000);
  assert.equal(r.agentCommission, 70); // 7% of 1000
  // standard reference price should be shown (per-day-with-km reference: 1*3000 = 3000)
  assert.equal(r.standardEstimatedPrice, 3000);
  assert.equal(r.customerOfferDifference, 1000); // standard - offer
});

test('negotiated: ₹18,000 for 1,000 KM over 5 days', () => {
  const r = computeCarCommission(baseScenario({
    bookingDays: 5, actualKm: 1000, customerBookingAmount: 18000,
    pricingMode: 'negotiated_flat', dailyRentalRate: 3000, includedKmPerDay: 250, extraKmRate: 12,
  }));
  assert.equal(r.includedKm, 1250);
  assert.equal(r.extraKm, 0);
  assert.equal(r.customerBookingAmount, 18000);
  assert.equal(r.fuelCost, 10000);
  assert.equal(r.operatingProfit, 8000);
  assert.equal(r.agentCommission, 560);
  assert.equal(r.isLoss, false);
  // standard ref = 5*3000 = 15000
  assert.equal(r.standardEstimatedPrice, 15000);
});

test('arbitrary combos compute without NaN/Infinity', () => {
  const cases = [
    { bookingDays: 1, actualKm: 10, customerBookingAmount: 500 },
    { bookingDays: 3, actualKm: 725, customerBookingAmount: 9000 },
    { bookingDays: 7, actualKm: 2800, customerBookingAmount: 45000 },
    { bookingDays: 12, actualKm: 350, customerBookingAmount: 25000 },
    { bookingDays: 20, actualKm: 5000, customerBookingAmount: 120000 },
  ];
  for (const c of cases) {
    const r = computeCarCommission(baseScenario({ ...c, pricingMode: 'per_day_with_km' }));
    const values = Object.values(r).filter((v): v is number => typeof v === 'number');
    for (const v of values) {
      assert.ok(Number.isFinite(v), `non-finite value for case ${JSON.stringify(c)}: ${v}`);
    }
    assert.ok(r.totalOperatingExpenses >= 0);
  }
});

test('driver night charges are independent of booking days', () => {
  const r = computeCarCommission(baseScenario({
    bookingDays: 2, actualKm: 100, customerBookingAmount: 10000,
    driverNightCharge: 400, driverNightCount: 5, // more nights than days - allowed
  }));
  assert.equal(r.driverNightChargeCost, 2000); // 400*5
});

test('driver allowance can be excluded when included in rental', () => {
  const included = computeCarCommission(baseScenario({
    bookingDays: 2, actualKm: 100, customerBookingAmount: 10000,
    driverDailyAllowance: 500, driverAllowanceIncludedInRental: true,
  }));
  const separate = computeCarCommission(baseScenario({
    bookingDays: 2, actualKm: 100, customerBookingAmount: 10000,
    driverDailyAllowance: 500, driverAllowanceIncludedInRental: false,
  }));
  assert.equal(included.driverDailyAllowanceCost, 0);
  assert.equal(separate.driverDailyAllowanceCost, 1000);
  assert.equal(separate.totalOperatingExpenses - included.totalOperatingExpenses, 1000);
});

test('fixed and hybrid commission do not apply on loss', () => {
  const fixedLoss = computeCarCommission(baseScenario({
    bookingDays: 1, actualKm: 1000, customerBookingAmount: 100, // big loss
    commissionType: 'fixed', fixedCommissionAmount: 500,
  }));
  assert.ok(fixedLoss.operatingProfit < 0);
  assert.equal(fixedLoss.agentCommission, 0);

  const hybridLoss = computeCarCommission(baseScenario({
    bookingDays: 1, actualKm: 1000, customerBookingAmount: 100,
    commissionType: 'hybrid', fixedCommissionAmount: 500, agentCommissionPercent: 10,
  }));
  assert.ok(hybridLoss.operatingProfit < 0);
  assert.equal(hybridLoss.agentCommission, 0);
});

test('suggested price is >= break-even for positive margin', () => {
  const r = computeCarCommission(baseScenario({
    bookingDays: 2, actualKm: 500, customerBookingAmount: 1,
    pricingMode: 'per_day_with_km', dailyRentalRate: 3000, includedKmPerDay: 250, extraKmRate: 10,
    maintenanceReservePerKm: 2, tyreReservePerKm: 1, depreciationReservePerKm: 2,
    targetProfitMarginPercent: 20,
  }));
  assert.ok(r.breakEvenCustomerPrice >= r.totalOperatingExpenses);
  assert.ok(r.suggestedCustomerPrice >= r.breakEvenCustomerPrice);
});

// --- Prompt-required deal profitability scenarios (simplified model) ---
function simplifiedBase(overrides: Partial<CarCommissionInputs>): CarCommissionInputs {
  return {
    ...DEFAULT_CAR_COMMISSION_INPUTS,
    // enforce prompt defaults explicitly
    includedKmPerDay: 250,
    extraKmRate: 15,
    driverDailyAllowance: 500,
    driverNightCharge: 300,
    mileageKmPerL: 18,
    fuelPricePerLitre: 100, // configurable assumption for test; formula is what matters
    maintenanceReservePerKm: 2,
    minimumTargetProfitPerDay: 1500,
    negotiationBufferPercent: 10,
    // keep simplified model clean
    tyreReservePerKm: 0,
    insurancePermitReservePerKm: 0,
    depreciationReservePerKm: 0,
    cleaningExpenses: 0,
    overheadAllocation: 0,
    tollCharges: 0,
    parkingCharges: 0,
    statePermits: 0,
    repairs: 0,
    otherExpenses: 0,
    driverFoodExpenses: 0,
    driverAccommodation: 0,
    driverOvertime: 0,
    otherDriverExpenses: 0,
    insuranceReservePerTrip: 0,
    fitnessPermitExpenses: 0,
    roadTaxAllocation: 0,
    taxAmount: 0,
    refundableDeposit: 0,
    commissionType: 'percentage',
    agentCommissionPercent: 0,
    fixedCommissionAmount: 0,
    useManualFuelCost: false,
    gstMode: 'none',
    gstPercent: 0,
    customExpenses: [],
    ...overrides,
  };
}

test('prompt case 1: 5 days, 1500 KM', () => {
  const r = computeCarCommission(simplifiedBase({ bookingDays: 5, actualKm: 1500, numberOfDriverNights: 4, driverNightCount: 4, customerOfferAmount: 18000 }));
  assert.equal(r.includedKm, 1250);
  assert.equal(r.extraKm, 250);
  assert.equal(r.unusedKm, 0);
  assert.ok(Math.abs(r.fuelCost - ((1500 / 18) * 100)) < 0.01);
  assert.equal(r.driverDailyAllowanceCost, 2500);
  assert.equal(r.driverNightChargeCost, 1200);
  assert.equal(r.maintenanceCost, 3000);
  assert.ok(Math.abs(r.totalOperatingExpenses - (r.fuelCost + 2500 + 1200 + 3000)) < 0.01);
  assert.equal(r.minimumTargetProfit, 7500);
  assert.ok(Math.abs(r.minimumRequiredPrice - (r.totalOperatingExpenses + 7500)) < 0.01);
  assert.ok(Math.abs(r.actualProfit - (18000 - r.totalOperatingExpenses)) < 0.01);
  assert.ok(Math.abs(r.suggestedOpeningQuote - (r.minimumRequiredPrice * 1.1)) < 0.01);
  assert.equal(r.breakEvenPrice, r.totalOperatingExpenses);
});

test('prompt case 2: 5 days, 400 KM', () => {
  const r = computeCarCommission(simplifiedBase({ bookingDays: 5, actualKm: 400, numberOfDriverNights: 4, driverNightCount: 4, customerOfferAmount: 10000 }));
  assert.equal(r.includedKm, 1250);
  assert.equal(r.extraKm, 0);
  assert.equal(r.unusedKm, 850);
  assert.ok(Math.abs(r.fuelCost - ((400 / 18) * 100)) < 0.01);
  assert.equal(r.driverDailyAllowanceCost, 2500);
  assert.equal(r.driverNightChargeCost, 1200);
  assert.equal(r.maintenanceCost, 800);
});

test('prompt case 3: 2 days, 1000 KM', () => {
  const r = computeCarCommission(simplifiedBase({ bookingDays: 2, actualKm: 1000, numberOfDriverNights: 1, driverNightCount: 1, customerOfferAmount: 12000 }));
  assert.equal(r.includedKm, 500);
  assert.equal(r.extraKm, 500);
  assert.equal(r.extraKmChargeBenchmark, 7500); // 500 * 15
  assert.ok(Math.abs(r.fuelCost - ((1000 / 18) * 100)) < 0.01);
  assert.equal(r.driverDailyAllowanceCost, 1000);
  assert.equal(r.driverNightChargeCost, 300);
  assert.equal(r.maintenanceCost, 2000);
});

test('prompt case 4: 2 days, 200 KM', () => {
  const r = computeCarCommission(simplifiedBase({ bookingDays: 2, actualKm: 200, numberOfDriverNights: 1, driverNightCount: 1, customerOfferAmount: 7000 }));
  assert.equal(r.includedKm, 500);
  assert.equal(r.extraKm, 0);
  assert.equal(r.unusedKm, 300);
  assert.ok(Math.abs(r.fuelCost - ((200 / 18) * 100)) < 0.01);
  assert.equal(r.maintenanceCost, 400);
});

test('prompt case 5: Rs 2,000 offer for 100 KM (1 day) evaluates correctly', () => {
  const r = computeCarCommission(simplifiedBase({ bookingDays: 1, actualKm: 100, numberOfDriverNights: 0, driverNightCount: 0, customerOfferAmount: 2000 }));
  assert.equal(r.includedKm, 250);
  assert.equal(r.extraKm, 0);
  const expectedTotal = (100 / 18) * 100 + 500 + 0 + 200;
  assert.ok(Math.abs(r.totalOperatingExpenses - expectedTotal) < 0.01);
  assert.ok(Math.abs(r.actualProfit - (2000 - expectedTotal)) < 0.01);
  // 2000 - 1255.56 = 744.44 => covers expenses but below 1500 target
  assert.equal(r.dealStatus, 'below_target');
  assert.equal(r.dealRecommendation, 'NEGOTIATE');
});

test('prompt case 6: Rs 18,000 offer for 1000 KM over 5 days', () => {
  const r = computeCarCommission(simplifiedBase({ bookingDays: 5, actualKm: 1000, numberOfDriverNights: 4, driverNightCount: 4, customerOfferAmount: 18000 }));
  // Fuel = (1000/18)*100 = 5555.56, driver allowance 2500, night 1200, maintenance 2000 => total 11255.56
  assert.ok(Math.abs(r.fuelCost - ((1000 / 18) * 100)) < 0.01);
  assert.equal(r.driverDailyAllowanceCost, 2500);
  assert.equal(r.driverNightChargeCost, 1200);
  assert.equal(r.maintenanceCost, 2000);
  const expectedTotal = (1000 / 18) * 100 + 2500 + 1200 + 2000;
  assert.ok(Math.abs(r.totalOperatingExpenses - expectedTotal) < 0.01);
  assert.equal(r.minimumTargetProfit, 7500); // 1500*5
  assert.ok(Math.abs(r.actualProfit - (18000 - expectedTotal)) < 0.01);
  // 18000 - 11255.56 = 6744.44 < 7500 => below target
  assert.equal(r.dealStatus, 'below_target');
  assert.equal(r.dealRecommendation, 'NEGOTIATE');
});

test('simplified deal: extra KM charge benchmark not added to revenue', () => {
  const r = computeCarCommission(simplifiedBase({ bookingDays: 1, actualKm: 400, numberOfDriverNights: 0, driverNightCount: 0, customerOfferAmount: 5000 }));
  assert.equal(r.extraKm, 150);
  assert.equal(r.extraKmChargeBenchmark, 2250); // 150*15
  // actual profit uses offer only, not offer+extra km charge
  assert.ok(Math.abs(r.actualProfit - (5000 - r.totalOperatingExpenses)) < 0.01);
});

test('simplified deal: arbitrary days and distances produce finite results', () => {
  const cases = [
    { bookingDays: 0, actualKm: 0, customerOfferAmount: 0 },
    { bookingDays: 1, actualKm: 1, customerOfferAmount: 1 },
    { bookingDays: 7, actualKm: 2300, customerOfferAmount: 35000 },
    { bookingDays: 15, actualKm: 100, customerOfferAmount: 50000 },
  ];
  for (const c of cases) {
    const r = computeCarCommission(simplifiedBase({ ...c, numberOfDriverNights: Math.max(0, c.bookingDays - 1), driverNightCount: Math.max(0, c.bookingDays - 1) }));
    const values = Object.values(r).filter((v): v is number => typeof v === 'number');
    for (const v of values) assert.ok(Number.isFinite(v), `non-finite for ${JSON.stringify(c)}`);
    assert.ok(r.totalOperatingExpenses >= 0);
  }
});
