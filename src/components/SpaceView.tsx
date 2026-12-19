import { useMemo, useState } from 'react';
import { Archive, FilePlus2, Play, RotateCcw, Upload, Users } from 'lucide-react';
import type {
  ActiveView,
  AuditLogRecord,
  SpaceAssetRecord,
  SpaceMemberRecord,
  SpacePageRecord,
  SpaceRecord,
  SpaceRole,
} from '../types';
import { canSeePageByRole, getCapabilitiesForRole, ROLE_CAPABILITIES } from '../utils/permissions';
import {
  ASSET_TYPE_LABELS,
  CATEGORY_LABELS,
  formatBytes,
  formatShortDate,
  STATUS_LABELS,
} from '../utils/media';

interface SpaceViewProps {
  space: SpaceRecord;
  role: SpaceRole | null;
  pages: SpacePageRecord[];
  assets: SpaceAssetRecord[];
  members: SpaceMemberRecord[];
  auditLogs: AuditLogRecord[];
  onNavigate: (view: ActiveView) => void;
  onOpenNewPage: (spaceId: string) => void;
  onOpenUploadAsset: (spaceId: string) => void;
  onPlayVideo: (asset: SpaceAssetRecord) => void;
  onToggleArchive: (spaceId: string, archive: boolean) => Promise<void>;
}

export function SpaceView({
  space,
  role,
  pages,
  assets,
  members,
  auditLogs,
  onNavigate,
  onOpenNewPage,
  onOpenUploadAsset,
  onPlayVideo,
  onToggleArchive,
}: SpaceViewProps) {
  const [tab, setTab] = useState<'pages' | 'assets' | 'members' | 'activity'>('pages');
  const caps = getCapabilitiesForRole(role);

  const visiblePages = useMemo(
    () =>
      pages
        .filter((p) => p.spaceId === space.id && canSeePageByRole(role, p.status))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [pages, space.id, role]
  );

  const spaceAssets = useMemo(
    () =>
      assets
        .filter((a) => a.spaceId === space.id && (role !== 'viewer' || a.status === 'published'))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [assets, space.id, role]
  );

  const spaceLogs = useMemo(
    () =>
      auditLogs
        .filter((l) => l.spaceId === space.id)
        .sort((a, b) => b.createdAtMs - a.createdAtMs),
    [auditLogs, space.id]
  );

  if (!caps.canViewSpace) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
        <h1 className="text-lg font-semibold text-[#0F172A] mb-2">Restricted space</h1>
        <p className="text-sm text-[#475569]">
          Your current role does not have authority to view {space.name}. Contact a Space Admin to request access.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Space Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-xs text-[#64748B] mb-1.5">
            {space.spaceType === 'internal' ? 'Internal Space' : 'Client Space'}
            {space.clientName && (
              <>
                <span aria-hidden="true"> · </span>
                {space.clientName}
              </>
            )}
            <span aria-hidden="true"> · </span>
            Your role: {caps.label}
            {space.isArchived && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-[#B45309] font-medium">Archived</span>
              </>
            )}
          </p>
          <h1 className="text-2xl lg:text-[28px] font-semibold tracking-tight text-[#0F172A]">
            {space.name}
          </h1>
          <p className="text-sm text-[#475569] mt-1.5 leading-relaxed">
            {space.description || 'Dynamic space for SAP documentation, training guides, and media assets.'}
          </p>
          {space.sapModules.length > 0 && (
            <p className="text-xs font-mono text-[#64748B] mt-2">
              Modules: {space.sapModules.join(' · ')}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {caps.canUploadAsset && !space.isArchived && (
            <button
              type="button"
              onClick={() => onOpenUploadAsset(space.id)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg hover:bg-[#F1F5F9] whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Add video or doc
            </button>
          )}
          {caps.canCreatePage && !space.isArchived && (
            <button
              type="button"
              onClick={() => onOpenNewPage(space.id)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-[#0F4C81] rounded-lg hover:bg-[#0A3B66] whitespace-nowrap cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              New page
            </button>
          )}
          {caps.canArchiveOrDelete && (
            <button
              type="button"
              onClick={() => onToggleArchive(space.id, !space.isArchived)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#475569] bg-white border border-[#E2E8F0] rounded-lg hover:bg-[#F1F5F9] whitespace-nowrap cursor-pointer"
            >
              {space.isArchived ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore
                </>
              ) : (
                <>
                  <Archive className="w-3.5 h-3.5" />
                  Archive
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg w-fit overflow-x-auto max-w-full">
        {(
          [
            { id: 'pages', label: `Pages (${visiblePages.length})` },
            { id: 'assets', label: `Documents & Videos (${spaceAssets.length})` },
            { id: 'members', label: `Members (${members.length})` },
            { id: 'activity', label: `Activity (${spaceLogs.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id
                ? 'bg-white text-[#0F172A] shadow-sm'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'pages' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B] bg-[#F8FAFC]">
                <th className="py-2.5 px-4">Page</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Module</th>
                <th className="py-2.5 px-4">Version</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {visiblePages.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-sm text-[#64748B]">
                    No visible pages in this space yet.
                  </td>
                </tr>
              ) : (
                visiblePages.map((pg) => (
                  <tr
                    key={pg.id}
                    onClick={() => onNavigate({ kind: 'page', spaceId: space.id, pageId: pg.id })}
                    className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0F172A]">{pg.title}</p>
                      <p className="text-xs text-[#64748B] line-clamp-1 mt-0.5">{pg.summary}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569]">
                      {CATEGORY_LABELS[pg.category] || pg.category}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-[#0F172A]">
                      {pg.sapModule || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#475569]">
                      {pg.versionLabel}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span
                        className={
                          pg.status === 'published'
                            ? 'text-[#15803D]'
                            : pg.status === 'in_review'
                              ? 'text-[#B45309]'
                              : 'text-[#64748B]'
                        }
                      >
                        {STATUS_LABELS[pg.status] || pg.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#64748B] text-right whitespace-nowrap">
                      {formatShortDate(pg.updatedAtMs)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'assets' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B] bg-[#F8FAFC]">
                <th className="py-2.5 px-4">Asset</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Module</th>
                <th className="py-2.5 px-4">Version</th>
                <th className="py-2.5 px-4">Size</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {spaceAssets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-sm text-[#64748B]">
                    No documents or videos attached to this space yet.
                  </td>
                </tr>
              ) : (
                spaceAssets.map((asset) => (
                  <tr key={asset.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0F172A]">{asset.title}</p>
                      <p className="text-xs text-[#64748B] mt-0.5">{asset.fileName || asset.changeNote}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569]">
                      {ASSET_TYPE_LABELS[asset.assetType] || asset.assetType}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-[#0F172A]">{asset.sapModule || '—'}</td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#475569]">
                      {asset.versionLabel}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#64748B]">
                      {formatBytes(asset.fileSizeBytes)}
                    </td>
                    <td className="py-3 px-4 text-right">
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
                          className="text-xs font-medium text-[#0F4C81] hover:underline"
                        >
                          Open
                        </a>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'members' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[#475569]">
              Authority for this space is controlled per member role.
            </p>
            {caps.canManageMembers && (
              <button
                type="button"
                onClick={() => onNavigate({ kind: 'access', spaceId: space.id })}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F4C81] hover:underline cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                Manage permissions
              </button>
            )}
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[560px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B] bg-[#F8FAFC]">
                  <th className="py-2.5 px-4">Member</th>
                  <th className="py-2.5 px-4">Department</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4 text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {members.map((m) => (
                  <tr key={m.uid}>
                    <td className="py-3 px-4 font-medium text-[#0F172A]">{m.displayName}</td>
                    <td className="py-3 px-4 text-xs text-[#475569]">{m.department || '—'}</td>
                    <td className="py-3 px-4 text-xs font-medium text-[#0F4C81]">
                      {ROLE_CAPABILITIES[m.role].label}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#64748B] text-right">
                      {formatShortDate(m.updatedAtMs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
          {spaceLogs.length === 0 ? (
            <p className="py-8 px-6 text-sm text-[#64748B] text-center">No activity recorded yet.</p>
          ) : (
            spaceLogs.map((log) => (
              <div key={log.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-sm text-[#0F172A]">
                    <span className="font-medium">{log.actorName}</span>{' '}
                    <span className="text-[#475569]">{log.details || log.action}</span>
                  </p>
                  <p className="text-xs text-[#64748B] mt-0.5">{log.targetTitle}</p>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                  {formatShortDate(log.createdAtMs)}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
