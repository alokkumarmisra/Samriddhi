import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  normalizeBookedBy,
  normalizeLocation,
  parseAmountValue,
  parseIndianDateAndTime,
  parseSamriddhiCsv,
} from './samriddhiCsvParser.ts';

test('parseIndianDateAndTime handles all real Samriddhi Travels date and time formats', () => {
  assert.deepEqual(parseIndianDateAndTime('29/Sep/2025'), { date: '2025-09-29', time: '08:00' });
  assert.deepEqual(parseIndianDateAndTime('11/10/2025 (03:00PM)'), { date: '2025-10-11', time: '15:00' });
  assert.deepEqual(parseIndianDateAndTime('26/Oct/2025 (11AM)'), { date: '2025-10-26', time: '11:00' });
  assert.deepEqual(parseIndianDateAndTime('18/Mar/2026(12:01AM)'), { date: '2026-03-18', time: '00:01' });
  assert.deepEqual(parseIndianDateAndTime('3rd April/2026'), { date: '2026-04-03', time: '08:00' });
  assert.deepEqual(parseIndianDateAndTime('2 May/2026'), { date: '2026-05-02', time: '08:00' });
});

test('parseAmountValue evaluates numbers, Indian commas, and additive expressions', () => {
  assert.equal(parseAmountValue('50,000'), 50000);
  assert.equal(parseAmountValue('1500+620'), 2120);
  assert.equal(parseAmountValue('600+500'), 1100);
  assert.equal(parseAmountValue('Rs 3000'), 3000);
  assert.equal(parseAmountValue('500 - Challan'), 500);
  assert.equal(parseAmountValue('Rs 13 per KM'), 0);
});

test('normalizeLocation and normalizeBookedBy clean spelling inconsistencies', () => {
  assert.equal(normalizeLocation('Ayoydha'), 'Ayodhya');
  assert.equal(normalizeLocation('Lko'), 'Lucknow');
  assert.equal(normalizeLocation('Colenganj'), 'Colonelganj');
  assert.equal(normalizeBookedBy('JD'), 'JustDial');
  assert.equal(normalizeBookedBy('Just Dial'), 'JustDial');
  assert.equal(normalizeBookedBy('V.K'), 'V.K');
});

const csvPath = path.resolve(
  process.cwd(),
  'public/assets/aistudio/Samriddhi_Travels_Booking_Details_55c5e59d'
);
// This private production booking register is gitignored and only exists in
// deployment (e.g. /var/www/travel-agency). Skip locally when absent rather
// than failing the suite on missing private data.
let runCsvTest = test.skip;
try {
  if (fs.statSync(csvPath).isFile()) runCsvTest = test;
} catch {}

runCsvTest('parseSamriddhiCsv parses the full attached Samriddhi Travels spreadsheet cleanly', () => {
  const raw = fs.readFileSync(csvPath, 'utf8');
  const parsed = parseSamriddhiCsv(raw);

  assert.ok(parsed.trips.length >= 140, `Expected at least 140 real trips, got ${parsed.trips.length}`);
  assert.ok(parsed.summary.totalRevenue > 400000, 'Expected cumulative revenue over ₹4,00,000');
  assert.ok(parsed.summary.totalActualKm > 35000, 'Expected cumulative KM over 35,000 km');
  assert.ok(parsed.settlementNotes.length >= 20, 'Expected partner/pending settlement notes preserved');

  // Verify specific landmark rows: Puri trip (#98), Khatu Shyam (#50), Kathmandu (#30), Ongoing Rishikesh (#154)
  const puri = parsed.trips.find((t) => t.sno === 98);
  assert.ok(puri);
  assert.equal(puri.customerName, 'Doodhnath');
  assert.equal(puri.destination, 'Puri');
  assert.equal(puri.bookingAmount, 50000);
  assert.equal(puri.fuelCost, 20700);
  assert.equal(puri.otherCost, 500);

  const kathmandu = parsed.trips.find((t) => t.sno === 30);
  assert.ok(kathmandu);
  assert.equal(kathmandu.fuelPaidByCustomer, true);
  assert.equal(kathmandu.fuelCost, 0);
  assert.equal(kathmandu.bookingAmount, 14500);

  const rishikesh = parsed.trips.find((t) => t.sno === 154);
  assert.ok(rishikesh);
  assert.equal(rishikesh.status, 'Ongoing');
  assert.equal(rishikesh.destination, 'Rishikesh');
  assert.equal(rishikesh.actualKm, 1525);
});
