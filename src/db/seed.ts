import { randomBytes } from 'node:crypto';
import { db, initializeDatabaseSchema, hashPassword, verifyPassword } from './schema';
import { isOwnerSetupRequired } from './ownerEnv';

const DEFAULT_AGENCY_ID = 'agency-default-001';

/**
 * Creates only the empty agency workspace. Never imports private customer,
 * driver, vehicle, booking, or financial records from source-controlled files.
 * Production owner credentials may be supplied via OWNER_EMAIL / OWNER_PASSWORD
 * or claimed via the one-time first-run setup flow.
 */
export function seedInitialData() {
  initializeDatabaseSchema();

  const now = new Date().toISOString();
  db.prepare('INSERT OR IGNORE INTO agencies (id, name, created_at) VALUES (?, ?, ?)')
    .run(DEFAULT_AGENCY_ID, 'Samriddhi Travels', now);

  db.prepare(`
    INSERT OR IGNORE INTO agency_settings (id, agency_id, agency_name, updated_at)
    VALUES (?, ?, ?, ?)
  `).run('set-default', DEFAULT_AGENCY_ID, 'Samriddhi Travels', now);

  const rawOwnerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase() || '';
  const ownerEmail = rawOwnerEmail.includes('@') ? rawOwnerEmail : '';
  const ownerPassword = (process.env.OWNER_PASSWORD || '').trim();
  const ownerName = process.env.OWNER_NAME?.trim() || 'Agency Owner';

  // In production, disable any legacy accounts still using the published demo password.
  if (process.env.NODE_ENV === 'production') {
    const existingUsers = db.prepare('SELECT id, password_hash FROM users').all() as Array<{ id: string; password_hash: string }>;
    for (const user of existingUsers) {
      try {
        if (verifyPassword('password123', user.password_hash)) {
          db.prepare('UPDATE users SET is_active = 0, email_verified = 0 WHERE id = ?').run(user.id);
          db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
        }
      } catch {
        // Malformed legacy hashes are left for normal account recovery.
      }
    }
  }

  if (ownerEmail && ownerPassword.length >= 8) {
    if (ownerPassword.length < 12) {
      console.warn('Notice: OWNER_PASSWORD is set with fewer than 12 characters. Consider using a longer passphrase.');
    }
    const passwordHash = hashPassword(ownerPassword);
    const existingOwner = db.prepare('SELECT id FROM users WHERE email = ?').get(ownerEmail) as { id: string } | undefined;

    if (existingOwner) {
      db.prepare(`
        UPDATE users
        SET full_name = ?, password_hash = ?, role = 'owner', driver_id = NULL,
            is_active = 1, email_verified = 1
        WHERE id = ?
      `).run(ownerName, passwordHash, existingOwner.id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(existingOwner.id);
    } else {
      db.prepare(`
        INSERT INTO users (id, agency_id, full_name, email, password_hash, role,
                           driver_id, is_active, email_verified, created_at)
        VALUES (?, ?, ?, ?, ?, 'owner', NULL, 1, 1, ?)
      `).run('usr-owner-' + randomBytes(8).toString('hex'), DEFAULT_AGENCY_ID,
        ownerName, ownerEmail, passwordHash, now);
    }
  } else if (process.env.NODE_ENV === 'production' && isOwnerSetupRequired(db, DEFAULT_AGENCY_ID)) {
    console.warn('No active production Owner configured yet; complete initial Owner setup at /app or configure OWNER_EMAIL and OWNER_PASSWORD.');
  }
}
