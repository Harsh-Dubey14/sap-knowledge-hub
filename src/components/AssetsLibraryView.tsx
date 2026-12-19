import { useMemo, useState } from 'react';
import { ExternalLink, FileSpreadsheet, FileText, Play, Presentation, Search, Upload } from 'lucide-react';
import type {
  AssetType,
  SpaceAssetRecord,
  SpaceRecord,
  SpaceRole,
} from '../types';
import {
  ASSET_TYPE_LABELS,
  formatBytes,
  formatShortDate,
  STATUS_LABELS,
} from '../utils/media';
import { getCapabilitiesForRole } from '../utils/permissions';

interface AssetsLibraryViewProps {
  spaces: SpaceRecord[];
  assets: SpaceAssetRecord[];
  effectiveRoleBySpace: (spaceId: string) => SpaceRole | null;
  onOpenUpload: (spaceId?: string) => void;
  onPlayVideo: (asset: SpaceAssetRecord) => void;
}

export function AssetsLibraryView({
  spaces,
  assets,
  effectiveRoleBySpace,
  onOpenUpload,
  onPlayVideo,
}: AssetsLibraryViewProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | AssetType>('all');
  const [spaceFilter, setSpaceFilter] = useState<string>('all');
  const [query, setQuery] = useState('');

  const spaceMap = useMemo(() => new Map(spaces.map((s) => [s.id, s.name])), [spaces]);
  const canUploadAny = spaces.some((s) => getCapabilitiesForRole(effectiveRoleBySpace(s.id)).canUploadAsset);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets
      .filter((a) => {
        const role = effectiveRoleBySpace(a.spaceId);
        if (!role) return false;
        if (role === 'viewer' && a.status !== 'published') return false;
        if (typeFilter !== 'all' && a.assetType !== typeFilter) return false;
        if (spaceFilter !== 'all' && a.spaceId !== spaceFilter) return false;
        if (!q) return true;
        return (
          a.title.toLowerCase().includes(q) ||
          a.fileName.toLowerCase().includes(q) ||
          a.sapModule.toLowerCase().includes(q) ||
          a.changeNote.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [assets, typeFilter, spaceFilter, query, effectiveRoleBySpace]);

  const iconForType = (type: AssetType) => {
    if (type === 'video') return Play;
    if (type === 'template') return FileSpreadsheet;
    if (type === 'deck') return Presentation;
    return FileText;
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-[28px] font-semibold tracking-tight text-[#0F172A]">
            Documents &amp; videos
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Centralized repository for master data templates, SOP PDFs, workshop decks, and recorded SAP training sessions.
          </p>
        </div>

        {canUploadAny && spaces.length > 0 && (
          <button
            type="button"
            onClick={() => onOpenUpload(spaceFilter !== 'all' ? spaceFilter : spaces[0]?.id)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F4C81] rounded-lg hover:bg-[#0A3B66] whitespace-nowrap cursor-pointer shrink-0"
          >
            <Upload className="w-4 h-4" />
            Upload document or video
          </button>
        )}
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg overflow-x-auto max-w-full">
          {(
            [
              ['all', 'All'],
              ['video', 'Videos'],
              ['document', 'Documents'],
              ['template', 'Templates'],
              ['deck', 'Decks'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setTypeFilter(val)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                typeFilter === val
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <select
            aria-label="Filter by space"
            value={spaceFilter}
            onChange={(e) => setSpaceFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-[#CBD5E1] rounded-lg"
          >
            <option value="all">All authorized spaces</option>
            {spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search files or modules..."
              aria-label="Search documents and videos"
              className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-[#CBD5E1] rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[740px]">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B] bg-[#F8FAFC]">
              <th className="py-2.5 px-4">Asset</th>
              <th className="py-2.5 px-4">Space</th>
              <th className="py-2.5 px-4">Type</th>
              <th className="py-2.5 px-4">Version</th>
              <th className="py-2.5 px-4">Status</th>
              <th className="py-2.5 px-4">Size</th>
              <th className="py-2.5 px-4 text-right">Updated</th>
              <th className="py-2.5 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] text-sm">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 px-4 text-center text-sm text-[#64748B]">
                  No documents or videos match your selected filters.
                </td>
              </tr>
            ) : (
              filtered.map((asset) => {
                const Icon = iconForType(asset.assetType);
                return (
                  <tr key={asset.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-start gap-2.5">
                        <Icon className="w-4 h-4 text-[#0F4C81] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="font-medium text-[#0F172A]">{asset.title}</p>
                          <p className="text-xs text-[#64748B] mt-0.5 truncate max-w-[300px]">
                            {asset.fileName || asset.changeNote}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569]">
                      {spaceMap.get(asset.spaceId) || 'Space'}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569]">
                      {ASSET_TYPE_LABELS[asset.assetType] || asset.assetType}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#0F172A]">
                      {asset.versionLabel}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span
                        className={
                          asset.status === 'published'
                            ? 'text-[#15803D]'
                            : asset.status === 'in_review'
                              ? 'text-[#B45309]'
                              : 'text-[#64748B]'
                        }
                      >
                        {STATUS_LABELS[asset.status] || asset.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                      {formatBytes(asset.fileSizeBytes)}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#64748B] text-right whitespace-nowrap">
                      {formatShortDate(asset.updatedAtMs)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {asset.assetType === 'video' ? (
                        <button
                          type="button"
                          onClick={() => onPlayVideo(asset)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C81] hover:underline cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Watch
                        </button>
                      ) : (
                        <a
                          href={asset.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C81] hover:underline"
                        >
                          Open
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
