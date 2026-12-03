import { useMemo, useState } from 'react';
import {
  Check,
  Eye,
  Pencil,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ACCESS_MODES,
  formatRequestTime,
  USER_ROLES,
  USER_STATUSES,
} from '../../utils/userStorage';

function getInitials(name) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0] || 'U').slice(0, 2).toUpperCase();
}

/**
 * Users & Permissions view:
 * 1) Summary KPIs: New Requests, Total Users, Active Users
 * 2) New Requests approval queue (assign role + Edit/View only access)
 * 3) Team Members directory with username, email, role, assigned by, last active, and Edit/View access
 */
export function UsersPermissionsView({
  adminName,
  globalSearch,
  members,
  requests,
  onUpdateMembersAndRequests,
}) {
  const [requestDrafts, setRequestDrafts] = useState({});

  const [search, setSearch] = useState('');
  const [accessFilter, setAccessFilter] = useState('All');
  const [editingMember, setEditingMember] = useState(null);

  const activeCount = useMemo(
    () => members.filter((m) => m.status === 'Active').length,
    [members]
  );

  const effectiveSearch = (search || globalSearch || '').trim().toLowerCase();

  const filteredMembers = useMemo(() => {
    return members.filter((member) => {
      if (accessFilter !== 'All' && member.access !== accessFilter) {
        return false;
      }
      if (effectiveSearch) {
        const hay = [
          member.username,
          member.email,
          member.role,
          member.assignedBy,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [members, accessFilter, effectiveSearch]);

  const getDraft = (email) =>
    requestDrafts[email] || { role: 'Entry user', access: 'Edit' };

  const updateDraft = (email, patch) => {
    setRequestDrafts((prev) => ({
      ...prev,
      [email]: { ...getDraft(email), ...patch },
    }));
  };

  const handleApproveRequest = (req) => {
    const draft = getDraft(req.email);
    const newMember = {
      id: `usr-${Date.now()}`,
      username: req.fullName,
      email: req.email,
      role: draft.role,
      assignedBy: adminName || 'Admin',
      lastActive: 'Just now',
      access: draft.access,
      status: 'Active',
    };

    const nextMembers = [
      ...members.filter(
        (m) => m.email.toLowerCase() !== req.email.toLowerCase()
      ),
      newMember,
    ];
    const nextRequests = requests.filter(
      (r) => r.email.toLowerCase() !== req.email.toLowerCase()
    );

    onUpdateMembersAndRequests(nextMembers, nextRequests);
  };

  const handleRejectRequest = (email) => {
    const nextRequests = requests.filter(
      (r) => r.email.toLowerCase() !== email.toLowerCase()
    );
    onUpdateMembersAndRequests(members, nextRequests);
  };

  const handleSaveMemberEdit = (event) => {
    event.preventDefault();
    if (!editingMember) return;

    const nextMembers = members.map((m) =>
      m.id === editingMember.id
        ? {
            ...editingMember,
            assignedBy: adminName || m.assignedBy,
          }
        : m
    );
    onUpdateMembersAndRequests(nextMembers, requests);
    setEditingMember(null);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Top 3 KPI Cards: New Requests, Total Users, Active Users */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="truncate text-[12px] font-medium text-[#6B7280] sm:text-[13px]">
              New requests
            </span>
            <UserPlus
              className={`h-4 w-4 shrink-0 ${
                requests.length > 0 ? 'text-amber-600' : 'text-[#9CA3AF]'
              }`}
            />
          </div>
          <div
            className={`font-display mt-2.5 text-2xl font-bold leading-none tabular-nums sm:text-[30px] ${
              requests.length > 0 ? 'text-amber-700' : 'text-[#111827]'
            }`}
          >
            {requests.length}
          </div>
          <div className="mt-2.5 text-[12px] leading-snug text-[#6B7280]">
            Pending approval
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="truncate text-[12px] font-medium text-[#6B7280] sm:text-[13px]">
              Total users
            </span>
            <Users className="h-4 w-4 shrink-0 text-[#0F3D2E]" />
          </div>
          <div className="font-display mt-2.5 text-2xl font-bold leading-none tabular-nums text-[#111827] sm:text-[30px]">
            {members.length}
          </div>
          <div className="mt-2.5 text-[12px] leading-snug text-[#6B7280]">
            Team accounts
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="truncate text-[12px] font-medium text-[#6B7280] sm:text-[13px]">
              Active users
            </span>
            <UserCheck className="h-4 w-4 shrink-0 text-emerald-600" />
          </div>
          <div className="font-display mt-2.5 text-2xl font-bold leading-none tabular-nums text-emerald-700 sm:text-[30px]">
            {activeCount}
          </div>
          <div className="mt-2.5 text-[12px] leading-snug text-[#6B7280]">
            Currently active
          </div>
        </div>
      </div>

      {/* New Access Requests Section */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        <div className="flex items-center justify-between border-b border-[#F3F4F6] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm font-bold text-[#111827] sm:text-base">
              New requests
            </h2>
            {requests.length > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[12px] font-semibold text-amber-800">
                {requests.length} pending
              </span>
            )}
          </div>
          <span className="hidden text-[13px] text-[#6B7280] sm:inline">
            Assign role and permission before approving
          </span>
        </div>

        {requests.length === 0 ? (
          <div className="px-4 py-6 text-center text-[13px] text-[#6B7280] sm:px-6">
            No pending access requests right now.
          </div>
        ) : (
          <div className="divide-y divide-[#F3F4F6]">
            {requests.map((req) => {
              const draft = getDraft(req.email);
              return (
                <div
                  key={req.email}
                  className="flex flex-col gap-3 p-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-[13px] font-bold text-amber-800">
                      {getInitials(req.fullName)}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#111827]">
                        {req.fullName}
                      </div>
                      <div className="truncate text-[13px] text-[#6B7280]">
                        {req.email} · Requested{' '}
                        {formatRequestTime(req.requestedAt)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Assign role for ${req.fullName}`}
                      value={draft.role}
                      onChange={(e) =>
                        updateDraft(req.email, { role: e.target.value })
                      }
                      className="rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-[13px] font-medium text-[#111827] focus:border-[#0F3D2E] focus:outline-none"
                    >
                      {USER_ROLES.map((role) => (
                        <option key={role} value={role}>
                          {role}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={`Assign edit or view permission for ${req.fullName}`}
                      value={draft.access}
                      onChange={(e) =>
                        updateDraft(req.email, { access: e.target.value })
                      }
                      className="rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-[13px] font-medium text-[#111827] focus:border-[#0F3D2E] focus:outline-none"
                    >
                      {ACCESS_MODES.map((mode) => (
                        <option key={mode} value={mode}>
                          {mode === 'Edit' ? 'Can Edit' : 'View Only'}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => handleApproveRequest(req)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0F3D2E] px-3.5 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#0B2E22]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Approve</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRejectRequest(req.email)}
                      aria-label={`Decline ${req.fullName}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#6B7280] transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Team Members Section */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        <div className="space-y-3 border-b border-[#E5E7EB] p-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-bold text-[#111827] sm:text-base">
                Team members
              </h2>
              <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[12px] font-semibold text-[#4B5563]">
                {filteredMembers.length}
              </span>
            </div>

            {/* Segmented Access Filter */}
            <div
              role="tablist"
              aria-label="Filter team members by permission"
              className="inline-flex rounded-xl bg-[#F3F4F6] p-0.5"
            >
              {['All', 'Edit', 'View only'].map((tab) => {
                const active = accessFilter === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setAccessFilter(tab)}
                    className={`rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition ${
                      active
                        ? 'bg-white text-[#111827] shadow-2xs'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {tab}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search username, email, role or assigned by..."
              aria-label="Search team members"
              className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] py-2.5 pl-9 pr-8 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#0F3D2E] focus:bg-white focus:outline-none md:text-[13px]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6B7280]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-semibold text-[#4B5563]">
                <th className="px-6 py-3">Username</th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5">Assigned by</th>
                <th className="px-5 py-3.5">Last active</th>
                <th className="px-5 py-3.5">Permission</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6] text-[13px]">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-10 text-center text-sm text-[#6B7280]"
                  >
                    No team members match your search.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((member) => (
                  <tr key={member.id} className="hover:bg-[#F9FAFB]/70">
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F3D2E]/10 text-[12px] font-bold text-[#0F3D2E]">
                          {getInitials(member.username)}
                        </div>
                        <div>
                          <div className="font-semibold text-[#111827]">
                            {member.username}
                          </div>
                          <div
                            className={`text-[12px] font-medium ${
                              member.status === 'Active'
                                ? 'text-emerald-700'
                                : 'text-[#9CA3AF]'
                            }`}
                          >
                            {member.status}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-[#4B5563]">
                      {member.email}
                    </td>
                    <td className="px-5 py-4 font-medium text-[#111827]">
                      {member.role}
                    </td>
                    <td className="px-5 py-4 text-[#4B5563]">
                      {member.assignedBy}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-[#4B5563]">
                      {member.lastActive}
                    </td>
                    <td className="px-5 py-4">
                      {member.access === 'Edit' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[12px] font-semibold text-emerald-700">
                          <Pencil className="h-3 w-3" />
                          <span>Can Edit</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[12px] font-semibold text-[#4B5563]">
                          <Eye className="h-3 w-3" />
                          <span>View Only</span>
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setEditingMember({ ...member })}
                        className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[13px] font-semibold text-[#374151] transition hover:border-[#0F3D2E]/40 hover:text-[#0F3D2E]"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Team Member Rows */}
        <div className="divide-y divide-[#F3F4F6] md:hidden">
          {filteredMembers.length === 0 ? (
            <div className="px-4 py-8 text-center text-[13px] text-[#6B7280]">
              No team members match your search.
            </div>
          ) : (
            filteredMembers.map((member) => (
              <div key={member.id} className="space-y-2.5 px-5 py-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F3D2E]/10 text-[13px] font-bold text-[#0F3D2E]">
                      {getInitials(member.username)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-[#111827]">
                          {member.username}
                        </span>
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            member.status === 'Active'
                              ? 'bg-emerald-500'
                              : 'bg-[#9CA3AF]'
                          }`}
                        />
                      </div>
                      <div className="truncate text-[13px] text-[#6B7280]">
                        {member.email}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEditingMember({ ...member })}
                    className="shrink-0 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#0F3D2E]"
                  >
                    Manage
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F9FAFB] p-2.5 text-[13px]">
                  <div>
                    <div className="text-[12px] font-semibold text-[#6B7280]">
                      Role
                    </div>
                    <div className="mt-0.5 font-semibold text-[#111827]">
                      {member.role}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] font-semibold text-[#6B7280]">
                      Permission
                    </div>
                    <div className="mt-0.5 font-semibold text-[#111827]">
                      {member.access === 'Edit' ? 'Can Edit' : 'View Only'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] font-semibold text-[#6B7280]">
                      Assigned by
                    </div>
                    <div className="mt-0.5 text-[#374151]">
                      {member.assignedBy}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] font-semibold text-[#6B7280]">
                      Last active
                    </div>
                    <div className="mt-0.5 text-[#374151]">
                      {member.lastActive}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Edit Team Member Role & Permission Modal */}
      {editingMember && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Manage ${editingMember.username}`}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-4 backdrop-blur-[1px] sm:items-center"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-[#F3F4F6] pb-3.5">
              <div>
                <h3 className="font-display text-base font-bold text-[#111827]">
                  {editingMember.username}
                </h3>
                <p className="text-[13px] text-[#6B7280]">{editingMember.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMemberEdit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[#374151]">
                  Role
                </label>
                <select
                  value={editingMember.role}
                  onChange={(e) =>
                    setEditingMember((prev) => ({
                      ...prev,
                      role: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#0F3D2E] focus:outline-none"
                >
                  {USER_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[#374151]">
                  Permission (Edit or View only)
                </label>
                <div className="grid grid-cols-2 rounded-xl bg-[#F3F4F6] p-1">
                  {ACCESS_MODES.map((mode) => {
                    const active = editingMember.access === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() =>
                          setEditingMember((prev) => ({
                            ...prev,
                            access: mode,
                          }))
                        }
                        className={`rounded-lg py-2 text-[13px] font-semibold transition ${
                          active
                            ? 'bg-white text-[#111827] shadow-xs'
                            : 'text-[#6B7280]'
                        }`}
                      >
                        {mode === 'Edit' ? 'Can Edit' : 'View Only'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[#374151]">
                  Account Status
                </label>
                <div className="grid grid-cols-2 rounded-xl bg-[#F3F4F6] p-1">
                  {USER_STATUSES.map((status) => {
                    const active = editingMember.status === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() =>
                          setEditingMember((prev) => ({
                            ...prev,
                            status,
                          }))
                        }
                        className={`rounded-lg py-2 text-[13px] font-semibold transition ${
                          active
                            ? status === 'Active'
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'bg-white text-[#111827] shadow-xs'
                            : 'text-[#6B7280]'
                        }`}
                      >
                        {status}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="rounded-xl border border-[#D1D5DB] bg-white px-4 py-2 text-[13px] font-semibold text-[#374151]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0F3D2E] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0B2E22]"
                >
                  Save changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
