import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AgencySettings, Booking, Driver, Trip, Vehicle } from '../types/tms';
import { formatINDate, formatINR, formatIndianMobile } from './formatters';
import { calculateBookingPricing, computeTripDays } from './calculations';

// ── Brand palette (matches the UI theme) ─────────────────────────────────
const BRAND_PRIMARY: [number, number, number] = [217, 93, 20];      // #D95D14 amber-orange
const BRAND_SECONDARY: [number, number, number] = [11, 57, 72];    // #0B3948 dark teal
const BRAND_SLATE: [number, number, number] = [15, 23, 42];        // #0f172a dark surface
const BRAND_SLATE_LIGHT: [number, number, number] = [232, 238, 245]; // #e8eef5 light panel
const BRAND_INK: [number, number, number] = [45, 55, 70];          // #2d3746 body text
const BRAND_MUTED: [number, number, number] = [120, 120, 120];     // #787878 helper text
const BRAND_BORDER: [number, number, number] = [203, 213, 225];    // #cbd5e1 borders
const BRAND_ACCENT_GREEN: [number, number, number] = [16, 185, 129]; // #10b981 positive
const BRAND_ACCENT_RED: [number, number, number] = [239, 68, 68];  // #ef4444 negative

export interface ReportExportOptions {
  dateRange?: string; // e.g. "01 Jan 2026 – 31 Jan 2026"
  currencyColumns?: number[]; // column indexes to format as INR
  includeTotals?: boolean; // add a totals row for fully-numeric columns
}

/** Header keywords that mark a column as currency for auto-formatting. */
const MONEY_KEYWORDS = [
  'inr', 'amount', 'gst', 'tax', 'total', 'paid', 'collected', 'receivable',
  'subtotal', 'revenue', 'expense', 'profit', 'allowance', 'cost', 'fare',
  'balance', 'reserve', 'charge',
];

function isMoneyHeader(header: string): boolean {
  const h = header.toLowerCase();
  if (h.includes('km') || h.includes('mileage')) return false;
  return MONEY_KEYWORDS.some((k) => h.includes(k));
}

/** Sums columns whose every cell is a finite number, returning a totals row. */
function computeTotalsRow(
  headers: string[],
  rows: (string | number)[][],
  currencyColumns: number[]
): string[] {
  return headers.map((_, colIdx) => {
    const colValues = rows.map((r) => r[colIdx]);
    if (colValues.every((v) => typeof v === 'number' && Number.isFinite(v))) {
      const sum = colValues.reduce<number>((a, b) => a + Number(b), 0);
      return currencyColumns.includes(colIdx) ? formatINR(sum) : String(sum);
    }
    return '';
  });
}

/*──────────────────────────────────────────────────────────────────────────
  PDF drawing helpers
──────────────────────────────────────────────────────────────────────────*/

type PDFCanvas = jsPDF & {
  lastAutoTable?: { finalY: number };
};

function sectionTitle(doc: PDFCanvas, label: string, x: number, y: number) {
  doc.setTextColor(...BRAND_PRIMARY);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(label, x, y);
  doc.setDrawColor(...BRAND_BORDER);
  doc.setLineWidth(0.7);
  doc.line(x, y + 2.5, x + 120, y + 2.5);
  return y + 12;
}

function brandHeader(
  doc: PDFCanvas,
  agency: AgencySettings,
  reportTitle: string,
  dateRange?: string
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;

  // Top brand band
  doc.setFillColor(...BRAND_SLATE);
  doc.rect(0, 0, pageWidth, 76, 'F');
  // Primary accent stripe
  doc.setFillColor(...BRAND_PRIMARY);
  doc.rect(0, 76, pageWidth, 5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(agency.agency_name || 'Samriddhi Travels', margin, 30);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(200, 210, 220);
  doc.text(reportTitle, margin, 46);
  doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, pageWidth - margin, 30, {
    align: 'right',
  });
  if (dateRange) {
    doc.text(`Period: ${dateRange}`, pageWidth - margin, 46, { align: 'right' });
  }

  return margin + 76 + 14; // next content Y
}

/*──────────────────────────────────────────────────────────────────────────
  Booking document (Quotation / Invoice) — beautiful branded version
──────────────────────────────────────────────────────────────────────────*/
export function downloadBookingDocumentPDF(params: {
  type: 'quotation' | 'invoice';
  docNumber: string;
  agency: AgencySettings;
  booking: Booking;
  vehicle?: Vehicle | null;
  driver?: Driver | null;
}) {
  const { type, docNumber, agency, booking, vehicle, driver } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' }) as PDFCanvas;
  const isInvoice = type === 'invoice';
  const title = isInvoice ? 'TAX INVOICE' : 'TRAVEL QUOTATION';
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;

  // ── Header band ──
  doc.setFillColor(...BRAND_SLATE);
  doc.rect(0, 0, pageWidth, 104, 'F');
  doc.setFillColor(...BRAND_PRIMARY);
  doc.rect(0, 104, pageWidth, 6, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.setFont('helvetica', 'bold');
  doc.text(agency.agency_name || 'Samriddhi Travels', margin, 36);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(200, 210, 220);
  doc.text(agency.business_address || '', margin, 52);
  doc.text(
    `Phone: ${formatIndianMobile(agency.contact_number)}  |  Email: ${agency.email_address}  |  GSTIN: ${agency.gstin || 'Unregistered'}`,
    margin,
    66
  );

  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text(title, pageWidth - margin, 36, { align: 'right' });

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Ref: ${docNumber}`, pageWidth - margin, 52, { align: 'right' });
  doc.text(`Date: ${formatINDate(new Date().toISOString())}`, pageWidth - margin, 66, {
    align: 'right',
  });

  // ── Two info cards ──
  let y = 124;
  const card = (label: string, x: number, rows: string[]) => {
    doc.setFillColor(...BRAND_SLATE_LIGHT);
    doc.setDrawColor(...BRAND_BORDER);
    doc.roundedRect(x, y, 232, 14 + rows.length * 16, 4, 4, 'FS');
    doc.setTextColor(...BRAND_PRIMARY);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text(label, x + 10, y + 10);
    doc.setTextColor(...BRAND_INK);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    rows.forEach((r, i) => doc.text(r, x + 10, y + 24 + i * 14));
    return y + 14 + rows.length * 16 + 16;
  };

  const stopsLabel =
    booking.stops && booking.stops.length > 0
      ? ` via ${booking.stops.map((s) => s.location).join(', ')}`
      : '';

  const billToRows = [
    booking.customer_name,
    `Mobile: ${formatIndianMobile(booking.mobile)}`,
    `Email: ${booking.email || '—'}`,
    `Booking ID: ${booking.booking_number}`,
  ];
  const journeyRows = [
    `Route: ${booking.pickup_location} -> ${booking.destination}${stopsLabel}`,
    `Dates: ${formatINDate(booking.journey_start_date)} ${booking.journey_start_time} → ${formatINDate(booking.journey_end_date)}`,
    `Vehicle: ${vehicle ? `${vehicle.vehicle_name} (${vehicle.registration_number})` : booking.vehicle_category}`,
    `Driver: ${driver ? `${driver.full_name} (${formatIndianMobile(driver.mobile)})` : 'Assigned before dispatch'}`,
  ];

  const nextY = card('BILL TO / PASSENGER', margin, billToRows);
  card('JOURNEY & FLEET DETAILS', margin + 256, journeyRows);
  y = Math.max(nextY, margin + 124 + 14 + 4 * 16 + 16) + 10;

  // ── Pricing table ──
  const days = computeTripDays(booking.journey_start_date, booking.journey_end_date);
  const pricing = calculateBookingPricing({
    pricingMode: booking.pricing_mode,
    estimatedDistanceKm: booking.estimated_distance_km,
    tripDays: days,
    perKmRate: booking.per_km_rate,
    minKmPerDay: booking.min_km_per_day,
    fixedPackageAmount: booking.fixed_package_amount,
    driverAllowance: booking.driver_allowance,
    tollAmount: booking.toll_amount,
    parkingAmount: booking.parking_amount,
    stateTaxAmount: booking.state_tax_amount,
    extraCharges: booking.extra_charges,
    discountAmount: booking.discount_amount,
    gstRate: booking.gst_rate,
    advanceAmount: booking.paid_amount,
  });

  const tableRows: (string | number)[][] = [
    [
      booking.pricing_mode === 'fixed_package'
        ? `${booking.booking_type} Fixed Package (${booking.vehicle_category})`
        : `${booking.booking_type} Vehicle Hire (${pricing.billableKm} km @ Rs.${booking.per_km_rate}/km, min ${booking.min_km_per_day} km/day)`,
      `${days} day(s)`,
      formatINR(pricing.baseFare).replace('₹', 'Rs. '),
    ],
  ];

  if (booking.driver_allowance > 0) {
    tableRows.push(['Driver Bata / Allowance', `${days} day(s)`, formatINR(booking.driver_allowance).replace('₹', 'Rs. ')]);
  }
  if (booking.toll_amount > 0) {
    tableRows.push(['Highway Toll Charges', 'Actual / Est.', formatINR(booking.toll_amount).replace('₹', 'Rs. ')]);
  }
  if (booking.parking_amount > 0) {
    tableRows.push(['Parking Charges', 'Actual / Est.', formatINR(booking.parking_amount).replace('₹', 'Rs. ')]);
  }
  if (booking.state_tax_amount > 0) {
    tableRows.push(['Interstate Permit / Border Tax', '1', formatINR(booking.state_tax_amount).replace('₹', 'Rs. ')]);
  }
  if (booking.extra_charges > 0) {
    tableRows.push(['Extra Charges / Night Halt', '1', formatINR(booking.extra_charges).replace('₹', 'Rs. ')]);
  }
  if (booking.discount_amount > 0) {
    tableRows.push(['Discount', '—', `- ${formatINR(booking.discount_amount).replace('₹', 'Rs. ')}`]);
  }

  const tableTitleY = y;
  doc.setTextColor(...BRAND_PRIMARY);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text('PRICING BREAKDOWN', margin, tableTitleY);

  autoTable(doc, {
    startY: tableTitleY + 8,
    head: [['Description', 'Units / Basis', 'Amount (INR)']],
    body: tableRows,
    theme: 'striped',
    headStyles: {
      fillColor: [...BRAND_PRIMARY],
      textColor: 255,
      fontSize: 9,
      fontStyle: 'bold',
    },
    styles: { fontSize: 9, cellPadding: 7, textColor: BRAND_INK },
    columnStyles: { 2: { halign: 'right' } },
  });

  const finalY = doc.lastAutoTable?.finalY || tableTitleY + 120;
  const totalsY = finalY + 20;

  // ── Totals panel ──
  const panelRight = pageWidth - margin;
  doc.setFillColor(...BRAND_SLATE_LIGHT);
  doc.setDrawColor(...BRAND_BORDER);
  doc.roundedRect(margin, totalsY, pageWidth - margin * 2, 116, 4, 4, 'FS');

  const moneyRow = (label: string, value: string, yy: number, bold = false) => {
    const textColor = bold ? BRAND_SLATE : BRAND_INK;
    doc.setFontSize(9.5);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setTextColor(...textColor);
    doc.text(label, pageWidth - margin - 120, yy, { align: 'right' });
    doc.text(value, pageWidth - margin, yy, { align: 'right' });
  };

  moneyRow('Taxable Subtotal:', formatINR(pricing.taxableSubtotal).replace('₹', 'Rs. '), totalsY + 18);
  let yy = totalsY + 34;
  if (booking.gst_rate > 0) {
    moneyRow(`CGST (${(booking.gst_rate / 2).toFixed(1)}%):`, formatINR(pricing.cgstAmount).replace('₹', 'Rs. '), yy);
    moneyRow(`SGST (${(booking.gst_rate / 2).toFixed(1)}%):`, formatINR(pricing.sgstAmount).replace('₹', 'Rs. '), yy + 16);
    yy += 32;
  }

  doc.setDrawColor(...BRAND_BORDER);
  doc.setLineWidth(0.8);
  doc.line(pageWidth - margin - 120, yy + 4, pageWidth - margin, yy + 4);
  moneyRow('Grand Total:', formatINR(pricing.totalAmount).replace('₹', 'Rs. '), yy + 16, true);

  moneyRow('Amount Received:', formatINR(booking.paid_amount).replace('₹', 'Rs. '), yy + 34);
  const balanceY = yy + 50;
  moneyRow('Balance Payable:', formatINR(Math.max(0, pricing.totalAmount - booking.paid_amount)).replace('₹', 'Rs. '), balanceY, true);

  // ── Footer ──
  const footerY = Math.max(balanceY + 44, pageWidth > 0 ? 700 : 700);
  doc.setFillColor(...BRAND_SLATE);
  doc.rect(0, footerY, pageWidth, doc.internal.pageSize.getHeight() - footerY, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('PAYMENT & BANK DETAILS', margin, footerY + 18);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(200, 210, 220);
  doc.text(`Bank: ${agency.bank_name || '—'}  |  A/C: ${agency.account_number || '—'}  |  IFSC: ${agency.ifsc_code || '—'}`, margin, footerY + 32);
  doc.text(`UPI ID: ${agency.upi_id || '—'}  |  PAN: ${agency.pan || '—'}`, margin, footerY + 46);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('TERMS & CONDITIONS', margin, footerY + 66);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(170, 180, 190);
  doc.text(agency.terms_and_conditions || 'Standard agency terms apply.', margin, footerY + 80, { maxWidth: pageWidth - margin * 2 });

  doc.save(`${docNumber}.pdf`);
}

/*──────────────────────────────────────────────────────────────────────────
  Trip sheet — beautiful branded version
──────────────────────────────────────────────────────────────────────────*/
export function downloadTripSheetPDF(agency: AgencySettings, trip: Trip, vehicle?: Vehicle | null, driver?: Driver | null) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' }) as PDFCanvas;
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;

  doc.setFillColor(...BRAND_SLATE);
  doc.rect(0, 0, pageWidth, 76, 'F');
  doc.setFillColor(...BRAND_PRIMARY);
  doc.rect(0, 76, pageWidth, 5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(`${agency.agency_name} — TRIP DUTY SHEET`, margin, 34);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(200, 210, 220);
  doc.text(`Trip ID: ${trip.trip_number}  |  Status: ${trip.status}`, margin, 54);

  const startY = 96;

  const bodyRows: (string | number)[][] = [
    ['Customer', `${trip.customer_name || '—'} (${formatIndianMobile(trip.customer_mobile)})`],
    ['Route', `${trip.starting_location} -> ${trip.destination}`],
    ['Vehicle', vehicle ? `${vehicle.vehicle_name} (${vehicle.registration_number})` : 'Unassigned'],
    ['Driver', driver ? `${driver.full_name} (${formatIndianMobile(driver.mobile)})` : 'Unassigned'],
    ['Starting Odometer', `${trip.starting_odometer} km`],
    ['Closing Odometer', `${trip.closing_odometer} km`],
    ['Total Distance Driven', `${trip.total_km} km (Planned: ${trip.planned_distance_km} km)`],
    ['Fuel / Toll / Parking', `Rs. ${trip.fuel_cost} / Rs. ${trip.toll_cost} / Rs. ${trip.parking_cost}`],
    ['Driver Allowance & Other', `Rs. ${trip.driver_allowance} / Rs. ${trip.other_expenses}`],
    ['Notes', trip.notes || 'None'],
  ];

  autoTable(doc, {
    startY,
    head: [['Trip Field', 'Recorded Value']],
    body: bodyRows,
    theme: 'grid',
    headStyles: { fillColor: [...BRAND_PRIMARY], textColor: 255, fontSize: 9, fontStyle: 'bold' },
    styles: { fontSize: 9, cellPadding: 6, textColor: BRAND_INK },
    columnStyles: { 0: { fontStyle: 'bold', textColor: [...BRAND_SECONDARY] } },
  });

  doc.save(`${trip.trip_number}-duty-sheet.pdf`);
}

/*──────────────────────────────────────────────────────────────────────────
  Generic report PDF — beautiful branded version
──────────────────────────────────────────────────────────────────────────*/
export function downloadReportPDF(
  agency: AgencySettings,
  reportTitle: string,
  headers: string[],
  rows: (string | number)[][],
  options: ReportExportOptions = {}
) {
  const { dateRange, currencyColumns = [], includeTotals = true } = options;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' }) as PDFCanvas;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;

  const moneyCols =
    currencyColumns.length > 0
      ? currencyColumns
      : headers
          .map((h, i) => (isMoneyHeader(h) ? i : -1))
          .filter((i) => i >= 0);

  const startY = brandHeader(doc, agency, reportTitle, dateRange);

  const bodyRows = rows.map((row) =>
    row.map((cell, idx) =>
      typeof cell === 'number' && moneyCols.includes(idx) ? formatINR(cell) : String(cell ?? '')
    )
  );

  const totalsRow = includeTotals && rows.length > 0 ? computeTotalsRow(headers, rows, moneyCols) : null;
  if (totalsRow) totalsRow[0] = 'TOTAL';

  const sectionY = sectionTitle(doc, 'REPORT DETAILS', margin, startY + 6);

  autoTable(doc, {
    startY: sectionY,
    head: [headers],
    body: bodyRows,
    ...(totalsRow ? { foot: [totalsRow] } : {}),
    theme: 'striped',
    headStyles: {
      fillColor: [...BRAND_SECONDARY],
      textColor: 255,
      fontSize: 9,
      fontStyle: 'bold',
    },
    footStyles: {
      fillColor: [...BRAND_SLATE_LIGHT],
      fontStyle: 'bold',
      textColor: [...BRAND_SECONDARY],
      fontSize: 9,
    },
    styles: { fontSize: 8.5, cellPadding: 5.5, textColor: BRAND_INK },
    columnStyles: Object.fromEntries(moneyCols.map((idx) => [idx, { halign: 'right' }])),
  });

  const afterTable = doc.lastAutoTable?.finalY || sectionY + 200;

  // Footer band
  const footerY = Math.min(afterTable + 20, pageHeight - 46);
  doc.setFillColor(...BRAND_SLATE);
  doc.rect(0, footerY, pageWidth, pageHeight - footerY, 'F');
  doc.setTextColor(200, 210, 220);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${rows.length} record(s) · ${new Date().toLocaleString('en-IN')} · ${agency.agency_name || 'Samriddhi Travels'}`,
    margin,
    footerY + 14
  );
  doc.text('Page 1 of 1', pageWidth - margin, footerY + 14, { align: 'right' });

  doc.save(`${reportTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
}

/*──────────────────────────────────────────────────────────────────────────
  Generic report CSV — beautifully organized with metadata + totals
──────────────────────────────────────────────────────────────────────────*/
export function downloadCsvReport(
  agency: AgencySettings,
  filename: string,
  headers: string[],
  rows: (string | number)[][],
  options: ReportExportOptions = {}
) {
  const { dateRange, currencyColumns = [], includeTotals = true } = options;
  const moneyCols =
    currencyColumns.length > 0
      ? currencyColumns
      : headers
          .map((h, i) => (isMoneyHeader(h) ? i : -1))
          .filter((i) => i >= 0);

  const escape = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
  const lines: string[] = [];

  // Metadata block — clear visibility of what this export contains.
  lines.push(['Report', escape(filename)].join(','));
  lines.push([
    'Agency',
    escape(
      agency && typeof agency === 'object' && 'agency_name' in agency
        ? String(agency.agency_name || '')
        : 'Samriddhi Travels'
    ),
  ].join(','));
  lines.push(['Generated', escape(new Date().toLocaleString('en-IN'))].join(','));
  if (dateRange) lines.push(['Period', escape(dateRange)].join(','));
  lines.push(['Records', String(rows.length)].join(','));
  lines.push(''); // visual separator
  lines.push(headers.map(escape).join(','));

  for (const row of rows) {
    lines.push(
      row
        .map((cell, idx) => {
          const rendered =
            typeof cell === 'number' && moneyCols.includes(idx) ? formatINR(cell) : String(cell ?? '');
          return escape(rendered);
        })
        .join(',')
    );
  }

  if (includeTotals && rows.length > 0) {
    lines.push('');
    lines.push(['TOTAL', ''].map(escape).join(','));
    const totals = computeTotalsRow(headers, rows, moneyCols);
    totals[0] = 'TOTAL';
    lines.push(totals.map(escape).join(','));
  }

  const csv = '\uFEFF' + lines.join('\n'); // UTF-8 BOM for Excel compatibility
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/*──────────────────────────────────────────────────────────────────────────
  Generic report Excel — currency formatting + totals row
──────────────────────────────────────────────────────────────────────────*/
export function downloadExcelReport(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
  options: ReportExportOptions = {}
) {
  const { currencyColumns = [], includeTotals = true } = options;
  const moneyCols =
    currencyColumns.length > 0
      ? currencyColumns
      : headers
          .map((h, i) => (isMoneyHeader(h) ? i : -1))
          .filter((i) => i >= 0);

  const escapeXml = (val: string | number) =>
    String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const headerCells = headers
    .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');

  const renderCell = (cell: string | number, idx: number) => {
    if (typeof cell === 'number' && moneyCols.includes(idx)) {
      return `<Cell ss:StyleID="money"><Data ss:Type="String">${escapeXml(formatINR(cell))}</Data></Cell>`;
    }
    const isNum = typeof cell === 'number' && Number.isFinite(cell);
    return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(cell)}</Data></Cell>`;
  };

  const dataRows = rows
    .map(
      (row) =>
        `<Row>${row.map((cell, idx) => renderCell(cell, idx)).join('')}</Row>`
    )
    .join('');

  let totalsXml = '';
  if (includeTotals && rows.length > 0) {
    const totals = computeTotalsRow(headers, rows, moneyCols);
    totals[0] = 'TOTAL';
    totalsXml = `<Row ss:StyleID="totalRow">${totals.map((cell, idx) => renderCell(cell, idx)).join('')}</Row>`;
  }

  const workbookXml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="money"><NumberFormat ss:Format='"₹"#,##0'/></Style>
  <Style ss:ID="totalRow"><Font ss:Bold="1"/><Interior ss:Color="#E8EEF5" ss:Pattern="Solid"/></Style>
 </Styles>
 <Worksheet ss:Name="Report">
  <Table>
   <Row>${headerCells}</Row>
   ${dataRows}
   ${totalsXml}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([workbookXml], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xls') ? filename : `${filename}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
