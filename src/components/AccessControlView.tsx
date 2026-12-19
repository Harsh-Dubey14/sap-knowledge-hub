import { useMemo, useState, type FormEvent } from 'react';
import { Check, Trash2, UserPlus } from 'lucide-react';
import type {
  AuditLogRecord,
  SpaceMemberRecord,
  SpaceRecord,
  SpaceRole,
} from '../types';
import { getCapabilitiesForRole, ROLE_CAPABILITIES, ROLE_ORDER } from '../utils/permissions';
import { formatShortDate } from '../utils/media';
import { isValidId } from '../utils/validation';

interface AccessControlViewProps {
  spaces: SpaceRecord[];
  initialSpaceId?: string;
  members: SpaceMemberRecord[];
  auditLogs: AuditLogRecord[];
  effectiveRoleBySpace: (spaceId: string) => SpaceRole | null;
  onUpsertMember: (
    spaceId: string,
    member: { uid: string; displayName: string; role: SpaceRole; department: string }
  ) => Promise<void>;
  onRemoveMember: (spaceId: string, memberUid: string, displayName: string) => Promise<void>;
  isPreviewMode: boolean;
}

export function AccessControlView({
  spaces,
  initialSpaceId,
  members,
  auditLogs,
  effectiveRoleBySpace,
  onUpsertMember,
  onRemoveMember,
  isPreviewMode,
}: AccessControlViewProps) {
  const [selectedSpaceId, setSelectedSpaceId] = useState(
    initialSpaceId || spaces[0]?.id || ''
  );
  const [uidInput, setUidInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [deptInput, setDeptInput] = useState('');
  const [roleInput, setRoleInput] = useState<SpaceRole>('viewer');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeSpace = spaces.find((s) => s.id === selectedSpaceId) || spaces[0];
  const role = activeSpace ? effectiveRoleBySpace(activeSpace.id) : null;
  const caps = getCapabilitiesForRole(role);

  const spaceMembers = useMemo(
    () => (activeSpace ? members.filter((m) => !m.spaceId || m.spaceId === activeSpace.id) : []),
    [members, activeSpace]
  );

  const spaceLogs = useMemo(
    () =>
      activeSpace
        ? auditLogs
            .filter((l) => l.spaceId === activeSpace.id)
            .sort((a, b) => b.createdAtMs - a.createdAtMs)
            .slice(0, 12)
        : [],
    [auditLogs, activeSpace]
  );

  const handleGrant = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeSpace) return;
    const derivedUid =
      uidInput.trim() ||
      (isPreviewMode
        ? `usr_${nameInput
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_|_$/g, '')
            .slice(0, 24)}`
        : '');

    if (!isValidId(derivedUid)) {
      setError('Enter a valid user UID (letters, numbers, underscores, or hyphens).');
      return;
    }
    if (!nameInput.trim()) {
      setError('Enter the member display name.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onUpsertMember(activeSpace.id, {
        uid: derivedUid,
        displayName: nameInput.trim(),
        role: roleInput,
        department: deptInput.trim() || (roleInput === 'viewer' ? 'Client Team' : 'SAP Delivery'),
      });
      setUidInput('');
      setNameInput('');
      setDeptInput('');
      setNotice(`Granted ${ROLE_CAPABILITIES[roleInput].label} access.`);
      setTimeout(() => setNotice(null), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update member access.');
    } finally {
      setBusy(false);
    }
  };

  if (!activeSpace) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
        <h1 className="text-lg font-semibold text-[#0F172A] mb-2">No spaces to manage</h1>
        <p className="text-sm text-[#475569]">Create a space first to assign role-based permissions.</p>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-[28px] font-semibold tracking-tight text-[#0F172A]">
            Access &amp; roles
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Assign space-level authority separately for internal consultants, reviewers, and external client viewers.
          </p>
        </div>

        <div className="sm:w-72 shrink-0">
          <label htmlFor="access-space-select" className="block text-[11px] font-medium text-[#64748B] mb-1">
            Target space
          </label>
          <select
            id="access-space-select"
            value={activeSpace.id}
            onChange={(e) => setSelectedSpaceId(e.target.value)}
            className="w-full h-9 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg"
          >
            {spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Grant Access Form */}
      {caps.canManageMembers ? (
        <section className="bg-white border border-[#E2E8F0] rounded-xl p-6">
          <h2 className="text-sm font-semibold text-[#0F172A] mb-1">Grant space access</h2>
          <p className="text-xs text-[#64748B] mb-4">
            {isPreviewMode
              ? 'Add a team member or client key user to preview role permissions.'
              : 'Enter the user’s Firebase UID (shared after their first Google sign-in), display name, and space role.'}
          </p>
          <form onSubmit={handleGrant} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-3">
              <label htmlFor="grant-name" className="block text-xs font-medium text-[#0F172A] mb-1">
                Display name
              </label>
              <input
                id="grant-name"
                type="text"
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g., Henrik Lind"
                className="w-full h-9 px-3 text-xs bg-white border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="grant-uid" className="block text-xs font-medium text-[#0F172A] mb-1">
                {isPreviewMode ? 'User ID (optional in preview)' : 'Firebase User UID'}
              </label>
              <input
                id="grant-uid"
                type="text"
                value={uidInput}
                onChange={(e) => setUidInput(e.target.value)}
                placeholder="e.g., usr_henrik_client"
                className="w-full h-9 px-3 text-xs font-mono bg-white border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="grant-dept" className="block text-xs font-medium text-[#0F172A] mb-1">
                Team / Client
              </label>
              <input
                id="grant-dept"
                type="text"
                value={deptInput}
                onChange={(e) => setDeptInput(e.target.value)}
                placeholder="e.g., Apex QA"
                className="w-full h-9 px-3 text-xs bg-white border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="grant-role" className="block text-xs font-medium text-[#0F172A] mb-1">
                Role
              </label>
              <select
                id="grant-role"
                value={roleInput}
                onChange={(e) => setRoleInput(e.target.value as SpaceRole)}
                className="w-full h-9 px-2.5 text-xs bg-white border border-[#CBD5E1] rounded-lg"
              >
                {ROLE_ORDER.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_CAPABILITIES[r].label}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={busy}
                className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium text-white bg-[#0F4C81] rounded-lg hover:bg-[#0A3B66] disabled:opacity-60 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Grant access
              </button>
            </div>
          </form>
          {error && <p role="alert" className="mt-3 text-xs text-[#B91C1C]">{error}</p>}
          {notice && (
            <p role="status" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#15803D]">
              <Check className="w-3.5 h-3.5" />
              {notice}
            </p>
          )}
        </section>
      ) : (
        <div className="bg-[#F1F5F9] border border-[#CBD5E1] rounded-xl p-4 text-xs text-[#475569]">
          You are viewing permissions as <strong className="text-[#0F172A]">{caps.label}</strong>. Only Space Admins can modify role assignments.
        </div>
      )}

      {/* Current Members Table */}
      <section>
        <h2 className="text-base font-semibold text-[#0F172A] mb-3">
          Members with access to {activeSpace.name}
        </h2>
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B] bg-[#F8FAFC]">
                <th className="py-2.5 px-4">Member</th>
                <th className="py-2.5 px-4">User ID</th>
                <th className="py-2.5 px-4">Team / Client</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4 text-right">Updated</th>
                {caps.canManageMembers && <th className="py-2.5 px-4 text-right">Remove</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {spaceMembers.map((m) => {
                const isOwner = m.uid === activeSpace.ownerId;
                return (
                  <tr key={m.uid}>
                    <td className="py-3 px-4 font-medium text-[#0F172A]">
                      {m.displayName}
                      {isOwner && <span className="text-xs font-normal text-[#64748B]"> · Owner</span>}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-[#64748B]">{m.uid}</td>
                    <td className="py-3 px-4 text-xs text-[#475569]">{m.department || '—'}</td>
                    <td className="py-3 px-4">
                      {caps.canManageMembers && !isOwner ? (
                        <select
                          aria-label={`Change role for ${m.displayName}`}
                          value={m.role}
                          onChange={(e) =>
                            onUpsertMember(activeSpace.id, {
                              uid: m.uid,
                              displayName: m.displayName,
                              role: e.target.value as SpaceRole,
                              department: m.department,
                            })
                          }
                          className="h-8 px-2 text-xs bg-white border border-[#CBD5E1] rounded"
                        >
                          {ROLE_ORDER.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_CAPABILITIES[r].label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-[#0F4C81]">
                          {ROLE_CAPABILITIES[m.role].label}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#64748B] text-right">
                      {formatShortDate(m.updatedAtMs)}
                    </td>
                    {caps.canManageMembers && (
                      <td className="py-3 px-4 text-right">
                        {!isOwner && (
                          <button
                            type="button"
                            onClick={() => onRemoveMember(activeSpace.id, m.uid, m.displayName)}
                            aria-label={`Revoke access for ${m.displayName}`}
                            className="p-1.5 text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Effective Role Permission Matrix */}
      <section>
        <h2 className="text-base font-semibold text-[#0F172A] mb-3">Role permission matrix</h2>
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px] text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[#64748B] font-medium bg-[#F8FAFC]">
                <th className="py-2.5 px-4">Capability</th>
                {ROLE_ORDER.map((r) => (
                  <th key={r} className="py-2.5 px-4 text-center">
                    {ROLE_CAPABILITIES[r].label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {(
                [
                  ['View published guides & videos', 'canViewSpace'],
                  ['View internal drafts & review items', 'canChangeStatus'],
                  ['Create pages & upload media', 'canUploadAsset'],
                  ['Publish & restore page versions', 'canRestoreVersion'],
                  ['Approve & change review status', 'canChangeStatus'],
                  ['Manage members & roles', 'canManageMembers'],
                  ['Archive or delete spaces & pages', 'canArchiveOrDelete'],
                ] as const
              ).map(([label, key]) => (
                <tr key={label}>
                  <td className="py-2.5 px-4 font-medium text-[#0F172A]">{label}</td>
                  {ROLE_ORDER.map((r) => (
                    <td key={r} className="py-2.5 px-4 text-center">
                      {ROLE_CAPABILITIES[r][key] ? (
                        <span className="text-[#15803D] font-medium">Allowed</span>
                      ) : (
                        <span className="text-[#94A3B8]">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Space Audit Log */}
      {spaceLogs.length > 0 && (
        <section>
          <h2 className="text-base font-semibold text-[#0F172A] mb-3">Recent governance events</h2>
          <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
            {spaceLogs.map((log) => (
              <div key={log.id} className="px-4 py-3 flex items-center justify-between gap-4 text-xs">
                <p className="text-[#334155]">
                  <span className="font-medium text-[#0F172A]">{log.actorName}</span> · {log.details || log.action} ({log.targetTitle})
                </p>
                <span className="font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                  {formatShortDate(log.createdAtMs)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
