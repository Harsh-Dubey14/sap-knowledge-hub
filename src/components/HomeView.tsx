import { ArrowRight, FolderPlus, FilePlus2, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  ActiveView,
  AppUser,
  SpaceAssetRecord,
  SpacePageRecord,
  SpaceRecord,
  SpaceRole,
} from '../types';
import { THUMB_CUTOVER_URL, THUMB_EWM_URL, THUMB_FICO_URL, THUMB_MM_URL } from '../data/seedData';
import { canSeePageByRole } from '../utils/permissions';
import { CATEGORY_LABELS, formatShortDate, STATUS_LABELS } from '../utils/media';

interface HomeViewProps {
  user: AppUser;
  spaces: SpaceRecord[];
  pages: SpacePageRecord[];
  assets: SpaceAssetRecord[];
  effectiveRoleBySpace: (spaceId: string) => SpaceRole | null;
  onNavigate: (view: ActiveView) => void;
  onOpenNewSpace: () => void;
  onOpenNewPage: (spaceId?: string) => void;
  onSeedStarter?: () => Promise<void>;
  seeding?: boolean;
}

const SPACE_THUMBS = [THUMB_MM_URL, THUMB_EWM_URL, THUMB_FICO_URL, THUMB_CUTOVER_URL];

export function HomeView({
  user,
  spaces,
  pages,
  assets,
  effectiveRoleBySpace,
  onNavigate,
  onOpenNewSpace,
  onOpenNewPage,
  onSeedStarter,
  seeding,
}: HomeViewProps) {
  const [query, setQuery] = useState('');

  const visiblePages = useMemo(
    () => pages.filter((p) => canSeePageByRole(effectiveRoleBySpace(p.spaceId), p.status)),
    [pages, effectiveRoleBySpace]
  );

  const publishedCount = useMemo(
    () => visiblePages.filter((p) => p.status === 'published').length,
    [visiblePages]
  );

  const recentPages = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visiblePages
      .filter((p) => {
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          p.sapModule.toLowerCase().includes(q) ||
          p.tCodes.some((t) => t.toLowerCase().includes(q)) ||
          p.summary.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .slice(0, 8);
  }, [visiblePages, query]);

  const spaceNameMap = useMemo(() => new Map(spaces.map((s) => [s.id, s.name])), [spaces]);

  return (
    <div className="space-y-10">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-[28px] font-semibold tracking-tight text-[#0F172A]">
            Workspace overview
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Manage client and internal SAP spaces, training guides, master data templates, and release permissions.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenNewSpace}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg hover:bg-[#F1F5F9] whitespace-nowrap cursor-pointer"
          >
            <FolderPlus className="w-4 h-4" />
            New space
          </button>
          {spaces.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenNewPage()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-[#0F4C81] rounded-lg hover:bg-[#0A3B66] whitespace-nowrap cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              New page
            </button>
          )}
        </div>
      </div>

      {/* Empty live workspace prompt */}
      {spaces.length === 0 && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-center">
          <h2 className="text-lg font-semibold text-[#0F172A] mb-2">
            Your workspace is ready to configure
          </h2>
          <p className="text-sm text-[#475569] max-w-md mx-auto mb-6">
            Create your first client or internal SAP space, or load a starter SAP S/4HANA space with a Material Master guide and version history.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenNewSpace}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F4C81] rounded-lg hover:bg-[#0A3B66] cursor-pointer"
            >
              Create first space
            </button>
            {user.mode === 'live' && onSeedStarter && (
              <button
                type="button"
                onClick={onSeedStarter}
                disabled={seeding}
                className="px-4 py-2 text-sm font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg hover:bg-[#F1F5F9] disabled:opacity-60 cursor-pointer"
              >
                {seeding ? 'Loading starter space...' : 'Load SAP starter space'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4-column Tabular Metric Strip */}
      {spaces.length > 0 && (
        <section aria-label="Workspace summary metrics" className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          {[
            { label: 'Active Spaces', value: spaces.filter((s) => !s.isArchived).length },
            { label: 'Visible Pages', value: visiblePages.length },
            { label: 'Documents & Videos', value: assets.length },
            { label: 'Published Releases', value: publishedCount },
          ].map((stat, idx) => (
            <div
              key={stat.label}
              className={`px-6 py-5 border-[#E2E8F0] ${
                idx < 2 ? 'border-b lg:border-b-0' : ''
              } ${idx % 2 === 0 ? 'border-r' : ''} ${
                idx < 3 ? 'lg:border-r' : 'lg:border-r-0'
              }`}
            >
              <p className="text-xs text-[#64748B] mb-1">{stat.label}</p>
              <p className="text-2xl font-semibold text-[#0F172A] font-mono tabular-nums">
                {stat.value}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* Spaces Grid */}
      {spaces.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#0F172A]">Active spaces</h2>
            <button
              type="button"
              onClick={() => onNavigate({ kind: 'access' })}
              className="text-xs font-medium text-[#0F4C81] hover:underline whitespace-nowrap cursor-pointer"
            >
              Manage roles &amp; access
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {spaces.map((space, idx) => {
              const role = effectiveRoleBySpace(space.id);
              const spacePageCount = pages.filter(
                (p) => p.spaceId === space.id && canSeePageByRole(role, p.status)
              ).length;
              const spaceAssetCount = assets.filter((a) => a.spaceId === space.id).length;

              return (
                <button
                  key={space.id}
                  type="button"
                  onClick={() => onNavigate({ kind: 'space', spaceId: space.id })}
                  className="text-left group bg-white border border-[#E2E8F0] hover:border-[#94A3B8] rounded-xl overflow-hidden flex flex-col transition-colors cursor-pointer"
                >
                  <div className="h-32 w-full overflow-hidden bg-[#E2E8F0]">
                    <img
                      src={SPACE_THUMBS[idx % SPACE_THUMBS.length]}
                      alt={`${space.name} workspace visual`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col">
                    <p className="text-xs text-[#64748B] mb-1.5">
                      {space.spaceType === 'internal' ? 'Internal' : 'Client'}
                      <span aria-hidden="true"> · </span>
                      {space.sapModules.slice(0, 3).join(', ') || 'General SAP'}
                    </p>
                    <h3 className="text-base font-semibold text-[#0F172A] mb-1.5 group-hover:text-[#0F4C81] transition-colors">
                      {space.name}
                    </h3>
                    <p className="text-xs text-[#475569] leading-relaxed line-clamp-2 mb-4 flex-1">
                      {space.description || 'SAP documentation and training workspace.'}
                    </p>
                    <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#64748B]">
                      <span className="tabular-nums">
                        {spacePageCount} {spacePageCount === 1 ? 'page' : 'pages'} · {spaceAssetCount}{' '}
                        {spaceAssetCount === 1 ? 'asset' : 'assets'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#0F4C81] font-medium">
                        Open
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Recently Updated Pages Table */}
      {spaces.length > 0 && (
        <section>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-semibold text-[#0F172A]">Recently updated pages</h2>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title, module, or T-code..."
                aria-label="Search recently updated pages"
                className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B] bg-[#F8FAFC]">
                  <th className="py-2.5 px-4">Title</th>
                  <th className="py-2.5 px-4">Space</th>
                  <th className="py-2.5 px-4">Module</th>
                  <th className="py-2.5 px-4">Version</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {recentPages.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-4 text-center text-xs text-[#64748B]">
                      No pages match your current filter or role visibility.
                    </td>
                  </tr>
                ) : (
                  recentPages.map((pg) => (
                    <tr
                      key={pg.id}
                      onClick={() =>
                        onNavigate({ kind: 'page', spaceId: pg.spaceId, pageId: pg.id })
                      }
                      className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#0F172A]">{pg.title}</p>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          {CATEGORY_LABELS[pg.category] || pg.category}
                          {pg.tCodes.length > 0 && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono">{pg.tCodes.slice(0, 3).join(', ')}</span>
                            </>
                          )}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#475569]">
                        {spaceNameMap.get(pg.spaceId) || 'Space'}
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
        </section>
      )}
    </div>
  );
}
