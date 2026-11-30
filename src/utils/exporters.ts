import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AgencySettings, Booking, Driver, Trip, Vehicle } from '../types/tms';
import { formatINDate, formatINR, formatIndianMobile } from './formatters';
import { calculateBookingPricing, computeTripDays } from './calculations';

/**
 * Generates a real downloadable branded PDF Quotation or Tax Invoice using open-source jsPDF.
 */
export function downloadBookingDocumentPDF(params: {
  type: 'quotation' | 'invoice';
  docNumber: string;
  agency: AgencySettings;
  booking: Booking;
  vehicle?: Vehicle | null;
  driver?: Driver | null;
}) {
  const { type, docNumber, agency, booking, vehicle, driver } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const isInvoice = type === 'invoice';
  const title = isInvoice ? 'TAX INVOICE' : 'TRAVEL QUOTATION';

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 595, 92, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text(agency.agency_name || 'Travel Agency', 40, 38);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(agency.business_address || '', 40, 54);
  doc.text(
    `Phone: ${formatIndianMobile(agency.contact_number)}  |  Email: ${agency.email_address}  |  GSTIN: ${agency.gstin || 'Unregistered'}`,
    40,
    68
  );

  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text(title, 555, 38, { align: 'right' });
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Ref: ${docNumber}`, 555, 55, { align: 'right' });
  doc.text(`Date: ${formatINDate(new Date().toISOString())}`, 555, 70, { align: 'right' });

  // Customer & Journey Details
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('BILL TO / PASSENGER', 40, 118);
  doc.text('JOURNEY & FLEET DETAILS', 310, 118);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(booking.customer_name, 40, 134);
  doc.text(`Mobile: ${formatIndianMobile(booking.mobile)}`, 40, 148);
  doc.text(`Email: ${booking.email || '—'}`, 40, 162);
  doc.text(`Booking ID: ${booking.booking_number}`, 40, 176);

  const stopsLabel =
    booking.stops && booking.stops.length > 0
      ? ` via ${booking.stops.map((s) => s.location).join(', ')}`
      : '';
  doc.text(`Route: ${booking.pickup_location} -> ${booking.destination}${stopsLabel}`, 310, 134, {
    maxWidth: 245,
  });
  doc.text(
    `Dates: ${formatINDate(booking.journey_start_date)} ${booking.journey_start_time} to ${formatINDate(booking.journey_end_date)}`,
    310,
    158
  );
  doc.text(
    `Vehicle: ${vehicle ? `${vehicle.vehicle_name} (${vehicle.registration_number})` : booking.vehicle_category}`,
    310,
    172
  );
  doc.text(
    `Driver: ${driver ? `${driver.full_name} (${formatIndianMobile(driver.mobile)})` : 'Assigned before dispatch'}`,
    310,
    186
  );

  // Pricing Breakdown Table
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

  const rows: (string | number)[][] = [
    [
      booking.pricing_mode === 'fixed_package'
        ? `${booking.booking_type} Fixed Package (${booking.vehicle_category})`
        : `${booking.booking_type} Vehicle Hire (${pricing.billableKm} km @ Rs.${booking.per_km_rate}/km, min ${booking.min_km_per_day} km/day)`,
      `${days} day(s)`,
      formatINR(pricing.baseFare).replace('₹', 'Rs. '),
    ],
  ];

  if (booking.driver_allowance > 0) {
    rows.push(['Driver Bata / Allowance', `${days} day(s)`, formatINR(booking.driver_allowance).replace('₹', 'Rs. ')]);
  }
  if (booking.toll_amount > 0) {
    rows.push(['Highway Toll Charges', 'Actual / Est.', formatINR(booking.toll_amount).replace('₹', 'Rs. ')]);
  }
  if (booking.parking_amount > 0) {
    rows.push(['Parking Charges', 'Actual / Est.', formatINR(booking.parking_amount).replace('₹', 'Rs. ')]);
  }
  if (booking.state_tax_amount > 0) {
    rows.push(['Interstate Permit / Border Tax', '1', formatINR(booking.state_tax_amount).replace('₹', 'Rs. ')]);
  }
  if (booking.extra_charges > 0) {
    rows.push(['Extra Charges / Night Halt', '1', formatINR(booking.extra_charges).replace('₹', 'Rs. ')]);
  }
  if (booking.discount_amount > 0) {
    rows.push(['Discount', '—', `- ${formatINR(booking.discount_amount).replace('₹', 'Rs. ')}`]);
  }

  autoTable(doc, {
    startY: 208,
    head: [['Description', 'Units / Basis', 'Amount (INR)']],
    body: rows,
    theme: 'striped',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 9.5 },
    styles: { fontSize: 9, cellPadding: 7 },
    columnStyles: { 2: { halign: 'right' } },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 380;

  // Totals block
  const totalsStart = finalY + 18;
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Taxable Subtotal:', 385, totalsStart);
  doc.text(formatINR(pricing.taxableSubtotal).replace('₹', 'Rs. '), 555, totalsStart, { align: 'right' });

  if (booking.gst_rate > 0) {
    doc.text(`CGST (${(booking.gst_rate / 2).toFixed(1)}%):`, 385, totalsStart + 16);
    doc.text(formatINR(pricing.cgstAmount).replace('₹', 'Rs. '), 555, totalsStart + 16, { align: 'right' });
    doc.text(`SGST (${(booking.gst_rate / 2).toFixed(1)}%):`, 385, totalsStart + 32);
    doc.text(formatINR(pricing.sgstAmount).replace('₹', 'Rs. '), 555, totalsStart + 32, { align: 'right' });
  }

  const grandY = booking.gst_rate > 0 ? totalsStart + 54 : totalsStart + 24;
  doc.setDrawColor(203, 213, 225);
  doc.line(385, grandY - 12, 555, grandY - 12);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Grand Total:', 385, grandY);
  doc.text(formatINR(pricing.totalAmount).replace('₹', 'Rs. '), 555, grandY, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Amount Received:', 385, grandY + 18);
  doc.text(formatINR(booking.paid_amount).replace('₹', 'Rs. '), 555, grandY + 18, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.text('Balance Payable:', 385, grandY + 34);
  doc.text(formatINR(Math.max(0, pricing.totalAmount - booking.paid_amount)).replace('₹', 'Rs. '), 555, grandY + 34, {
    align: 'right',
  });

  // Payment details & Terms
  const footerY = Math.max(grandY + 62, 560);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('PAYMENT & BANK DETAILS', 40, footerY);
  doc.setFont('helvetica', 'normal');
  doc.text(`Bank: ${agency.bank_name || '—'}  |  A/C: ${agency.account_number || '—'}  |  IFSC: ${agency.ifsc_code || '—'}`, 40, footerY + 14);
  doc.text(`UPI ID: ${agency.upi_id || '—'}  |  PAN: ${agency.pan || '—'}`, 40, footerY + 28);

  doc.setFont('helvetica', 'bold');
  doc.text('TERMS & CONDITIONS', 40, footerY + 52);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(agency.terms_and_conditions || 'Standard agency terms apply.', 40, footerY + 66, { maxWidth: 515 });

  doc.save(`${docNumber}.pdf`);
}

export function downloadTripSheetPDF(agency: AgencySettings, trip: Trip, vehicle?: Vehicle | null, driver?: Driver | null) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 595, 76, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(`${agency.agency_name} — TRIP DUTY SHEET`, 40, 36);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Trip ID: ${trip.trip_number}  |  Status: ${trip.status}`, 40, 56);

  autoTable(doc, {
    startY: 96,
    head: [['Trip Field', 'Recorded Value']],
    body: [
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
    ],
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59] },
  });

  doc.save(`${trip.trip_number}-duty-sheet.pdf`);
}

export function downloadReportPDF(agency: AgencySettings, reportTitle: string, headers: string[], rows: (string | number)[][]) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text(`${agency.agency_name} — ${reportTitle}`, 40, 38);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Generated on ${formatINDate(new Date().toISOString())}`, 40, 54);

  autoTable(doc, {
    startY: 68,
    head: [headers],
    body: rows,
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 5 },
  });

  doc.save(`${reportTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
}

/**
 * Exports any report directly as an Excel-compatible SpreadsheetML (.xls) or CSV file with zero paid libs.
 */
export function downloadExcelReport(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeXml = (val: string | number) =>
    String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const headerCells = headers
    .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');

  const dataRows = rows
    .map(
      (row) =>
        `<Row>${row
          .map((cell) => {
            const isNum = typeof cell === 'number' && Number.isFinite(cell);
            return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(cell)}</Data></Cell>`;
          })
          .join('')}</Row>`
    )
    .join('');

  const workbookXml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="Report">
  <Table>
   <Row>${headerCells}</Row>
   ${dataRows}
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
