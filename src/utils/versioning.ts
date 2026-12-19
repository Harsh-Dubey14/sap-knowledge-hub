import type { ContentBlock, PageVersionRecord } from '../types';

export interface VersionDiffEntry {
  blockId: string;
  kind: 'added' | 'removed' | 'modified' | 'unchanged';
  label: string;
  beforeText: string;
  afterText: string;
}

export interface VersionComparison {
  titleChanged: boolean;
  summaryChanged: boolean;
  statusChanged: boolean;
  addedCount: number;
  removedCount: number;
  modifiedCount: number;
  entries: VersionDiffEntry[];
}

export function formatNextVersionLabel(currentLabel: string, bump: 'minor' | 'major'): string {
  const cleaned = currentLabel.trim().replace(/^v/i, '');
  const parts = cleaned.split('.').map((p) => Number.parseInt(p, 10));
  const major = Number.isFinite(parts[0]) && parts[0] >= 1 ? parts[0] : 1;
  const minor = Number.isFinite(parts[1]) && parts[1] >= 0 ? parts[1] : 0;
  if (bump === 'major') {
    return `v${major + 1}.0`;
  }
  return `v${major}.${minor + 1}`;
}

export function summarizeBlock(block: ContentBlock): string {
  const head = block.label ? `${block.label}: ` : '';
  if (block.type === 'steps' && block.items?.length) {
    return `${head}${block.items.join(' | ')}`;
  }
  if (block.type === 'table' && block.rows?.length) {
    return `${head}${block.rows.map((r) => `${r.key}=${r.value}`).join('; ')}`;
  }
  if (block.type === 'video' || block.type === 'link') {
    return `${head}${block.text} (${block.url || 'no link'})`;
  }
  return `${head}${block.text}`;
}

export function compareVersions(older: PageVersionRecord, newer: PageVersionRecord): VersionComparison {
  const oldMap = new Map(older.blocks.map((b) => [b.id, b]));
  const newMap = new Map(newer.blocks.map((b) => [b.id, b]));

  const entries: VersionDiffEntry[] = [];
  let addedCount = 0;
  let removedCount = 0;
  let modifiedCount = 0;

  for (const newBlock of newer.blocks) {
    const oldBlock = oldMap.get(newBlock.id);
    const afterText = summarizeBlock(newBlock);
    if (!oldBlock) {
      addedCount += 1;
      entries.push({
        blockId: newBlock.id,
        kind: 'added',
        label: newBlock.label || newBlock.type,
        beforeText: '',
        afterText,
      });
      continue;
    }
    const beforeText = summarizeBlock(oldBlock);
    if (beforeText !== afterText || oldBlock.type !== newBlock.type) {
      modifiedCount += 1;
      entries.push({
        blockId: newBlock.id,
        kind: 'modified',
        label: newBlock.label || newBlock.type,
        beforeText,
        afterText,
      });
    } else {
      entries.push({
        blockId: newBlock.id,
        kind: 'unchanged',
        label: newBlock.label || newBlock.type,
        beforeText,
        afterText,
      });
    }
  }

  for (const oldBlock of older.blocks) {
    if (!newMap.has(oldBlock.id)) {
      removedCount += 1;
      entries.push({
        blockId: oldBlock.id,
        kind: 'removed',
        label: oldBlock.label || oldBlock.type,
        beforeText: summarizeBlock(oldBlock),
        afterText: '',
      });
    }
  }

  return {
    titleChanged: older.title !== newer.title,
    summaryChanged: older.summary !== newer.summary,
    statusChanged: older.status !== newer.status,
    addedCount,
    removedCount,
    modifiedCount,
    entries,
  };
}
