import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { hashPassword, verifyPassword } from './password.ts';
import {
  claimInitialOwner,
  isOwnerSetupRequired,
  resolveOwnerSeedConfig,
  syncConfiguredOwnerFromEnv,
} from './ownerEnv.ts';

function setupUsersDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      driver_id TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      email_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);
  return db;
}

test('resolveOwnerSeedConfig uses OWNER_* env vars when provided', () => {
  const cfg = resolveOwnerSeedConfig({
    NODE_ENV: 'production',
    OWNER_NAME: 'Alok Misra',
    OWNER_EMAIL: 'ALOK@SAMRIDDHITRAVELS.IN',
    OWNER_PASSWORD: 'MyStrongTestPassword123!',
  });

  assert.equal(cfg.name, 'Alok Misra');
  assert.equal(cfg.email, 'alok@samriddhitravels.in');
  assert.equal(cfg.password, 'MyStrongTestPassword123!');
  assert.equal(cfg.hasExplicitPassword, true);
});

test('resolveOwnerSeedConfig avoids default dev password in production when OWNER_PASSWORD is unset', () => {
  const prodCfg = resolveOwnerSeedConfig({ NODE_ENV: 'production' });
  assert.equal(prodCfg.password, '');
  assert.equal(prodCfg.hasExplicitPassword, false);

  const devCfg = resolveOwnerSeedConfig({ NODE_ENV: 'development' });
  assert.equal(devCfg.password, 'password123');
  assert.equal(devCfg.hasExplicitPassword, false);
});

test('syncConfiguredOwnerFromEnv updates owner name, email, and password hash safely', () => {
  const db = setupUsersDb();
  const oldHash = hashPassword('password123');
  db.prepare(
    `INSERT INTO users (id, agency_id, full_name, email, password_hash, role, is_active, email_verified, created_at)
     VALUES ('usr-owner', 'agency-1', 'Alok Misra', 'alok@samriddhitravels.in', ?, 'owner', 1, 1, '2025-09-01T00:00:00.000Z')`
  ).run(oldHash);

  const res = syncConfiguredOwnerFromEnv(db, 'agency-1', {
    OWNER_NAME: 'Alok Kumar Misra',
    OWNER_EMAIL: 'owner@samriddhitravels.in',
    OWNER_PASSWORD: 'CustomOwnerPass!2026',
  });

  assert.equal(res.updated, true);
  const row = db.prepare('SELECT full_name, email, password_hash FROM users WHERE id = ?').get('usr-owner') as {
    full_name: string;
    email: string;
    password_hash: string;
  };
  assert.equal(row.full_name, 'Alok Kumar Misra');
  assert.equal(row.email, 'owner@samriddhitravels.in');
  assert.equal(verifyPassword('CustomOwnerPass!2026', row.password_hash), true);
  assert.equal(verifyPassword('password123', row.password_hash), false);
  db.close();
});

test('syncConfiguredOwnerFromEnv is a no-op when OWNER_* vars are absent', () => {
  const db = setupUsersDb();
  const oldHash = hashPassword('existing-custom-pw');
  db.prepare(
    `INSERT INTO users (id, agency_id, full_name, email, password_hash, role, is_active, email_verified, created_at)
     VALUES ('usr-owner', 'agency-1', 'Alok Misra', 'alok@samriddhitravels.in', ?, 'owner', 1, 1, '2025-09-01T00:00:00.000Z')`
  ).run(oldHash);

  const res = syncConfiguredOwnerFromEnv(db, 'agency-1', {});
  assert.equal(res.updated, false);

  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get('usr-owner') as { password_hash: string };
  assert.equal(verifyPassword('existing-custom-pw', row.password_hash), true);
  db.close();
});

test('isOwnerSetupRequired and claimInitialOwner handle first-run setup and lock after claiming', () => {
  const db = setupUsersDb();
  assert.equal(isOwnerSetupRequired(db, 'agency-1'), true);

  const first = claimInitialOwner(db, 'agency-1', {
    fullName: 'Alok Misra',
    email: 'alok@samriddhitravels.in',
    password: 'StrongPassword123',
  });
  assert.equal(first.ok, true);
  assert.equal(isOwnerSetupRequired(db, 'agency-1'), false);

  const second = claimInitialOwner(db, 'agency-1', {
    fullName: 'Attacker',
    email: 'attacker@example.com',
    password: 'AnotherPassword123',
  });
  assert.equal(second.ok, false);
  if (!second.ok) {
    assert.equal(second.status, 409);
  }
  db.close();
});
