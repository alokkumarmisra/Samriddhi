import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  classifyWorkbookSheet,
  parseExcelWorkbookBuffer,
} from './workbookParser';

test('classifyWorkbookSheet strictly ignores backup sheets and maps the 3 valid sheets', () => {
  assert.equal(classifyWorkbookSheet('Booking Info').type, 'booking_info');
  assert.equal(classifyWorkbookSheet('Balance Sheet').type, 'balance_sheet');
  assert.equal(classifyWorkbookSheet('Advance booking').type, 'advance_booking');

  // Strict backup exclusions
  assert.equal(classifyWorkbookSheet('backup sheet').type, 'ignored');
  assert.equal(classifyWorkbookSheet('Backup Sheet').type, 'ignored');
  assert.equal(classifyWorkbookSheet('BACKUP').type, 'ignored');
  assert.equal(classifyWorkbookSheet('Booking Info Backup').type, 'ignored');
  assert.equal(classifyWorkbookSheet('Sheet4_bak').type, 'ignored');
});

test('parseExcelWorkbookBuffer processes ONLY Booking Info, Balance Sheet, and Advance booking and excludes backup sheet', () => {
  const wb = XLSX.utils.book_new();

  // 1. Booking Info sheet
  const bookingRows = [
    [
      'SNo', 'Month', 'Booking Date', 'Start Journey Date/time', 'End Journey Date/Time',
      'Customer Name', 'Customer Mobile no', 'Booked By', 'Source', 'Destination',
      'Vehicle', 'Trip Type', 'Customer Estimate KM', 'Actual Total KM', 'Fuel',
      'Theka Cost', 'Fuel Cost', 'Driver Charge', 'Toll', 'Broker Charge',
      'Driver Name', 'Driver Number', 'Other Cost', 'Booking Amount', 'Profit', 'Status', 'Final Status',
    ],
    [
      1, '', '15/Nov/2026', '15/Nov/2026', '15/Nov/2026',
      'Rajesh Verma', '9839001122', 'JD', 'Gonda', 'Ayodha',
      'Ertiga', 'Both Side', 110, 120, 'CNG',
      2200, 550, 600, 0, 0,
      'Mukesh', '8601828088', 0, 2200, 1050, 'Completed', 'All Cleared',
    ],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bookingRows), 'Booking Info');

  // 2. Balance Sheet
  const balanceRows = [
    ['Date', 'Account Head', 'Category', 'Description', 'Credit', 'Debit', 'Status'],
    ['20/Nov/2026', 'Alok Misra', 'Partner Settlement', 'Settlement received from Alok', 15000, 0, 'Settled'],
    ['22/Nov/2026', "Mother's Account", 'Partner Settlement', 'Transferred to Mataji A/c', 0, 10000, 'Settled'],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(balanceRows), 'Balance Sheet');

  // 3. Advance booking
  const advanceRows = [
    ['SNo', 'Booking Date', 'Travel Date', 'Return Date', 'Customer Name', 'Mobile', 'Booked By', 'Source', 'Destination', 'Vehicle', 'Trip Type', 'Est KM', 'Total Fare', 'Advance Paid', 'Mode', 'Received By', 'Status', 'Notes'],
    [1, '28/Nov/2026', '05/Dec/2026', '07/Dec/2026', 'Suresh Tiwari', '9918004455', 'JustDial', 'Gonda', 'Kathmandu', 'Ertiga', 'Both Side', 920, 16000, 4000, 'UPI', 'Alok Misra', 'Confirmed', 'Token received via UPI'],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(advanceRows), 'Advance booking');

  // 4. backup sheet (MUST BE IGNORED!)
  const backupRows = [
    ['SNo', 'Customer Name', 'Destination', 'Booking Amount'],
    [999, 'SHOULD NEVER APPEAR', 'Mars', 999999],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(backupRows), 'backup sheet');

  const arrayBuf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const result = parseExcelWorkbookBuffer(arrayBuf, 'Samriddhi_Travels.xlsx');

  assert.equal(result.processedSheets.length, 3);
  assert.deepEqual(
    result.processedSheets.map((s) => s.type),
    ['booking_info', 'balance_sheet', 'advance_booking']
  );

  assert.equal(result.ignoredSheets.length, 1);
  assert.equal(result.ignoredSheets[0].name, 'backup sheet');
  assert.match(result.ignoredSheets[0].reason, /backup/i);

  assert.equal(result.bookingInfoRows.length, 1);
  assert.equal(result.bookingInfoRows[0].destination, 'Ayodhya');
  assert.equal(result.bookingInfoRows[0].bookedBy, 'JustDial');

  assert.equal(result.balanceSheetRows.length, 2);
  assert.equal(result.balanceSheetRows[0].credit_amount, 15000);
  assert.equal(result.balanceSheetRows[1].debit_amount, 10000);

  assert.equal(result.advanceBookingRows.length, 1);
  assert.equal(result.advanceBookingRows[0].customer_name, 'Suresh Tiwari');
  assert.equal(result.advanceBookingRows[0].advance_amount, 4000);
  assert.equal(result.advanceBookingRows[0].balance_amount, 12000);
});
