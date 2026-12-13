import assert from 'node:assert/strict';
import test from 'node:test';
import { isAllowedMobileCorsOrigin, isNativeMobileRuntime, resolveApiUrl } from './apiBase.ts';

test('resolveApiUrl preserves relative paths on web and resolves absolute URLs for mobile emulators', () => {
  assert.equal(resolveApiUrl('/api/public/branding'), '/api/public/branding');
  assert.equal(
    resolveApiUrl('/api/public/branding', 'http://10.0.2.2:3000'),
    'http://10.0.2.2:3000/api/public/branding'
  );
  assert.equal(
    resolveApiUrl('api/workspace', 'https://samriddhitravels.in/'),
    'https://samriddhitravels.in/api/workspace'
  );
  assert.equal(
    resolveApiUrl('https://router.project-osrm.org/route/v1', 'http://10.0.2.2:3000'),
    'https://router.project-osrm.org/route/v1'
  );
});

test('isNativeMobileRuntime returns false on HTTP/HTTPS web origins and true in Capacitor/Ionic runtimes', () => {
  assert.equal(isNativeMobileRuntime({ protocol: 'https:', isCapacitorNative: false }), false);
  assert.equal(isNativeMobileRuntime({ protocol: 'http:', isCapacitorNative: false }), false);
  assert.equal(isNativeMobileRuntime({ protocol: 'capacitor:', isCapacitorNative: false }), true);
  assert.equal(isNativeMobileRuntime({ protocol: 'ionic:', isCapacitorNative: false }), true);
  assert.equal(isNativeMobileRuntime({ protocol: 'https:', isCapacitorNative: true }), true);
});

test('isAllowedMobileCorsOrigin accepts Android Emulator, iOS Capacitor, and Samriddhi domains while rejecting untrusted hosts', () => {
  assert.equal(isAllowedMobileCorsOrigin('capacitor://localhost'), true);
  assert.equal(isAllowedMobileCorsOrigin('http://10.0.2.2:3000'), true);
  assert.equal(isAllowedMobileCorsOrigin('http://localhost:5173'), true);
  assert.equal(isAllowedMobileCorsOrigin('https://samriddhitravels.in'), true);
  assert.equal(isAllowedMobileCorsOrigin('https://evil.example.com'), false);
  assert.equal(
    isAllowedMobileCorsOrigin('https://custom.example.com', 'https://custom.example.com'),
    true
  );
});
