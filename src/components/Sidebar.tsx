import {
  ChevronDown,
  ChevronRight,
  FileText,
  FolderPlus,
  Home,
  Library,
  LogOut,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type {
  ActiveView,
  AppUser,
  SpacePageRecord,
  SpaceRecord,
  SpaceRole,
} from '../types';
import { canSeePageByRole, ROLE_CAPABILITIES } from '../utils/permissions';

interface SidebarProps {
  user: AppUser;
  spaces: SpaceRecord[];
  pages: SpacePageRecord[];
  activeView: ActiveView;
  simulatedRole: SpaceRole | 'auto';
  effectiveRoleBySpace: (spaceId: string) => SpaceRole | null;
  onNavigate: (view: ActiveView) => void;
  onOpenNewSpace: () => void;
  onChangeSimulatedRole: (role: SpaceRole | 'auto') => void;
  onSignOut: () => void;
  onSignInGoogle: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  user,
  spaces,
  pages,
  activeView,
  simulatedRole,
  effectiveRoleBySpace,
  onNavigate,
  onOpenNewSpace,
  onChangeSimulatedRole,
  onSignOut,
  onSignInGoogle,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const s of spaces.slice(0, 3)) {
      init[s.id] = true;
    }
    return init;
  });

  const toggleSpace = (spaceId: string) => {
    setExpanded((prev) => ({ ...prev, [spaceId]: !(prev[spaceId] ?? true) }));
  };

  const navAndClose = (view: ActiveView) => {
    onNavigate(view);
    onCloseMobile();
  };

  const activeSpaceId =
    activeView.kind === 'space' || activeView.kind === 'page'
      ? activeView.spaceId
      : activeView.kind === 'access'
        ? activeView.spaceId
        : null;

  const canCreateSpace = simulatedRole === 'auto' ? user.isGlobalAdmin || user.mode === 'preview' : simulatedRole === 'admin';

  const content = (
    <div className="flex flex-col h-full bg-white border-r border-[#E2E8F0]">
      {/* Brand header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#E2E8F0] shrink-0">
        <button
          type="button"
          onClick={() => navAndClose({ kind: 'home' })}
          className="text-base font-bold tracking-tight text-[#0F172A] whitespace-nowrap cursor-pointer"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Katalis
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-md cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary nav */}
      <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div className="space-y-0.5">
          {[
            { label: 'Overview', icon: Home, view: { kind: 'home' } as ActiveView, active: activeView.kind === 'home' },
            { label: 'Documents & Videos', icon: Library, view: { kind: 'assets' } as ActiveView, active: activeView.kind === 'assets' },
            { label: 'Access & Roles', icon: ShieldCheck, view: { kind: 'access' } as ActiveView, active: activeView.kind === 'access' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => navAndClose(item.view)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  item.active
                    ? 'bg-[#EFF6FF] text-[#0F4C81]'
                    : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Spaces Tree */}
        <div>
          <div className="flex items-center justify-between px-2.5 mb-2">
            <span className="text-xs font-semibold text-[#64748B]">Spaces</span>
            {canCreateSpace && (
              <button
                type="button"
                onClick={() => {
                  onOpenNewSpace();
                  onCloseMobile();
                }}
                aria-label="Create new space"
                title="Create new space"
                className="p-1 text-[#475569] hover:text-[#0F4C81] hover:bg-[#EFF6FF] rounded transition-colors cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {spaces.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-[#64748B]">No spaces yet.</p>
          ) : (
            <div className="space-y-1">
              {spaces.map((space) => {
                const role = effectiveRoleBySpace(space.id);
                const isExpanded = expanded[space.id] ?? true;
                const spacePages = pages.filter(
                  (p) => p.spaceId === space.id && canSeePageByRole(role, p.status)
                );
                const isSpaceActive = activeView.kind === 'space' && activeSpaceId === space.id;

                return (
                  <div key={space.id}>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => toggleSpace(space.id)}
                        aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${space.name}`}
                        aria-expanded={isExpanded}
                        className="p-1 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer shrink-0"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => navAndClose({ kind: 'space', spaceId: space.id })}
                        className={`flex-1 min-w-0 text-left px-2 py-1.5 text-sm font-medium rounded-lg transition-colors truncate cursor-pointer ${
                          isSpaceActive
                            ? 'bg-[#EFF6FF] text-[#0F4C81]'
                            : 'text-[#0F172A] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        {space.name}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="ml-5 pl-2 border-l border-[#E2E8F0] mt-0.5 space-y-0.5">
                        {spacePages.length === 0 ? (
                          <span className="block px-2 py-1 text-xs text-[#64748B]">No visible pages</span>
                        ) : (
                          spacePages.map((pg) => {
                            const isPgActive =
                              activeView.kind === 'page' && activeView.pageId === pg.id;
                            return (
                              <button
                                key={pg.id}
                                type="button"
                                onClick={() =>
                                  navAndClose({ kind: 'page', spaceId: space.id, pageId: pg.id })
                                }
                                className={`w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded-md transition-colors cursor-pointer ${
                                  isPgActive
                                    ? 'bg-[#EFF6FF] text-[#0F4C81] font-medium'
                                    : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                                }`}
                              >
                                <FileText className="w-3.5 h-3.5 shrink-0 opacity-75" />
                                <span className="truncate flex-1 text-left">{pg.title}</span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </nav>

      {/* Role Preview Switcher (useful for admins verifying Client Viewer restrictions) & User Footer */}
      <div className="p-3 border-t border-[#E2E8F0] space-y-3 shrink-0 bg-[#F8FAFC]">
        {(user.isGlobalAdmin || user.mode === 'preview') && (
          <div>
            <label htmlFor="role-preview-select" className="block text-[11px] font-medium text-[#64748B] mb-1">
              Preview access as role
            </label>
            <select
              id="role-preview-select"
              value={simulatedRole}
              onChange={(e) => onChangeSimulatedRole(e.target.value as SpaceRole | 'auto')}
              className="w-full h-8 px-2 text-xs bg-white border border-[#CBD5E1] rounded-md text-[#0F172A]"
            >
              <option value="auto">Actual role ({user.isGlobalAdmin ? 'Space Admin' : 'Assigned'})</option>
              <option value="admin">{ROLE_CAPABILITIES.admin.label}</option>
              <option value="editor">{ROLE_CAPABILITIES.editor.label}</option>
              <option value="reviewer">{ROLE_CAPABILITIES.reviewer.label}</option>
              <option value="viewer">{ROLE_CAPABILITIES.viewer.label}</option>
            </select>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0F172A] truncate">{user.displayName}</p>
            <p className="text-[11px] text-[#64748B] truncate">
              {user.mode === 'preview' ? 'Local preview' : user.email}
            </p>
          </div>
          {user.mode === 'preview' ? (
            <button
              type="button"
              onClick={onSignInGoogle}
              className="px-2.5 py-1.5 text-[11px] font-medium text-white bg-[#0F4C81] rounded-md hover:bg-[#0A3B66] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              title="Sign out"
              className="p-1.5 text-[#64748B] hover:text-[#B91C1C] hover:bg-white rounded-md transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[264px] shrink-0 h-screen sticky top-0">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[280px] max-w-[85vw] h-full z-10">{content}</aside>
        </div>
      )}
    </>
  );
}
