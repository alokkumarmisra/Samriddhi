import * as XLSX from 'xlsx';
import type {
  AdvanceBooking,
  BalanceSheetCategory,
  BalanceSheetEntry,
  PaymentMethod,
} from '../types/tms';
import {
  normalizeBookedBy,
  normalizeLocation,
  parseAmountValue,
  parseIndianDateAndTime,
  parseSamriddhiCsv,
  type ParsedSamriddhiDataset,
  type ParsedSamriddhiTrip,
} from './samriddhiCsvParser.ts';

export type WorkbookSheetType = 'booking_info' | 'balance_sheet' | 'advance_booking' | 'ignored';

export interface SheetClassification {
  sheetName: string;
  type: WorkbookSheetType;
  reason?: string;
}

export type ParsedBalanceSheetRow = Omit<BalanceSheetEntry, 'id' | 'agency_id' | 'created_at'>;
export type ParsedAdvanceBookingRow = Omit<
  AdvanceBooking,
  'id' | 'agency_id' | 'created_at' | 'converted_booking_id'
>;

export interface ParsedThreeSheetWorkbook {
  processedSheets: Array<{
    name: string;
    type: Exclude<WorkbookSheetType, 'ignored'>;
    rowCount: number;
  }>;
  ignoredSheets: Array<{
    name: string;
    reason: string;
  }>;
  bookingInfoRows: ParsedSamriddhiTrip[];
  balanceSheetRows: ParsedBalanceSheetRow[];
  advanceBookingRows: ParsedAdvanceBookingRow[];
}

/**
 * Classifies Excel workbook sheets for Samriddhi Travels.
 * STRICT RULE: Never consider or process any backup sheet (e.g. "backup sheet", "Backup", "Booking Backup").
 * Only processes the 3 operational sheets: Booking Info, Balance Sheet, Advance booking.
 */
export function classifyWorkbookSheet(sheetName: string): SheetClassification {
  const raw = String(sheetName || '').trim();
  const normalized = raw.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');

  if (!normalized) {
    return { sheetName: raw, type: 'ignored', reason: 'Empty sheet name' };
  }

  // Hard exclusion rule for any backup sheet
  if (/\bback\s*up\b|\bbackup\b|\bbak\b|\barchive\b/.test(normalized)) {
    return {
      sheetName: raw,
      type: 'ignored',
      reason: 'Excluded: backup sheet is ignored by policy',
    };
  }

  if (normalized.includes('advance')) {
    return { sheetName: raw, type: 'advance_booking' };
  }

  if (normalized.includes('balance') || normalized.includes('ledger')) {
    return { sheetName: raw, type: 'balance_sheet' };
  }

  if (normalized.includes('booking')) {
    return { sheetName: raw, type: 'booking_info' };
  }

  return {
    sheetName: raw,
    type: 'ignored',
    reason: 'Unrecognized sheet (only Booking Info, Balance Sheet, Advance booking are imported)',
  };
}

function normalizeHeader(cell: unknown): string {
  return String(cell ?? '')
    .toLowerCase()
    .replace(/\r?\n/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function findHeaderRow(matrix: unknown[][], keywords: string[]): number {
  const maxScan = Math.min(matrix.length, 12);
  let bestIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < maxScan; i++) {
    const row = matrix[i] || [];
    const joined = row.map(normalizeHeader).join(' | ');
    let score = 0;
    for (const kw of keywords) {
      if (joined.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestScore > 0 ? bestIdx : 0;
}

function findCol(headers: string[], patterns: RegExp[]): number {
  for (const pat of patterns) {
    const idx = headers.findIndex((h) => pat.test(h));
    if (idx >= 0) return idx;
  }
  return -1;
}

function toMonthLabel(isoDate: string): string {
  const dt = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return 'General';
  return dt.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
}

function inferBalanceCategory(text: string, credit: number, debit: number): BalanceSheetCategory {
  const lower = text.toLowerCase();
  if (/maint|service|repair|tyre|cash memo|wash|dhulwai|meter/.test(lower)) return 'Maintenance';
  if (/alok|pradeep|narsingh|mother|mummy|mataji|papa|pintu|partner|settlement|clear/.test(lower)) {
    return 'Partner Settlement';
  }
  if (/emi|loan|payable|due|pending|liability/.test(lower)) return 'Liability';
  if (/capital|invest|equity|opening/.test(lower)) return 'Capital';
  if (/asset|bank|cash in hand|deposit|ertiga|i20|vehicle/.test(lower)) return 'Asset';
  if (credit > 0 && debit === 0) return 'Income';
  return 'Expense';
}

function inferAccountHead(text: string): string {
  const lower = text.toLowerCase();
  if (/mother|mummy|mataji/.test(lower)) return "Mother's Account";
  if (/pradeep/.test(lower)) return 'Pradeep Misra';
  if (/alok/.test(lower)) return 'Alok Misra';
  if (/narsingh/.test(lower)) return 'Narsingh';
  if (/pintu/.test(lower)) return 'Pintu';
  if (/i20/.test(lower)) return 'Hyundai i20 Maintenance';
  if (/ertiga|car maint|dhulwai|meter/.test(lower)) return 'Ertiga Operations';
  return 'Samriddhi General Ledger';
}

function normalizePaymentMethod(raw: string): PaymentMethod {
  const lower = raw.toLowerCase();
  if (/upi|gpay|phonepe|paytm|qr/.test(lower)) return 'UPI';
  if (/bank|neft|imps|rtgs|transfer|account/.test(lower)) return 'Bank Transfer';
  if (/card|debit|credit/.test(lower)) return 'Card';
  if (/cash/.test(lower)) return 'Cash';
  return 'UPI';
}

/**
 * Parses the "Balance Sheet" worksheet matrix into clean ledger entries.
 */
export function parseBalanceSheetMatrix(matrix: unknown[][], sheetName = 'Balance Sheet'): ParsedBalanceSheetRow[] {
  if (!matrix.length) return [];
  const headerIdx = findHeaderRow(matrix, [
    'date',
    'particular',
    'account',
    'description',
    'credit',
    'debit',
    'amount',
    'balance',
    'paid',
    'received',
  ]);
  const headers = (matrix[headerIdx] || []).map(normalizeHeader);

  const dateCol = findCol(headers, [/^date$/, /entry date/, /txn date/, /month/]);
  const headCol = findCol(headers, [/account/, /head/, /partner/, /party/, /name/, /person/]);
  const catCol = findCol(headers, [/category/, /type/, /group/, /nature/]);
  const descCol = findCol(headers, [/particular/, /desc/, /detail/, /remark/, /note/, /narration/]);
  const creditCol = findCol(headers, [/credit/, /received/, /inflow/, /income/, /deposit/, /^in$/, /^cr$/]);
  const debitCol = findCol(headers, [/debit/, /paid/, /outflow/, /expense/, /withdraw/, /^out$/, /^dr$/]);
  const amountCol = findCol(headers, [/^amount$/, /total/, /^rs$/, /value/]);
  const balanceCol = findCol(headers, [/balance/, /closing/, /net/]);
  const statusCol = findCol(headers, [/status/, /state/, /remark/]);

  const rows: ParsedBalanceSheetRow[] = [];
  let running = 0;

  for (let i = headerIdx + 1; i < matrix.length; i++) {
    const r = matrix[i] || [];
    const nonEmpty = r.filter((c) => String(c ?? '').trim() !== '');
    if (nonEmpty.length === 0) continue;

    const firstCell = String(r[0] ?? '').trim().toLowerCase();
    if (/^(grand\s*)?total\b|^sub\s*total\b/.test(firstCell)) continue;

    const rawDate = dateCol >= 0 ? String(r[dateCol] ?? '').trim() : '';
    const parsedDate = parseIndianDateAndTime(rawDate, '2026-06-01').date;
    const rawDesc =
      descCol >= 0
        ? String(r[descCol] ?? '').trim()
        : r
            .map((c) => String(c ?? '').trim())
            .filter((s) => s.length > 2 && Number.isNaN(Number(s.replace(/,/g, ''))))
            .join(' · ');

    const rawHead = headCol >= 0 ? String(r[headCol] ?? '').trim() : '';
    const rawCat = catCol >= 0 ? String(r[catCol] ?? '').trim() : '';
    const rawStatus = statusCol >= 0 ? String(r[statusCol] ?? '').trim() : '';

    let credit = creditCol >= 0 ? parseAmountValue(String(r[creditCol] ?? '')) : 0;
    let debit = debitCol >= 0 ? parseAmountValue(String(r[debitCol] ?? '')) : 0;

    if (credit === 0 && debit === 0 && amountCol >= 0) {
      const amtStr = String(r[amountCol] ?? '').trim();
      const val = parseAmountValue(amtStr.replace(/^-/, ''));
      if (amtStr.startsWith('-') || /paid|debit|expense|out|maint/i.test(`${rawCat} ${rawDesc}`)) {
        debit = val;
      } else {
        credit = val;
      }
    }

    if (credit === 0 && debit === 0 && !rawDesc && !rawHead) continue;

    const explicitBalance = balanceCol >= 0 ? parseAmountValue(String(r[balanceCol] ?? '')) : 0;
    running = explicitBalance > 0 ? explicitBalance : Math.round((running + credit - debit) * 100) / 100;

    const combinedText = `${rawHead} ${rawCat} ${rawDesc}`;
    const account_head = rawHead || inferAccountHead(combinedText);
    const category = inferBalanceCategory(rawCat || combinedText, credit, debit);
    const status: 'Settled' | 'Pending' = /pending|due|unpaid|to be paid|has to pay/i.test(
      `${rawStatus} ${rawDesc}`
    )
      ? 'Pending'
      : 'Settled';

    rows.push({
      entry_date: parsedDate,
      month_label: toMonthLabel(parsedDate),
      account_head,
      category,
      description: rawDesc || `${account_head} ledger entry`,
      credit_amount: Math.round(credit),
      debit_amount: Math.round(debit),
      running_balance: Math.round(running),
      status,
      source_sheet: sheetName,
    });
  }

  return rows;
}

/**
 * Parses the "Advance booking" worksheet matrix into clean Advance Booking pipeline rows.
 */
export function parseAdvanceBookingMatrix(matrix: unknown[][]): ParsedAdvanceBookingRow[] {
  if (!matrix.length) return [];
  const headerIdx = findHeaderRow(matrix, [
    'customer',
    'mobile',
    'date',
    'source',
    'destination',
    'advance',
    'vehicle',
    'booking',
  ]);
  const headers = (matrix[headerIdx] || []).map(normalizeHeader);

  const refCol = findCol(headers, [/^s\s*no$/, /^sno$/, /ref/, /booking\s*no/, /id/]);
  const bookDateCol = findCol(headers, [/booking date/, /booked on/, /entry date/]);
  const travelDateCol = findCol(headers, [/start/, /travel/, /journey/, /pickup date/, /^date$/]);
  const returnDateCol = findCol(headers, [/end/, /return/, /drop date/]);
  const custCol = findCol(headers, [/customer/, /guest/, /client/, /party/, /^name$/]);
  const mobileCol = findCol(headers, [/mobile/, /phone/, /contact/, /number/]);
  const bookedByCol = findCol(headers, [/booked by/, /source channel/, /channel/, /agent/, /broker/]);
  const pickupCol = findCol(headers, [/source/, /pickup/, /from/, /origin/]);
  const destCol = findCol(headers, [/destination/, /^to$/, /drop/, /route/]);
  const vehicleCol = findCol(headers, [/vehicle/, /car/, /cab/]);
  const tripTypeCol = findCol(headers, [/trip type/, /side/, /type/]);
  const kmCol = findCol(headers, [/km/, /distance/]);
  const fareCol = findCol(headers, [/total/, /booking amount/, /theka/, /fare/, /estimate.*amount/, /rate/]);
  const advCol = findCol(headers, [/advance/, /token/, /paid/, /deposit/]);
  const balCol = findCol(headers, [/balance/, /pending/, /remaining/, /due/]);
  const modeCol = findCol(headers, [/mode/, /method/, /via/]);
  const recByCol = findCol(headers, [/received by/, /collected by/, /account/]);
  const statusCol = findCol(headers, [/status/, /state/]);
  const notesCol = findCol(headers, [/note/, /remark/, /comment/, /instruction/]);

  const rows: ParsedAdvanceBookingRow[] = [];

  for (let i = headerIdx + 1; i < matrix.length; i++) {
    const r = matrix[i] || [];
    const nonEmpty = r.filter((c) => String(c ?? '').trim() !== '');
    if (nonEmpty.length < 2) continue;

    const customer_name = custCol >= 0 ? String(r[custCol] ?? '').trim() : '';
    const destinationRaw = destCol >= 0 ? String(r[destCol] ?? '').trim() : '';
    if (!customer_name && !destinationRaw) continue;
    if (/^(grand\s*)?total\b/i.test(customer_name)) continue;

    const travelParsed = parseIndianDateAndTime(
      travelDateCol >= 0 ? String(r[travelDateCol] ?? '') : '',
      new Date().toISOString().slice(0, 10)
    );
    const bookParsed = parseIndianDateAndTime(
      bookDateCol >= 0 ? String(r[bookDateCol] ?? '') : '',
      travelParsed.date
    );
    const returnParsed = parseIndianDateAndTime(
      returnDateCol >= 0 ? String(r[returnDateCol] ?? '') : '',
      travelParsed.date
    );

    const estimated_fare = fareCol >= 0 ? Math.round(parseAmountValue(String(r[fareCol] ?? ''))) : 0;
    const advance_amount = advCol >= 0 ? Math.round(parseAmountValue(String(r[advCol] ?? ''))) : 0;
    const explicitBal = balCol >= 0 ? Math.round(parseAmountValue(String(r[balCol] ?? ''))) : 0;
    const balance_amount = explicitBal > 0 ? explicitBal : Math.max(0, estimated_fare - advance_amount);

    const rawStatus = statusCol >= 0 ? String(r[statusCol] ?? '').trim().toLowerCase() : '';
    const status: 'Confirmed' | 'Converted' | 'Cancelled' = /cancel/.test(rawStatus)
      ? 'Cancelled'
      : /convert|complete|done/.test(rawStatus)
      ? 'Converted'
      : 'Confirmed';

    const rawType = tripTypeCol >= 0 ? String(r[tripTypeCol] ?? '').trim().toLowerCase() : '';
    const trip_type: 'One Way' | 'Round Trip' = /drop|one\s*way/.test(rawType) ? 'One Way' : 'Round Trip';

    const rawRef = refCol >= 0 ? String(r[refCol] ?? '').trim() : '';
    const advance_ref = rawRef ? `ADV-${rawRef.replace(/[^A-Za-z0-9]/g, '').slice(0, 8)}` : `ADV-${String(rows.length + 1).padStart(3, '0')}`;

    rows.push({
      advance_ref,
      booking_date: bookParsed.date,
      travel_date: travelParsed.date,
      return_date: returnParsed.date >= travelParsed.date ? returnParsed.date : travelParsed.date,
      customer_name: customer_name || 'Walk-in Guest',
      customer_mobile: mobileCol >= 0 ? String(r[mobileCol] ?? '').replace(/[^\d]/g, '').slice(-10) : '',
      booked_by: normalizeBookedBy(bookedByCol >= 0 ? String(r[bookedByCol] ?? '') : 'Direct / Self'),
      source_location: normalizeLocation(pickupCol >= 0 ? String(r[pickupCol] ?? '') : 'Gonda') || 'Gonda',
      destination: normalizeLocation(destinationRaw) || 'Lucknow',
      vehicle_preference: (vehicleCol >= 0 ? String(r[vehicleCol] ?? '').trim() : '') || 'Ertiga',
      trip_type,
      estimated_km: kmCol >= 0 ? Math.round(parseAmountValue(String(r[kmCol] ?? ''))) : 150,
      estimated_fare,
      advance_amount,
      balance_amount,
      payment_mode: normalizePaymentMethod(modeCol >= 0 ? String(r[modeCol] ?? '') : 'UPI'),
      received_by: (recByCol >= 0 ? String(r[recByCol] ?? '').trim() : '') || 'Alok Misra',
      status,
      notes: notesCol >= 0 ? String(r[notesCol] ?? '').trim() : '',
    });
  }

  return rows;
}

/**
 * Parses an Excel (.xlsx / .xls) or CSV file buffer into the 3 operational sheets ONLY.
 * Backup sheets are strictly ignored and reported in `ignoredSheets`.
 */
export function parseExcelWorkbookBuffer(
  buffer: ArrayBuffer | Uint8Array,
  filename = 'workbook.xlsx'
): ParsedThreeSheetWorkbook {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  const processedSheets: ParsedThreeSheetWorkbook['processedSheets'] = [];
  const ignoredSheets: ParsedThreeSheetWorkbook['ignoredSheets'] = [];
  let bookingInfoRows: ParsedSamriddhiTrip[] = [];
  let balanceSheetRows: ParsedBalanceSheetRow[] = [];
  let advanceBookingRows: ParsedAdvanceBookingRow[] = [];

  const isSingleCsv = /\.csv$/i.test(filename) && wb.SheetNames.length === 1;

  for (const sheetName of wb.SheetNames) {
    const effectiveName = isSingleCsv ? filename.replace(/\.csv$/i, '') : sheetName;
    const classification = classifyWorkbookSheet(effectiveName);

    if (classification.type === 'ignored') {
      ignoredSheets.push({
        name: sheetName,
        reason: classification.reason || 'Excluded sheet',
      });
      continue;
    }

    const ws = wb.Sheets[sheetName];
    if (!ws) continue;

    if (classification.type === 'booking_info') {
      const csvText = XLSX.utils.sheet_to_csv(ws);
      const parsed = parseSamriddhiCsv(csvText);
      bookingInfoRows = bookingInfoRows.concat(parsed.trips);
      processedSheets.push({
        name: sheetName,
        type: 'booking_info',
        rowCount: parsed.trips.length,
      });
    } else if (classification.type === 'balance_sheet') {
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: '' });
      const parsed = parseBalanceSheetMatrix(matrix, sheetName);
      balanceSheetRows = balanceSheetRows.concat(parsed);
      processedSheets.push({
        name: sheetName,
        type: 'balance_sheet',
        rowCount: parsed.length,
      });
    } else if (classification.type === 'advance_booking') {
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: '' });
      const parsed = parseAdvanceBookingMatrix(matrix);
      advanceBookingRows = advanceBookingRows.concat(parsed);
      processedSheets.push({
        name: sheetName,
        type: 'advance_booking',
        rowCount: parsed.length,
      });
    }
  }

  return {
    processedSheets,
    ignoredSheets,
    bookingInfoRows,
    balanceSheetRows,
    advanceBookingRows,
  };
}

/**
 * Extracts real Balance Sheet partner settlements & maintenance ledger items
 * from the attached Booking Info CSV notes so the Balance Sheet tab is immediately useful.
 */
export function extractInitialBalanceSheetFromBookingCsv(
  parsed: ParsedSamriddhiDataset
): ParsedBalanceSheetRow[] {
  const entries: ParsedBalanceSheetRow[] = [];
  const seenSno = new Set<number>();
  let running = 0;

  // 1. Real partner settlement & ledger notes from the spreadsheet
  for (const note of parsed.settlementNotes) {
    if (note.sno) seenSno.add(note.sno);
    const text = [note.finalStatusNote, note.settlementNote].filter(Boolean).join(' · ').trim();
    if (!text) continue;
    const lower = text.toLowerCase();

    let amount = 0;
    const sumMatch = text.match(/(\d[\d,]*)\s*\+\s*(?:rs\.?\s*)?(\d[\d,]*)(?:\s*\+\s*(?:rs\.?\s*)?(\d[\d,]*))?/i);
    const plusWordMatch = text.match(/(\d[\d,]*)\s+plus\s+(\d[\d,]*)/i);
    const rsMatch = text.match(/(?:rs\.?\s*|=\s*)(\d[\d,]*)/i);
    const leadNumMatch = text.match(/^"?(\d[\d,]+)/);

    if (sumMatch) {
      amount =
        parseAmountValue(sumMatch[1]) +
        parseAmountValue(sumMatch[2]) +
        (sumMatch[3] ? parseAmountValue(sumMatch[3]) : 0);
    } else if (plusWordMatch) {
      amount = parseAmountValue(plusWordMatch[1]) + parseAmountValue(plusWordMatch[2]);
    } else if (rsMatch) {
      amount = parseAmountValue(rsMatch[1]);
    } else if (leadNumMatch) {
      amount = parseAmountValue(leadNumMatch[1]);
    }

    if (amount <= 0) continue;

    const isDebit =
      /maint|cash memo|dhulwai|driver|meter|cng|to be paid|has to pay|diya|paid to|transfer|account me|mataji|mummy/i.test(
        lower
      ) && !/ne diya|advance|full payment|all payment cleared/i.test(lower);

    const credit = isDebit ? 0 : Math.round(amount);
    const debit = isDebit ? Math.round(amount) : 0;
    running = Math.round(running + credit - debit);

    const entryDate = note.date || '2026-06-01';

    entries.push({
      entry_date: entryDate,
      month_label: toMonthLabel(entryDate),
      account_head: inferAccountHead(text),
      category: inferBalanceCategory(text, credit, debit),
      description: `${note.sno ? `Row #${note.sno}: ` : ''}${text}`,
      credit_amount: credit,
      debit_amount: debit,
      running_balance: running,
      status: /to be paid|has to pay|pending/i.test(lower) ? 'Pending' : 'Settled',
      source_sheet: 'Booking Info Notes',
    });
  }

  // 2. Also include trip rows that had explicit maintenance/mother account notes not already covered above
  for (const r of parsed.trips) {
    if (seenSno.has(r.sno)) continue;
    const combinedNote = [r.finalStatusNote, r.settlementNote].filter(Boolean).join(' · ').trim();
    if (!combinedNote) continue;
    const lower = combinedNote.toLowerCase();
    if (/mother|mummy|mataji|alok ke pass|alok ko diya|alok account|meantinence|maintenance/.test(lower)) {
      const m = combinedNote.match(/(\d[\d,]+)/);
      const amt = m ? Math.round(parseAmountValue(m[1])) : r.bookingAmount;
      if (amt <= 0) continue;
      const isMaint = /meantinence|maintenance/.test(lower);
      const credit = isMaint ? 0 : amt;
      const debit = isMaint ? amt : 0;
      running = Math.round(running + credit - debit);

      entries.push({
        entry_date: r.startDate,
        month_label: toMonthLabel(r.startDate),
        account_head: inferAccountHead(combinedNote),
        category: isMaint ? 'Maintenance' : 'Partner Settlement',
        description: `ST-${String(r.sno).padStart(3, '0')} (${r.source} → ${r.destination}): ${combinedNote}`,
        credit_amount: credit,
        debit_amount: debit,
        running_balance: running,
        status: /pending/i.test(lower) ? 'Pending' : 'Settled',
        source_sheet: 'Booking Info Notes',
      });
    }
  }

  return entries;
}

/**
 * Extracts real advance-booked journeys from the attached CSV (rows booked >= 4 days ahead
 * or still open/upcoming like Row 154 Gonda -> Rishikesh) so the Advance Bookings view starts populated.
 */
export function extractInitialAdvanceBookingsFromBookingCsv(
  parsed: ParsedSamriddhiDataset
): ParsedAdvanceBookingRow[] {
  const list: ParsedAdvanceBookingRow[] = [];

  for (const r of parsed.trips) {
    const bDate = new Date(`${r.bookingDate}T00:00:00`).getTime();
    const sDate = new Date(`${r.startDate}T00:00:00`).getTime();
    const leadDays = Number.isNaN(bDate) || Number.isNaN(sDate) ? 0 : (sDate - bDate) / 86_400_000;

    // Include open/ongoing upcoming booking (Row 154) and bookings reserved 4+ days in advance
    if (r.status === 'Ongoing' || leadDays >= 4) {
      const estimatedFare = r.bookingAmount || Math.round((r.actualKm || r.estimateKm || 150) * 13);
      const isOngoing = r.status === 'Ongoing';
      const advanceAmt = isOngoing ? Math.round(estimatedFare * 0.25) : Math.min(2000, Math.round(estimatedFare * 0.3));
      list.push({
        advance_ref: `ADV-${String(r.sno).padStart(3, '0')}`,
        booking_date: r.bookingDate,
        travel_date: r.startDate,
        return_date: r.endDate,
        customer_name: r.customerName,
        customer_mobile: r.customerMobile,
        booked_by: r.bookedBy,
        source_location: r.source,
        destination: r.destination,
        vehicle_preference: r.vehicleName,
        trip_type: r.tripType,
        estimated_km: r.estimateKm || r.actualKm,
        estimated_fare: estimatedFare,
        advance_amount: advanceAmt,
        balance_amount: isOngoing ? Math.max(0, estimatedFare - advanceAmt) : r.pendingAmount,
        payment_mode: 'UPI',
        received_by: /alok/i.test(r.finalStatusNote) ? 'Alok Misra' : 'Pradeep Misra',
        status: isOngoing ? 'Confirmed' : 'Converted',
        notes:
          r.finalStatusNote ||
          (isOngoing
            ? 'Advance reservation ready for final settlement'
            : `Converted to ST-${String(r.sno).padStart(3, '0')}`),
      });
    }
  }

  return list.sort((a, b) => (a.status === 'Confirmed' ? -1 : 1) - (b.status === 'Confirmed' ? -1 : 1));
}
