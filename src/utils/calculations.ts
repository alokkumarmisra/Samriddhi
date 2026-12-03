import type {
  Booking,
  CustomerPayment,
  DriverPayment,
  Expense,
  PricingMode,
} from '../types/tms';

export interface PricingInput {
  pricingMode: PricingMode;
  estimatedDistanceKm: number;
  tripDays: number;
  perKmRate: number;
  minKmPerDay: number;
  fixedPackageAmount: number;
  driverAllowance: number;
  tollAmount: number;
  parkingAmount: number;
  stateTaxAmount: number;
  extraCharges: number;
  discountAmount: number;
  gstRate: number;
  advanceAmount: number;
}

export interface PricingBreakdown {
  billableKm: number;
  baseFare: number;
  ancillaryTotal: number;
  taxableSubtotal: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  totalAmount: number;
  remainingBalance: number;
}

export function computeTripDays(startDate: string, endDate: string): number {
  if (!startDate) return 1;
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate || startDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  const diffDays = Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, diffDays);
}

export function calculateBookingPricing(input: PricingInput): PricingBreakdown {
  const safeDays = Math.max(1, Math.round(input.tripDays || 1));
  const safeDist = Math.max(0, Number(input.estimatedDistanceKm) || 0);
  const minRequiredKm = safeDays * Math.max(0, Number(input.minKmPerDay) || 0);
  const billableKm =
    input.pricingMode === 'per_km' ? Math.max(safeDist, minRequiredKm) : safeDist;

  const baseFare =
    input.pricingMode === 'fixed_package'
      ? Math.max(0, Number(input.fixedPackageAmount) || 0)
      : Math.round(billableKm * Math.max(0, Number(input.perKmRate) || 0));

  const ancillaryTotal =
    Math.max(0, Number(input.driverAllowance) || 0) +
    Math.max(0, Number(input.tollAmount) || 0) +
    Math.max(0, Number(input.parkingAmount) || 0) +
    Math.max(0, Number(input.stateTaxAmount) || 0) +
    Math.max(0, Number(input.extraCharges) || 0);

  const discount = Math.max(0, Number(input.discountAmount) || 0);
  const taxableSubtotal = Math.max(0, baseFare + ancillaryTotal - discount);
  const gstRate = Math.max(0, Number(input.gstRate) || 0);
  const gstAmount = Math.round((taxableSubtotal * gstRate) / 100);
  const cgstAmount = Math.round(gstAmount / 2);
  const sgstAmount = gstAmount - cgstAmount;
  const totalAmount = taxableSubtotal + gstAmount;
  const advance = Math.max(0, Number(input.advanceAmount) || 0);
  const remainingBalance = Math.max(0, totalAmount - advance);

  return {
    billableKm,
    baseFare,
    ancillaryTotal,
    taxableSubtotal,
    gstAmount,
    cgstAmount,
    sgstAmount,
    totalAmount,
    remainingBalance,
  };
}

export interface ScheduleWindow {
  id?: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  vehicleId: string | null;
  driverId: string | null;
  status?: string;
}

export function toEpochMs(date: string, time: string): number {
  const safeTime = time && time.length >= 4 ? time : '00:00';
  const parsed = new Date(`${date}T${safeTime}:00`);
  return parsed.getTime();
}

export function detectScheduleConflict(
  candidate: ScheduleWindow,
  existingBookings: Booking[]
): { hasVehicleConflict: boolean; hasDriverConflict: boolean; conflictBookingNo: string | null } {
  const candStart = toEpochMs(candidate.startDate, candidate.startTime);
  const candEnd = toEpochMs(candidate.endDate || candidate.startDate, candidate.endTime || '23:59');

  if (Number.isNaN(candStart) || Number.isNaN(candEnd)) {
    return { hasVehicleConflict: false, hasDriverConflict: false, conflictBookingNo: null };
  }

  for (const booking of existingBookings) {
    if (candidate.id && booking.id === candidate.id) continue;
    if (booking.status === 'Cancelled' || booking.status === 'Completed') continue;

    const existStart = toEpochMs(booking.journey_start_date, booking.journey_start_time);
    const existEnd = toEpochMs(
      booking.journey_end_date || booking.journey_start_date,
      booking.journey_end_time || '23:59'
    );

    const overlaps = candStart <= existEnd && candEnd >= existStart;
    if (!overlaps) continue;

    const vehicleConflict =
      Boolean(candidate.vehicleId) && booking.assigned_vehicle_id === candidate.vehicleId;
    const driverConflict =
      Boolean(candidate.driverId) && booking.assigned_driver_id === candidate.driverId;

    if (vehicleConflict || driverConflict) {
      return {
        hasVehicleConflict: vehicleConflict,
        hasDriverConflict: driverConflict,
        conflictBookingNo: booking.booking_number,
      };
    }
  }

  return { hasVehicleConflict: false, hasDriverConflict: false, conflictBookingNo: null };
}

/**
 * Computes net customer received payments accurately without ever double-counting advances.
 * Refunds reduce net received amounts.
 */
export function calculateNetCustomerReceived(payments: Pick<CustomerPayment, 'payment_type' | 'amount'>[]): number {
  return payments.reduce((acc, p) => {
    const amt = Number(p.amount) || 0;
    return p.payment_type === 'Refund' ? acc - amt : acc + amt;
  }, 0);
}

/**
 * Computes Trip Profit and Business Operating Profit cleanly separating
 * direct trip expenses from general business overheads.
 */
export function calculateFinancialSummary(
  bookings: Pick<Booking, 'status' | 'total_amount' | 'paid_amount'>[],
  expenses: Pick<Expense, 'scope' | 'amount'>[],
  driverPayments: Pick<DriverPayment, 'amount'>[]
) {
  const activeBookings = bookings.filter((b) => b.status !== 'Cancelled' && b.status !== 'Enquiry' && b.status !== 'Quotation Sent');
  const totalRevenue = activeBookings.reduce((sum, b) => sum + (Number(b.total_amount) || 0), 0);
  const totalCollected = activeBookings.reduce((sum, b) => sum + (Number(b.paid_amount) || 0), 0);
  const pendingCustomerPayments = Math.max(0, totalRevenue - totalCollected);

  const directTripExpenses = expenses
    .filter((e) => e.scope === 'trip')
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const generalBusinessExpenses = expenses
    .filter((e) => e.scope === 'business')
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const totalDriverDisbursed = driverPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const totalExpenses = directTripExpenses + generalBusinessExpenses;
  const tripProfit = totalRevenue - directTripExpenses;
  const operatingProfit = totalRevenue - totalExpenses;

  return {
    totalRevenue,
    totalCollected,
    pendingCustomerPayments,
    directTripExpenses,
    generalBusinessExpenses,
    totalExpenses,
    totalDriverDisbursed,
    tripProfit,
    operatingProfit,
  };
}

export type ExpiryStatus = 'expired' | 'expiring_soon' | 'valid' | 'unknown';

export function getExpiryStatus(expiryDate: string, referenceDate = new Date()): {
  status: ExpiryStatus;
  daysRemaining: number | null;
} {
  if (!expiryDate) return { status: 'unknown', daysRemaining: null };
  const target = new Date(`${expiryDate}T23:59:59`);
  if (Number.isNaN(target.getTime())) return { status: 'unknown', daysRemaining: null };

  const diffMs = target.getTime() - referenceDate.getTime();
  const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (daysRemaining < 0) return { status: 'expired', daysRemaining };
  if (daysRemaining <= 30) return { status: 'expiring_soon', daysRemaining };
  return { status: 'valid', daysRemaining };
}

/**
 * Great-circle Haversine distance in km (with 1.24x Indian highway road factor)
 * used as instant offline fallback when OSRM is unreachable.
 */
export function estimateRoadDistanceKm(
  points: [number, number][]
): { distanceKm: number; durationMins: number } {
  if (points.length < 2) return { distanceKm: 0, durationMins: 0 };
  const R = 6371;
  let straightKm = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const [lat1, lon1] = points[i];
    const [lat2, lon2] = points[i + 1];
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    straightKm += R * c;
  }

  const roadKm = Math.max(5, Math.round(straightKm * 1.24));
  // Average Indian intercity touring speed ~52 km/h
  const durationMins = Math.max(15, Math.round((roadKm / 52) * 60));
  return { distanceKm: roadKm, durationMins };
}

export function extractBookingChannel(notes: string | null | undefined): string {
  const m = (notes || '').match(/Booked By:\s*([^·]+)/i);
  return m ? m[1].trim() : 'Direct / Self';
}

export interface BookingFilterOptions {
  search: string;
  statusFilter: string;
  monthFilter: string;
  channelFilter: string;
  pendingOnly: boolean;
  pinnedIds?: Iterable<string>;
}

export function filterBookingsList(bookings: Booking[], options: BookingFilterOptions): Booking[] {
  const q = options.search.trim().toLowerCase();
  const pinnedSet = new Set(options.pinnedIds || []);

  return bookings.filter((b) => {
    const isPinned = pinnedSet.has(b.id);
    if (options.statusFilter !== 'All' && b.status !== options.statusFilter && !isPinned) {
      return false;
    }
    if (options.monthFilter !== 'All' && !b.journey_start_date.startsWith(options.monthFilter)) {
      return false;
    }
    if (options.channelFilter !== 'All' && extractBookingChannel(b.special_instructions) !== options.channelFilter) {
      return false;
    }
    if (options.pendingOnly && b.remaining_balance <= 0) {
      return false;
    }
    if (!q) return true;
    return (
      b.booking_number.toLowerCase().includes(q) ||
      b.customer_name.toLowerCase().includes(q) ||
      b.pickup_location.toLowerCase().includes(q) ||
      b.destination.toLowerCase().includes(q) ||
      b.mobile.includes(q) ||
      (b.special_instructions || '').toLowerCase().includes(q)
    );
  });
}
