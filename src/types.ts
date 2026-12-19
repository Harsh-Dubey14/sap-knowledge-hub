export type SpaceRole = 'admin' | 'editor' | 'reviewer' | 'viewer';

export type SpaceType = 'internal' | 'client';

export type PageCategory =
  | 'training_guide'
  | 'master_data'
  | 'sop'
  | 'video_walkthrough'
  | 'cutover'
  | 'reference';

export type PageStatus = 'draft' | 'in_review' | 'published' | 'archived';

export type AssetType = 'video' | 'document' | 'template' | 'deck';

export type AssetStatus = 'draft' | 'in_review' | 'published' | 'superseded';

export type StorageMode = 'upload' | 'external';

export type ContentBlockType = 'heading' | 'paragraph' | 'steps' | 'note' | 'table' | 'video' | 'link';

export interface ContentBlock {
  id: string;
  type: ContentBlockType;
  label?: string;
  text: string;
  items?: string[];
  url?: string;
  rows?: { key: string; value: string; note?: string }[];
}

export interface SpaceRecord {
  id: string;
  name: string;
  clientName: string;
  description: string;
  spaceType: SpaceType;
  sapModules: string[];
  ownerId: string;
  isArchived: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SpaceMemberRecord {
  spaceId?: string;
  uid: string;
  displayName: string;
  role: SpaceRole;
  department: string;
  addedBy: string;
  createdAtMs: number;
  updatedAtMs: number;
  /** Stored only locally in preview mode or owner profile lookup; never persisted in Firestore members docs. */
  emailHint?: string;
}

export interface SpacePageRecord {
  id: string;
  spaceId: string;
  title: string;
  summary: string;
  category: PageCategory;
  sapModule: string;
  tCodes: string[];
  status: PageStatus;
  versionLabel: string;
  versionNumber: number;
  blocks: ContentBlock[];
  authorId: string;
  authorName: string;
  coverImage: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PageVersionRecord {
  id: string;
  pageId: string;
  spaceId: string;
  versionLabel: string;
  versionNumber: number;
  title: string;
  summary: string;
  status: PageStatus;
  blocks: ContentBlock[];
  changeNote: string;
  authorId: string;
  authorName: string;
  createdAtMs: number;
}

export interface SpaceAssetRecord {
  id: string;
  spaceId: string;
  pageId: string;
  title: string;
  assetType: AssetType;
  storageMode: StorageMode;
  url: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  versionLabel: string;
  sapModule: string;
  status: AssetStatus;
  changeNote: string;
  uploadedBy: string;
  uploadedByName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AuditLogRecord {
  id: string;
  spaceId: string;
  action: string;
  targetType: 'space' | 'page' | 'version' | 'asset' | 'member';
  targetId: string;
  targetTitle: string;
  actorId: string;
  actorName: string;
  details: string;
  createdAtMs: number;
}

export type ActiveView =
  | { kind: 'home' }
  | { kind: 'space'; spaceId: string }
  | { kind: 'page'; spaceId: string; pageId: string }
  | { kind: 'assets' }
  | { kind: 'access'; spaceId?: string };

export interface AppUser {
  uid: string;
  displayName: string;
  email: string;
  emailVerified: boolean;
  isGlobalAdmin: boolean;
  mode: 'live' | 'preview';
}
