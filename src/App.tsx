/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { Menu, ChevronRight } from 'lucide-react';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  googleProvider,
  testConnection,
} from './firebase';
import type {
  ActiveView,
  AppUser,
  AssetType,
  AuditLogRecord,
  PageCategory,
  PageStatus,
  PageVersionRecord,
  SpaceAssetRecord,
  SpaceMemberRecord,
  SpacePageRecord,
  SpaceRecord,
  SpaceRole,
  SpaceType,
  StorageMode,
} from './types';
import {
  archiveSpaceLive,
  createAssetLive,
  createPageWithInitialVersionLive,
  createSpaceLive,
  deletePageLive,
  ensureUserProfile,
  fetchLiveWorkspace,
  fetchPageVersionsLive,
  loadPreviewBundle,
  removeMemberLive,
  savePageVersionLive,
  savePreviewBundle,
  seedStarterWorkspaceLive,
  updatePageStatusLive,
  uploadFileToServer,
  upsertMemberLive,
} from './services/dataService';
import { generateSafeId } from './utils/validation';
import { resolveEffectiveRole } from './utils/permissions';
import { formatNextVersionLabel } from './utils/versioning';
import { THUMB_CUTOVER_URL } from './data/seedData';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingView } from './components/LandingView';
import { Sidebar } from './components/Sidebar';
import { HomeView } from './components/HomeView';
import { SpaceView } from './components/SpaceView';
import { PageEditorView } from './components/PageEditorView';
import { AssetsLibraryView } from './components/AssetsLibraryView';
import { AccessControlView } from './components/AccessControlView';
import {
  CreatePageModal,
  CreateSpaceModal,
  UploadAssetModal,
  VideoPlayerModal,
} from './components/Modals';

function KatalisApp() {
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<AppUser | null>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return {
        uid: 'preview_admin',
        displayName: 'Katalis Admin',
        email: '',
        emailVerified: true,
        isGlobalAdmin: true,
        mode: 'preview',
      };
    }
    return null;
  });

  const [spaces, setSpaces] = useState<SpaceRecord[]>([]);
  const [members, setMembers] = useState<SpaceMemberRecord[]>([]);
  const [pages, setPages] = useState<SpacePageRecord[]>([]);
  const [versions, setVersions] = useState<PageVersionRecord[]>([]);
  const [assets, setAssets] = useState<SpaceAssetRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>({ kind: 'home' });
  const [simulatedRole, setSimulatedRole] = useState<SpaceRole | 'auto'>('auto');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modals
  const [newSpaceOpen, setNewSpaceOpen] = useState(false);
  const [newPageSpaceId, setNewPageSpaceId] = useState<string | null>(null);
  const [uploadTarget, setUploadTarget] = useState<{ spaceId?: string; pageId?: string } | null>(null);
  const [playingAsset, setPlayingAsset] = useState<SpaceAssetRecord | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Startup connection validation
  useEffect(() => {
    void testConnection();
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        const email = fbUser.email || '';
        const verified = fbUser.emailVerified;
        const isGlobalAdmin = verified && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
        const appUser: AppUser = {
          uid: fbUser.uid,
          displayName: fbUser.displayName || email.split('@')[0] || 'SAP User',
          email,
          emailVerified: verified,
          isGlobalAdmin,
          mode: 'live',
        };
        setUser(appUser);
        setSimulatedRole('auto');
      } else {
        setUser((prev) => (prev?.mode === 'preview' ? prev : null));
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Persist preview changes
  const syncPreview = useCallback(
    (next: {
      spaces: SpaceRecord[];
      members: SpaceMemberRecord[];
      pages: SpacePageRecord[];
      versions: PageVersionRecord[];
      assets: SpaceAssetRecord[];
      auditLogs: AuditLogRecord[];
    }) => {
      if (user?.mode === 'preview') {
        savePreviewBundle(next);
      }
    },
    [user?.mode]
  );

  // Load workspace data when user enters live or preview mode
  const refreshLive = useCallback(async (activeUser: AppUser) => {
    setDataLoading(true);
    setGlobalError(null);
    try {
      await ensureUserProfile(activeUser);
      const bundle = await fetchLiveWorkspace(activeUser);
      setSpaces(bundle.spaces);
      setMembers(bundle.members);
      setPages(bundle.pages);
      setVersions(bundle.versions);
      setAssets(bundle.assets);
      setAuditLogs(bundle.auditLogs);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Unable to load workspace.');
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    if (user.mode === 'preview') {
      const bundle = loadPreviewBundle(user.uid, user.displayName);
      setSpaces(bundle.spaces);
      setMembers(bundle.members);
      setPages(bundle.pages);
      setVersions(bundle.versions);
      setAssets(bundle.assets);
      setAuditLogs(bundle.auditLogs);
      return;
    }
    void refreshLive(user);
  }, [authReady, user, refreshLive]);

  const handleSignInGoogle = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Google sign-in was blocked or cancelled. You can also explore the demo workspace below.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEnterPreview = () => {
    setUser({
      uid: 'preview_admin',
      displayName: 'Katalis Admin',
      email: '',
      emailVerified: true,
      isGlobalAdmin: true,
      mode: 'preview',
    });
    setSimulatedRole('auto');
    setActiveView({ kind: 'home' });
  };

  const handleSignOut = async () => {
    if (user?.mode === 'live') {
      await signOut(auth);
    }
    setUser(null);
    setActiveView({ kind: 'home' });
  };

  const effectiveRoleBySpace = useCallback(
    (spaceId: string): SpaceRole | null => {
      if (!user) return null;
      const spaceMembers = members.filter((m) => m.spaceId === spaceId);
      return resolveEffectiveRole(user.uid, user.isGlobalAdmin, spaceMembers, simulatedRole);
    },
    [user, members, simulatedRole]
  );

  // Handlers
  const handleCreateSpace = async (data: {
    name: string;
    clientName: string;
    description: string;
    spaceType: SpaceType;
    sapModules: string[];
  }) => {
    if (!user) return;
    const now = Date.now();
    if (user.mode === 'live') {
      const spaceId = await createSpaceLive(user, data);
      await refreshLive(user);
      setActiveView({ kind: 'space', spaceId });
      return;
    }
    const spaceId = generateSafeId('space');
    const newSpace: SpaceRecord = {
      id: spaceId,
      name: data.name.trim(),
      clientName: data.clientName.trim(),
      description: data.description.trim(),
      spaceType: data.spaceType,
      sapModules: data.sapModules,
      ownerId: user.uid,
      isArchived: false,
      createdAtMs: now,
      updatedAtMs: now,
    };
    const newMember: SpaceMemberRecord = {
      spaceId,
      uid: user.uid,
      displayName: user.displayName,
      role: 'admin',
      department: 'Space Owner',
      addedBy: user.uid,
      createdAtMs: now,
      updatedAtMs: now,
    };
    const newLog: AuditLogRecord = {
      id: generateSafeId('log'),
      spaceId,
      action: 'space.created',
      targetType: 'space',
      targetId: spaceId,
      targetTitle: newSpace.name,
      actorId: user.uid,
      actorName: user.displayName,
      details: `Created ${data.spaceType} space.`,
      createdAtMs: now,
    };
    const next = {
      spaces: [newSpace, ...spaces],
      members: [...members, newMember],
      pages,
      versions,
      assets,
      auditLogs: [newLog, ...auditLogs],
    };
    setSpaces(next.spaces);
    setMembers(next.members);
    setAuditLogs(next.auditLogs);
    syncPreview(next);
    setActiveView({ kind: 'space', spaceId });
  };

  const handleCreatePage = async (data: {
    spaceId: string;
    title: string;
    summary: string;
    category: PageCategory;
    sapModule: string;
    tCodes: string[];
  }) => {
    if (!user) return;
    const now = Date.now();
    const pageId = generateSafeId('page');
    const newPage: SpacePageRecord = {
      id: pageId,
      spaceId: data.spaceId,
      title: data.title.trim(),
      summary: data.summary.trim() || 'Draft SAP implementation guide.',
      category: data.category,
      sapModule: data.sapModule,
      tCodes: data.tCodes,
      status: 'draft',
      versionLabel: 'v1.0',
      versionNumber: 1,
      authorId: user.uid,
      authorName: user.displayName,
      coverImage: THUMB_CUTOVER_URL,
      createdAtMs: now,
      updatedAtMs: now,
      blocks: [
        { id: generateSafeId('blk'), type: 'heading', text: '1. Overview & Prerequisites' },
        { id: generateSafeId('blk'), type: 'paragraph', text: 'Add process background, target plants or company codes, and required SAP authorizations here.' },
        { id: generateSafeId('blk'), type: 'steps', label: 'Execution Steps', text: 'Complete the following transaction steps:', items: ['Launch the SAP transaction code.', 'Validate master data fields before saving.'] },
      ],
    };
    if (user.mode === 'live') {
      await createPageWithInitialVersionLive(user, newPage, 'Initial page created.');
      setPages((prev) => [newPage, ...prev]);
      setActiveView({ kind: 'page', spaceId: data.spaceId, pageId });
      return;
    }
    const ver: PageVersionRecord = {
      id: generateSafeId('ver'),
      pageId,
      spaceId: data.spaceId,
      versionLabel: 'v1.0',
      versionNumber: 1,
      title: newPage.title,
      summary: newPage.summary,
      status: newPage.status,
      blocks: newPage.blocks,
      changeNote: 'Initial draft created.',
      authorId: user.uid,
      authorName: user.displayName,
      createdAtMs: now,
    };
    const log: AuditLogRecord = {
      id: generateSafeId('log'),
      spaceId: data.spaceId,
      action: 'page.created',
      targetType: 'page',
      targetId: pageId,
      targetTitle: newPage.title,
      actorId: user.uid,
      actorName: user.displayName,
      details: 'Created draft v1.0.',
      createdAtMs: now,
    };
    const next = {
      spaces,
      members,
      pages: [newPage, ...pages],
      versions: [ver, ...versions],
      assets,
      auditLogs: [log, ...auditLogs],
    };
    setPages(next.pages);
    setVersions(next.versions);
    setAuditLogs(next.auditLogs);
    syncPreview(next);
    setActiveView({ kind: 'page', spaceId: data.spaceId, pageId });
  };

  const handleLoadVersions = useCallback(
    async (spaceId: string, pageId: string) => {
      if (!user || user.mode !== 'live') return;
      const fetched = await fetchPageVersionsLive(spaceId, pageId);
      setVersions((prev) => [...prev.filter((v) => v.pageId !== pageId), ...fetched]);
    },
    [user]
  );

  const handleSaveVersion = async (
    updatedPage: SpacePageRecord,
    bump: 'minor' | 'major',
    changeNote: string,
    publishNow: boolean
  ) => {
    if (!user) return;
    const now = Date.now();
    const nextVersionNumber = updatedPage.versionNumber + 1;
    const nextLabel = formatNextVersionLabel(updatedPage.versionLabel, bump);
    const nextStatus: PageStatus = publishNow ? 'published' : 'draft';
    const committed: SpacePageRecord = {
      ...updatedPage,
      versionNumber: nextVersionNumber,
      versionLabel: nextLabel,
      status: nextStatus,
      updatedAtMs: now,
    };

    if (user.mode === 'live') {
      const savedVer = await savePageVersionLive(
        user,
        committed,
        changeNote || `Saved ${nextLabel}.`,
        publishNow ? 'version.published' : 'version.saved'
      );
      setPages((prev) => prev.map((p) => (p.id === committed.id ? committed : p)));
      setVersions((prev) => [savedVer, ...prev]);
      return;
    }

    const ver: PageVersionRecord = {
      id: generateSafeId('ver'),
      pageId: committed.id,
      spaceId: committed.spaceId,
      versionLabel: nextLabel,
      versionNumber: nextVersionNumber,
      title: committed.title,
      summary: committed.summary,
      status: nextStatus,
      blocks: committed.blocks,
      changeNote: changeNote || `Saved ${nextLabel}.`,
      authorId: user.uid,
      authorName: user.displayName,
      createdAtMs: now,
    };
    const log: AuditLogRecord = {
      id: generateSafeId('log'),
      spaceId: committed.spaceId,
      action: publishNow ? 'version.published' : 'version.saved',
      targetType: 'version',
      targetId: ver.id,
      targetTitle: `${committed.title} · ${nextLabel}`,
      actorId: user.uid,
      actorName: user.displayName,
      details: changeNote || `Saved revision ${nextLabel}.`,
      createdAtMs: now,
    };
    const next = {
      spaces,
      members,
      pages: pages.map((p) => (p.id === committed.id ? committed : p)),
      versions: [ver, ...versions],
      assets,
      auditLogs: [log, ...auditLogs],
    };
    setPages(next.pages);
    setVersions(next.versions);
    setAuditLogs(next.auditLogs);
    syncPreview(next);
  };

  const handleRestoreVersion = async (page: SpacePageRecord, snapshot: PageVersionRecord) => {
    await handleSaveVersion(
      {
        ...page,
        title: snapshot.title,
        summary: snapshot.summary,
        blocks: snapshot.blocks,
      },
      'minor',
      `Restored content from ${snapshot.versionLabel}.`,
      page.status === 'published'
    );
  };

  const handleChangePageStatus = async (page: SpacePageRecord, status: PageStatus) => {
    if (!user) return;
    const now = Date.now();
    if (user.mode === 'live') {
      await updatePageStatusLive(user, page.spaceId, page.id, page.title, status);
      setPages((prev) => prev.map((p) => (p.id === page.id ? { ...p, status, updatedAtMs: now } : p)));
      return;
    }
    const log: AuditLogRecord = {
      id: generateSafeId('log'),
      spaceId: page.spaceId,
      action: 'page.status_changed',
      targetType: 'page',
      targetId: page.id,
      targetTitle: page.title,
      actorId: user.uid,
      actorName: user.displayName,
      details: `Transitioned status to ${status}.`,
      createdAtMs: now,
    };
    const next = {
      spaces,
      members,
      pages: pages.map((p) => (p.id === page.id ? { ...p, status, updatedAtMs: now } : p)),
      versions,
      assets,
      auditLogs: [log, ...auditLogs],
    };
    setPages(next.pages);
    setAuditLogs(next.auditLogs);
    syncPreview(next);
  };

  const handleUploadAsset = async (data: {
    spaceId: string;
    pageId: string;
    title: string;
    assetType: AssetType;
    storageMode: StorageMode;
    file?: File;
    externalUrl?: string;
    versionLabel: string;
    sapModule: string;
    changeNote: string;
  }) => {
    if (!user) return;
    const now = Date.now();
    let finalUrl = data.externalUrl || '';
    let fileName = '';
    let mimeType = '';
    let fileSizeBytes = 0;

    if (data.storageMode === 'upload' && data.file) {
      if (user.mode === 'live') {
        const uploaded = await uploadFileToServer(data.spaceId, data.file);
        finalUrl = uploaded.url;
        fileName = uploaded.fileName;
        mimeType = uploaded.mimeType;
        fileSizeBytes = uploaded.fileSizeBytes;
      } else {
        finalUrl = URL.createObjectURL(data.file);
        fileName = data.file.name;
        mimeType = data.file.type || 'application/octet-stream';
        fileSizeBytes = data.file.size;
      }
    }

    const asset: SpaceAssetRecord = {
      id: generateSafeId('asset'),
      spaceId: data.spaceId,
      pageId: data.pageId,
      title: data.title.trim(),
      assetType: data.assetType,
      storageMode: data.storageMode,
      url: finalUrl,
      fileName,
      mimeType,
      fileSizeBytes,
      versionLabel: data.versionLabel.trim(),
      sapModule: data.sapModule,
      status: 'published',
      changeNote: data.changeNote.trim() || 'Initial upload.',
      uploadedBy: user.uid,
      uploadedByName: user.displayName,
      createdAtMs: now,
      updatedAtMs: now,
    };

    if (user.mode === 'live') {
      await createAssetLive(user, asset);
      setAssets((prev) => [asset, ...prev]);
      return;
    }

    const log: AuditLogRecord = {
      id: generateSafeId('log'),
      spaceId: data.spaceId,
      action: 'asset.uploaded',
      targetType: 'asset',
      targetId: asset.id,
      targetTitle: `${asset.title} · ${asset.versionLabel}`,
      actorId: user.uid,
      actorName: user.displayName,
      details: asset.changeNote,
      createdAtMs: now,
    };
    const next = {
      spaces,
      members,
      pages,
      versions,
      assets: [asset, ...assets],
      auditLogs: [log, ...auditLogs],
    };
    setAssets(next.assets);
    setAuditLogs(next.auditLogs);
    syncPreview(next);
  };

  const handleUpsertMember = async (
    spaceId: string,
    member: { uid: string; displayName: string; role: SpaceRole; department: string }
  ) => {
    if (!user) return;
    const now = Date.now();
    if (user.mode === 'live') {
      await upsertMemberLive(user, spaceId, member);
      await refreshLive(user);
      return;
    }
    const existingIdx = members.findIndex((m) => m.spaceId === spaceId && m.uid === member.uid);
    const updatedMembers = [...members];
    if (existingIdx >= 0) {
      updatedMembers[existingIdx] = {
        ...updatedMembers[existingIdx],
        displayName: member.displayName,
        role: member.role,
        department: member.department,
        updatedAtMs: now,
      };
    } else {
      updatedMembers.push({
        spaceId,
        uid: member.uid,
        displayName: member.displayName,
        role: member.role,
        department: member.department,
        addedBy: user.uid,
        createdAtMs: now,
        updatedAtMs: now,
      });
    }
    const log: AuditLogRecord = {
      id: generateSafeId('log'),
      spaceId,
      action: existingIdx >= 0 ? 'member.role_updated' : 'member.granted',
      targetType: 'member',
      targetId: member.uid,
      targetTitle: member.displayName,
      actorId: user.uid,
      actorName: user.displayName,
      details: `Assigned role: ${member.role}.`,
      createdAtMs: now,
    };
    const next = {
      spaces,
      members: updatedMembers,
      pages,
      versions,
      assets,
      auditLogs: [log, ...auditLogs],
    };
    setMembers(next.members);
    setAuditLogs(next.auditLogs);
    syncPreview(next);
  };

  const handleRemoveMember = async (spaceId: string, memberUid: string, displayName: string) => {
    if (!user) return;
    const now = Date.now();
    if (user.mode === 'live') {
      await removeMemberLive(user, spaceId, memberUid, displayName);
      await refreshLive(user);
      return;
    }
    const nextMembers = members.filter((m) => !(m.spaceId === spaceId && m.uid === memberUid));
    const log: AuditLogRecord = {
      id: generateSafeId('log'),
      spaceId,
      action: 'member.revoked',
      targetType: 'member',
      targetId: memberUid,
      targetTitle: displayName,
      actorId: user.uid,
      actorName: user.displayName,
      details: 'Revoked space access.',
      createdAtMs: now,
    };
    const next = {
      spaces,
      members: nextMembers,
      pages,
      versions,
      assets,
      auditLogs: [log, ...auditLogs],
    };
    setMembers(next.members);
    setAuditLogs(next.auditLogs);
    syncPreview(next);
  };

  const handleToggleArchive = async (spaceId: string, archive: boolean) => {
    if (!user) return;
    if (user.mode === 'live') {
      await archiveSpaceLive(spaceId, archive);
    }
    const nextSpaces = spaces.map((s) =>
      s.id === spaceId ? { ...s, isArchived: archive, updatedAtMs: Date.now() } : s
    );
    setSpaces(nextSpaces);
    syncPreview({ spaces: nextSpaces, members, pages, versions, assets, auditLogs });
  };

  const handleDeletePage = async (spaceId: string, pageId: string) => {
    if (!user) return;
    if (user.mode === 'live') {
      await deletePageLive(spaceId, pageId);
    }
    const nextPages = pages.filter((p) => p.id !== pageId);
    setPages(nextPages);
    syncPreview({ spaces, members, pages: nextPages, versions, assets, auditLogs });
    setActiveView({ kind: 'space', spaceId });
  };

  const handleSeedStarter = async () => {
    if (!user || user.mode !== 'live') return;
    setSeeding(true);
    try {
      await seedStarterWorkspaceLive(user);
      await refreshLive(user);
    } finally {
      setSeeding(false);
    }
  };

  const currentSpace = useMemo(() => {
    if (activeView.kind === 'space' || activeView.kind === 'page') {
      return spaces.find((s) => s.id === activeView.spaceId) || null;
    }
    return null;
  }, [activeView, spaces]);

  const currentPage = useMemo(() => {
    if (activeView.kind === 'page') {
      return pages.find((p) => p.id === activeView.pageId) || null;
    }
    return null;
  }, [activeView, pages]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <p className="text-sm text-[#64748B]">Loading Katalis workspace...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingView
        onSignInGoogle={handleSignInGoogle}
        onEnterPreview={handleEnterPreview}
        authLoading={authLoading}
        authError={authError}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      <Sidebar
        user={user}
        spaces={spaces}
        pages={pages}
        activeView={activeView}
        simulatedRole={simulatedRole}
        effectiveRoleBySpace={effectiveRoleBySpace}
        onNavigate={setActiveView}
        onOpenNewSpace={() => setNewSpaceOpen(true)}
        onChangeSimulatedRole={setSimulatedRole}
        onSignOut={handleSignOut}
        onSignInGoogle={handleSignInGoogle}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Workspace Top Bar: Breadcrumbs on left, concise single-line context on right */}
        <header className="sticky top-0 z-20 h-14 bg-white border-b border-[#E2E8F0] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0 text-xs text-[#64748B]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 -ml-1.5 text-[#0F172A] hover:bg-[#F1F5F9] rounded-md cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setActiveView({ kind: 'home' })}
              className="hover:text-[#0F172A] whitespace-nowrap cursor-pointer shrink-0"
            >
              Workspace
            </button>
            {activeView.kind === 'assets' && (
              <>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                <span className="font-medium text-[#0F172A] truncate">Documents &amp; Videos</span>
              </>
            )}
            {activeView.kind === 'access' && (
              <>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                <span className="font-medium text-[#0F172A] truncate">Access &amp; Roles</span>
              </>
            )}
            {currentSpace && (
              <>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                <button
                  type="button"
                  onClick={() => setActiveView({ kind: 'space', spaceId: currentSpace.id })}
                  className={`truncate cursor-pointer ${
                    !currentPage ? 'font-medium text-[#0F172A]' : 'hover:text-[#0F172A]'
                  }`}
                >
                  {currentSpace.name}
                </button>
              </>
            )}
            {currentPage && (
              <>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                <span className="font-medium text-[#0F172A] truncate">{currentPage.title}</span>
              </>
            )}
          </div>

          <div className="hidden sm:flex items-center gap-3 text-xs text-[#64748B] whitespace-nowrap shrink-0">
            {user.mode === 'preview' ? (
              <span>Demo preview · Sign in to sync</span>
            ) : (
              <span>{simulatedRole === 'auto' ? 'Live workspace' : `Viewing as ${simulatedRole}`}</span>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {globalError && (
            <div role="alert" className="mb-6 bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] rounded-lg px-4 py-3 text-xs">
              {globalError}
            </div>
          )}

          {dataLoading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-8 w-56 bg-[#E2E8F0] rounded" />
              <div className="h-24 w-full bg-[#E2E8F0] rounded-xl" />
              <div className="h-64 w-full bg-[#E2E8F0] rounded-xl" />
            </div>
          ) : activeView.kind === 'home' ? (
            <HomeView
              user={user}
              spaces={spaces}
              pages={pages}
              assets={assets}
              effectiveRoleBySpace={effectiveRoleBySpace}
              onNavigate={setActiveView}
              onOpenNewSpace={() => setNewSpaceOpen(true)}
              onOpenNewPage={(spaceId) => setNewPageSpaceId(spaceId || spaces[0]?.id || '')}
              onSeedStarter={handleSeedStarter}
              seeding={seeding}
            />
          ) : activeView.kind === 'space' && currentSpace ? (
            <SpaceView
              space={currentSpace}
              role={effectiveRoleBySpace(currentSpace.id)}
              pages={pages}
              assets={assets}
              members={members.filter((m) => m.spaceId === currentSpace.id)}
              auditLogs={auditLogs}
              onNavigate={setActiveView}
              onOpenNewPage={(spaceId) => setNewPageSpaceId(spaceId)}
              onOpenUploadAsset={(spaceId) => setUploadTarget({ spaceId })}
              onPlayVideo={(asset) => setPlayingAsset(asset)}
              onToggleArchive={handleToggleArchive}
            />
          ) : activeView.kind === 'page' && currentSpace && currentPage ? (
            <PageEditorView
              space={currentSpace}
              page={currentPage}
              role={effectiveRoleBySpace(currentSpace.id)}
              versions={versions}
              assets={assets}
              onLoadVersions={handleLoadVersions}
              onSaveVersion={handleSaveVersion}
              onRestoreVersion={(ver) => handleRestoreVersion(currentPage, ver)}
              onChangeStatus={(status) => handleChangePageStatus(currentPage, status)}
              onOpenUploadAsset={(spaceId, pageId) => setUploadTarget({ spaceId, pageId })}
              onPlayVideo={(asset) => setPlayingAsset(asset)}
              onDeletePage={() => handleDeletePage(currentSpace.id, currentPage.id)}
            />
          ) : activeView.kind === 'assets' ? (
            <AssetsLibraryView
              spaces={spaces}
              assets={assets}
              effectiveRoleBySpace={effectiveRoleBySpace}
              onOpenUpload={(spaceId) => setUploadTarget({ spaceId })}
              onPlayVideo={(asset) => setPlayingAsset(asset)}
            />
          ) : activeView.kind === 'access' ? (
            <AccessControlView
              spaces={spaces}
              initialSpaceId={activeView.spaceId}
              members={members}
              auditLogs={auditLogs}
              effectiveRoleBySpace={effectiveRoleBySpace}
              onUpsertMember={handleUpsertMember}
              onRemoveMember={handleRemoveMember}
              isPreviewMode={user.mode === 'preview'}
            />
          ) : null}
        </main>
      </div>

      {newSpaceOpen && (
        <CreateSpaceModal
          onClose={() => setNewSpaceOpen(false)}
          onCreate={handleCreateSpace}
        />
      )}

      {newPageSpaceId !== null && spaces.length > 0 && (
        <CreatePageModal
          spaces={spaces}
          defaultSpaceId={newPageSpaceId || undefined}
          onClose={() => setNewPageSpaceId(null)}
          onCreate={handleCreatePage}
        />
      )}

      {uploadTarget && spaces.length > 0 && (
        <UploadAssetModal
          spaces={spaces}
          pages={pages}
          defaultSpaceId={uploadTarget.spaceId}
          defaultPageId={uploadTarget.pageId}
          onClose={() => setUploadTarget(null)}
          onSubmit={handleUploadAsset}
        />
      )}

      {playingAsset && (
        <VideoPlayerModal
          title={playingAsset.title}
          url={playingAsset.url}
          meta={`${playingAsset.versionLabel} · ${playingAsset.sapModule || 'General'} · ${playingAsset.fileName || 'External Video'}`}
          onClose={() => setPlayingAsset(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <KatalisApp />
    </ErrorBoundary>
  );
}
