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
    updates.push('password_hash = ?', 'email_verified = 1');
    params.push(hashPassword(envPassword));
  }

  if (updates.length === 0) {
    return { updated: false };
  }

  params.push(ownerRow.id);
  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  return { updated: true };
}
