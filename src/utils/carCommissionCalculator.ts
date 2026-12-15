/**
 * Samriddhi Travels — Public 7-Seater Car Trip Cost & Agent Commission Calculator
 *
 * Pure, dependency-free calculation engine. All values are illustrative defaults
 * maintained entirely in the browser. This module never reads from or writes to
 * the Samriddhi TMS database, official commission settings, vehicle cost profiles,
 * bookings, agent ledger, or customer records. Only authenticated administrators
 * may change official defaults through the existing admin system.
 */

export interface CarCommissionInputs {
  /** Total booking amount collected from the customer (INR) */
  bookingAmount: number;
  /** Total trip distance (KM) */
  distanceKm: number;
  /** Vehicle mileage (KM per Litre) */
  mileageKmPerL: number;
  /** Fuel price per litre (INR) */
  fuelPricePerLitre: number;
  /** Driver allowance / bata (INR per trip) */
  driverAllowance: number;
  /** Toll charges (INR) */
  tollCharges: number;
  /** Parking charges (INR) */
  parkingCharges: number;
  /** Maintenance reserve per KM (INR/KM) */
  maintenanceReservePerKm: number;
  /** Tyre reserve per KM (INR/KM) */
  tyreReservePerKm: number;
  /** Insurance / permit reserve per KM (INR/KM) */
  insurancePermitReservePerKm: number;
  /** Depreciation reserve per KM (INR/KM) */
  depreciationReservePerKm: number;
  /** Cleaning expenses (INR) */
  cleaningExpenses: number;
  /** Other miscellaneous expenses (INR) */
  otherExpenses: number;
  /** Overhead allocation (INR) */
  overheadAllocation: number;
  /** Tax amount (INR) — e.g. GST collected on the booking */
  taxAmount: number;
  /** Agent commission percentage of operating profit (%) */
  agentCommissionPercent: number;
}

export interface CarCommissionResults {
  /** (Distance / Mileage) × Fuel Price */
  fuelCost: number;
  /** Distance × Maintenance Reserve Rate */
  maintenanceReserve: number;
  /** Distance × Tyre Reserve Rate */
  tyreReserve: number;
  /** Distance × Insurance/Permit Reserve Rate */
  insuranceReserve: number;
  /** Distance × Depreciation Reserve Rate */
  depreciationReserve: number;
  /** Sum of all operating expenses */
  totalOperatingExpenses: number;
  /** Booking Amount − Tax */
  netBookingRevenue: number;
  /** Net Booking Revenue − Total Operating Expenses */
  operatingProfit: number;
  /** MAX(0, Operating Profit) × Commission % / 100 */
  agentCommission: number;
  /** Operating Profit − Agent Commission */
  retainedProfit: number;
  /** (Retained Profit / Net Booking Revenue) × 100 */
  profitMarginPercent: number;
  /** True when operating profit is negative (a loss) */
  isLoss: boolean;
  /** True when mileage is invalid (<= 0), so fuel cost cannot be computed */
  invalidMileage: boolean;
}

/**
 * Editable illustrative defaults. These are NOT company rates and are stored
 * only in the browser. Public users may override every input freely.
 */
export const DEFAULT_CAR_COMMISSION_INPUTS: CarCommissionInputs = {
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

/** Keys of CarCommissionInputs that are per-KM reserve rates. */
const PER_KM_RATE_KEYS: Array<keyof CarCommissionInputs> = [
  'maintenanceReservePerKm',
  'tyreReservePerKm',
  'insurancePermitReservePerKm',
  'depreciationReservePerKm',
];

/** Keys of CarCommissionInputs that are flat monetary amounts (INR). */
const FLAT_AMOUNT_KEYS: Array<keyof CarCommissionInputs> = [
  'bookingAmount',
  'distanceKm',
  'fuelPricePerLitre',
  'driverAllowance',
  'tollCharges',
  'parkingCharges',
  'cleaningExpenses',
  'otherExpenses',
  'overheadAllocation',
  'taxAmount',
];

/** Keys of CarCommissionInputs that are percentages or physical rates. */
const RATIO_KEYS: Array<keyof CarCommissionInputs> = ['mileageKmPerL', 'agentCommissionPercent'];

/**
 * Coerce a raw numeric input to a safe non-negative finite number.
 * Invalid / negative / non-finite values become 0 so public users cannot
 * break the calculation with bad data.
 */
function sanitizeAmount(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

/**
 * Coerce a ratio-style input (mileage, commission percent) to a safe
 * non-negative finite number.
 */
function sanitizeRatio(value: unknown): number {
  return sanitizeAmount(value);
}

/**
 * Sanitise a full inputs object, guaranteeing every field is a safe
 * non-negative number. Mileage of 0 is preserved here and flagged by the
 * calculator (division-by-zero guard lives in computeCarCommission).
 */
export function sanitizeCarCommissionInputs(raw: Partial<CarCommissionInputs>): CarCommissionInputs {
  const out: CarCommissionInputs = { ...DEFAULT_CAR_COMMISSION_INPUTS };
  for (const key of PER_KM_RATE_KEYS) out[key] = sanitizeAmount(raw[key]);
  for (const key of FLAT_AMOUNT_KEYS) out[key] = sanitizeAmount(raw[key]);
  for (const key of RATIO_KEYS) out[key] = sanitizeRatio(raw[key]);
  return out;
}

/**
 * Core financial calculation. Pure function — no side effects, no database access.
 *
 * Formulas:
 *   Fuel Cost                = (Distance / Mileage) × Fuel Price
 *   Maintenance Reserve      = Distance × Maintenance Rate
 *   Tyre Reserve             = Distance × Tyre Rate
 *   Insurance Reserve        = Distance × Insurance Rate
 *   Depreciation Reserve     = Distance × Depreciation Rate
 *   Total Operating Expenses = sum of all expenses above
 *   Net Booking Revenue      = Booking Amount − Tax
 *   Operating Profit         = Net Booking Revenue − Total Operating Expenses
 *   Agent Commission         = MAX(0, Operating Profit) × Commission % / 100
 *   Retained Profit          = Operating Profit − Agent Commission
 *   Profit Margin (%)        = (Retained Profit / Net Booking Revenue) × 100
 */
export function computeCarCommission(inputs: CarCommissionInputs): CarCommissionResults {
  const {
    bookingAmount,
    distanceKm,
    mileageKmPerL,
    fuelPricePerLitre,
    driverAllowance,
    tollCharges,
    parkingCharges,
    maintenanceReservePerKm,
    tyreReservePerKm,
    insurancePermitReservePerKm,
    depreciationReservePerKm,
    cleaningExpenses,
    otherExpenses,
    overheadAllocation,
    taxAmount,
    agentCommissionPercent,
  } = inputs;

  // Division-by-zero guard: fuel cost is undefined when mileage <= 0.
  const invalidMileage = mileageKmPerL <= 0;
  const safeMileage = invalidMileage ? 1 : mileageKmPerL; // avoid NaN; result flagged invalid

  const fuelCost = (distanceKm / safeMileage) * fuelPricePerLitre;
  const maintenanceReserve = distanceKm * maintenanceReservePerKm;
  const tyreReserve = distanceKm * tyreReservePerKm;
  const insuranceReserve = distanceKm * insurancePermitReservePerKm;
  const depreciationReserve = distanceKm * depreciationReservePerKm;

  const totalOperatingExpenses =
    fuelCost +
    driverAllowance +
    tollCharges +
    parkingCharges +
    maintenanceReserve +
    tyreReserve +
    insuranceReserve +
    depreciationReserve +
    cleaningExpenses +
    otherExpenses +
    overheadAllocation;

  const netBookingRevenue = bookingAmount - taxAmount;
  const operatingProfit = netBookingRevenue - totalOperatingExpenses;
  const agentCommission = Math.max(0, operatingProfit) * (agentCommissionPercent / 100);
  const retainedProfit = operatingProfit - agentCommission;

  const profitMarginPercent =
    netBookingRevenue > 0 ? (retainedProfit / netBookingRevenue) * 100 : 0;

  return {
    fuelCost: invalidMileage ? 0 : fuelCost,
    maintenanceReserve,
    tyreReserve,
    insuranceReserve,
    depreciationReserve,
    totalOperatingExpenses,
    netBookingRevenue,
    operatingProfit,
    agentCommission,
    retainedProfit,
    profitMarginPercent,
    isLoss: operatingProfit < 0,
    invalidMileage,
  };
}

/**
 * Serialize inputs into URL search params for shareable links.
 * Values are rounded to 2 decimals for compact, stable URLs.
 */
export function inputsToSearchParams(inputs: CarCommissionInputs): URLSearchParams {
  const params = new URLSearchParams();
  const set = (key: string, value: number) => {
    const rounded = Math.round(value * 100) / 100;
    if (Number.isFinite(rounded)) params.set(key, String(rounded));
  };
  set('bookingAmount', inputs.bookingAmount);
  set('distanceKm', inputs.distanceKm);
  set('mileageKmPerL', inputs.mileageKmPerL);
  set('fuelPricePerLitre', inputs.fuelPricePerLitre);
  set('driverAllowance', inputs.driverAllowance);
  set('tollCharges', inputs.tollCharges);
  set('parkingCharges', inputs.parkingCharges);
  set('maintenanceReservePerKm', inputs.maintenanceReservePerKm);
  set('tyreReservePerKm', inputs.tyreReservePerKm);
  set('insurancePermitReservePerKm', inputs.insurancePermitReservePerKm);
  set('depreciationReservePerKm', inputs.depreciationReservePerKm);
  set('cleaningExpenses', inputs.cleaningExpenses);
  set('otherExpenses', inputs.otherExpenses);
  set('overheadAllocation', inputs.overheadAllocation);
  set('taxAmount', inputs.taxAmount);
  set('agentCommissionPercent', inputs.agentCommissionPercent);
  return params;
}

/**
 * Rebuild inputs from URL search params. Unknown or invalid params fall back
 * to illustrative defaults. Never throws.
 */
export function searchParamsToInputs(search: string): CarCommissionInputs {
  const params = new URLSearchParams(search);
  const get = (key: keyof CarCommissionInputs, defaultValue: number): number => {
    const raw = params.get(key);
    if (raw === null) return defaultValue;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : defaultValue;
  };
  return {
    bookingAmount: get('bookingAmount', DEFAULT_CAR_COMMISSION_INPUTS.bookingAmount),
    distanceKm: get('distanceKm', DEFAULT_CAR_COMMISSION_INPUTS.distanceKm),
    mileageKmPerL: get('mileageKmPerL', DEFAULT_CAR_COMMISSION_INPUTS.mileageKmPerL),
    fuelPricePerLitre: get('fuelPricePerLitre', DEFAULT_CAR_COMMISSION_INPUTS.fuelPricePerLitre),
    driverAllowance: get('driverAllowance', DEFAULT_CAR_COMMISSION_INPUTS.driverAllowance),
    tollCharges: get('tollCharges', DEFAULT_CAR_COMMISSION_INPUTS.tollCharges),
    parkingCharges: get('parkingCharges', DEFAULT_CAR_COMMISSION_INPUTS.parkingCharges),
    maintenanceReservePerKm: get(
      'maintenanceReservePerKm',
      DEFAULT_CAR_COMMISSION_INPUTS.maintenanceReservePerKm,
    ),
    tyreReservePerKm: get('tyreReservePerKm', DEFAULT_CAR_COMMISSION_INPUTS.tyreReservePerKm),
    insurancePermitReservePerKm: get(
      'insurancePermitReservePerKm',
      DEFAULT_CAR_COMMISSION_INPUTS.insurancePermitReservePerKm,
    ),
    depreciationReservePerKm: get(
      'depreciationReservePerKm',
      DEFAULT_CAR_COMMISSION_INPUTS.depreciationReservePerKm,
    ),
    cleaningExpenses: get('cleaningExpenses', DEFAULT_CAR_COMMISSION_INPUTS.cleaningExpenses),
    otherExpenses: get('otherExpenses', DEFAULT_CAR_COMMISSION_INPUTS.otherExpenses),
    overheadAllocation: get('overheadAllocation', DEFAULT_CAR_COMMISSION_INPUTS.overheadAllocation),
    taxAmount: get('taxAmount', DEFAULT_CAR_COMMISSION_INPUTS.taxAmount),
    agentCommissionPercent: get(
      'agentCommissionPercent',
      DEFAULT_CAR_COMMISSION_INPUTS.agentCommissionPercent,
    ),
  };
}
