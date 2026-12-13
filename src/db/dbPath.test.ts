import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildDatabaseCandidatePaths, openDatabaseWithFallback } from './dbPath.ts';

test('buildDatabaseCandidatePaths preserves configured path first and appends local/tmp fallbacks', () => {
  const candidates = buildDatabaseCandidatePaths('/var/lib/samriddhi/tms.sqlite', '/app', '/tmp');
  assert.deepEqual(candidates, [
    '/var/lib/samriddhi/tms.sqlite',
    '/app/data/tms.sqlite',
    '/tmp/samriddhi/tms.sqlite',
  ]);
});

test('openDatabaseWithFallback falls back cleanly when primary path cannot be created or written', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'samriddhi-dbpath-test-'));
  const blockingFile = path.join(tempRoot, 'not-a-directory');
  fs.writeFileSync(blockingFile, 'occupied');

  const fallbackWorkspace = path.join(tempRoot, 'workspace');
  const warnings: string[] = [];

  try {
    // Passing a file path as parent directory triggers ENOTDIR/EEXIST inside mkdirSync, forcing fallback
    const result = openDatabaseWithFallback(path.join(blockingFile, 'tms.sqlite'), {
      cwd: fallbackWorkspace,
      tmpdir: tempRoot,
      warn: (msg) => warnings.push(msg),
    });

    assert.equal(result.usedFallback, true);
    assert.equal(result.dbPath, path.join(fallbackWorkspace, 'data', 'tms.sqlite'));
    assert.equal(warnings.length, 1);
    assert.ok(fs.existsSync(result.dbPath));
    result.db.close();
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('openDatabaseWithFallback falls back to tmpdir when both primary and workspace data dir are blocked', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'samriddhi-dbpath-tmp-'));
  const primaryBlocker = path.join(tempRoot, 'primary-file');
  fs.writeFileSync(primaryBlocker, 'occupied');

  const blockedWorkspace = path.join(tempRoot, 'readonly-ws');
  fs.mkdirSync(blockedWorkspace, { recursive: true });
  // Make 'data' a regular file inside workspace so workspace/data/tms.sqlite cannot be created
  fs.writeFileSync(path.join(blockedWorkspace, 'data'), 'file-not-dir');

  const fallbackTmp = path.join(tempRoot, 'sys-tmp');
  fs.mkdirSync(fallbackTmp, { recursive: true });

  try {
    const result = openDatabaseWithFallback(path.join(primaryBlocker, 'tms.sqlite'), {
      cwd: blockedWorkspace,
      tmpdir: fallbackTmp,
      warn: () => {},
    });

    assert.equal(result.usedFallback, true);
    assert.equal(result.dbPath, path.join(fallbackTmp, 'samriddhi', 'tms.sqlite'));
    assert.ok(fs.existsSync(result.dbPath));
    result.db.close();
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
