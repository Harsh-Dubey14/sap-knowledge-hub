import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { buildSeedBundle, type SeedBundle } from '../data/seedData';
import type {
  AppUser,
  AuditLogRecord,
  ContentBlock,
  PageCategory,
  PageStatus,
  PageVersionRecord,
  SpaceAssetRecord,
  SpaceMemberRecord,
  SpacePageRecord,
  SpaceRecord,
  SpaceRole,
  SpaceType,
  AssetStatus,
  AssetType,
  StorageMode,
} from '../types';
import { generateSafeId } from '../utils/validation';

const PREVIEW_STORAGE_KEY = 'katalis_preview_store_v1';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

export function loadPreviewBundle(ownerUid = 'preview_admin', ownerName = 'Katalis Admin'): SeedBundle {
  try {
    const raw = localStorage.getItem(PREVIEW_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SeedBundle;
      if (parsed && Array.isArray(parsed.spaces) && Array.isArray(parsed.pages)) {
        return parsed;
      }
    }
  } catch {
    // Fall back to fresh seed bundle
  }
  const bundle = buildSeedBundle(ownerUid, ownerName);
  savePreviewBundle(bundle);
  return bundle;
}

export function savePreviewBundle(bundle: SeedBundle): void {
  try {
    localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

export async function ensureUserProfile(user: AppUser): Promise<void> {
  if (user.mode !== 'live') return;
  const path = `userProfiles/${user.uid}`;
  try {
    const ref = doc(db, 'userProfiles', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: user.displayName.slice(0, 120) || 'SAP Consultant',
        email: user.email.slice(0, 254),
        organization: user.isGlobalAdmin ? 'Katalis Practice' : '',
        jobTitle: user.isGlobalAdmin ? 'Global Administrator' : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchLiveWorkspace(user: AppUser): Promise<SeedBundle> {
  const spaceMap = new Map<string, SpaceRecord>();

  // 1. Fetch spaces accessible to global admin OR owned by user OR referenced in spaceAccess pointer subcollection.
  try {
    const spacesQuery = user.isGlobalAdmin
      ? query(collection(db, 'spaces'), limit(50))
      : query(collection(db, 'spaces'), where('ownerId', '==', user.uid), limit(50));
    const snap = await getDocs(spacesQuery);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      spaceMap.set(docSnap.id, {
        id: String(d.id || docSnap.id),
        name: String(d.name || ''),
        clientName: String(d.clientName || ''),
        description: String(d.description || ''),
        spaceType: d.spaceType === 'internal' ? 'internal' : 'client',
        sapModules: Array.isArray(d.sapModules) ? d.sapModules.map(String) : [],
        ownerId: String(d.ownerId || ''),
        isArchived: Boolean(d.isArchived),
        createdAtMs: toMillis(d.createdAt),
        updatedAtMs: toMillis(d.updatedAt),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'spaces');
  }

  // Non-admin invited members discover spaces via /userProfiles/{uid}/spaceAccess
  if (!user.isGlobalAdmin) {
    try {
      const accessSnap = await getDocs(query(collection(db, 'userProfiles', user.uid, 'spaceAccess'), limit(50)));
      for (const pointer of accessSnap.docs) {
        if (!spaceMap.has(pointer.id)) {
          try {
            const spaceDoc = await getDoc(doc(db, 'spaces', pointer.id));
            if (spaceDoc.exists()) {
              const d = spaceDoc.data();
              spaceMap.set(spaceDoc.id, {
                id: String(d.id || spaceDoc.id),
                name: String(d.name || ''),
                clientName: String(d.clientName || ''),
                description: String(d.description || ''),
                spaceType: d.spaceType === 'internal' ? 'internal' : 'client',
                sapModules: Array.isArray(d.sapModules) ? d.sapModules.map(String) : [],
                ownerId: String(d.ownerId || ''),
                isArchived: Boolean(d.isArchived),
                createdAtMs: toMillis(d.createdAt),
                updatedAtMs: toMillis(d.updatedAt),
              });
            }
          } catch {
            // Skip revoked or missing space
          }
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `userProfiles/${user.uid}/spaceAccess`);
    }
  }

  const spaces = Array.from(spaceMap.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  const members: SpaceMemberRecord[] = [];
  const pages: SpacePageRecord[] = [];
  const versions: PageVersionRecord[] = [];
  const assets: SpaceAssetRecord[] = [];
  const auditLogs: AuditLogRecord[] = [];

  for (const space of spaces) {
    const memberSnap = await getDocs(query(collection(db, 'spaces', space.id, 'members'), limit(50))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, `spaces/${space.id}/members`)
    );
    memberSnap.forEach((docSnap) => {
      const d = docSnap.data();
      members.push({
        spaceId: space.id,
        uid: String(d.uid || docSnap.id),
        displayName: String(d.displayName || ''),
        role: (['admin', 'editor', 'reviewer', 'viewer'].includes(d.role) ? d.role : 'viewer') as SpaceRole,
        department: String(d.department || ''),
        addedBy: String(d.addedBy || ''),
        createdAtMs: toMillis(d.createdAt),
        updatedAtMs: toMillis(d.updatedAt),
      });
    });

    const pageSnap = await getDocs(query(collection(db, 'spaces', space.id, 'pages'), limit(50))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, `spaces/${space.id}/pages`)
    );
    for (const docSnap of pageSnap.docs) {
      const d = docSnap.data();
      const page: SpacePageRecord = {
        id: String(d.id || docSnap.id),
        spaceId: space.id,
        title: String(d.title || ''),
        summary: String(d.summary || ''),
        category: (d.category as PageCategory) || 'training_guide',
        sapModule: String(d.sapModule || ''),
        tCodes: Array.isArray(d.tCodes) ? d.tCodes.map(String) : [],
        status: (d.status as PageStatus) || 'draft',
        versionLabel: String(d.versionLabel || 'v1.0'),
        versionNumber: Number(d.versionNumber || 1),
        blocks: Array.isArray(d.blocks) ? (d.blocks as ContentBlock[]) : [],
        authorId: String(d.authorId || ''),
        authorName: String(d.authorName || ''),
        coverImage: String(d.coverImage || ''),
        createdAtMs: toMillis(d.createdAt),
        updatedAtMs: toMillis(d.updatedAt),
      };
      pages.push(page);
    }

    const assetSnap = await getDocs(query(collection(db, 'spaces', space.id, 'assets'), limit(50))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, `spaces/${space.id}/assets`)
    );
    assetSnap.forEach((docSnap) => {
      const d = docSnap.data();
      assets.push({
        id: String(d.id || docSnap.id),
        spaceId: space.id,
        pageId: String(d.pageId || ''),
        title: String(d.title || ''),
        assetType: (d.assetType as AssetType) || 'document',
        storageMode: (d.storageMode as StorageMode) || 'external',
        url: String(d.url || ''),
        fileName: String(d.fileName || ''),
        mimeType: String(d.mimeType || ''),
        fileSizeBytes: Number(d.fileSizeBytes || 0),
        versionLabel: String(d.versionLabel || 'v1.0'),
        sapModule: String(d.sapModule || ''),
        status: (d.status as AssetStatus) || 'draft',
        changeNote: String(d.changeNote || ''),
        uploadedBy: String(d.uploadedBy || ''),
        uploadedByName: String(d.uploadedByName || ''),
        createdAtMs: toMillis(d.createdAt),
        updatedAtMs: toMillis(d.updatedAt),
      });
    });

    const logSnap = await getDocs(query(collection(db, 'spaces', space.id, 'auditLogs'), limit(25))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, `spaces/${space.id}/auditLogs`)
    );
    logSnap.forEach((docSnap) => {
      const d = docSnap.data();
      auditLogs.push({
        id: String(d.id || docSnap.id),
        spaceId: space.id,
        action: String(d.action || ''),
        targetType: (d.targetType as AuditLogRecord['targetType']) || 'page',
        targetId: String(d.targetId || ''),
        targetTitle: String(d.targetTitle || ''),
        actorId: String(d.actorId || ''),
        actorName: String(d.actorName || ''),
        details: String(d.details || ''),
        createdAtMs: toMillis(d.createdAt),
      });
    });
  }

  return { spaces, members, pages, versions, assets, auditLogs };
}

export async function fetchPageVersionsLive(spaceId: string, pageId: string): Promise<PageVersionRecord[]> {
  const path = `spaces/${spaceId}/pages/${pageId}/versions`;
  try {
    const snap = await getDocs(query(collection(db, 'spaces', spaceId, 'pages', pageId, 'versions'), limit(40)));
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id || docSnap.id),
          pageId,
          spaceId,
          versionLabel: String(d.versionLabel || 'v1.0'),
          versionNumber: Number(d.versionNumber || 1),
          title: String(d.title || ''),
          summary: String(d.summary || ''),
          status: (d.status as PageStatus) || 'draft',
          blocks: Array.isArray(d.blocks) ? (d.blocks as ContentBlock[]) : [],
          changeNote: String(d.changeNote || ''),
          authorId: String(d.authorId || ''),
          authorName: String(d.authorName || ''),
          createdAtMs: toMillis(d.createdAt),
        };
      })
      .sort((a, b) => b.versionNumber - a.versionNumber);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createSpaceLive(
  user: AppUser,
  input: { name: string; clientName: string; description: string; spaceType: SpaceType; sapModules: string[] }
): Promise<string> {
  const spaceId = generateSafeId('space');
  const logId = generateSafeId('log');
  const batch = writeBatch(db);
  batch.set(doc(db, 'spaces', spaceId), {
    id: spaceId,
    name: input.name.trim(),
    clientName: input.clientName.trim(),
    description: input.description.trim(),
    spaceType: input.spaceType,
    sapModules: input.sapModules.slice(0, 10),
    ownerId: user.uid,
    isArchived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'spaces', spaceId, 'members', user.uid), {
    uid: user.uid,
    displayName: user.displayName.slice(0, 120) || 'Space Owner',
    role: 'admin',
    department: 'Space Owner',
    addedBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'userProfiles', user.uid, 'spaceAccess', spaceId), {
    spaceId,
    role: 'admin',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'spaces', spaceId, 'auditLogs', logId), {
    id: logId,
    spaceId,
    action: 'space.created',
    targetType: 'space',
    targetId: spaceId,
    targetTitle: input.name.trim().slice(0, 160),
    actorId: user.uid,
    actorName: user.displayName.slice(0, 120) || 'Space Owner',
    details: `Created ${input.spaceType} space.`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return spaceId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `spaces/${spaceId}`);
  }
}

export async function createPageWithInitialVersionLive(
  user: AppUser,
  page: SpacePageRecord,
  changeNote: string
): Promise<void> {
  const versionId = generateSafeId('ver');
  const logId = generateSafeId('log');
  const batch = writeBatch(db);
  batch.set(doc(db, 'spaces', page.spaceId, 'pages', page.id), {
    id: page.id,
    spaceId: page.spaceId,
    title: page.title.trim(),
    summary: page.summary.trim(),
    category: page.category,
    sapModule: page.sapModule.trim(),
    tCodes: page.tCodes.slice(0, 10),
    status: page.status,
    versionLabel: page.versionLabel,
    versionNumber: page.versionNumber,
    blocks: page.blocks.slice(0, 60),
    authorId: user.uid,
    authorName: user.displayName.slice(0, 120) || 'Author',
    coverImage: page.coverImage,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'spaces', page.spaceId, 'pages', page.id, 'versions', versionId), {
    id: versionId,
    pageId: page.id,
    spaceId: page.spaceId,
    versionLabel: page.versionLabel,
    versionNumber: page.versionNumber,
    title: page.title.trim(),
    summary: page.summary.trim(),
    status: page.status,
    blocks: page.blocks.slice(0, 60),
    changeNote: changeNote.trim().slice(0, 300),
    authorId: user.uid,
    authorName: user.displayName.slice(0, 120) || 'Author',
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'spaces', page.spaceId, 'auditLogs', logId), {
    id: logId,
    spaceId: page.spaceId,
    action: 'page.created',
    targetType: 'page',
    targetId: page.id,
    targetTitle: page.title.trim().slice(0, 160),
    actorId: user.uid,
    actorName: user.displayName.slice(0, 120) || 'Author',
    details: `Created ${page.versionLabel} (${page.status}).`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `spaces/${page.spaceId}/pages/${page.id}`);
  }
}

export async function savePageVersionLive(
  user: AppUser,
  page: SpacePageRecord,
  changeNote: string,
  action: string
): Promise<PageVersionRecord> {
  const versionId = generateSafeId('ver');
  const logId = generateSafeId('log');
  const batch = writeBatch(db);
  batch.update(doc(db, 'spaces', page.spaceId, 'pages', page.id), {
    title: page.title.trim(),
    summary: page.summary.trim(),
    category: page.category,
    sapModule: page.sapModule.trim(),
    tCodes: page.tCodes.slice(0, 10),
    status: page.status,
    versionLabel: page.versionLabel,
    versionNumber: page.versionNumber,
    blocks: page.blocks.slice(0, 60),
    coverImage: page.coverImage,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'spaces', page.spaceId, 'pages', page.id, 'versions', versionId), {
    id: versionId,
    pageId: page.id,
    spaceId: page.spaceId,
    versionLabel: page.versionLabel,
    versionNumber: page.versionNumber,
    title: page.title.trim(),
    summary: page.summary.trim(),
    status: page.status,
    blocks: page.blocks.slice(0, 60),
    changeNote: changeNote.trim().slice(0, 300),
    authorId: user.uid,
    authorName: user.displayName.slice(0, 120) || 'Author',
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'spaces', page.spaceId, 'auditLogs', logId), {
    id: logId,
    spaceId: page.spaceId,
    action,
    targetType: 'version',
    targetId: versionId,
    targetTitle: `${page.title.trim()} · ${page.versionLabel}`.slice(0, 160),
    actorId: user.uid,
    actorName: user.displayName.slice(0, 120) || 'Author',
    details: changeNote.trim().slice(0, 400) || `Saved revision ${page.versionLabel}.`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `spaces/${page.spaceId}/pages/${page.id}`);
  }
  return {
    id: versionId,
    pageId: page.id,
    spaceId: page.spaceId,
    versionLabel: page.versionLabel,
    versionNumber: page.versionNumber,
    title: page.title.trim(),
    summary: page.summary.trim(),
    status: page.status,
    blocks: page.blocks.slice(0, 60),
    changeNote: changeNote.trim().slice(0, 300),
    authorId: user.uid,
    authorName: user.displayName.slice(0, 120) || 'Author',
    createdAtMs: Date.now(),
  };
}

export async function updatePageStatusLive(
  user: AppUser,
  spaceId: string,
  pageId: string,
  pageTitle: string,
  status: PageStatus
): Promise<void> {
  const logId = generateSafeId('log');
  const batch = writeBatch(db);
  batch.update(doc(db, 'spaces', spaceId, 'pages', pageId), {
    status,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'spaces', spaceId, 'auditLogs', logId), {
    id: logId,
    spaceId,
    action: 'page.status_changed',
    targetType: 'page',
    targetId: pageId,
    targetTitle: pageTitle.slice(0, 160),
    actorId: user.uid,
    actorName: user.displayName.slice(0, 120) || 'Reviewer',
    details: `Transitioned status to ${status}.`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `spaces/${spaceId}/pages/${pageId}`);
  }
}

export async function uploadFileToServer(
  spaceId: string,
  file: File
): Promise<{ url: string; fileName: string; mimeType: string; fileSizeBytes: number }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Sign in with Google to upload files to the server.');
  }
  const token = await currentUser.getIdToken();
  const resp = await fetch('/api/uploads', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Space-Id': spaceId,
      'X-File-Name': encodeURIComponent(file.name),
      'Content-Type': file.type || 'application/octet-stream',
    },
    body: file,
  });
  if (!resp.ok) {
    const body = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || 'File upload failed.');
  }
  return (await resp.json()) as { url: string; fileName: string; mimeType: string; fileSizeBytes: number };
}

export async function createAssetLive(user: AppUser, asset: SpaceAssetRecord): Promise<void> {
  const logId = generateSafeId('log');
  const batch = writeBatch(db);
  batch.set(doc(db, 'spaces', asset.spaceId, 'assets', asset.id), {
    id: asset.id,
    spaceId: asset.spaceId,
    pageId: asset.pageId,
    title: asset.title.trim(),
    assetType: asset.assetType,
    storageMode: asset.storageMode,
    url: asset.url,
    fileName: asset.fileName.slice(0, 200),
    mimeType: asset.mimeType.slice(0, 120),
    fileSizeBytes: Math.max(0, Math.round(asset.fileSizeBytes)),
    versionLabel: asset.versionLabel.trim().slice(0, 20),
    sapModule: asset.sapModule.trim().slice(0, 24),
    status: asset.status,
    changeNote: asset.changeNote.trim().slice(0, 300),
    uploadedBy: user.uid,
    uploadedByName: user.displayName.slice(0, 120) || 'Uploader',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'spaces', asset.spaceId, 'auditLogs', logId), {
    id: logId,
    spaceId: asset.spaceId,
    action: 'asset.uploaded',
    targetType: 'asset',
    targetId: asset.id,
    targetTitle: `${asset.title.trim()} · ${asset.versionLabel}`.slice(0, 160),
    actorId: user.uid,
    actorName: user.displayName.slice(0, 120) || 'Uploader',
    details: asset.changeNote.trim().slice(0, 400) || `Added ${asset.assetType} asset.`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `spaces/${asset.spaceId}/assets/${asset.id}`);
  }
}

export async function upsertMemberLive(
  user: AppUser,
  spaceId: string,
  member: { uid: string; displayName: string; role: SpaceRole; department: string }
): Promise<void> {
  const memberRef = doc(db, 'spaces', spaceId, 'members', member.uid);
  const accessRef = doc(db, 'userProfiles', member.uid, 'spaceAccess', spaceId);
  const logId = generateSafeId('log');
  const existing = await getDoc(memberRef);

  const batch = writeBatch(db);
  if (existing.exists()) {
    batch.update(memberRef, {
      displayName: member.displayName.trim().slice(0, 120),
      role: member.role,
      department: member.department.trim().slice(0, 100),
      addedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      accessRef,
      {
        spaceId,
        role: member.role,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } else {
    batch.set(memberRef, {
      uid: member.uid,
      displayName: member.displayName.trim().slice(0, 120),
      role: member.role,
      department: member.department.trim().slice(0, 100),
      addedBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(accessRef, {
      spaceId,
      role: member.role,
      updatedAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'spaces', spaceId, 'auditLogs', logId), {
    id: logId,
    spaceId,
    action: existing.exists() ? 'member.role_updated' : 'member.granted',
    targetType: 'member',
    targetId: member.uid,
    targetTitle: member.displayName.trim().slice(0, 160),
    actorId: user.uid,
    actorName: user.displayName.slice(0, 120) || 'Admin',
    details: `Set role to ${member.role}.`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `spaces/${spaceId}/members/${member.uid}`);
  }
}

export async function removeMemberLive(
  user: AppUser,
  spaceId: string,
  memberUid: string,
  memberName: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'spaces', spaceId, 'members', memberUid));
  batch.delete(doc(db, 'userProfiles', memberUid, 'spaceAccess', spaceId));
  const logId = generateSafeId('log');
  batch.set(doc(db, 'spaces', spaceId, 'auditLogs', logId), {
    id: logId,
    spaceId,
    action: 'member.revoked',
    targetType: 'member',
    targetId: memberUid,
    targetTitle: memberName.slice(0, 160),
    actorId: user.uid,
    actorName: user.displayName.slice(0, 120) || 'Admin',
    details: 'Revoked space access.',
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `spaces/${spaceId}/members/${memberUid}`);
  }
}

export async function seedStarterWorkspaceLive(user: AppUser): Promise<void> {
  const bundle = buildSeedBundle(user.uid, user.displayName || 'Admin');
  // Limit starter seed batch strictly to <= 10 primary documents per quota-efficiency guidance.
  const firstSpace = bundle.spaces[0];
  const firstPage = bundle.pages[0];
  const firstVersion = bundle.versions[0];
  const firstAsset = bundle.assets[0];
  const batch = writeBatch(db);
  batch.set(doc(db, 'spaces', firstSpace.id), {
    id: firstSpace.id,
    name: firstSpace.name,
    clientName: firstSpace.clientName,
    description: firstSpace.description,
    spaceType: firstSpace.spaceType,
    sapModules: firstSpace.sapModules,
    ownerId: user.uid,
    isArchived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'spaces', firstSpace.id, 'members', user.uid), {
    uid: user.uid,
    displayName: user.displayName || 'Space Owner',
    role: 'admin',
    department: 'Delivery Lead',
    addedBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'userProfiles', user.uid, 'spaceAccess', firstSpace.id), {
    spaceId: firstSpace.id,
    role: 'admin',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'spaces', firstSpace.id, 'pages', firstPage.id), {
    id: firstPage.id,
    spaceId: firstPage.spaceId,
    title: firstPage.title,
    summary: firstPage.summary,
    category: firstPage.category,
    sapModule: firstPage.sapModule,
    tCodes: firstPage.tCodes,
    status: firstPage.status,
    versionLabel: firstPage.versionLabel,
    versionNumber: firstPage.versionNumber,
    blocks: firstPage.blocks,
    authorId: user.uid,
    authorName: (user.displayName || 'Admin').slice(0, 120),
    coverImage: firstPage.coverImage,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'spaces', firstSpace.id, 'pages', firstPage.id, 'versions', firstVersion.id), {
    id: firstVersion.id,
    pageId: firstVersion.pageId,
    spaceId: firstVersion.spaceId,
    versionLabel: firstVersion.versionLabel,
    versionNumber: firstVersion.versionNumber,
    title: firstVersion.title,
    summary: firstVersion.summary,
    status: firstVersion.status,
    blocks: firstVersion.blocks,
    changeNote: firstVersion.changeNote,
    authorId: user.uid,
    authorName: (user.displayName || 'Admin').slice(0, 120),
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'spaces', firstSpace.id, 'assets', firstAsset.id), {
    id: firstAsset.id,
    spaceId: firstAsset.spaceId,
    pageId: firstAsset.pageId,
    title: firstAsset.title,
    assetType: firstAsset.assetType,
    storageMode: firstAsset.storageMode,
    url: firstAsset.url,
    fileName: firstAsset.fileName,
    mimeType: firstAsset.mimeType,
    fileSizeBytes: firstAsset.fileSizeBytes,
    versionLabel: firstAsset.versionLabel,
    sapModule: firstAsset.sapModule,
    status: firstAsset.status,
    changeNote: firstAsset.changeNote,
    uploadedBy: user.uid,
    uploadedByName: (user.displayName || 'Admin').slice(0, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'spaces');
  }
}

export async function deletePageLive(spaceId: string, pageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'spaces', spaceId, 'pages', pageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `spaces/${spaceId}/pages/${pageId}`);
  }
}

export async function archiveSpaceLive(spaceId: string, isArchived: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'spaces', spaceId), {
      isArchived,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `spaces/${spaceId}`);
  }
}
