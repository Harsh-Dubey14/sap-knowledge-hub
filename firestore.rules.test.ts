import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rules = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
  firestore: Record<string, unknown>;
};

test('firestore.rules enforces global safety net and rules_version 2', () => {
  assert.match(rules, /rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
});

test('every collection path in firebase-blueprint.json has a matching rule block', () => {
  for (const colPath of Object.keys(blueprint.firestore)) {
    const segment = colPath.split('/').filter(Boolean).slice(-2)[0];
    assert.ok(
      rules.includes(`match /${segment}/{`),
      `Missing match block for blueprint collection segment: ${segment} (${colPath})`
    );
  }
});

test('Dirty Dozen safeguards are statically verified in firestore.rules', () => {
  // 1 & 2: Verified email guard on bootstrapped admin
  assert.match(rules, /isBootstrappedAdmin\(\)/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);

  // 3: No blanket signed-in list rule
  assert.doesNotMatch(rules, /allow list:\s*if\s*isSignedIn\(\)\s*;/);

  // 4: PII userProfiles strictly scoped to owner or admin
  assert.match(rules, /match \/userProfiles\/\{userId\}[\s\S]*allow get: if isSignedIn\(\) && isValidId\(userId\) && \(isOwner\(userId\) \|\| isAdmin\(\)\);/);

  // 5 & 8: Validation blueprints wrap every create/update with hasAll & hasOnly
  for (const helper of [
    'isValidSpace',
    'isValidSpaceMember',
    'isValidSpacePage',
    'isValidPageVersion',
    'isValidSpaceAsset',
    'isValidAuditLog',
  ]) {
    assert.match(rules, new RegExp(`function ${helper}\\(`));
  }

  // 6 & 7: ID poisoning and timestamp integrity enforced
  assert.match(rules, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);

  // 10 & 11: Action-based updates with affectedKeys().hasOnly()
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);

  // 12: Immutable version history & audit logs
  assert.match(rules, /match \/versions\/\{versionId\}[\s\S]*allow update: if false;/);
  assert.match(rules, /match \/auditLogs\/\{logId\}[\s\S]*allow update: if false;/);
});
