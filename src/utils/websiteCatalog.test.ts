import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_META,
  DEFAULT_WEBSITE_CONFIG,
  DEFAULT_WEBSITE_THEME,
  TOUR_PACKAGES,
  darkenHex,
  filterTourPackages,
  formatTelHref,
  lightenHex,
  parsePhoneEntries,
  sanitizeHexColor,
  sanitizeWebsiteConfig,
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
  assert.equal(DEFAULT_SITE_META.contactPhone, '+91 96827 98249 / +91 97183 83506');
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
    mobile: '+91 96827 98249',
    email: '',
    destination: 'Char Dham Yatra',
    travel_date: '2026-05-15',
    travelers: 6,
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});

test('sanitizeHexColor, darkenHex, lightenHex, parsePhoneEntries and formatTelHref sanitize inputs safely', () => {
  assert.equal(sanitizeHexColor('#d95d14', '#000000'), '#D95D14');
  assert.equal(sanitizeHexColor('#abc', '#000000'), '#AABBCC');
  assert.equal(sanitizeHexColor('javascript:alert(1)', '#D95D14'), '#D95D14');
  assert.match(darkenHex('#D95D14', 0.2), /^#[0-9A-F]{6}$/);
  assert.match(lightenHex('#D95D14', 0.2), /^#[0-9A-F]{6}$/);
  assert.equal(formatTelHref('9682798249'), 'tel:+919682798249');
  assert.equal(formatTelHref('+91 96827 98249 / +91 97183 83506'), 'tel:+919682798249');
  assert.deepEqual(parsePhoneEntries('+91 96827 98249 / +91 97183 83506'), [
    { display: '+91 96827 98249', telHref: 'tel:+919682798249' },
    { display: '+91 97183 83506', telHref: 'tel:+919718383506' },
  ]);
});

test('sanitizeWebsiteConfig preserves updated package prices & featured flags while rejecting invalid colors', () => {
  const updatedPackages = DEFAULT_WEBSITE_CONFIG.packages.map((p) =>
    p.id === 'pkg-char-dham'
      ? { ...p, priceFromInr: 31999, featured: false }
      : p.id === 'pkg-ayodhya-kashi'
      ? { ...p, featured: true }
      : p
  );

  const result = sanitizeWebsiteConfig({
    theme: {
      ...DEFAULT_WEBSITE_THEME,
      primaryColor: 'not-a-color',
      secondaryColor: '#1E3A5F',
    },
    packages: updatedPackages,
    siteMeta: {
      ...DEFAULT_SITE_META,
      contactPhone: '+91 96827 98249 / +91 97183 83506',
    },
  });

  assert.equal(result.theme.primaryColor, DEFAULT_WEBSITE_THEME.primaryColor);
  assert.equal(result.theme.secondaryColor, '#1E3A5F');
  assert.equal(result.siteMeta.contactPhone, '+91 96827 98249 / +91 97183 83506');
  const charDham = result.packages.find((p) => p.id === 'pkg-char-dham');
  const ayodhya = result.packages.find((p) => p.id === 'pkg-ayodhya-kashi');
  assert.equal(charDham?.priceFromInr, 31999);
  assert.equal(charDham?.featured, false);
  assert.equal(ayodhya?.featured, true);
});
