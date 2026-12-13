import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface OpenedDatabaseResult {
  db: Database.Database;
  dbPath: string;
  usedFallback: boolean;
}

export function buildDatabaseCandidatePaths(
  configuredPath: string | undefined,
  cwd = process.cwd(),
  tmpdir = os.tmpdir()
): string[] {
  const candidates: string[] = [];
  const trimmed = (configuredPath || '').trim();
  if (trimmed) {
    candidates.push(path.resolve(cwd, trimmed));
  }
  candidates.push(path.resolve(cwd, 'data', 'tms.sqlite'));
  candidates.push(path.join(tmpdir, 'samriddhi', 'tms.sqlite'));
  return Array.from(new Set(candidates));
}

export function openDatabaseWithFallback(
  configuredPath: string | undefined,
  options: { cwd?: string; tmpdir?: string; warn?: (msg: string) => void } = {}
): OpenedDatabaseResult {
  const cwd = options.cwd ?? process.cwd();
  const tmpdir = options.tmpdir ?? os.tmpdir();
  const warn = options.warn ?? ((msg: string) => console.warn(msg));
  const candidates = buildDatabaseCandidatePaths(configuredPath, cwd, tmpdir);

  let lastError: unknown;
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    try {
      fs.mkdirSync(path.dirname(candidate), { recursive: true });
      fs.accessSync(path.dirname(candidate), fs.constants.R_OK | fs.constants.W_OK);
      if (fs.existsSync(candidate)) {
        fs.accessSync(candidate, fs.constants.R_OK | fs.constants.W_OK);
      }
      const conn = new Database(candidate);
      conn.pragma('journal_mode = WAL');
      conn.pragma('foreign_keys = ON');
      const usedFallback = i > 0;
      if (usedFallback) {
        const reason = lastError instanceof Error ? lastError.message : String(lastError || 'unwritable path');
        warn(`[db] Primary SQLite path unavailable (${reason}); using fallback ${candidate}`);
      }
      return { db: conn, dbPath: candidate, usedFallback };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to open any writable SQLite database path.');
}
