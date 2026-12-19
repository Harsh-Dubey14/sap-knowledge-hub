import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  History,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ContentBlock,
  ContentBlockType,
  PageStatus,
  PageVersionRecord,
  SpaceAssetRecord,
  SpacePageRecord,
  SpaceRecord,
  SpaceRole,
} from '../types';
import { canSeePageByRole, getCapabilitiesForRole } from '../utils/permissions';
import { compareVersions } from '../utils/versioning';
import {
  ASSET_TYPE_LABELS,
  CATEGORY_LABELS,
  formatBytes,
  formatShortDate,
  resolveVideoEmbed,
  STATUS_LABELS,
} from '../utils/media';
import { generateSafeId } from '../utils/validation';
import { PublishVersionModal } from './Modals';

interface PageEditorViewProps {
  space: SpaceRecord;
  page: SpacePageRecord;
  role: SpaceRole | null;
  versions: PageVersionRecord[];
  assets: SpaceAssetRecord[];
  onLoadVersions: (spaceId: string, pageId: string) => Promise<void>;
  onSaveVersion: (
    updatedPage: SpacePageRecord,
    bump: 'minor' | 'major',
    changeNote: string,
    publishNow: boolean
  ) => Promise<void>;
  onRestoreVersion: (version: PageVersionRecord) => Promise<void>;
  onChangeStatus: (status: PageStatus) => Promise<void>;
  onOpenUploadAsset: (spaceId: string, pageId: string) => void;
  onPlayVideo: (asset: SpaceAssetRecord) => void;
  onDeletePage: () => Promise<void>;
}

export function PageEditorView({
  space,
  page,
  role,
  versions,
  assets,
  onLoadVersions,
  onSaveVersion,
  onRestoreVersion,
  onChangeStatus,
  onOpenUploadAsset,
  onPlayVideo,
  onDeletePage,
}: PageEditorViewProps) {
  const caps = getCapabilitiesForRole(role);
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(page.title);
  const [draftSummary, setDraftSummary] = useState(page.summary);
  const [draftBlocks, setDraftBlocks] = useState<ContentBlock[]>(page.blocks);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [compareLeftId, setCompareLeftId] = useState<string>('');
  const [compareRightId, setCompareRightId] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setDraftTitle(page.title);
    setDraftSummary(page.summary);
    setDraftBlocks(page.blocks);
    setEditing(false);
    void onLoadVersions(space.id, page.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.id, page.versionNumber, space.id]);

  const sortedVersions = useMemo(
    () =>
      versions
        .filter((v) => v.pageId === page.id)
        .sort((a, b) => b.versionNumber - a.versionNumber),
    [versions, page.id]
  );

  useEffect(() => {
    if (sortedVersions.length >= 2) {
      setCompareRightId(sortedVersions[0].id);
      setCompareLeftId(sortedVersions[1].id);
    } else if (sortedVersions.length === 1) {
      setCompareRightId(sortedVersions[0].id);
      setCompareLeftId(sortedVersions[0].id);
    }
  }, [sortedVersions]);

  const pageAssets = useMemo(
    () =>
      assets.filter(
        (a) =>
          a.spaceId === space.id &&
          a.pageId === page.id &&
          (role !== 'viewer' || a.status === 'published')
      ),
    [assets, space.id, page.id, role]
  );

  const leftVer = sortedVersions.find((v) => v.id === compareLeftId);
  const rightVer = sortedVersions.find((v) => v.id === compareRightId);
  const diffResult = leftVer && rightVer ? compareVersions(leftVer, rightVer) : null;

  if (!canSeePageByRole(role, page.status)) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
        <h1 className="text-lg font-semibold text-[#0F172A] mb-2">Draft restricted</h1>
        <p className="text-sm text-[#475569]">
          This page is currently {STATUS_LABELS[page.status] || page.status} and is only visible to internal team roles until published.
        </p>
      </div>
    );
  }

  const addBlock = (type: ContentBlockType) => {
    const base: ContentBlock = {
      id: generateSafeId('blk'),
      type,
      label:
        type === 'table'
          ? 'Field Matrix'
          : type === 'note'
            ? 'Governance Note'
            : type === 'steps'
              ? 'Procedure Steps'
              : type === 'video'
                ? 'Training Video'
                : type === 'link'
                  ? 'Reference Link'
                  : undefined,
      text: type === 'heading' ? 'New section heading' : '',
      items: type === 'steps' ? ['Step 1: Open SAP transaction'] : undefined,
      rows: type === 'table' ? [{ key: 'Field', value: 'Value', note: 'Rule' }] : undefined,
      url: type === 'video' || type === 'link' ? '' : undefined,
    };
    setDraftBlocks((prev) => (prev.length < 60 ? [...prev, base] : prev));
  };

  const updateBlock = (id: string, patch: Partial<ContentBlock>) => {
    setDraftBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    setDraftBlocks((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeBlock = (id: string) => {
    setDraftBlocks((prev) => prev.filter((b) => b.id !== id));
  };

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  return (
    <div className="relative flex flex-col xl:flex-row gap-8 items-start">
      {/* Main Page Document */}
      <article className="flex-1 min-w-0 w-full">
        {/* Page Meta & Actions Bar */}
        <div className="pb-6 mb-6 border-b border-[#E2E8F0]">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#64748B] mb-3">
            <span>{CATEGORY_LABELS[page.category] || page.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[#0F172A]">{page.sapModule || 'General'}</span>
            {page.tCodes.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{page.tCodes.join(', ')}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#0F172A]">{page.versionLabel}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                page.status === 'published'
                  ? 'text-[#15803D] font-medium'
                  : page.status === 'in_review'
                    ? 'text-[#B45309] font-medium'
                    : 'text-[#64748B] font-medium'
              }
            >
              {STATUS_LABELS[page.status] || page.status}
            </span>
            <span aria-hidden="true">·</span>
            <span>Updated {formatShortDate(page.updatedAtMs)}</span>
          </div>

          {editing ? (
            <div className="space-y-3 mb-4">
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                aria-label="Page title"
                className="w-full text-2xl font-semibold text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg px-3 py-2"
              />
              <textarea
                rows={2}
                value={draftSummary}
                onChange={(e) => setDraftSummary(e.target.value)}
                aria-label="Page summary"
                className="w-full text-sm text-[#475569] bg-white border border-[#CBD5E1] rounded-lg px-3 py-2 resize-none"
              />
            </div>
          ) : (
            <>
              <h1 className="text-2xl lg:text-[32px] font-semibold tracking-tight text-[#0F172A] leading-tight mb-2">
                {page.title}
              </h1>
              <p className="text-[15px] text-[#475569] leading-relaxed max-w-[70ch]">
                {page.summary}
              </p>
            </>
          )}

          {/* Action Toolbar */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {!editing && caps.canEditContent && page.status !== 'archived' && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F4C81] rounded-lg hover:bg-[#0A3B66] whitespace-nowrap cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit page
              </button>
            )}

            {editing && (
              <>
                <button
                  type="button"
                  onClick={() => setPublishOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F4C81] rounded-lg hover:bg-[#0A3B66] whitespace-nowrap cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save version
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftTitle(page.title);
                    setDraftSummary(page.summary);
                    setDraftBlocks(page.blocks);
                    setEditing(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#475569] bg-white border border-[#CBD5E1] rounded-lg hover:bg-[#F1F5F9] whitespace-nowrap cursor-pointer"
                >
                  Cancel
                </button>
              </>
            )}

            {!editing && caps.canChangeStatus && (
              <select
                aria-label="Change page status"
                value={page.status}
                onChange={async (e) => {
                  const next = e.target.value as PageStatus;
                  await onChangeStatus(next);
                  showToast(`Status updated to ${STATUS_LABELS[next]}.`);
                }}
                className="h-[34px] px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A]"
              >
                <option value="draft">Draft</option>
                <option value="in_review">In Review</option>
                <option value="published">Published</option>
                {caps.canArchiveOrDelete && <option value="archived">Archived</option>}
              </select>
            )}

            {caps.canUploadAsset && (
              <button
                type="button"
                onClick={() => onOpenUploadAsset(space.id, page.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg hover:bg-[#F1F5F9] whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Attach video or doc
              </button>
            )}

            <button
              type="button"
              onClick={() => setHistoryOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border whitespace-nowrap cursor-pointer ${
                historyOpen
                  ? 'bg-[#EFF6FF] text-[#0F4C81] border-[#BFDBFE]'
                  : 'bg-white text-[#0F172A] border-[#CBD5E1] hover:bg-[#F1F5F9]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Version history ({sortedVersions.length})
            </button>

            {!editing && caps.canArchiveOrDelete && (
              <button
                type="button"
                onClick={async () => {
                  await onDeletePage();
                }}
                aria-label="Delete page"
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg whitespace-nowrap cursor-pointer ml-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
          </div>

          {feedback && (
            <p role="status" className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
              <Check className="w-3.5 h-3.5" />
              {feedback}
            </p>
          )}
        </div>

        {/* Cover Image (read mode) */}
        {!editing && page.coverImage && (
          <div className="mb-8 rounded-xl overflow-hidden border border-[#E2E8F0] h-48 sm:h-56 bg-[#E2E8F0]">
            <img
              src={page.coverImage}
              alt={`${page.title} cover visual`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {/* Dynamic Blocks Canvas */}
        <div className="space-y-6 max-w-[78ch]">
          {editing ? (
            <>
              {draftBlocks.map((block, index) => (
                <div
                  key={block.id}
                  className="bg-white border border-[#CBD5E1] rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
                    <span className="text-xs font-semibold text-[#0F4C81] capitalize">
                      {block.type} block
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveBlock(index, -1)}
                        aria-label="Move block up"
                        className="p-1 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveBlock(index, 1)}
                        aria-label="Move block down"
                        className="p-1 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBlock(block.id)}
                        aria-label="Remove block"
                        className="p-1 text-[#B91C1C] hover:bg-[#FEF2F2] rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {block.type !== 'heading' && block.type !== 'paragraph' && (
                    <input
                      type="text"
                      value={block.label || ''}
                      onChange={(e) => updateBlock(block.id, { label: e.target.value })}
                      placeholder="Block title or label"
                      className="w-full h-9 px-3 text-xs font-medium bg-[#F8FAFC] border border-[#CBD5E1] rounded-md"
                    />
                  )}

                  {block.type === 'steps' ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={block.text}
                        onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                        placeholder="Intro line for steps"
                        className="w-full h-9 px-3 text-xs bg-white border border-[#CBD5E1] rounded-md"
                      />
                      <textarea
                        rows={4}
                        value={(block.items || []).join('\n')}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            items: e.target.value.split('\n').filter((l) => l.length > 0),
                          })
                        }
                        placeholder="One step per line..."
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md font-sans"
                      />
                    </div>
                  ) : block.type === 'table' ? (
                    <div className="space-y-2">
                      {(block.rows || []).map((row, rIdx) => (
                        <div key={rIdx} className="grid grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={row.key}
                            onChange={(e) => {
                              const next = [...(block.rows || [])];
                              next[rIdx] = { ...row, key: e.target.value };
                              updateBlock(block.id, { rows: next });
                            }}
                            placeholder="Field"
                            className="h-8 px-2 text-xs border border-[#CBD5E1] rounded"
                          />
                          <input
                            type="text"
                            value={row.value}
                            onChange={(e) => {
                              const next = [...(block.rows || [])];
                              next[rIdx] = { ...row, value: e.target.value };
                              updateBlock(block.id, { rows: next });
                            }}
                            placeholder="Value"
                            className="h-8 px-2 text-xs border border-[#CBD5E1] rounded"
                          />
                          <input
                            type="text"
                            value={row.note || ''}
                            onChange={(e) => {
                              const next = [...(block.rows || [])];
                              next[rIdx] = { ...row, note: e.target.value };
                              updateBlock(block.id, { rows: next });
                            }}
                            placeholder="Note"
                            className="h-8 px-2 text-xs border border-[#CBD5E1] rounded"
                          />
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          updateBlock(block.id, {
                            rows: [...(block.rows || []), { key: '', value: '', note: '' }],
                          })
                        }
                        className="text-xs font-medium text-[#0F4C81] hover:underline cursor-pointer"
                      >
                        + Add row
                      </button>
                    </div>
                  ) : block.type === 'video' || block.type === 'link' ? (
                    <div className="space-y-2">
                      <input
                        type="url"
                        value={block.url || ''}
                        onChange={(e) => updateBlock(block.id, { url: e.target.value })}
                        placeholder="https://..."
                        className="w-full h-9 px-3 text-xs bg-white border border-[#CBD5E1] rounded-md"
                      />
                      <input
                        type="text"
                        value={block.text}
                        onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                        placeholder="Caption or description"
                        className="w-full h-9 px-3 text-xs bg-white border border-[#CBD5E1] rounded-md"
                      />
                    </div>
                  ) : (
                    <textarea
                      rows={block.type === 'heading' ? 1 : 3}
                      value={block.text}
                      onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                      placeholder={block.type === 'heading' ? 'Section heading...' : 'Write content...'}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md"
                    />
                  )}
                </div>
              ))}

              {/* Add Block Palette */}
              <div className="pt-2 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#64748B] mr-1">Add block:</span>
                {(
                  [
                    ['heading', 'Heading'],
                    ['paragraph', 'Paragraph'],
                    ['steps', 'Steps'],
                    ['table', 'Field Table'],
                    ['note', 'Note'],
                    ['video', 'Video Embed'],
                    ['link', 'External Link'],
                  ] as [ContentBlockType, string][]
                ).map(([type, label]) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => addBlock(type)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-md hover:border-[#0F4C81] hover:text-[#0F4C81] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    {label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            page.blocks.map((block) => {
              if (block.type === 'heading') {
                return (
                  <h2 key={block.id} className="text-xl font-semibold text-[#0F172A] pt-2">
                    {block.text}
                  </h2>
                );
              }
              if (block.type === 'paragraph') {
                return (
                  <p key={block.id} className="text-[15px] text-[#334155] leading-[1.7]">
                    {block.text}
                  </p>
                );
              }
              if (block.type === 'steps') {
                return (
                  <div key={block.id} className="bg-white border border-[#E2E8F0] rounded-xl p-5">
                    {block.label && (
                      <h3 className="text-sm font-semibold text-[#0F172A] mb-1">{block.label}</h3>
                    )}
                    {block.text && <p className="text-xs text-[#64748B] mb-3">{block.text}</p>}
                    <ol className="space-y-2.5 list-decimal list-inside text-sm text-[#334155] leading-relaxed">
                      {(block.items || []).map((step, sIdx) => (
                        <li key={sIdx}>{step}</li>
                      ))}
                    </ol>
                  </div>
                );
              }
              if (block.type === 'table') {
                return (
                  <div key={block.id} className="bg-white border border-[#E2E8F0] rounded-xl overflow-x-auto">
                    {block.label && (
                      <div className="px-4 py-3 border-b border-[#E2E8F0]">
                        <h3 className="text-sm font-semibold text-[#0F172A]">{block.label}</h3>
                        {block.text && <p className="text-xs text-[#64748B] mt-0.5">{block.text}</p>}
                      </div>
                    )}
                    <table className="w-full text-left border-collapse text-xs min-w-[460px]">
                      <thead>
                        <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B] font-medium">
                          <th className="py-2 px-4">Field</th>
                          <th className="py-2 px-4">Approved Value</th>
                          <th className="py-2 px-4">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {(block.rows || []).map((row, rIdx) => (
                          <tr key={rIdx}>
                            <td className="py-2.5 px-4 font-medium text-[#0F172A]">{row.key}</td>
                            <td className="py-2.5 px-4 font-mono text-[#0F4C81]">{row.value}</td>
                            <td className="py-2.5 px-4 text-[#64748B]">{row.note || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              }
              if (block.type === 'note') {
                return (
                  <div
                    key={block.id}
                    className="bg-[#F1F5F9] border border-[#CBD5E1] rounded-xl p-4"
                  >
                    {block.label && (
                      <p className="text-xs font-semibold text-[#0F172A] mb-1">{block.label}</p>
                    )}
                    <p className="text-sm text-[#334155] leading-relaxed">{block.text}</p>
                  </div>
                );
              }
              if (block.type === 'video' && block.url) {
                const embed = resolveVideoEmbed(block.url);
                return (
                  <div key={block.id} className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                    <div className="aspect-video bg-[#0F172A]">
                      {embed.kind === 'direct' ? (
                        <video controls className="w-full h-full" src={embed.embedUrl} />
                      ) : embed.kind === 'youtube' || embed.kind === 'vimeo' ? (
                        <iframe
                          src={embed.embedUrl}
                          title={block.label || page.title}
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-white text-sm">
                          <a href={block.url} target="_blank" rel="noopener noreferrer" className="underline">
                            Open external video
                          </a>
                        </div>
                      )}
                    </div>
                    {(block.label || block.text) && (
                      <div className="px-4 py-3 text-xs text-[#475569]">
                        <span className="font-semibold text-[#0F172A]">{block.label}</span>{' '}
                        {block.text}
                      </div>
                    )}
                  </div>
                );
              }
              if (block.type === 'link' && block.url) {
                return (
                  <a
                    key={block.id}
                    href={block.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between bg-white border border-[#E2E8F0] hover:border-[#0F4C81] rounded-xl px-4 py-3 text-sm text-[#0F4C81] font-medium transition-colors"
                  >
                    <span>{block.label || block.text || block.url}</span>
                    <ExternalLink className="w-4 h-4 shrink-0" />
                  </a>
                );
              }
              return null;
            })
          )}
        </div>

        {/* Attached Documents & Training Videos */}
        <section className="mt-10 pt-8 border-t border-[#E2E8F0]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Attached documents &amp; training videos ({pageAssets.length})
            </h2>
            {caps.canUploadAsset && (
              <button
                type="button"
                onClick={() => onOpenUploadAsset(space.id, page.id)}
                className="text-xs font-medium text-[#0F4C81] hover:underline cursor-pointer"
              >
                + Add file or link
              </button>
            )}
          </div>

          {pageAssets.length === 0 ? (
            <p className="text-sm text-[#64748B] bg-white border border-[#E2E8F0] rounded-xl p-6 text-center">
              No training videos or master data templates attached to this page yet.
            </p>
          ) : (
            <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
              {pageAssets.map((asset) => (
                <div
                  key={asset.id}
                  className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] truncate">{asset.title}</p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {ASSET_TYPE_LABELS[asset.assetType] || asset.assetType}
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono">{asset.versionLabel}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">{formatBytes(asset.fileSizeBytes)}</span>
                      {asset.changeNote && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{asset.changeNote}</span>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="shrink-0">
                    {asset.assetType === 'video' ? (
                      <button
                        type="button"
                        onClick={() => onPlayVideo(asset)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F4C81] rounded-md hover:bg-[#0A3B66] cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Watch video
                      </button>
                    ) : (
                      <a
                        href={asset.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F1F5F9]"
                      >
                        Open file
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </article>

      {/* Version History & Diff Side Drawer */}
      {historyOpen && (
        <aside
          aria-label="Version history and comparison"
          className="w-full xl:w-[360px] shrink-0 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden xl:sticky xl:top-20"
        >
          <div className="px-4 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0F172A]">Version history</h2>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              aria-label="Close version history"
              className="p-1 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto">
            {sortedVersions.length === 0 ? (
              <p className="text-xs text-[#64748B]">No revision snapshots recorded yet.</p>
            ) : (
              <>
                <div className="space-y-2">
                  {sortedVersions.map((ver, idx) => (
                    <div
                      key={ver.id}
                      className="p-3 border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-mono font-semibold text-[#0F172A]">
                          {ver.versionLabel}
                          {idx === 0 && <span className="font-sans font-normal text-[#0F4C81]"> · Current</span>}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                          {formatShortDate(ver.createdAtMs)}
                        </span>
                      </div>
                      <p className="text-xs text-[#475569] leading-relaxed mb-2">
                        {ver.changeNote || 'Saved revision.'}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                        <span>
                          {ver.authorName} · {STATUS_LABELS[ver.status] || ver.status}
                        </span>
                        {idx > 0 && caps.canRestoreVersion && (
                          <button
                            type="button"
                            onClick={async () => {
                              await onRestoreVersion(ver);
                              showToast(`Restored snapshot from ${ver.versionLabel}.`);
                            }}
                            className="inline-flex items-center gap-1 font-medium text-[#0F4C81] hover:underline cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Restore
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Block-level Diff Comparison */}
                {sortedVersions.length >= 2 && diffResult && (
                  <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
                    <h3 className="text-xs font-semibold text-[#0F172A]">Compare revisions</h3>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label="Older version to compare"
                        value={compareLeftId}
                        onChange={(e) => setCompareLeftId(e.target.value)}
                        className="h-8 px-2 text-xs font-mono bg-white border border-[#CBD5E1] rounded"
                      >
                        {sortedVersions.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.versionLabel}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Newer version to compare"
                        value={compareRightId}
                        onChange={(e) => setCompareRightId(e.target.value)}
                        className="h-8 px-2 text-xs font-mono bg-white border border-[#CBD5E1] rounded"
                      >
                        {sortedVersions.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.versionLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="text-xs text-[#64748B] tabular-nums">
                      {diffResult.addedCount} added · {diffResult.modifiedCount} modified · {diffResult.removedCount} removed
                    </p>
                    <div className="space-y-2">
                      {diffResult.entries
                        .filter((e) => e.kind !== 'unchanged')
                        .map((entry) => (
                          <div key={entry.blockId} className="p-2.5 border border-[#E2E8F0] rounded text-xs">
                            <p className="font-medium text-[#0F172A] mb-1">
                              {entry.label}{' '}
                              <span
                                className={
                                  entry.kind === 'added'
                                    ? 'text-[#15803D]'
                                    : entry.kind === 'removed'
                                      ? 'text-[#B91C1C]'
                                      : 'text-[#B45309]'
                                }
                              >
                                ({entry.kind})
                              </span>
                            </p>
                            {entry.beforeText && (
                              <p className="text-[#B91C1C] line-through line-clamp-2">{entry.beforeText}</p>
                            )}
                            {entry.afterText && (
                              <p className="text-[#15803D] line-clamp-2">{entry.afterText}</p>
                            )}
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </aside>
      )}

      {publishOpen && (
        <PublishVersionModal
          currentLabel={page.versionLabel}
          onClose={() => setPublishOpen(false)}
          onConfirm={async (bump, changeNote, publishNow) => {
            await onSaveVersion(
              {
                ...page,
                title: draftTitle.trim() || page.title,
                summary: draftSummary.trim(),
                blocks: draftBlocks,
              },
              bump,
              changeNote,
              publishNow
            );
            setEditing(false);
            showToast(publishNow ? 'New version published.' : 'Draft version saved.');
          }}
        />
      )}
    </div>
  );
}
