import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOUR_PACKAGES,
  filterTourPackages,
  validateEnquiryInput,
} from './websiteCatalog.ts';

test('TOUR_PACKAGES contains 4 featured packages and 6 total packages', () => {
  assert.equal(TOUR_PACKAGES.length, 6);
  const featured = TOUR_PACKAGES.filter((p) => p.featured);
  assert.equal(featured.length, 4);
  assert.deepEqual(
    featured.map((p) => p.title),
    ['Char Dham Yatra', 'Royal Rajasthan', 'Himalayan Escape', 'Kerala Backwaters']
  );
});

test('filterTourPackages returns matching packages per category', () => {
  assert.equal(filterTourPackages(TOUR_PACKAGES, 'All').length, 6);
  assert.equal(filterTourPackages(TOUR_PACKAGES, 'Pilgrimage').length, 2);
  assert.equal(filterTourPackages(TOUR_PACKAGES, 'Hill Stations').length, 2);
  assert.equal(filterTourPackages(TOUR_PACKAGES, 'Heritage').length, 1);
  assert.equal(filterTourPackages(TOUR_PACKAGES, 'Nature').length, 1);
});

test('validateEnquiryInput catches missing fields and accepts clean Indian mobile inputs', () => {
  const invalid = validateEnquiryInput({
    full_name: 'A',
    mobile: '12345',
    email: 'bad-email',
    destination: '',
    travel_date: '',
    travelers: 0,
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.full_name);
  assert.ok(invalid.errors.mobile);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.destination);
  assert.ok(invalid.errors.travelers);

  const valid = validateEnquiryInput({
    full_name: 'Suresh Pandey',
    mobile: '+91 98399 02483',
    email: '',
    destination: 'Char Dham Yatra',
    travel_date: '2026-05-15',
    travelers: 6,
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});
