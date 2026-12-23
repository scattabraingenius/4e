'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const s2gOwnerPath = path.resolve(repoRoot, '../s2g/sync/owner-board.js');

const SKIP_DIRS = new Set(['.git', 'map', 'tests', 'node_modules']);
const TEXT_EXTS = new Set(['.html', '.css', '.js', '.cjs', '.mjs', '.json', '.md', '.webmanifest']);
const PHOTO_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const files = walk(repoRoot);
let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
}

check('No /s2g links or references in /4e app files', () => {
  for (const f of files) {
    const ext = path.extname(f).toLowerCase();
    if (!TEXT_EXTS.has(ext)) continue;
    const base = path.basename(f);
    // Allow architectural documentation & database.rules.json to name the locked RTDB node
    if (base === 'PLAN.md' || base === 'README.md' || base === 'CHANGELOG.md' || base === 'database.rules.json' || base === 'config.js' || base === 'rules-model.js') {
      const txt = fs.readFileSync(f, 'utf8');
      assert.doesNotMatch(txt, /href\s*=\s*["'][^"']*\/s2g/i, `${f} must not link to /s2g`);
      continue;
    }
    const txt = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(txt, /\/s2g\b/i, `${f} must not reference /s2g`);
  }
});

check('No personal email addresses in /4e public repo', () => {
  for (const f of files) {
    if (!TEXT_EXTS.has(path.extname(f).toLowerCase())) continue;
    const txt = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(txt, /[a-z0-9._%+-]+@(gmail|yahoo|icloud|outlook|hotmail)\.(com|net|org)/i, `${f} contains a personal email address`);
  }
});

check('No real photo binaries committed in /4e app (outside preserved map/)', () => {
  for (const f of files) {
    const ext = path.extname(f).toLowerCase();
    assert.equal(PHOTO_EXTS.has(ext), false, `Unexpected image binary in public repo: ${path.relative(repoRoot, f)}`);
  }
});

check('No server secret keys, private keys, or Firebase service accounts committed', () => {
  for (const f of files) {
    if (!TEXT_EXTS.has(path.extname(f).toLowerCase())) continue;
    const txt = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(txt, /-----BEGIN [A-Z ]*PRIVATE KEY-----/);
    assert.doesNotMatch(txt, /"private_key_id"/);
    assert.doesNotMatch(txt, /FIREBASE_TOKEN\s*=/);
  }
});

check('S2G owner-board.js SHA-256 gate denies simulated kid UIDs', () => {
  if (!fs.existsSync(s2gOwnerPath)) {
    throw new Error('Expected sibling checkout ../s2g/sync/owner-board.js');
  }
  const ownerSrc = fs.readFileSync(s2gOwnerPath, 'utf8');
  const m = ownerSrc.match(/const allow = '([0-9a-f]{64})'/);
  assert.ok(m, 'Could not find owner digest in s2g/sync/owner-board.js');
  const ownerDigest = m[1];
  const digest = uid => crypto.createHash('sha256').update('s2g-owner/v1:' + uid).digest('hex');

  for (const kidUid of ['demo-uid-bella', 'demo-uid-abby', 'demo-uid-ariel', 'bella-google-uid-123']) {
    assert.notEqual(digest(kidUid), ownerDigest, `Kid UID ${kidUid} must not match S2G owner digest`);
  }
});

check('Preserved map/ directory remains intact', () => {
  assert.equal(fs.existsSync(path.join(repoRoot, 'map/index.html')), true);
  assert.equal(fs.existsSync(path.join(repoRoot, 'map/4elements-map.png')), true);
});

console.log(`s2g-isolation.test.cjs: ${passed} passed, 0 failed`);
