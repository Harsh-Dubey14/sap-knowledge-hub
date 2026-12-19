import type { SpaceRole, SpaceMemberRecord } from '../types';

export interface RoleCapabilities {
  label: string;
  description: string;
  canViewSpace: boolean;
  canCreatePage: boolean;
  canEditContent: boolean;
  canPublishVersion: boolean;
  canChangeStatus: boolean;
  canUploadAsset: boolean;
  canRestoreVersion: boolean;
  canManageMembers: boolean;
  canArchiveOrDelete: boolean;
}

export const ROLE_CAPABILITIES: Record<SpaceRole, RoleCapabilities> = {
  admin: {
    label: 'Space Admin',
    description: 'Full control over space settings, member permissions, pages, versions, uploads, and archival.',
    canViewSpace: true,
    canCreatePage: true,
    canEditContent: true,
    canPublishVersion: true,
    canChangeStatus: true,
    canUploadAsset: true,
    canRestoreVersion: true,
    canManageMembers: true,
    canArchiveOrDelete: true,
  },
  editor: {
    label: 'Editor',
    description: 'Create and edit guides, upload videos and master data templates, and publish or restore versions.',
    canViewSpace: true,
    canCreatePage: true,
    canEditContent: true,
    canPublishVersion: true,
    canChangeStatus: true,
    canUploadAsset: true,
    canRestoreVersion: true,
    canManageMembers: false,
    canArchiveOrDelete: false,
  },
  reviewer: {
    label: 'Reviewer',
    description: 'Inspect pages and assets, approve drafts for client release, and transition review statuses.',
    canViewSpace: true,
    canCreatePage: false,
    canEditContent: false,
    canPublishVersion: false,
    canChangeStatus: true,
    canUploadAsset: false,
    canRestoreVersion: false,
    canManageMembers: false,
    canArchiveOrDelete: false,
  },
  viewer: {
    label: 'Client Viewer',
    description: 'Read-only access to published training guides, approved master data templates, and walkthrough videos.',
    canViewSpace: true,
    canCreatePage: false,
    canEditContent: false,
    canPublishVersion: false,
    canChangeStatus: false,
    canUploadAsset: false,
    canRestoreVersion: false,
    canManageMembers: false,
    canArchiveOrDelete: false,
  },
};

export function resolveEffectiveRole(
  uid: string | null,
  isGlobalAdmin: boolean,
  members: SpaceMemberRecord[],
  simulatedRole?: SpaceRole | 'auto'
): SpaceRole | null {
  if (simulatedRole && simulatedRole !== 'auto') {
    return simulatedRole;
  }
  if (isGlobalAdmin) {
    return 'admin';
  }
  if (!uid) {
    return null;
  }
  const match = members.find((m) => m.uid === uid);
  return match ? match.role : null;
}

export function getCapabilitiesForRole(role: SpaceRole | null): RoleCapabilities {
  if (!role) {
    return {
      label: 'No Access',
      description: 'You are not assigned to this space.',
      canViewSpace: false,
      canCreatePage: false,
      canEditContent: false,
      canPublishVersion: false,
      canChangeStatus: false,
      canUploadAsset: false,
      canRestoreVersion: false,
      canManageMembers: false,
      canArchiveOrDelete: false,
    };
  }
  return ROLE_CAPABILITIES[role];
}

export function canSeePageByRole(role: SpaceRole | null, status: string): boolean {
  if (!role) return false;
  if (role === 'viewer') {
    return status === 'published';
  }
  return true;
}

export const ROLE_ORDER: SpaceRole[] = ['admin', 'editor', 'reviewer', 'viewer'];
