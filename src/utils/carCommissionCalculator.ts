/**
 * Samriddhi Travels ���?" Public Vehicle Rental Profitability & Agent Commission Calculator
 *
 * Pure, dependency-free calculation engine. All values are illustrative defaults
 * maintained entirely in the browser. This module never reads from or writes to
 * the Samriddhi TMS database, official commission settings, vehicle cost profiles,
 * bookings, agent ledger, or customer records. Only authenticated administrators
 * may change official defaults through the existing admin system.
 */

export type PricingMode = 'per_day' | 'per_km' | 'per_day_with_km' | 'negotiated_flat' | 'custom_hybrid' | 'fixed_package';
export type CommissionType = 'percentage' | 'fixed' | 'hybrid';
export type GstMode = 'none' | 'exclusive' | 'inclusive';
export type BookingCategory = '' | 'one_way' | 'round_trip' | 'multi_city';

export interface CustomExpense {
  id: string;
  label: string;
  amount: number;
}

export interface CarCommissionInputs {
  /** Informational: vehicle category (e.g. Sedan, SUV, 7-Seater) */
  vehicleCategory: string;
  /** Informational: vehicle model */
  vehicleModel: string;

  /** Journey / route (informational) */
  pickupLocation: string;
  destination: string;
  intermediateStops: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  bookingCategory: BookingCategory;

  /** Number of booking days */
  bookingDays: number;
  /** Total actual/estimated kilometres travelled */
  actualKm: number;
  /** Customer booking amount (actual charged/negotiated). For fixed package this is the package amount. */
  customerBookingAmount: number;
  /** Optional customer-offered total amount for deal evaluation (does not overwrite booking amount). */
  customerOfferAmount: number;
  /** Number of driver nights (independent of booking days) */
  numberOfDriverNights: number;
  /** Tax amount (manual/legacy GST amount) */
  taxAmount: number;
  /** GST percentage (used when gstMode is not none) */
  gstPercent: number;
  /** GST mode */
  gstMode: GstMode;
  /** Advance received from customer (never subtracted from revenue / never added to expenses) */
  advanceReceived: number;
  /** Refundable deposit (excluded from revenue/profit) */
  refundableDeposit: number;
  /** Number of vehicles */
  numberOfVehicles: number;

  /** How the standard/reference price is calculated */
  pricingMode: PricingMode;
  /** Daily rental rate (INR/day/vehicle) */
  dailyRentalRate: number;
  /** Included KM per day */
  includedKmPerDay: number;
  /** Minimum KM per day for per-km minimum billing rule */
  minimumKmPerDay: number;
  /** Extra KM rate (INR/KM) */
  extraKmRate: number;
  /** Per KM rate (INR/KM) for per-km pricing */
  perKmRate: number;
  /** Minimum booking charge */
  minimumBookingCharge: number;
  /** Additional charges (flat) */
  additionalCharges: number;
  /** Discounts (flat) */
  discounts: number;
  /** Fixed package amount (used when pricingMode is fixed_package; falls back to customerBookingAmount) */
  fixedPackageAmount: number;
  /** Package inclusions (informational) */
  packageInclusions: string;

  /** Fuel type label */
  fuelType: string;
  /** Vehicle mileage (KM per litre) */
  mileageKmPerL: number;
  /** Fuel price per litre (INR) */
  fuelPricePerLitre: number;
  /** If true, use manualFuelCost instead of calculated fuel cost */
  useManualFuelCost: boolean;
  /** Manual fuel cost override */
  manualFuelCost: number;

  /** Driver daily allowance (INR/day) */
  driverDailyAllowance: number;
  /** Driver night charge (INR/night) */
  driverNightCharge: number;
  /** Number of driver nights for night charge calculation */
  driverNightCount: number;
  /** Driver food expenses (flat) */
  driverFoodExpenses: number;
  /** Driver accommodation (flat) */
  driverAccommodation: number;
  /** Driver overtime (flat) */
  driverOvertime: number;
  /** Other driver expenses (flat) */
  otherDriverExpenses: number;
  /** If true, driver daily allowance is already included in rental rate (avoid double count) */
  driverAllowanceIncludedInRental: boolean;

  /** Toll charges (flat) */
  tollCharges: number;
  /** Parking charges (flat) */
  parkingCharges: number;
  /** State permits (flat) */
  statePermits: number;
  /** Cleaning expenses (flat) */
  cleaningExpenses: number;
  /** Repairs (flat) */
  repairs: number;
  /** Other miscellaneous expenses (flat) */
  otherExpenses: number;
  /** Overhead allocation (flat) */
  overheadAllocation: number;

  /** Maintenance reserve per KM */
  maintenanceReservePerKm: number;
  /** Tyre reserve per KM */
  tyreReservePerKm: number;
  /** Insurance/permit reserve per KM */
  insurancePermitReservePerKm: number;
  /** Depreciation reserve per KM */
  depreciationReservePerKm: number;

  /** Insurance reserve per trip (flat allocation) */
  insuranceReservePerTrip: number;
  /** Fitness & permit expenses (flat allocation) */
  fitnessPermitExpenses: number;
  /** Road tax allocation (flat) */
  roadTaxAllocation: number;

  /** Custom additional expense rows */
  customExpenses: CustomExpense[];

  /** Commission type */
  commissionType: CommissionType;
  /** Agent commission percentage of operating profit (%) */
  agentCommissionPercent: number;
  /** Fixed commission amount (INR) */
  fixedCommissionAmount: number;

  /** Target profit margin for suggested price (%) */
  targetProfitMarginPercent: number;
  /** Minimum acceptable margin (%) */
  minimumAcceptableMarginPercent: number;
  /** Opening quotation margin (%) */
  openingQuotationMarginPercent: number;

  /** Minimum desired profit per booking day (INR/day) - simplified deal calculator */
  minimumTargetProfitPerDay: number;
  /** Negotiation buffer percent added on top of minimum target price for suggested opening quote (%) */
  negotiationBufferPercent: number;
}

export interface CarCommissionResults {
  // Booking/pricing breakdown
  bookingDays: number;
  actualKm: number;
  billableKm: number;
  includedKm: number;
  extraKm: number;
  unusedKm: number;
  numberOfVehicles: number;

  // Revenue / pricing
  standardEstimatedPrice: number;
  customerBookingAmount: number;
  customerOfferAmount: number;
  effectiveDealAmount: number;
  customerOfferDifference: number; // standardEstimatedPrice - effectiveDealAmount
  baseRentalRevenue: number;
  extraKmRevenue: number;
  subtotalBeforeGst: number;
  gstAmount: number;
  totalCustomerPayable: number;
  advanceReceived: number;
  outstandingBalance: number;
  netBookingRevenue: number; // net operating revenue (ex-GST), backward compat

  // Expenses
  fuelCost: number;
  fuelCostCalculated: number;
  driverDailyAllowanceCost: number;
  driverNightChargeCost: number;
  driverOtherCost: number;
  totalDriverCost: number;
  tollCharges: number;
  parkingCharges: number;
  statePermits: number;
  maintenanceReserve: number;
  tyreReserve: number;
  insuranceReserve: number;
  depreciationReserve: number;
  fitnessPermitExpenses: number;
  roadTaxAllocation: number;
  cleaningExpenses: number;
  repairs: number;
  otherExpenses: number;
  overheadAllocation: number;
  customExpensesTotal: number;
  totalFuelExpense: number;
  totalDriverExpense: number;
  totalTripExpense: number;
  totalMaintenanceOwnershipExpense: number;
  totalOtherExpense: number;
  totalOperatingExpenses: number;

  // Profit / commission
  operatingProfit: number;
  agentCommission: number;
  retainedProfit: number;
  profitMarginPercent: number;
  isLoss: boolean;
  invalidMileage: boolean;

  // Metrics
  revenuePerDay: number;
  revenuePerKm: number;
  costPerKm: number;

  // Suggested pricing / deal evaluation
  breakEvenCustomerPrice: number;
  minimumAcceptablePrice: number;
  suggestedCustomerPrice: number;
  suggestedOpeningQuotation: number;
  suggestedPriceDifference: number;
  offerProfit: number;
  offerRetainedProfit: number;
  offerDifferenceFromTarget: number;
  recommendedAction: 'Accept' | 'Negotiate' | 'Requote';

  // Simplified deal-profitability (prompt spec)
  extraKmChargeBenchmark: number;
  totalDriverAllowanceCost: number;
  totalDriverNightExpense: number;
  maintenanceCost: number;
  minimumTargetProfit: number;
  minimumRequiredPrice: number;
  actualProfit: number;
  profitPerDay: number;
  profitDifferenceFromTarget: number;
  breakEvenPrice: number;
  minimumTargetPrice: number;
  suggestedOpeningQuote: number;
  dealStatus: 'loss_making' | 'below_target' | 'target_achieved' | 'above_target';
  dealRecommendation: 'ACCEPT' | 'NEGOTIATE' | 'REQUOTE';
  targetProfitPerDay: number;
}

export const DEFAULT_CAR_COMMISSION_INPUTS: CarCommissionInputs = {
  vehicleCategory: '7-Seater',
  vehicleModel: '',

  pickupLocation: '',
  destination: '',
  intermediateStops: '',
  startDate: '',
  startTime: '',
  endDate: '',
  endTime: '',
  bookingCategory: '',

  bookingDays: 1,
  actualKm: 0,
  customerBookingAmount: 0,
  customerOfferAmount: 0,
  numberOfDriverNights: 0,
  taxAmount: 0,
  gstPercent: 0,
  gstMode: 'none',
  advanceReceived: 0,
  refundableDeposit: 0,
  numberOfVehicles: 1,

  pricingMode: 'per_day',
  dailyRentalRate: 2500,
  includedKmPerDay: 250,
  minimumKmPerDay: 250,
  extraKmRate: 15,
  perKmRate: 15,
  minimumBookingCharge: 0,
  additionalCharges: 0,
  discounts: 0,
  fixedPackageAmount: 0,
  packageInclusions: '',

  fuelType: 'Diesel',
  mileageKmPerL: 18,
  fuelPricePerLitre: 100,
  useManualFuelCost: false,
  manualFuelCost: 0,

  driverDailyAllowance: 500,
  driverNightCharge: 300,
  driverNightCount: 0,
  driverFoodExpenses: 0,
  driverAccommodation: 0,
  driverOvertime: 0,
  otherDriverExpenses: 0,
  driverAllowanceIncludedInRental: false,

  tollCharges: 0,
  parkingCharges: 0,
  statePermits: 0,
  cleaningExpenses: 0,
  repairs: 0,
  otherExpenses: 0,
  overheadAllocation: 0,

  maintenanceReservePerKm: 2,
  tyreReservePerKm: 0,
  insurancePermitReservePerKm: 0,
  depreciationReservePerKm: 0,

  insuranceReservePerTrip: 0,
  fitnessPermitExpenses: 0,
  roadTaxAllocation: 0,

  customExpenses: [],

  commissionType: 'percentage',
  agentCommissionPercent: 10,
  fixedCommissionAmount: 0,

  targetProfitMarginPercent: 20,
  minimumAcceptableMarginPercent: 10,
  openingQuotationMarginPercent: 25,

  minimumTargetProfitPerDay: 1500,
  negotiationBufferPercent: 10,
};

/** Booking-specific fields preserved when switching vehicle profiles. */
export const BOOKING_FIELD_KEYS = [
  'pickupLocation',
  'destination',
  'intermediateStops',
  'startDate',
  'startTime',
  'endDate',
  'endTime',
  'bookingCategory',
  'bookingDays',
  'actualKm',
  'customerBookingAmount',
  'customerOfferAmount',
  'fixedPackageAmount',
  'numberOfDriverNights',
  'driverNightCount',
  'taxAmount',
  'gstPercent',
  'gstMode',
  'advanceReceived',
  'refundableDeposit',
  'numberOfVehicles',
  'tollCharges',
  'parkingCharges',
  'statePermits',
  'driverFoodExpenses',
  'driverAccommodation',
  'driverOvertime',
  'otherDriverExpenses',
  'cleaningExpenses',
  'repairs',
  'otherExpenses',
  'additionalCharges',
  'discounts',
  'customExpenses',
  'packageInclusions',
] as const satisfies ReadonlyArray<keyof CarCommissionInputs>;

export type BookingFieldKey = (typeof BOOKING_FIELD_KEYS)[number];

export interface VehicleProfile {
  id: string;
  name: string;
  defaults: Partial<CarCommissionInputs>;
  builtIn?: boolean;
}

export const BUILT_IN_VEHICLE_PROFILES: VehicleProfile[] = [
  {
    id: '7-seater-default',
    name: '7-Seater (Illustrative)',
    builtIn: true,
    defaults: {
      vehicleCategory: '7-Seater', vehicleModel: '', pricingMode: 'per_day',
      dailyRentalRate: 2500, includedKmPerDay: 250, minimumKmPerDay: 250, extraKmRate: 15, perKmRate: 15, minimumBookingCharge: 0,
      mileageKmPerL: 12, fuelPricePerLitre: 100, fuelType: 'Diesel',
      driverDailyAllowance: 500, driverNightCharge: 300, driverAllowanceIncludedInRental: false,
      maintenanceReservePerKm: 2, tyreReservePerKm: 0.75, insurancePermitReservePerKm: 1, depreciationReservePerKm: 2,
      overheadAllocation: 200, cleaningExpenses: 100, repairs: 0, otherExpenses: 0,
      insuranceReservePerTrip: 0, fitnessPermitExpenses: 0, roadTaxAllocation: 0,
      commissionType: 'percentage', agentCommissionPercent: 7, fixedCommissionAmount: 0,
      targetProfitMarginPercent: 20, minimumAcceptableMarginPercent: 10, openingQuotationMarginPercent: 25,
      gstPercent: 0, gstMode: 'none',
      bookingDays: 1, actualKm: 0, customerBookingAmount: 0, customerOfferAmount: 0, fixedPackageAmount: 0,
      numberOfDriverNights: 0, driverNightCount: 0,
      tollCharges: 0, parkingCharges: 0, statePermits: 0, taxAmount: 0, advanceReceived: 0, refundableDeposit: 0, additionalCharges: 0, discounts: 0,
      customExpenses: [],
    },
  },
  {
    id: 'sedan-illustrative',
    name: 'Sedan (Illustrative)',
    builtIn: true,
    defaults: {
      vehicleCategory: 'Sedan', vehicleModel: '', pricingMode: 'per_day',
      dailyRentalRate: 1800, includedKmPerDay: 200, minimumKmPerDay: 200, extraKmRate: 12, perKmRate: 12, minimumBookingCharge: 0,
      mileageKmPerL: 16, fuelPricePerLitre: 100, fuelType: 'Diesel',
      driverDailyAllowance: 400, driverNightCharge: 300, driverAllowanceIncludedInRental: false,
      maintenanceReservePerKm: 1.2, tyreReservePerKm: 0.5, insurancePermitReservePerKm: 0.8, depreciationReservePerKm: 1.5,
      overheadAllocation: 150, cleaningExpenses: 100, repairs: 0, otherExpenses: 0,
      insuranceReservePerTrip: 0, fitnessPermitExpenses: 0, roadTaxAllocation: 0,
      commissionType: 'percentage', agentCommissionPercent: 7, fixedCommissionAmount: 0,
      targetProfitMarginPercent: 20, minimumAcceptableMarginPercent: 10, openingQuotationMarginPercent: 25,
      gstPercent: 0, gstMode: 'none',
      bookingDays: 1, actualKm: 0, customerBookingAmount: 0, customerOfferAmount: 0, fixedPackageAmount: 0,
      numberOfDriverNights: 0, driverNightCount: 0,
      tollCharges: 0, parkingCharges: 0, statePermits: 0, taxAmount: 0, advanceReceived: 0, refundableDeposit: 0, additionalCharges: 0, discounts: 0,
      customExpenses: [],
    },
  },
  {
    id: 'suv-illustrative',
    name: 'SUV / Innova (Illustrative)',
    builtIn: true,
    defaults: {
      vehicleCategory: 'SUV', vehicleModel: '', pricingMode: 'per_day',
      dailyRentalRate: 3200, includedKmPerDay: 250, minimumKmPerDay: 250, extraKmRate: 16, perKmRate: 16, minimumBookingCharge: 0,
      mileageKmPerL: 10, fuelPricePerLitre: 100, fuelType: 'Diesel',
      driverDailyAllowance: 500, driverNightCharge: 300, driverAllowanceIncludedInRental: false,
      maintenanceReservePerKm: 2.5, tyreReservePerKm: 1, insurancePermitReservePerKm: 1.2, depreciationReservePerKm: 2.5,
      overheadAllocation: 250, cleaningExpenses: 150, repairs: 0, otherExpenses: 0,
      insuranceReservePerTrip: 0, fitnessPermitExpenses: 0, roadTaxAllocation: 0,
      commissionType: 'percentage', agentCommissionPercent: 7, fixedCommissionAmount: 0,
      targetProfitMarginPercent: 20, minimumAcceptableMarginPercent: 10, openingQuotationMarginPercent: 25,
      gstPercent: 0, gstMode: 'none',
      bookingDays: 1, actualKm: 0, customerBookingAmount: 0, customerOfferAmount: 0, fixedPackageAmount: 0,
      numberOfDriverNights: 0, driverNightCount: 0,
      tollCharges: 0, parkingCharges: 0, statePermits: 0, taxAmount: 0, advanceReceived: 0, refundableDeposit: 0, additionalCharges: 0, discounts: 0,
      customExpenses: [],
    },
  },
];

/** Apply a vehicle profile to inputs. Preserves booking-specific fields by default. */
export function applyVehicleProfile(
  current: CarCommissionInputs,
  profile: VehicleProfile,
  options?: { preserveBookingInfo?: boolean },
): CarCommissionInputs {
  const preserveBookingInfo = options?.preserveBookingInfo !== false;
  const merged: CarCommissionInputs = { ...current, ...profile.defaults } as CarCommissionInputs;
  if (preserveBookingInfo) {
    for (const key of BOOKING_FIELD_KEYS) (merged as any)[key] = (current as any)[key];
  }
  merged.numberOfDriverNights = merged.driverNightCount;
  return sanitizeCarCommissionInputs(merged as unknown as Partial<CarCommissionInputs> & Record<string, unknown>);
}

/** Fresh calculation from a profile: booking info zeroed, profile rates applied. */
export function freshInputsFromProfile(profile: VehicleProfile): CarCommissionInputs {
  const merged = { ...DEFAULT_CAR_COMMISSION_INPUTS, ...profile.defaults } as CarCommissionInputs;
  merged.actualKm = 0;
  merged.customerBookingAmount = 0;
  merged.customerOfferAmount = 0;
  merged.fixedPackageAmount = 0;
  merged.tollCharges = 0;
  merged.parkingCharges = 0;
  merged.statePermits = 0;
  merged.driverNightCount = 0;
  merged.numberOfDriverNights = 0;
  merged.taxAmount = 0;
  merged.advanceReceived = 0;
  merged.refundableDeposit = 0;
  merged.additionalCharges = 0;
  merged.discounts = 0;
  merged.driverFoodExpenses = 0;
  merged.driverAccommodation = 0;
  merged.driverOvertime = 0;
  merged.otherDriverExpenses = 0;
  merged.repairs = 0;
  merged.customExpenses = [];
  merged.pickupLocation = '';
  merged.destination = '';
  merged.intermediateStops = '';
  merged.startDate = '';
  merged.startTime = '';
  merged.endDate = '';
  merged.endTime = '';
  merged.bookingCategory = '';
  merged.packageInclusions = '';
  merged.useManualFuelCost = false;
  merged.manualFuelCost = 0;
  if (merged.bookingDays <= 0) merged.bookingDays = 1;
  return sanitizeCarCommissionInputs(merged as unknown as Partial<CarCommissionInputs> & Record<string, unknown>);
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function sanitizeAmount(value: unknown, fallback = 0): number {
  const n = toFiniteNumber(value);
  if (n === null || n < 0) return fallback;
  return n;
}

function sanitizeString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function sanitizeBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

function sanitizePricingMode(value: unknown): PricingMode {
  const allowed: PricingMode[] = ['per_day', 'per_km', 'per_day_with_km', 'negotiated_flat', 'custom_hybrid', 'fixed_package'];
  return typeof value === 'string' && (allowed as string[]).includes(value) ? (value as PricingMode) : DEFAULT_CAR_COMMISSION_INPUTS.pricingMode;
}

function sanitizeCommissionType(value: unknown): CommissionType {
  const allowed: CommissionType[] = ['percentage', 'fixed', 'hybrid'];
  return typeof value === 'string' && (allowed as string[]).includes(value) ? (value as CommissionType) : DEFAULT_CAR_COMMISSION_INPUTS.commissionType;
}

function sanitizeGstMode(value: unknown): GstMode {
  const allowed: GstMode[] = ['none', 'exclusive', 'inclusive'];
  return typeof value === 'string' && (allowed as string[]).includes(value) ? (value as GstMode) : DEFAULT_CAR_COMMISSION_INPUTS.gstMode;
}

function sanitizeBookingCategory(value: unknown): BookingCategory {
  const allowed: BookingCategory[] = ['', 'one_way', 'round_trip', 'multi_city'];
  return typeof value === 'string' && (allowed as string[]).includes(value) ? (value as BookingCategory) : DEFAULT_CAR_COMMISSION_INPUTS.bookingCategory;
}

function sanitizeCustomExpenses(value: unknown): CustomExpense[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x) => x && typeof x === 'object')
    .map((x: any, idx) => ({
      id: typeof x.id === 'string' && x.id ? x.id : `ce-${idx + 1}`,
      label: typeof x.label === 'string' ? x.label : '',
      amount: sanitizeAmount(x.amount, 0),
    }));
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Public: round to 2 decimals for display/storage safety. */
export function roundMoney(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return round2(n);
}

/**
 * Sanitize a full inputs object. Guarantees every field is safe.
 * Accepts legacy field names for backward compatibility with older shared URLs.
 */
export function sanitizeCarCommissionInputs(raw: Partial<CarCommissionInputs> & Record<string, unknown>): CarCommissionInputs {
  const d = DEFAULT_CAR_COMMISSION_INPUTS;
  const has = (key: string) => Object.prototype.hasOwnProperty.call(raw, key) && (raw as any)[key] !== undefined;
  const pick = (key: keyof CarCommissionInputs, fallback: number): number => {
    if (!has(key as string)) return fallback;
    return sanitizeAmount((raw as any)[key], 0);
  };
  // Legacy mappings
  const legacyBookingAmount = toFiniteNumber((raw as any).bookingAmount);
  const legacyDistanceKm = toFiniteNumber((raw as any).distanceKm);
  const legacyDriverAllowance = toFiniteNumber((raw as any).driverAllowance);

  const actualKm = has('actualKm')
    ? sanitizeAmount((raw as any).actualKm, 0)
    : (legacyDistanceKm !== null ? sanitizeAmount(legacyDistanceKm, 0) : d.actualKm);

  const resolvedBookingDays = has('bookingDays') ? sanitizeAmount((raw as any).bookingDays, 0) : d.bookingDays;

  const customerBookingAmount = has('customerBookingAmount')
    ? sanitizeAmount((raw as any).customerBookingAmount, 0)
    : (legacyBookingAmount !== null ? sanitizeAmount(legacyBookingAmount, 0) : d.customerBookingAmount);

  const driverDailyAllowance = has('driverDailyAllowance')
    ? sanitizeAmount((raw as any).driverDailyAllowance, 0)
    : (legacyDriverAllowance !== null ? sanitizeAmount(legacyDriverAllowance, 0) : d.driverDailyAllowance);

  const numberOfDriverNights = has('numberOfDriverNights')
    ? sanitizeAmount((raw as any).numberOfDriverNights, 0)
    : (has('driverNightCount') ? sanitizeAmount((raw as any).driverNightCount, 0) : d.numberOfDriverNights);
  const driverNightCount = has('driverNightCount')
    ? sanitizeAmount((raw as any).driverNightCount, 0)
    : (has('numberOfDriverNights') ? sanitizeAmount((raw as any).numberOfDriverNights, 0) : d.driverNightCount);

  const _numVehiclesRaw = has('numberOfVehicles') ? sanitizeAmount((raw as any).numberOfVehicles, 1) : d.numberOfVehicles;
  void _numVehiclesRaw;

  return {
    vehicleCategory: sanitizeString(raw.vehicleCategory, d.vehicleCategory),
    vehicleModel: sanitizeString(raw.vehicleModel, d.vehicleModel),

    pickupLocation: sanitizeString(raw.pickupLocation, d.pickupLocation),
    destination: sanitizeString(raw.destination, d.destination),
    intermediateStops: sanitizeString(raw.intermediateStops, d.intermediateStops),
    startDate: sanitizeString(raw.startDate, d.startDate),
    startTime: sanitizeString(raw.startTime, d.startTime),
    endDate: sanitizeString(raw.endDate, d.endDate),
    endTime: sanitizeString(raw.endTime, d.endTime),
    bookingCategory: has('bookingCategory') ? sanitizeBookingCategory(raw.bookingCategory) : d.bookingCategory,

    bookingDays: resolvedBookingDays,
    actualKm,
    customerBookingAmount,
    customerOfferAmount: pick('customerOfferAmount', d.customerOfferAmount),
    numberOfDriverNights,
    taxAmount: pick('taxAmount', d.taxAmount),
    gstPercent: pick('gstPercent', d.gstPercent),
    gstMode: has('gstMode') ? sanitizeGstMode(raw.gstMode) : d.gstMode,
    advanceReceived: pick('advanceReceived', d.advanceReceived),
    refundableDeposit: pick('refundableDeposit', d.refundableDeposit),
    numberOfVehicles: 1,

    pricingMode: has('pricingMode') ? sanitizePricingMode(raw.pricingMode) : d.pricingMode,
    dailyRentalRate: pick('dailyRentalRate', d.dailyRentalRate),
    includedKmPerDay: pick('includedKmPerDay', d.includedKmPerDay),
    minimumKmPerDay: has('minimumKmPerDay') ? sanitizeAmount((raw as any).minimumKmPerDay, 0) : (has('includedKmPerDay') ? sanitizeAmount((raw as any).includedKmPerDay, 0) : d.minimumKmPerDay),
    extraKmRate: pick('extraKmRate', d.extraKmRate),
    perKmRate: pick('perKmRate', d.perKmRate),
    minimumBookingCharge: pick('minimumBookingCharge', d.minimumBookingCharge),
    additionalCharges: pick('additionalCharges', d.additionalCharges),
    discounts: pick('discounts', d.discounts),
    fixedPackageAmount: pick('fixedPackageAmount', d.fixedPackageAmount),
    packageInclusions: sanitizeString(raw.packageInclusions, d.packageInclusions),

    fuelType: sanitizeString(raw.fuelType, d.fuelType),
    mileageKmPerL: pick('mileageKmPerL', d.mileageKmPerL),
    fuelPricePerLitre: pick('fuelPricePerLitre', d.fuelPricePerLitre),
    useManualFuelCost: has('useManualFuelCost') ? sanitizeBoolean(raw.useManualFuelCost, d.useManualFuelCost) : d.useManualFuelCost,
    manualFuelCost: pick('manualFuelCost', d.manualFuelCost),

    driverDailyAllowance,
    driverNightCharge: pick('driverNightCharge', d.driverNightCharge),
    driverNightCount,
    driverFoodExpenses: pick('driverFoodExpenses', d.driverFoodExpenses),
    driverAccommodation: pick('driverAccommodation', d.driverAccommodation),
    driverOvertime: pick('driverOvertime', d.driverOvertime),
    otherDriverExpenses: pick('otherDriverExpenses', d.otherDriverExpenses),
    driverAllowanceIncludedInRental: has('driverAllowanceIncludedInRental')
      ? sanitizeBoolean(raw.driverAllowanceIncludedInRental, d.driverAllowanceIncludedInRental)
      : d.driverAllowanceIncludedInRental,

    tollCharges: pick('tollCharges', d.tollCharges),
    parkingCharges: pick('parkingCharges', d.parkingCharges),
    statePermits: pick('statePermits', d.statePermits),
    cleaningExpenses: pick('cleaningExpenses', d.cleaningExpenses),
    repairs: pick('repairs', d.repairs),
    otherExpenses: pick('otherExpenses', d.otherExpenses),
    overheadAllocation: pick('overheadAllocation', d.overheadAllocation),

    maintenanceReservePerKm: pick('maintenanceReservePerKm', d.maintenanceReservePerKm),
    tyreReservePerKm: pick('tyreReservePerKm', d.tyreReservePerKm),
    insurancePermitReservePerKm: pick('insurancePermitReservePerKm', d.insurancePermitReservePerKm),
    depreciationReservePerKm: pick('depreciationReservePerKm', d.depreciationReservePerKm),

    insuranceReservePerTrip: pick('insuranceReservePerTrip', d.insuranceReservePerTrip),
    fitnessPermitExpenses: pick('fitnessPermitExpenses', d.fitnessPermitExpenses),
    roadTaxAllocation: pick('roadTaxAllocation', d.roadTaxAllocation),

    customExpenses: has('customExpenses') ? sanitizeCustomExpenses((raw as any).customExpenses) : d.customExpenses.map((x) => ({ ...x })),

    commissionType: has('commissionType') ? sanitizeCommissionType(raw.commissionType) : d.commissionType,
    agentCommissionPercent: pick('agentCommissionPercent', d.agentCommissionPercent),
    fixedCommissionAmount: pick('fixedCommissionAmount', d.fixedCommissionAmount),

    targetProfitMarginPercent: pick('targetProfitMarginPercent', d.targetProfitMarginPercent),
    minimumAcceptableMarginPercent: pick('minimumAcceptableMarginPercent', d.minimumAcceptableMarginPercent),
    openingQuotationMarginPercent: pick('openingQuotationMarginPercent', d.openingQuotationMarginPercent),

    minimumTargetProfitPerDay: pick('minimumTargetProfitPerDay', d.minimumTargetProfitPerDay),
    negotiationBufferPercent: pick('negotiationBufferPercent', d.negotiationBufferPercent),
  };
}

function computeStandardEstimatedPrice(i: CarCommissionInputs): { standard: number; baseRental: number; extraKmRevenue: number; includedKm: number; extraKm: number; unusedKm: number; billableKm: number } {
  const days = Math.max(0, i.bookingDays);
  const km = Math.max(0, i.actualKm);
  const vehicles = 1;
  const includedKm = days * Math.max(0, i.includedKmPerDay);
  const minKm = days * Math.max(0, i.minimumKmPerDay);
  // Billable KM rule: for per_km mode apply min km/day; also used as reference. Do not apply to fixed package.
  const billableKmForPerKm = Math.max(km, minKm);
  const extraKm = Math.max(0, km - includedKm);
  const unusedKm = Math.max(0, includedKm - km);

  let baseRental = 0;
  let extraKmRevenue = 0;
  let standard = 0;

  switch (i.pricingMode) {
    case 'per_day':
      baseRental = days * i.dailyRentalRate;
      standard = baseRental;
      break;
    case 'per_km':
      baseRental = billableKmForPerKm * i.perKmRate;
      standard = baseRental;
      break;
    case 'per_day_with_km':
      baseRental = days * i.dailyRentalRate;
      extraKmRevenue = extraKm * i.extraKmRate;
      standard = baseRental + extraKmRevenue;
      break;
    case 'negotiated_flat':
      // Reference standard: show what per-day-with-km would suggest, but do NOT use as revenue.
      baseRental = days * i.dailyRentalRate;
      extraKmRevenue = extraKm * i.extraKmRate;
      standard = baseRental + extraKmRevenue;
      break;
    case 'custom_hybrid':
      baseRental = (days * i.dailyRentalRate) + (km * i.perKmRate);
      extraKmRevenue = extraKm * i.extraKmRate;
      standard = baseRental + extraKmRevenue;
      break;
    case 'fixed_package': {
      const pkg = i.fixedPackageAmount > 0 ? i.fixedPackageAmount : i.customerBookingAmount;
      baseRental = pkg;
      standard = pkg;
      break;
    }
    default:
      baseRental = days * i.dailyRentalRate;
      extraKmRevenue = extraKm * i.extraKmRate;
      standard = baseRental + extraKmRevenue;
  }

  standard = standard * vehicles;
  baseRental = baseRental * vehicles;
  extraKmRevenue = extraKmRevenue * vehicles;

  standard = Math.max(0, standard);
  const billableKm = i.pricingMode === 'per_km' ? billableKmForPerKm : km;
  return { standard, baseRental, extraKmRevenue, includedKm, extraKm, unusedKm, billableKm };
}

function computeGst(subtotalBeforeGst: number, i: CarCommissionInputs): { gstAmount: number; totalCustomerPayable: number; taxableSubtotal: number } {
  const pct = Math.max(0, i.gstPercent);
  if (i.gstMode === 'exclusive' && pct > 0) {
    const gst = subtotalBeforeGst * (pct / 100);
    return { gstAmount: gst, totalCustomerPayable: subtotalBeforeGst + gst, taxableSubtotal: subtotalBeforeGst };
  }
  if (i.gstMode === 'inclusive' && pct > 0) {
    const taxable = subtotalBeforeGst / (1 + pct / 100);
    const gst = subtotalBeforeGst - taxable;
    // subtotalBeforeGst was passed as the gross inclusive amount in this mode? No - we want to be explicit.
    // We'll handle inclusive at call site by passing gross; here we interpret first arg as gross when inclusive.
    return { gstAmount: gst, totalCustomerPayable: subtotalBeforeGst, taxableSubtotal: taxable };
  }
  // none: use manual taxAmount as GST (legacy)
  const gst = Math.max(0, i.taxAmount);
  return { gstAmount: gst, totalCustomerPayable: subtotalBeforeGst + gst, taxableSubtotal: subtotalBeforeGst };
}

function computeSuggestedPriceForMargin(
  totalOperatingExpenses: number,
  taxAmount: number,
  refundableDeposit: number,
  targetMarginPercent: number,
  commissionType: CommissionType,
  agentCommissionPercent: number,
  fixedCommissionAmount: number,
  vehicles: number,
): number {
  const targetMargin = Math.max(0, Math.min(99.99, targetMarginPercent)) / 100;
  let suggestedNetRevenue = totalOperatingExpenses; // fallback
  if (commissionType === 'percentage') {
    const pct = Math.max(0, agentCommissionPercent) / 100;
    const denom = (1 - pct) - targetMargin;
    if (denom > 0.0001) {
      suggestedNetRevenue = (totalOperatingExpenses * (1 - pct)) / denom;
    } else {
      const denom2 = 1 - targetMargin;
      suggestedNetRevenue = denom2 > 0.0001 ? (totalOperatingExpenses / denom2) : totalOperatingExpenses;
    }
  } else if (commissionType === 'fixed') {
    const fixed = fixedCommissionAmount * vehicles;
    const denom = 1 - targetMargin;
    suggestedNetRevenue = denom > 0.0001 ? (totalOperatingExpenses + fixed) / denom : (totalOperatingExpenses + fixed);
  } else {
    const pct = Math.max(0, agentCommissionPercent) / 100;
    const fixed = fixedCommissionAmount * vehicles;
    const denom = (1 - pct) - targetMargin;
    if (denom > 0.0001) {
      suggestedNetRevenue = (totalOperatingExpenses * (1 - pct) + fixed) / denom;
    } else {
      const denom2 = 1 - targetMargin;
      suggestedNetRevenue = denom2 > 0.0001 ? ((totalOperatingExpenses + fixed) / denom2) : (totalOperatingExpenses + fixed);
    }
  }
  if (!Number.isFinite(suggestedNetRevenue) || suggestedNetRevenue < 0) suggestedNetRevenue = totalOperatingExpenses;
  return suggestedNetRevenue + taxAmount + refundableDeposit;
}

/**
 * Core financial calculation. Pure function ���?" no side effects, no database access.
 */
export function computeCarCommission(rawInputs: CarCommissionInputs): CarCommissionResults {
  const i = sanitizeCarCommissionInputs(rawInputs as unknown as Partial<CarCommissionInputs> & Record<string, unknown>);

  const days = Math.max(0, i.bookingDays);
  const km = Math.max(0, i.actualKm);
  const vehicles = 1;

  const { standard, baseRental, extraKmRevenue, includedKm, extraKm, unusedKm, billableKm } = computeStandardEstimatedPrice(i);

  const customerBookingAmount = Math.max(0, i.customerBookingAmount);
  const customerOfferAmount = Math.max(0, i.customerOfferAmount);
  const effectiveDealAmount = customerOfferAmount > 0 ? customerOfferAmount : customerBookingAmount;

  // Revenue / GST
  // Use effective deal amount (offer if provided, else booking amount) as the revenue base.
  let subtotalBeforeGst = 0;
  let gstAmount = 0;
  let totalCustomerPayable = 0;

  // Determine the revenue base (what the customer pays before GST/tax treatment)
  const revenueBase = effectiveDealAmount;

  if (i.gstMode === 'exclusive' && i.gstPercent > 0) {
    subtotalBeforeGst = revenueBase;
    gstAmount = subtotalBeforeGst * (i.gstPercent / 100);
    totalCustomerPayable = subtotalBeforeGst + gstAmount;
  } else if (i.gstMode === 'inclusive' && i.gstPercent > 0) {
    totalCustomerPayable = revenueBase;
    subtotalBeforeGst = i.gstPercent > 0 ? totalCustomerPayable / (1 + i.gstPercent / 100) : totalCustomerPayable;
    gstAmount = totalCustomerPayable - subtotalBeforeGst;
  } else {
    // Legacy/manual: taxAmount is GST/tax amount; subtotal is amount minus tax minus deposit
    gstAmount = Math.max(0, i.taxAmount);
    subtotalBeforeGst = revenueBase - Math.max(0, i.taxAmount) - Math.max(0, i.refundableDeposit);
    // Keep legacy-compatible net revenue behavior (can be negative only if bad input; clamp at 0 for safety in totals)
    totalCustomerPayable = revenueBase; // as entered
    // but for display, total payable is the customer amount; outstanding uses this.
    // ensure subtotal not NaN
    if (!Number.isFinite(subtotalBeforeGst)) subtotalBeforeGst = 0;
  }

  // Net operating revenue (ex-GST). For legacy mode this matches previous netBookingRevenue.
  const netBookingRevenue = subtotalBeforeGst;

  // Fuel
  const invalidMileage = i.mileageKmPerL <= 0;
  const safeMileage = invalidMileage ? 1 : i.mileageKmPerL;
  const fuelCostCalculated = invalidMileage ? 0 : (km / safeMileage) * i.fuelPricePerLitre * vehicles;
  const fuelCost = i.useManualFuelCost ? Math.max(0, i.manualFuelCost) * vehicles : fuelCostCalculated;

  // Driver
  const driverDailyAllowanceCost = i.driverAllowanceIncludedInRental ? 0 : i.driverDailyAllowance * days * vehicles;
  const driverNightChargeCost = i.driverNightCharge * Math.max(0, i.driverNightCount) * vehicles;
  const driverOtherCost = (i.driverFoodExpenses + i.driverAccommodation + i.driverOvertime + i.otherDriverExpenses) * vehicles;
  const totalDriverCost = driverDailyAllowanceCost + driverNightChargeCost + driverOtherCost;

  // Per-km reserves (use actual KM)
  const maintenanceReserve = km * i.maintenanceReservePerKm * vehicles;
  const tyreReserve = km * i.tyreReservePerKm * vehicles;
  const insuranceReserve = (km * i.insurancePermitReservePerKm * vehicles) + (i.insuranceReservePerTrip * vehicles);
  const depreciationReserve = km * i.depreciationReservePerKm * vehicles;

  // Flat/allocations (per vehicle)
  const tollCharges = i.tollCharges * vehicles;
  const parkingCharges = i.parkingCharges * vehicles;
  const statePermits = i.statePermits * vehicles;
  const cleaningExpenses = i.cleaningExpenses * vehicles;
  const repairs = i.repairs * vehicles;
  const otherExpenses = i.otherExpenses * vehicles;
  const overheadAllocation = i.overheadAllocation * vehicles;
  const fitnessPermitExpenses = i.fitnessPermitExpenses * vehicles;
  const roadTaxAllocation = i.roadTaxAllocation * vehicles;
  const customExpensesTotal = (i.customExpenses || []).reduce((sum, e) => sum + (Number.isFinite(e.amount) ? Math.max(0, e.amount) : 0), 0) * vehicles;

  const totalFuelExpense = fuelCost;
  const totalDriverExpense = totalDriverCost;
  const totalTripExpense = tollCharges + parkingCharges + statePermits;
  const totalMaintenanceOwnershipExpense =
    maintenanceReserve + tyreReserve + insuranceReserve + depreciationReserve + cleaningExpenses + repairs + fitnessPermitExpenses + roadTaxAllocation;
  const totalOtherExpense = overheadAllocation + otherExpenses + customExpensesTotal;

  const totalOperatingExpenses =
    totalFuelExpense +
    totalDriverExpense +
    totalTripExpense +
    totalMaintenanceOwnershipExpense +
    totalOtherExpense;

  const operatingProfit = netBookingRevenue - totalOperatingExpenses;

  // Commission
  let agentCommission = 0;
  const positiveProfit = Math.max(0, operatingProfit);
  if (i.commissionType === 'percentage') {
    agentCommission = positiveProfit * (i.agentCommissionPercent / 100);
  } else if (i.commissionType === 'fixed') {
    agentCommission = operatingProfit > 0 ? Math.min(i.fixedCommissionAmount * vehicles, positiveProfit) : 0;
  } else {
    const pct = positiveProfit * (i.agentCommissionPercent / 100);
    const fixed = operatingProfit > 0 ? i.fixedCommissionAmount * vehicles : 0;
    agentCommission = operatingProfit > 0 ? Math.min(pct + fixed, positiveProfit) : 0;
  }
  agentCommission = Math.max(0, agentCommission);

  const retainedProfit = operatingProfit - agentCommission;
  const profitMarginPercent = netBookingRevenue > 0 ? (retainedProfit / netBookingRevenue) * 100 : 0;

  const revenuePerDay = days > 0 ? effectiveDealAmount / days : effectiveDealAmount;
  const revenuePerKm = km > 0 ? effectiveDealAmount / km : 0;
  const costPerKm = km > 0 ? totalOperatingExpenses / km : 0;

  // Suggested pricing / deal evaluation
  const gstForBreakEven = (i.gstMode === 'exclusive' && i.gstPercent > 0)
    ? (totalOperatingExpenses * (i.gstPercent / 100)) // approximate base = expenses at break-even
    : (i.gstMode === 'inclusive' ? 0 : Math.max(0, i.taxAmount));
  // For break-even customer payable (gross):
  let breakEvenCustomerPrice = 0;
  if (i.gstMode === 'exclusive' && i.gstPercent > 0) {
    breakEvenCustomerPrice = totalOperatingExpenses * (1 + i.gstPercent / 100);
  } else if (i.gstMode === 'inclusive' && i.gstPercent > 0) {
    // net revenue = totalCustomerPayable / (1+pct) must equal expenses
    breakEvenCustomerPrice = totalOperatingExpenses * (1 + i.gstPercent / 100);
  } else {
    // legacy: netBookingRevenue = amount - tax - deposit = expenses => amount = expenses + tax + deposit
    breakEvenCustomerPrice = totalOperatingExpenses + i.taxAmount + i.refundableDeposit;
  }

  const minimumAcceptablePrice = computeSuggestedPriceForMargin(
    totalOperatingExpenses,
    (i.gstMode === 'none' ? i.taxAmount : 0),
    i.refundableDeposit,
    i.minimumAcceptableMarginPercent,
    i.commissionType,
    i.agentCommissionPercent,
    i.fixedCommissionAmount,
    vehicles,
  );
  const suggestedCustomerPrice = computeSuggestedPriceForMargin(
    totalOperatingExpenses,
    (i.gstMode === 'none' ? i.taxAmount : 0),
    i.refundableDeposit,
    i.targetProfitMarginPercent,
    i.commissionType,
    i.agentCommissionPercent,
    i.fixedCommissionAmount,
    vehicles,
  );
  const suggestedOpeningQuotation = computeSuggestedPriceForMargin(
    totalOperatingExpenses,
    (i.gstMode === 'none' ? i.taxAmount : 0),
    i.refundableDeposit,
    i.openingQuotationMarginPercent,
    i.commissionType,
    i.agentCommissionPercent,
    i.fixedCommissionAmount,
    vehicles,
  );

  // Adjust min/suggested/opening for GST modes (they were computed on net revenue base)
  const adjustForGst = (netRevenueTarget: number): number => {
    if (i.gstMode === 'exclusive' && i.gstPercent > 0) return netRevenueTarget * (1 + i.gstPercent / 100);
    if (i.gstMode === 'inclusive' && i.gstPercent > 0) return netRevenueTarget * (1 + i.gstPercent / 100); // gross payable same formula: gross/(1+p)=net => gross=net*(1+p)
    return netRevenueTarget + i.taxAmount + i.refundableDeposit;
  };
  // Recompute properly for GST modes using net-revenue targets
  const minNet = computeSuggestedPriceForMargin(totalOperatingExpenses, 0, 0, i.minimumAcceptableMarginPercent, i.commissionType, i.agentCommissionPercent, i.fixedCommissionAmount, vehicles) - 0 - 0;
  const targetNet = computeSuggestedPriceForMargin(totalOperatingExpenses, 0, 0, i.targetProfitMarginPercent, i.commissionType, i.agentCommissionPercent, i.fixedCommissionAmount, vehicles) - 0 - 0;
  const openingNet = computeSuggestedPriceForMargin(totalOperatingExpenses, 0, 0, i.openingQuotationMarginPercent, i.commissionType, i.agentCommissionPercent, i.fixedCommissionAmount, vehicles) - 0 - 0;

  const minAcceptableFinal = i.gstMode === 'none'
    ? minimumAcceptablePrice
    : adjustForGst(minNet);
  const suggestedFinal = i.gstMode === 'none'
    ? suggestedCustomerPrice
    : adjustForGst(targetNet);
  const openingFinal = i.gstMode === 'none'
    ? suggestedOpeningQuotation
    : adjustForGst(openingNet);
  const breakEvenFinal = i.gstMode === 'none' ? breakEvenCustomerPrice : adjustForGst(totalOperatingExpenses);

  // Deal evaluation for effective deal amount (offer or booking amount)
  const evalGross = effectiveDealAmount;
  let evalNetRevenue = evalGross;
  if (i.gstMode === 'exclusive' && i.gstPercent > 0) evalNetRevenue = evalGross;
  else if (i.gstMode === 'inclusive' && i.gstPercent > 0) evalNetRevenue = evalGross / (1 + i.gstPercent / 100);
  else evalNetRevenue = evalGross - Math.max(0, i.taxAmount) - Math.max(0, i.refundableDeposit);

  const offerProfit = evalNetRevenue - totalOperatingExpenses;
  const offerPositive = Math.max(0, offerProfit);
  let offerCommission = 0;
  if (i.commissionType === 'percentage') offerCommission = offerPositive * (i.agentCommissionPercent / 100);
  else if (i.commissionType === 'fixed') offerCommission = offerProfit > 0 ? Math.min(i.fixedCommissionAmount * vehicles, offerPositive) : 0;
  else offerCommission = offerProfit > 0 ? Math.min(offerPositive * (i.agentCommissionPercent / 100) + (i.fixedCommissionAmount * vehicles), offerPositive) : 0;
  const offerRetainedProfit = offerProfit - Math.max(0, offerCommission);

  const targetPriceForCompare = suggestedFinal;
  const offerDifferenceFromTarget = targetPriceForCompare - evalGross;

  let recommendedAction: 'Accept' | 'Negotiate' | 'Requote' = 'Accept';
  if (evalGross <= 0) {
    recommendedAction = 'Requote';
  } else if (offerProfit < 0 || evalGross < breakEvenFinal) {
    recommendedAction = 'Requote';
  } else if (evalGross < minAcceptableFinal) {
    recommendedAction = 'Negotiate';
  } else {
    recommendedAction = 'Accept';
  }

  const advanceReceived = Math.max(0, i.advanceReceived);
  const outstandingBalance = totalCustomerPayable - advanceReceived;

  // --- Simplified deal-profitability model (prompt spec) ---
  const extraKmChargeBenchmark = extraKm * Math.max(0, i.extraKmRate) * vehicles;
  const totalDriverAllowanceCost = driverDailyAllowanceCost; // days * allowance
  const totalDriverNightExpense = driverNightChargeCost; // nights * night charge (independent)
  const maintenanceCost = maintenanceReserve; // actualKm * maintenanceReservePerKm
  const minimumTargetProfit = Math.max(0, i.minimumTargetProfitPerDay) * days * vehicles;

  // GST-aware pricing helpers for customer-facing quote figures.
  const gstFactor = (i.gstMode === 'exclusive' || i.gstMode === 'inclusive') && i.gstPercent > 0
    ? (1 + i.gstPercent / 100)
    : 1;
  const toCustomerPrice = (netAmount: number): number => {
    if (i.gstMode === 'none') return netAmount + Math.max(0, i.taxAmount) + Math.max(0, i.refundableDeposit);
    // exclusive: quote net + GST; inclusive: gross must contain GST so net after extraction covers amount
    return netAmount * gstFactor;
  };
  const netFromOffer = (grossOffer: number): number => {
    if (i.gstMode === 'inclusive' && i.gstPercent > 0) return grossOffer / gstFactor;
    if (i.gstMode === 'exclusive' && i.gstPercent > 0) return grossOffer; // offer treated as net base
    return grossOffer - Math.max(0, i.taxAmount) - Math.max(0, i.refundableDeposit);
  };

  // Commission-aware target: commission is charged on positive operating profit.
  const commissionPct = Math.max(0, Math.min(99.99, i.agentCommissionPercent)) / 100;
  const targetNetProfitNeeded = commissionPct < 1 ? (minimumTargetProfit / (1 - commissionPct)) : minimumTargetProfit;
  const minimumRequiredPriceNet = totalOperatingExpenses + targetNetProfitNeeded;
  const minimumRequiredPrice = toCustomerPrice(minimumRequiredPriceNet);

  const netOffer = netFromOffer(evalGross);
  const actualProfit = netOffer - totalOperatingExpenses; // operating profit (before commission)
  const retainedAfterCommission = actualProfit - (actualProfit > 0 ? actualProfit * commissionPct : 0);
  const profitPerDay = days > 0 ? retainedAfterCommission / days : retainedAfterCommission;
  const profitDifferenceFromTarget = retainedAfterCommission - minimumTargetProfit;
  const breakEvenPrice = toCustomerPrice(totalOperatingExpenses);
  const minimumTargetPrice = minimumRequiredPrice;
  const negotiationBufferPct = Math.max(0, i.negotiationBufferPercent);
  const suggestedOpeningQuote = minimumTargetPrice * (1 + negotiationBufferPct / 100);
  const targetProfitPerDay = Math.max(0, i.minimumTargetProfitPerDay);

  const netSuggestedOpening = minimumRequiredPriceNet * (1 + negotiationBufferPct / 100);
  let dealStatus: 'loss_making' | 'below_target' | 'target_achieved' | 'above_target';
  if (netOffer < totalOperatingExpenses) {
    dealStatus = 'loss_making';
  } else if (retainedAfterCommission < minimumTargetProfit) {
    // Covers expenses but does not achieve target profit/day (after commission)
    dealStatus = 'below_target';
  } else if (netOffer >= netSuggestedOpening && retainedAfterCommission > minimumTargetProfit) {
    // Exceeds target and suggested minimum/opening quote
    dealStatus = 'above_target';
  } else {
    // Achieves at least target profit/day
    dealStatus = 'target_achieved';
  }

  const dealRecommendation: 'ACCEPT' | 'NEGOTIATE' | 'REQUOTE' =
    dealStatus === 'loss_making' ? 'REQUOTE' :
    dealStatus === 'below_target' ? 'NEGOTIATE' :
    'ACCEPT';

  return {
    bookingDays: days,
    actualKm: km,
    billableKm,
    includedKm,
    extraKm,
    unusedKm,
    numberOfVehicles: vehicles,

    standardEstimatedPrice: round2(standard),
    customerBookingAmount: round2(customerBookingAmount),
    customerOfferAmount: round2(customerOfferAmount),
    effectiveDealAmount: round2(effectiveDealAmount),
    customerOfferDifference: round2(standard - effectiveDealAmount),
    baseRentalRevenue: round2(baseRental),
    extraKmRevenue: round2(extraKmRevenue),
    subtotalBeforeGst: round2(subtotalBeforeGst),
    gstAmount: round2(gstAmount),
    totalCustomerPayable: round2(totalCustomerPayable),
    advanceReceived: round2(advanceReceived),
    outstandingBalance: round2(outstandingBalance),
    netBookingRevenue: round2(netBookingRevenue),

    fuelCost: round2(fuelCost),
    fuelCostCalculated: round2(fuelCostCalculated),
    driverDailyAllowanceCost: round2(driverDailyAllowanceCost),
    driverNightChargeCost: round2(driverNightChargeCost),
    driverOtherCost: round2(driverOtherCost),
    totalDriverCost: round2(totalDriverCost),
    tollCharges: round2(tollCharges),
    parkingCharges: round2(parkingCharges),
    statePermits: round2(statePermits),
    maintenanceReserve: round2(maintenanceReserve),
    tyreReserve: round2(tyreReserve),
    insuranceReserve: round2(insuranceReserve),
    depreciationReserve: round2(depreciationReserve),
    fitnessPermitExpenses: round2(fitnessPermitExpenses),
    roadTaxAllocation: round2(roadTaxAllocation),
    cleaningExpenses: round2(cleaningExpenses),
    repairs: round2(repairs),
    otherExpenses: round2(otherExpenses),
    overheadAllocation: round2(overheadAllocation),
    customExpensesTotal: round2(customExpensesTotal),
    totalFuelExpense: round2(totalFuelExpense),
    totalDriverExpense: round2(totalDriverExpense),
    totalTripExpense: round2(totalTripExpense),
    totalMaintenanceOwnershipExpense: round2(totalMaintenanceOwnershipExpense),
    totalOtherExpense: round2(totalOtherExpense),
    totalOperatingExpenses: round2(totalOperatingExpenses),

    operatingProfit: round2(operatingProfit),
    agentCommission: round2(agentCommission),
    retainedProfit: round2(retainedProfit),
    profitMarginPercent: round2(profitMarginPercent),
    isLoss: operatingProfit < 0,
    invalidMileage,

    revenuePerDay: round2(revenuePerDay),
    revenuePerKm: round2(revenuePerKm),
    costPerKm: round2(costPerKm),

    breakEvenCustomerPrice: round2(Math.max(0, breakEvenFinal)),
    minimumAcceptablePrice: round2(Math.max(0, minAcceptableFinal)),
    suggestedCustomerPrice: round2(Math.max(0, suggestedFinal)),
    suggestedOpeningQuotation: round2(Math.max(0, openingFinal)),
    suggestedPriceDifference: round2(suggestedFinal - effectiveDealAmount),
    offerProfit: round2(offerProfit),
    offerRetainedProfit: round2(offerRetainedProfit),
    offerDifferenceFromTarget: round2(offerDifferenceFromTarget),
    recommendedAction,

    extraKmChargeBenchmark: round2(extraKmChargeBenchmark),
    totalDriverAllowanceCost: round2(totalDriverAllowanceCost),
    totalDriverNightExpense: round2(totalDriverNightExpense),
    maintenanceCost: round2(maintenanceCost),
    minimumTargetProfit: round2(minimumTargetProfit),
    minimumRequiredPrice: round2(minimumRequiredPrice),
    actualProfit: round2(actualProfit),
    profitPerDay: round2(profitPerDay),
    profitDifferenceFromTarget: round2(profitDifferenceFromTarget),
    breakEvenPrice: round2(breakEvenPrice),
    minimumTargetPrice: round2(minimumTargetPrice),
    suggestedOpeningQuote: round2(suggestedOpeningQuote),
    dealStatus,
    dealRecommendation,
    targetProfitPerDay: round2(targetProfitPerDay),
  };
}

/**
 * Serialize inputs into URL search params for shareable links.
 */
export function inputsToSearchParams(inputs: CarCommissionInputs): URLSearchParams {
  const params = new URLSearchParams();
  const s = (key: string, value: string) => { if (value) params.set(key, value); };
  const n = (key: string, value: number) => { if (Number.isFinite(value)) params.set(key, String(round2(value))); };
  const b = (key: string, value: boolean) => { params.set(key, value ? '1' : '0'); };

  s('vehicleCategory', inputs.vehicleCategory);
  s('vehicleModel', inputs.vehicleModel);
  s('pickupLocation', inputs.pickupLocation);
  s('destination', inputs.destination);
  s('intermediateStops', inputs.intermediateStops);
  s('startDate', inputs.startDate);
  s('startTime', inputs.startTime);
  s('endDate', inputs.endDate);
  s('endTime', inputs.endTime);
  s('bookingCategory', inputs.bookingCategory);

  n('bookingDays', inputs.bookingDays);
  n('actualKm', inputs.actualKm);
  n('customerBookingAmount', inputs.customerBookingAmount);
  n('customerOfferAmount', inputs.customerOfferAmount);
  n('numberOfDriverNights', inputs.numberOfDriverNights);
  n('taxAmount', inputs.taxAmount);
  n('gstPercent', inputs.gstPercent);
  s('gstMode', inputs.gstMode);
  n('advanceReceived', inputs.advanceReceived);
  n('refundableDeposit', inputs.refundableDeposit);
  n('numberOfVehicles', inputs.numberOfVehicles);

  s('pricingMode', inputs.pricingMode);
  n('dailyRentalRate', inputs.dailyRentalRate);
  n('includedKmPerDay', inputs.includedKmPerDay);
  n('minimumKmPerDay', inputs.minimumKmPerDay);
  n('extraKmRate', inputs.extraKmRate);
  n('perKmRate', inputs.perKmRate);
  n('minimumBookingCharge', inputs.minimumBookingCharge);
  n('additionalCharges', inputs.additionalCharges);
  n('discounts', inputs.discounts);
  n('fixedPackageAmount', inputs.fixedPackageAmount);
  s('packageInclusions', inputs.packageInclusions);

  s('fuelType', inputs.fuelType);
  n('mileageKmPerL', inputs.mileageKmPerL);
  n('fuelPricePerLitre', inputs.fuelPricePerLitre);
  b('useManualFuelCost', inputs.useManualFuelCost);
  n('manualFuelCost', inputs.manualFuelCost);

  n('driverDailyAllowance', inputs.driverDailyAllowance);
  n('driverNightCharge', inputs.driverNightCharge);
  n('driverNightCount', inputs.driverNightCount);
  n('driverFoodExpenses', inputs.driverFoodExpenses);
  n('driverAccommodation', inputs.driverAccommodation);
  n('driverOvertime', inputs.driverOvertime);
  n('otherDriverExpenses', inputs.otherDriverExpenses);
  b('driverAllowanceIncludedInRental', inputs.driverAllowanceIncludedInRental);

  n('tollCharges', inputs.tollCharges);
  n('parkingCharges', inputs.parkingCharges);
  n('statePermits', inputs.statePermits);
  n('cleaningExpenses', inputs.cleaningExpenses);
  n('repairs', inputs.repairs);
  n('otherExpenses', inputs.otherExpenses);
  n('overheadAllocation', inputs.overheadAllocation);

  n('maintenanceReservePerKm', inputs.maintenanceReservePerKm);
  n('tyreReservePerKm', inputs.tyreReservePerKm);
  n('insurancePermitReservePerKm', inputs.insurancePermitReservePerKm);
  n('depreciationReservePerKm', inputs.depreciationReservePerKm);

  n('insuranceReservePerTrip', inputs.insuranceReservePerTrip);
  n('fitnessPermitExpenses', inputs.fitnessPermitExpenses);
  n('roadTaxAllocation', inputs.roadTaxAllocation);

  if (inputs.customExpenses && inputs.customExpenses.length > 0) {
    s('customExpenses', JSON.stringify(inputs.customExpenses.map((e) => ({ id: e.id, label: e.label, amount: round2(e.amount) }))));
  }

  s('commissionType', inputs.commissionType);
  n('agentCommissionPercent', inputs.agentCommissionPercent);
  n('fixedCommissionAmount', inputs.fixedCommissionAmount);
  n('targetProfitMarginPercent', inputs.targetProfitMarginPercent);
  n('minimumAcceptableMarginPercent', inputs.minimumAcceptableMarginPercent);
  n('openingQuotationMarginPercent', inputs.openingQuotationMarginPercent);
  n('minimumTargetProfitPerDay', inputs.minimumTargetProfitPerDay);
  n('negotiationBufferPercent', inputs.negotiationBufferPercent);

  return params;
}

/**
 * Rebuild inputs from URL search params. Supports legacy keys. Never throws.
 */
export function searchParamsToInputs(search: string): CarCommissionInputs {
  const params = new URLSearchParams(search);
  const raw: Record<string, unknown> = {};

  params.forEach((value, key) => {
    if (key === 'customExpenses') {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) raw[key] = parsed;
      } catch { /* ignore */ }
      return;
    }
    if (
      key === 'vehicleCategory' || key === 'vehicleModel' || key === 'pricingMode' || key === 'commissionType' ||
      key === 'pickupLocation' || key === 'destination' || key === 'intermediateStops' ||
      key === 'startDate' || key === 'startTime' || key === 'endDate' || key === 'endTime' ||
      key === 'bookingCategory' || key === 'gstMode' || key === 'fuelType' || key === 'packageInclusions'
    ) {
      raw[key] = value;
      return;
    }
    if (key === 'driverAllowanceIncludedInRental' || key === 'useManualFuelCost') {
      raw[key] = value;
      return;
    }
    const n = Number(value);
    if (Number.isFinite(n) && n >= 0) {
      raw[key] = n;
    }
  });

  // Legacy mappings
  if (raw['customerBookingAmount'] === undefined && params.has('bookingAmount')) {
    const n = Number(params.get('bookingAmount'));
    if (Number.isFinite(n) && n >= 0) raw['customerBookingAmount'] = n;
  }
  if (raw['actualKm'] === undefined && params.has('distanceKm')) {
    const n = Number(params.get('distanceKm'));
    if (Number.isFinite(n) && n >= 0) raw['actualKm'] = n;
  }
  if (raw['driverDailyAllowance'] === undefined && params.has('driverAllowance')) {
    const n = Number(params.get('driverAllowance'));
    if (Number.isFinite(n) && n >= 0) raw['driverDailyAllowance'] = n;
  }

  return sanitizeCarCommissionInputs(raw as Partial<CarCommissionInputs> & Record<string, unknown>);
}

/**
 * Format a number as INR-like display string (no symbol) for CSV/export.
 */
export function formatNum(value: number, decimals = 2): string {
  const n = Number.isFinite(value) ? value : 0;
  return n.toFixed(decimals);
}
