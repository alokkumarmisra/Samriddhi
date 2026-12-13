import { randomBytes } from 'node:crypto';
import type Database from 'better-sqlite3';
import { hashPassword } from './password.ts';

export interface OwnerSeedConfig {
  name: string;
  email: string;
  password: string;
  hasExplicitPassword: boolean;
}

const DEFAULT_OWNER_NAME = 'Alok Misra';
const DEFAULT_OWNER_EMAIL = 'alok@samriddhitravels.in';
const DEFAULT_DEV_PASSWORD = 'password123';

export function resolveOwnerSeedConfig(
  env: Record<string, string | undefined> = process.env
): OwnerSeedConfig {
  const isProd = env.NODE_ENV === 'production';
  const name = (env.OWNER_NAME || '').trim() || DEFAULT_OWNER_NAME;
  const rawEmail = (env.OWNER_EMAIL || '').trim().toLowerCase();
  const email = rawEmail.includes('@') ? rawEmail : DEFAULT_OWNER_EMAIL;
  const explicitPassword = (env.OWNER_PASSWORD || '').trim();

  if (explicitPassword.length > 0) {
    return {
      name,
      email,
      password: explicitPassword,
      hasExplicitPassword: true,
    };
  }

  return {
    name,
    email,
    password: isProd ? '' : DEFAULT_DEV_PASSWORD,
    hasExplicitPassword: false,
  };
}

export function isOwnerSetupRequired(db: Database.Database, agencyId: string): boolean {
  const row = db
    .prepare(
      `SELECT id FROM users
       WHERE agency_id = ? AND role = 'owner' AND is_active = 1 AND length(trim(password_hash)) > 0
       LIMIT 1`
    )
    .get(agencyId) as { id: string } | undefined;
  return !row;
}

export function claimInitialOwner(
  db: Database.Database,
  agencyId: string,
  input: { fullName: string; email: string; password: string },
  now: string = new Date().toISOString()
): { ok: true; userId: string } | { ok: false; status: number; error: string } {
  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (fullName.length < 2) {
    return { ok: false, status: 400, error: 'Full name must be at least 2 characters.' };
  }
  if (!email.includes('@')) {
    return { ok: false, status: 400, error: 'A valid owner email address is required.' };
  }
  if (password.length < 8) {
    return { ok: false, status: 400, error: 'Password must be at least 8 characters long.' };
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    if (!isOwnerSetupRequired(db, agencyId)) {
      db.exec('ROLLBACK');
      return { ok: false, status: 409, error: 'Owner account is already configured. Please sign in.' };
    }

    const passwordHash = hashPassword(password);
    const existingByEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string } | undefined;
    let userId: string;
    if (existingByEmail) {
      userId = existingByEmail.id;
      db.prepare(
        `UPDATE users
         SET agency_id = ?, full_name = ?, password_hash = ?, role = 'owner', driver_id = NULL,
             is_active = 1, email_verified = 1
         WHERE id = ?`
      ).run(agencyId, fullName, passwordHash, userId);
    } else {
      userId = 'usr-owner-' + randomBytes(8).toString('hex');
      db.prepare(
        `INSERT INTO users (id, agency_id, full_name, email, password_hash, role,
                            driver_id, is_active, email_verified, created_at)
         VALUES (?, ?, ?, ?, ?, 'owner', NULL, 1, 1, ?)`
      ).run(userId, agencyId, fullName, email, passwordHash, now);
    }

    db.exec('COMMIT');
    return { ok: true, userId };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function syncConfiguredOwnerFromEnv(
  db: Database.Database,
  agencyId: string,
  env: Record<string, string | undefined> = process.env
): { updated: boolean } {
  const envName = (env.OWNER_NAME || '').trim();
  const rawEnvEmail = (env.OWNER_EMAIL || '').trim().toLowerCase();
  const envEmail = rawEnvEmail.includes('@') ? rawEnvEmail : '';
  const envPassword = (env.OWNER_PASSWORD || '').trim();

  if (!envName && !envEmail && !envPassword) {
    return { updated: false };
  }

  const ownerRow = db
    .prepare(
      `SELECT id, full_name, email FROM users
       WHERE agency_id = ? AND role = 'owner'
       ORDER BY CASE WHEN id = 'usr-owner' THEN 0 ELSE 1 END, created_at ASC
       LIMIT 1`
    )
    .get(agencyId) as { id: string; full_name: string; email: string } | undefined;

  if (!ownerRow) {
    return { updated: false };
  }

  const updates: string[] = [];
  const params: unknown[] = [];

  if (envName && envName !== ownerRow.full_name) {
    updates.push('full_name = ?');
    params.push(envName);
  }

  if (envEmail && envEmail !== ownerRow.email) {
    const emailConflict = db
      .prepare('SELECT id FROM users WHERE email = ? AND id != ? LIMIT 1')
      .get(envEmail, ownerRow.id) as { id: string } | undefined;
    if (!emailConflict) {
      updates.push('email = ?', 'email_verified = 1');
      params.push(envEmail);
    }
  }

  if (envPassword.length > 0) {
    updates.push('password_hash = ?', 'is_active = 1', 'email_verified = 1');
    params.push(hashPassword(envPassword));
  }

  if (updates.length === 0) {
    return { updated: false };
  }

  params.push(ownerRow.id);
  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  return { updated: true };
}
