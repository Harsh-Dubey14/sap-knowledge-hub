# Security Specification — Katalis SAP Knowledge & Training Hub

## 1. Data Invariants

1. **Global Admin Bootstrapping**: Only the verified runtime admin email (`ranbahadur1780@gmail.com` with `email_verified == true`) or users with an existing document at `/admins/{uid}` hold global administrative rights.
2. **PII Isolation**: User email addresses reside exclusively in `/userProfiles/{userId}` and are readable only by `request.auth.uid == userId` or `isGlobalAdmin()`. Shared space membership records (`/spaces/{spaceId}/members/{memberId}`) omit email PII.
3. **Master Gate RBAC**: Every subcollection under `/spaces/{spaceId}` (`/members`, `/pages`, `/pages/{pageId}/versions`, `/assets`, `/auditLogs`) derives authorization strictly from the parent space's `/members/{request.auth.uid}` document or `isGlobalAdmin()`. Membership revocation immediately removes all access.
4. **Tiered Roles**:
   - `admin`: Manage space settings, members, pages, versions, assets, and archives.
   - `editor`: Create and edit pages/assets and publish new versions; cannot modify space members or archive/delete spaces.
   - `reviewer`: Read space content and transition page `status` (`in_review`, `published`, `draft`) with version bump; cannot change members or delete pages.
   - `viewer`: Read-only access to published/active pages, version history, and assets.
5. **Immutable Audit & Versions**: Documents under `/versions` and `/auditLogs` are append-only (`update: if false`, `delete: if false` except global admin cleanup).
6. **Temporal & Structural Integrity**: All `createdAt` / `updatedAt` fields must equal `request.time`. All IDs match `^[a-zA-Z0-9_\-]+$` and `<= 128` chars. All strings, lists, and map keys obey strict `hasAll` / `hasOnly` and `.size()` bounds.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)

1. **Unauthenticated read on `/spaces/space_1`** — `auth: null`.
2. **Spoofed admin email without verification** — `auth: { uid: 'attacker', email: 'ranbahadur1780@gmail.com', email_verified: false }` trying to create `/admins/attacker`.
3. **Self-assigned role escalation** — User with `viewer` role updating `/spaces/space_1/members/{uid}` to set `role: 'admin'`.
4. **PII scraping across users** — Authenticated user `user_b` calling `get` on `/userProfiles/user_a`.
5. **Shadow field injection on space creation** — Creating `/spaces/space_x` with extra ghost key `isVerified: true`.
6. **Identity spoofing on page create** — Creating `/spaces/space_1/pages/p_1` with `authorId: 'someone_else'`.
7. **ID poisoning attack** — Creating `/spaces/space_1/pages/<200-char-invalid-id$!>` violating `isValidId`.
8. **Value poisoning on page update** — Valid editor updating `title` to a 10KB string or integer.
9. **Client-forged timestamp** — Creating `/spaces/space_1/assets/a_1` with `createdAt: Timestamp(2020-01-01)` instead of `request.time`.
10. **Viewer modifying page content** — Space `viewer` attempting `update` on `/spaces/space_1/pages/p_1`.
11. **Reviewer modifying page body blocks** — Space `reviewer` attempting to update `blocks` instead of only `status` and `updatedAt`.
12. **Tampering with immutable version history** — Space `editor` attempting `update` or `delete` on `/spaces/space_1/pages/p_1/versions/v_1`.
