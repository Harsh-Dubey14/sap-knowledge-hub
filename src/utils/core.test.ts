import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidId,
  isSafeFirestoreUrl,
  validateSpaceInput,
  validatePageInput,
  validateAssetInput,
} from './validation';
import {
  resolveEffectiveRole,
  getCapabilitiesForRole,
  canSeePageByRole,
} from './permissions';
import { formatNextVersionLabel, compareVersions } from './versioning';
import { resolveVideoEmbed, formatBytes, inferAssetTypeFromFile } from './media';
import type { PageVersionRecord, SpaceMemberRecord } from '../types';

test('validation rejects unsafe URLs and invalid IDs', () => {
  assert.equal(isValidId('space_mm_01'), true);
  assert.equal(isValidId('../etc/passwd'), false);
  assert.equal(isValidId('a'.repeat(129)), false);
  assert.equal(isSafeFirestoreUrl('javascript:alert(1)'), false);
  assert.equal(isSafeFirestoreUrl('data:text/html,<script>'), false);
  assert.equal(isSafeFirestoreUrl('https://portal.example.com/guide.pdf'), true);
  assert.equal(isSafeFirestoreUrl('/api/files/1234-abcd.mp4'), true);
});

test('space, page, and asset input validators enforce required bounds', () => {
  assert.ok(validateSpaceInput({ name: 'A', clientName: '', description: '', sapModules: [] }));
  assert.equal(
    validateSpaceInput({ name: 'Apex S/4HANA', clientName: 'Apex', description: 'Rollout hub', sapModules: ['MM', 'FI'] }),
    null
  );
  assert.ok(validatePageInput({ title: 'X', summary: '', sapModule: 'MM', tCodes: [] }));
  assert.ok(
    validateAssetInput({ title: 'Video Guide', url: 'javascript:bad()', storageMode: 'external', versionLabel: 'v1.0' })
  );
  assert.equal(
    validateAssetInput({ title: 'MM01 Video', url: 'https://youtu.be/dQw4w9WgXcQ', storageMode: 'external', versionLabel: 'v1.0' }),
    null
  );
});

test('RBAC resolves roles and enforces visibility rules', () => {
  const members: SpaceMemberRecord[] = [
    { uid: 'u1', displayName: 'Anna', role: 'admin', department: 'CoE', addedBy: 'u1', createdAtMs: 1, updatedAtMs: 1 },
    { uid: 'u2', displayName: 'Ben', role: 'reviewer', department: 'QA', addedBy: 'u1', createdAtMs: 1, updatedAtMs: 1 },
    { uid: 'u3', displayName: 'Claire', role: 'viewer', department: 'Client', addedBy: 'u1', createdAtMs: 1, updatedAtMs: 1 },
  ];

  assert.equal(resolveEffectiveRole('u1', false, members), 'admin');
  assert.equal(resolveEffectiveRole('u2', false, members), 'reviewer');
  assert.equal(resolveEffectiveRole('u3', false, members), 'viewer');
  assert.equal(resolveEffectiveRole('u9', false, members), null);
  assert.equal(resolveEffectiveRole('u9', true, members), 'admin');
  assert.equal(resolveEffectiveRole('u1', true, members, 'viewer'), 'viewer');

  assert.equal(getCapabilitiesForRole('viewer').canEditContent, false);
  assert.equal(getCapabilitiesForRole('reviewer').canChangeStatus, true);
  assert.equal(getCapabilitiesForRole('reviewer').canManageMembers, false);
  assert.equal(getCapabilitiesForRole('editor').canUploadAsset, true);
  assert.equal(getCapabilitiesForRole('admin').canManageMembers, true);

  assert.equal(canSeePageByRole('viewer', 'draft'), false);
  assert.equal(canSeePageByRole('viewer', 'published'), true);
  assert.equal(canSeePageByRole('editor', 'draft'), true);
});

test('version numbering and structural block diff work accurately', () => {
  assert.equal(formatNextVersionLabel('v1.0', 'minor'), 'v1.1');
  assert.equal(formatNextVersionLabel('v1.4', 'major'), 'v2.0');
  assert.equal(formatNextVersionLabel('2.9', 'minor'), 'v2.10');

  const older: PageVersionRecord = {
    id: 'v1',
    pageId: 'p1',
    spaceId: 's1',
    versionLabel: 'v1.0',
    versionNumber: 1,
    title: 'MM01 Guide',
    summary: 'Initial',
    status: 'draft',
    blocks: [
      { id: 'b1', type: 'heading', text: 'Overview' },
      { id: 'b2', type: 'paragraph', text: 'Old text' },
      { id: 'b3', type: 'note', text: 'Removed note' },
    ],
    changeNote: 'Initial draft',
    authorId: 'u1',
    authorName: 'Anna',
    createdAtMs: 1000,
  };

  const newer: PageVersionRecord = {
    ...older,
    id: 'v2',
    versionLabel: 'v1.1',
    versionNumber: 2,
    status: 'published',
    blocks: [
      { id: 'b1', type: 'heading', text: 'Overview' },
      { id: 'b2', type: 'paragraph', text: 'Updated S/4HANA text' },
      { id: 'b4', type: 'steps', text: 'Checklist', items: ['Open MM01', 'Select views'] },
    ],
  };

  const diff = compareVersions(older, newer);
  assert.equal(diff.statusChanged, true);
  assert.equal(diff.addedCount, 1);
  assert.equal(diff.modifiedCount, 1);
  assert.equal(diff.removedCount, 1);
});

test('media utilities resolve embeds, sizes, and asset types', () => {
  assert.deepEqual(resolveVideoEmbed('https://youtu.be/abc123XYZ'), {
    kind: 'youtube',
    embedUrl: 'https://www.youtube-nocookie.com/embed/abc123XYZ',
  });
  assert.deepEqual(resolveVideoEmbed('https://vimeo.com/123456789'), {
    kind: 'vimeo',
    embedUrl: 'https://player.vimeo.com/video/123456789',
  });
  assert.equal(resolveVideoEmbed('/api/files/video-123.mp4').kind, 'direct');
  assert.equal(formatBytes(0), 'External link');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(inferAssetTypeFromFile('Material_Master_Template.xlsx', ''), 'template');
  assert.equal(inferAssetTypeFromFile('MM01_Walkthrough.mp4', 'video/mp4'), 'video');
  assert.equal(inferAssetTypeFromFile('Cutover_Briefing.pptx', ''), 'deck');
  assert.equal(inferAssetTypeFromFile('SOP_FS00.pdf', 'application/pdf'), 'document');
});
