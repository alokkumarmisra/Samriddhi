export interface ParsedSamriddhiTrip {
  sno: number;
  monthSection: string;
  bookingDate: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  customerName: string;
  customerMobile: string;
  bookedBy: string;
  source: string;
  destination: string;
  vehicleKey: 'ertiga' | 'i20';
  vehicleName: string;
  tripType: 'Round Trip' | 'One Way';
  estimateKm: number;
  actualKm: number;
  fuelType: 'CNG' | 'Petrol' | 'Hybrid';
  fuelRaw: string;
  thekaRaw: string;
  pricingMode: 'per_km' | 'fixed_package';
  perKmRate: number;
  fuelCost: number;
  fuelPaidByCustomer: boolean;
  driverCharge: number;
  tollCost: number;
  brokerCharge: number;
  driverName: string;
  driverMobile: string;
  otherCost: number;
  otherCostNote: string;
  bookingAmount: number;
  reportedProfit: number;
  status: 'Completed' | 'Ongoing' | 'Confirmed';
  pendingAmount: number;
  isPending: boolean;
  finalStatusNote: string;
  settlementNote: string;
}

export interface ParsedPartnerSettlement {
  sno: number | null;
  monthSection: string;
  date: string;
  finalStatusNote: string;
  settlementNote: string;
}

export interface ParsedSamriddhiDataset {
  trips: ParsedSamriddhiTrip[];
  settlementNotes: ParsedPartnerSettlement[];
  summary: {
    totalTrips: number;
    totalRevenue: number;
    totalFuelCost: number;
    totalDriverCost: number;
    totalTollCost: number;
    totalBrokerCost: number;
    totalOtherCost: number;
    totalProfit: number;
    totalPendingAmount: number;
    totalActualKm: number;
    ertigaKm: number;
    i20Km: number;
  };
}

const MONTHS_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

/**
 * RFC-4180 compliant CSV parser supporting multiline quoted headers and values.
 */
export function parseRawCsv(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/**
 * Normalizes messy Indian date/time cell values into ISO YYYY-MM-DD and 24-hour HH:MM.
 */
export function parseIndianDateAndTime(
  raw: string,
  fallbackDate = '2026-01-01',
  defaultTime = '08:00'
): { date: string; time: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { date: fallbackDate, time: defaultTime };

  // Extract optional time inside parentheses e.g. "(03:00PM)", "(11AM)", "(12:01AM)", "(7 am)"
  let time = defaultTime;
  const timeMatch = trimmed.match(/\((\d{1,2})(?::(\d{2}))?\s*(am|pm)\)/i);
  if (timeMatch) {
    let hour = Number(timeMatch[1]);
    const min = Number(timeMatch[2] || '0');
    const meridiem = timeMatch[3].toLowerCase();
    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
    time = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }

  const datePart = trimmed.replace(/\(.*?\)/g, '').trim();

  // Pattern 1: DD/MM/YYYY e.g., 11/10/2025
  const numericMatch = datePart.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (numericMatch) {
    const day = Number(numericMatch[1]);
    const month = Number(numericMatch[2]);
    let year = Number(numericMatch[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        time,
      };
    }
  }

  // Pattern 2: 29/Sep/2025, 3rd April/2026, 15 April/2026, 2 May/2026
  const alphaMatch = datePart.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s/-]+([A-Za-z]+)[\s/-]+(\d{2,4})$/i);
  if (alphaMatch) {
    const day = Number(alphaMatch[1]);
    const monthKey = alphaMatch[2].toLowerCase();
    const month = MONTHS_MAP[monthKey];
    let year = Number(alphaMatch[3]);
    if (year < 100) year += 2000;
    if (month && day >= 1 && day <= 31) {
      return {
        date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        time,
      };
    }
  }

  return { date: fallbackDate, time };
}

/**
 * Evaluates numeric values and simple additive expressions like "1500+620", "600+500", "50,000", "Rs 3000".
 */
export function parseAmountValue(raw: string): number {
  const cleaned = (raw || '').trim();
  if (!cleaned) return 0;

  // Ignore per-km rate formulas here; handled separately
  if (/per\s*km|\/km/i.test(cleaned)) return 0;

  // Handle simple sums like "1500+620" or "600+500"
  if (/^[\d,\s.+]+$/.test(cleaned) && cleaned.includes('+')) {
    return cleaned
      .split('+')
      .map((part) => Number(part.replace(/[^0-9.]/g, '')) || 0)
      .reduce((acc, n) => acc + n, 0);
  }

  const normalized = cleaned.replace(/,/g, '');
  const match = normalized.match(/-?\d+(?:\.\d+)?/);
  return match ? Math.max(0, Math.round(Number(match[0]))) : 0;
}

const LOCATION_CANONICAL: Record<string, string> = {
  ayodha: 'Ayodhya',
  ayoydha: 'Ayodhya',
  ayodhya: 'Ayodhya',
  'ayodhya airport': 'Ayodhya Airport',
  lko: 'Lucknow',
  lucknow: 'Lucknow',
  'lko airport': 'Lucknow Airport',
  amausi: 'Lucknow Airport (Amausi)',
  charbagh: 'Lucknow (Charbagh)',
  gomtinagar: 'Lucknow (Gomti Nagar)',
  newabganj: 'Nawabganj',
  nawabganj: 'Nawabganj',
  colenganj: 'Colonelganj',
  colonelganj: 'Colonelganj',
  khergupur: 'Khargupur',
  khargupur: 'Khargupur',
  lumbani: 'Lumbini',
  lumbini: 'Lumbini',
  kathmandu: 'Kathmandu',
  srawasti: 'Shravasti',
  shravasti: 'Shravasti',
  rupaideh: 'Rupaideha',
  rupaideha: 'Rupaideha',
  betiya: 'Bettiah',
  khalilabaad: 'Khalilabad',
  badhni: 'Barhani',
  barhani: 'Barhani',
  ganvariya: 'Ganwariya',
  vikramjoot: 'Vikramjot',
  'chaura chori': 'Chauri Chaura',
  urai: 'Orai',
  'devi patan': 'Devi Patan',
  'khatu shyam': 'Khatu Shyam',
  gonda: 'Gonda',
};

export function normalizeLocation(raw: string): string {
  const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Gonda';
  const key = cleaned.toLowerCase();
  if (LOCATION_CANONICAL[key]) return LOCATION_CANONICAL[key];
  return cleaned
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export function normalizeBookedBy(raw: string): string {
  const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Direct / Self';
  const low = cleaned.toLowerCase();
  if (low === 'self') return 'Direct / Self';
  if (low === 'jd' || low === 'justdial' || low === 'just dial') return 'JustDial';
  if (low === 'narsingh' || low === 'narsingh driver') return 'Narsingh';
  if (low === 'v.k' || low === 'vk') return 'V.K';
  if (low === 'mukesh') return 'Mukesh';
  if (low === 'suraj' || low === 'suraj manorama') return 'Suraj Manorama';
  if (low === 'sultan' || low.startsWith('sultan')) return 'Sultan';
  if (low === 'sudheer upp') return 'Sudheer Upp';
  if (low === 'pandey driver') return 'Pandey Driver';
  if (low === 'anand driver') return 'Anand';
  if (low === 'gozocab') return 'GozoCabs';
  return cleaned;
}

export function normalizeDriverName(raw: string): string {
  const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Self (Pradeep)';
  const low = cleaned.toLowerCase();
  if (low === 'self') return 'Self (Pradeep)';
  if (low === 'mukesh') return 'Mukesh';
  if (low === 'suraj' || low === 'suraj manorama') return 'Suraj Manorama';
  if (low.startsWith('guddu')) return 'Guddu Upp';
  if (low === 'driver divyanshu' || low === 'divyansh') return 'Divyansh';
  if (low === 'driver faraj' || low === 'faraj') return 'Faraj';
  if (low === 'aman(rishu)' || low === 'aman') return 'Aman';
  if (low === 'pandey driver') return 'Pandey Driver';
  if (low === 'dherendre') return 'Dheerendra';
  if (low === 'customer') return 'Self-Drive / Customer';
  return cleaned;
}

export function normalizeMobile(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length > 10) return digits.slice(-10);
  return '';
}

function parsePendingAmount(finalStatusNote: string, bookingAmount: number): { isPending: boolean; pendingAmount: number } {
  const note = (finalStatusNote || '').trim();
  if (!note) return { isPending: false, pendingAmount: 0 };
  const low = note.toLowerCase();

  if (low.includes('all cleared') || low.includes('all payment cleared')) {
    return { isPending: false, pendingAmount: 0 };
  }

  if (low.includes('pendin') || low.includes('pending')) {
    // Specific patterns like "2000 paid and 2500 pending"
    const beforePending = note.match(/(\d[\d,]*)\s*(?:rs\.?\s*)?pending/i);
    if (beforePending) {
      return { isPending: true, pendingAmount: Number(beforePending[1].replace(/,/g, '')) };
    }
    // Patterns like "Pending Rs500", "Rs 1500 pending", "Pending by Narsingh rs 600"
    const rsAfter = note.match(/rs\.?\s*(\d[\d,]*)/i);
    if (rsAfter) {
      return { isPending: true, pendingAmount: Number(rsAfter[1].replace(/,/g, '')) };
    }
    // Pattern like "600(400 pertrol 200 challan) is pending"
    const parenPending = note.match(/(\d[\d,]*)\s*\([^)]+\)\s*is\s*pending/i);
    if (parenPending) {
      return { isPending: true, pendingAmount: Number(parenPending[1].replace(/,/g, '')) };
    }
    // Plain "Pending" with no explicit rupee amount -> full booking amount pending
    return { isPending: true, pendingAmount: bookingAmount };
  }

  return { isPending: false, pendingAmount: 0 };
}

/**
 * Parses and normalizes the complete Samriddhi Travels spreadsheet CSV into clean structured records.
 */
export function parseSamriddhiCsv(csvContent: string): ParsedSamriddhiDataset {
  const rows = parseRawCsv(csvContent);
  const trips: ParsedSamriddhiTrip[] = [];
  const settlementNotes: ParsedPartnerSettlement[] = [];

  let currentMonth = 'Sept 25';
  let lastValidDate = '2025-09-29';

  let startRow = 1;
  if (rows[1]) {
    const r1Joined = rows[1].join(' ').toLowerCase();
    if (r1Joined.includes('final status') || (!rows[1][0] && !rows[1][2] && !rows[1][5] && !rows[1][8])) {
      startRow = 2;
    }
  }

  for (let i = startRow; i < rows.length; i++) {
    const cols = rows[i];
    if (!cols || cols.length < 5) continue;

    const snoRaw = (cols[0] || '').trim();
    const monthCol = (cols[1] || '').trim();
    const bookingDateRaw = (cols[2] || '').trim();
    const startRaw = (cols[3] || '').trim();
    const endRaw = (cols[4] || '').trim();
    const customerRaw = (cols[5] || '').trim();
    const customerMobileRaw = (cols[6] || '').trim();
    const bookedByRaw = (cols[7] || '').trim();
    const sourceRaw = (cols[8] || '').trim();
    const destRaw = (cols[9] || '').trim();
    const vehicleRaw = (cols[10] || '').trim();
    const tripTypeRaw = (cols[11] || '').trim();
    const estKmRaw = (cols[12] || '').trim();
    const actualKmRaw = (cols[13] || '').trim();
    const fuelRaw = (cols[14] || '').trim();
    const thekaRaw = (cols[15] || '').trim();
    const fuelCostRaw = (cols[16] || '').trim();
    const driverChargeRaw = (cols[17] || '').trim();
    const tollRaw = (cols[18] || '').trim();
    const brokerRaw = (cols[19] || '').trim();
    const driverNameRaw = (cols[20] || '').trim();
    const driverMobileRaw = (cols[21] || '').trim();
    const otherCostRaw = (cols[22] || '').trim();
    const bookingAmtRaw = (cols[23] || '').trim();
    const profitRaw = (cols[24] || '').trim();
    const statusRaw = (cols[25] || '').trim();
    const finalStatusNote = (cols[26] || '').trim();
    const settlementNote = (cols[27] || '').trim();

    if (monthCol) {
      currentMonth = monthCol;
    }

    // Preserve standalone partner settlement notes from month divider rows (e.g. rows 67, 78, 91, 140)
    const hasTripData = Boolean(sourceRaw || destRaw || customerRaw || startRaw || bookingDateRaw);
    if (!hasTripData) {
      if (finalStatusNote || settlementNote) {
        settlementNotes.push({
          sno: snoRaw ? Number(snoRaw) : null,
          monthSection: currentMonth,
          date: lastValidDate,
          finalStatusNote,
          settlementNote,
        });
      }
      continue;
    }

    const sno = Number(snoRaw) || trips.length + 1;
    const parsedBookingDate = parseIndianDateAndTime(bookingDateRaw || startRaw, lastValidDate, '08:00');
    const parsedStart = parseIndianDateAndTime(startRaw || bookingDateRaw, parsedBookingDate.date, '08:00');
    const parsedEnd = parseIndianDateAndTime(endRaw || startRaw || bookingDateRaw, parsedStart.date, '20:00');
    lastValidDate = parsedStart.date;

    const source = normalizeLocation(sourceRaw || 'Gonda');
    const destination = normalizeLocation(destRaw || 'Gonda');
    const bookedBy = normalizeBookedBy(bookedByRaw);
    const customerMobile = normalizeMobile(customerMobileRaw);
    const customerName =
      customerRaw && customerRaw.toLowerCase() !== 'xyz'
        ? customerRaw.trim().replace(/\s+/g, ' ')
        : customerMobile
        ? `${bookedBy} Guest (${customerMobile.slice(-4)})`
        : `${bookedBy} Booking #${sno}`;

    const isI20 = vehicleRaw.toLowerCase().includes('i20');
    const vehicleKey: 'ertiga' | 'i20' = isI20 ? 'i20' : 'ertiga';
    const vehicleName = isI20 ? 'Hyundai i20 CNG' : 'Maruti Ertiga CNG';

    const tripType: 'Round Trip' | 'One Way' = /drop/i.test(tripTypeRaw) ? 'One Way' : 'Round Trip';
    const estimateKm = parseAmountValue(estKmRaw);
    const actualKm = parseAmountValue(actualKmRaw) || estimateKm;

    const fuelLow = fuelRaw.toLowerCase();
    const fuelType: 'CNG' | 'Petrol' | 'Hybrid' =
      fuelLow === 'petrol' ? 'Petrol' : fuelLow === 'both' ? 'Hybrid' : 'CNG';

    // Detect per-km rate in Theka Cost column (e.g. "Rs 13 per KM", "Rs13/km", "16 per km")
    const perKmMatch = thekaRaw.match(/(\d+(?:\.\d+)?)\s*(?:per\s*km|\/km)/i);
    const pricingMode: 'per_km' | 'fixed_package' = perKmMatch ? 'per_km' : 'fixed_package';
    const perKmRate = perKmMatch ? Number(perKmMatch[1]) : isI20 ? 12 : 14;

    const fuelPaidByCustomer = /customer/i.test(fuelCostRaw);
    const fuelCost = fuelPaidByCustomer ? 0 : parseAmountValue(fuelCostRaw);
    const driverCharge = parseAmountValue(driverChargeRaw);
    const tollCost = parseAmountValue(tollRaw);
    const brokerCharge = parseAmountValue(brokerRaw);
    const otherCost = parseAmountValue(otherCostRaw);
    const otherCostNote = otherCostRaw && /[a-z]/i.test(otherCostRaw) ? otherCostRaw : '';

    const rawBookingAmount = parseAmountValue(bookingAmtRaw);
    const rawThekaAmount = parseAmountValue(thekaRaw);
    const rawProfit = parseAmountValue(profitRaw);

    const directExpenses = fuelCost + driverCharge + tollCost + brokerCharge + otherCost;

    let bookingAmount = rawBookingAmount;
    if (bookingAmount === 0 && rawThekaAmount > 0) {
      bookingAmount = rawThekaAmount;
    }
    if (bookingAmount === 0 && rawProfit > 0) {
      bookingAmount = directExpenses + rawProfit;
    }
    // Special case: row 145 (9000 paid + 600 pending) & row 146 (2000 paid + 2500 pending)
    if (bookingAmount === 0 && /9000\s*paid/i.test(finalStatusNote)) {
      bookingAmount = 9600;
    } else if (bookingAmount === 0 && /2000\s*paid\s*and\s*2500\s*pending/i.test(finalStatusNote)) {
      bookingAmount = 4500;
    } else if (bookingAmount === 0 && actualKm > 0) {
      // Unsettled / ongoing trip (e.g. row 154 Pramod Pal Gonda -> Rishikesh 1525 km or pending baraat)
      bookingAmount = Math.max(directExpenses, actualKm * (isI20 ? 12 : 13));
    }

    const reportedProfit =
      rawProfit > 0
        ? rawProfit
        : Math.max(0, bookingAmount - directExpenses);

    const status: 'Completed' | 'Ongoing' | 'Confirmed' = statusRaw.toLowerCase().includes('completed')
      ? 'Completed'
      : 'Ongoing';

    const pendingInfo =
      status === 'Ongoing'
        ? { isPending: true, pendingAmount: bookingAmount }
        : parsePendingAmount(finalStatusNote, bookingAmount);

    if (finalStatusNote || settlementNote) {
      settlementNotes.push({
        sno,
        monthSection: currentMonth,
        date: parsedStart.date,
        finalStatusNote,
        settlementNote,
      });
    }

    trips.push({
      sno,
      monthSection: currentMonth,
      bookingDate: parsedBookingDate.date,
      startDate: parsedStart.date,
      startTime: parsedStart.time,
      endDate: parsedEnd.date,
      endTime: parsedEnd.time,
      customerName,
      customerMobile,
      bookedBy,
      source,
      destination,
      vehicleKey,
      vehicleName,
      tripType,
      estimateKm,
      actualKm,
      fuelType,
      fuelRaw: fuelRaw || 'CNG',
      thekaRaw,
      pricingMode,
      perKmRate,
      fuelCost,
      fuelPaidByCustomer,
      driverCharge,
      tollCost,
      brokerCharge,
      driverName: normalizeDriverName(driverNameRaw),
      driverMobile: normalizeMobile(driverMobileRaw),
      otherCost,
      otherCostNote,
      bookingAmount,
      reportedProfit,
      status,
      pendingAmount: Math.min(bookingAmount, pendingInfo.pendingAmount),
      isPending: pendingInfo.isPending,
      finalStatusNote,
      settlementNote,
    });
  }

  const summary = trips.reduce(
    (acc, t) => {
      acc.totalTrips += 1;
      acc.totalRevenue += t.bookingAmount;
      acc.totalFuelCost += t.fuelCost;
      acc.totalDriverCost += t.driverCharge;
      acc.totalTollCost += t.tollCost;
      acc.totalBrokerCost += t.brokerCharge;
      acc.totalOtherCost += t.otherCost;
      acc.totalProfit += t.reportedProfit;
      acc.totalPendingAmount += t.pendingAmount;
      acc.totalActualKm += t.actualKm;
      if (t.vehicleKey === 'i20') acc.i20Km += t.actualKm;
      else acc.ertigaKm += t.actualKm;
      return acc;
    },
    {
      totalTrips: 0,
      totalRevenue: 0,
      totalFuelCost: 0,
      totalDriverCost: 0,
      totalTollCost: 0,
      totalBrokerCost: 0,
      totalOtherCost: 0,
      totalProfit: 0,
      totalPendingAmount: 0,
      totalActualKm: 0,
      ertigaKm: 0,
      i20Km: 0,
    }
  );

  return { trips, settlementNotes, summary };
}
