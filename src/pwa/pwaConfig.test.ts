import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { SAMRIDDHI_PWA_MANIFEST } from './manifestConfig.ts';
import {
  detectMobilePlatform,
  isInAppBrowser,
  isStandaloneDisplayMode,
  shouldShowInstallEntry,
} from './platformDetect.ts';

test('SAMRIDDHI_PWA_MANIFEST satisfies Android and iOS installability standards', () => {
  assert.equal(SAMRIDDHI_PWA_MANIFEST.id, '/');
  assert.equal(SAMRIDDHI_PWA_MANIFEST.start_url, '/');
  assert.equal(SAMRIDDHI_PWA_MANIFEST.scope, '/');
  assert.equal(SAMRIDDHI_PWA_MANIFEST.display, 'standalone');
  assert.ok(SAMRIDDHI_PWA_MANIFEST.short_name.length <= 12);

  const icon192 = SAMRIDDHI_PWA_MANIFEST.icons.find((i) => i.sizes === '192x192');
  const icon512Any = SAMRIDDHI_PWA_MANIFEST.icons.find(
    (i) => i.sizes === '512x512' && i.purpose === 'any'
  );
  const icon512Maskable = SAMRIDDHI_PWA_MANIFEST.icons.find(
    (i) => i.sizes === '512x512' && i.purpose === 'maskable'
  );

  assert.ok(icon192);
  assert.ok(icon512Any);
  assert.ok(icon512Maskable);
  assert.notEqual(icon512Any.src, icon512Maskable.src);

  // Confirm physical icon files exist in public/
  for (const rel of [
    'public/icon.svg',
    'public/apple-touch-icon.png',
    'public/pwa-192x192.png',
    'public/pwa-512x512.png',
    'public/pwa-maskable-512x512.png',
  ]) {
    assert.ok(fs.existsSync(path.resolve(process.cwd(), rel)), `Missing icon file: ${rel}`);
  }
});

test('detectMobilePlatform classifies iOS Safari, iPadOS, Android, and desktop user agents', () => {
  assert.equal(
    detectMobilePlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15'),
    'ios'
  );
  assert.equal(
    detectMobilePlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5),
    'ios'
  );
  assert.equal(
    detectMobilePlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126.0.0.0 Mobile'),
    'android'
  );
  assert.equal(
    detectMobilePlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/126.0.0.0', 0),
    'desktop'
  );
});

test('isInAppBrowser flags restricted WebViews while allowing standard Chrome and Safari', () => {
  assert.equal(isInAppBrowser('Mozilla/5.0 ... Instagram 312.0 ...'), true);
  assert.equal(isInAppBrowser('Mozilla/5.0 ... WhatsApp/2.24 ...'), true);
  assert.equal(isInAppBrowser('Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36'), true);
  assert.equal(
    isInAppBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126.0.0.0 Mobile Safari/537.36'),
    false
  );
  assert.equal(
    isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Version/17.5 Mobile/15E148 Safari/604.1'),
    false
  );
});

test('standalone detection suppresses install button once installed', () => {
  assert.equal(isStandaloneDisplayMode(true, false), true);
  assert.equal(isStandaloneDisplayMode(false, true), true);
  assert.equal(isStandaloneDisplayMode(false, false), false);

  assert.equal(
    shouldShowInstallEntry({ isInstalled: true, hasNativePrompt: true, platform: 'android' }),
    false
  );
  assert.equal(
    shouldShowInstallEntry({ isInstalled: false, hasNativePrompt: false, platform: 'ios' }),
    true
  );
  assert.equal(
    shouldShowInstallEntry({ isInstalled: false, hasNativePrompt: true, platform: 'desktop' }),
    true
  );
});
