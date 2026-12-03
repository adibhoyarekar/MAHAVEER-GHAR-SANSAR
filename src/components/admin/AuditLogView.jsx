import { useMemo, useState } from 'react';
import {
  Activity,
  FileCheck2,
  Monitor,
  RefreshCw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  AUDIT_ACTIVITIES,
  buildAuditLog,
  formatAuditTimestamp,
  shiftIsoDays,
  todayIso,
} from '../../utils/auditLog';

const SEVERITY_BADGE = {
  alert: 'bg-rose-50 text-rose-800',
  review: 'bg-amber-50 text-amber-800',
  info: 'bg-[#F3F4F6] text-[#374151]',
};

/**
 * Audit Log screen: headline counters, date-range / user / activity / record
 * filters, and the full timestamped trail with actor, record and device.
 */
export function AuditLogView({
  vouchers,
  parties,
  teamMembers,
  accessRequests,
  adminName,
  globalSearch,
}) {
  const today = useMemo(() => todayIso(), []);
  const defaultFrom = useMemo(() => shiftIsoDays(today, -30), [today]);

  const [fromDate, setFromDate] = useState(defaultFrom);
  const [toDate, setToDate] = useState(today);
  const [user, setUser] = useState('All users');
  const [activity, setActivity] = useState('All activities');
  const [recordId, setRecordId] = useState('');
  const [search, setSearch] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const effectiveSearch = search || globalSearch || '';

  const auditLog = useMemo(
    () =>
      buildAuditLog({
        vouchers,
        parties,
        teamMembers,
        accessRequests,
        adminName,
        filters: {
          fromDate,
          toDate,
          user,
          activity,
          recordId,
          search: effectiveSearch,
        },
        _tick: refreshTick,
      }),
    [
      vouchers,
      parties,
      teamMembers,
      accessRequests,
      adminName,
      fromDate,
      toDate,
      user,
      activity,
      recordId,
      effectiveSearch,
      refreshTick,
    ]
  );

  const activeFiltersCount =
    (fromDate !== defaultFrom ? 1 : 0) +
    (toDate !== today ? 1 : 0) +
    (user !== 'All users' ? 1 : 0) +
    (activity !== 'All activities' ? 1 : 0) +
    (recordId.trim() ? 1 : 0);

  const resetFilters = () => {
    setFromDate(defaultFrom);
    setToDate(today);
    setUser('All users');
    setActivity('All activities');
    setRecordId('');
    setSearch('');
  };

  const { stats, events } = auditLog;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Headline Counters */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#4B5563]">
              <Activity className="h-3.5 w-3.5" />
              Events today
            </div>
            <div className="font-display mt-2.5 text-2xl font-bold leading-none tabular-nums text-[#111827] sm:text-[30px]">
              {stats.eventsToday}
            </div>
            <div className="mt-2.5 text-[12px] leading-snug text-[#6B7280]">
              {events.length} in selected range
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#4B5563]">
              <FileCheck2 className="h-3.5 w-3.5" />
              Entries posted
            </div>
            <div className="font-display mt-2.5 text-2xl font-bold leading-none tabular-nums text-emerald-700 sm:text-[30px]">
              {stats.entriesPosted}
            </div>
            <div className="mt-2.5 text-[12px] leading-snug text-[#6B7280]">
              Vouchers committed to ledger
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#4B5563]">
              <RefreshCw className="h-3.5 w-3.5" />
              Changes reviewed
            </div>
            <div className="font-display mt-2.5 text-2xl font-bold leading-none tabular-nums text-amber-700 sm:text-[30px]">
              {stats.changesReviewed}
            </div>
            <div className="mt-2.5 text-[12px] leading-snug text-[#6B7280]">
              Drafts, approvals and requests
            </div>
          </div>

          <div
            className={`rounded-2xl border p-4 sm:p-5 ${
              stats.securityAlerts > 0
                ? 'border-rose-200 bg-rose-50'
                : 'border-[#E5E7EB] bg-white'
            }`}
          >
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#4B5563]">
              <ShieldAlert className="h-3.5 w-3.5" />
              Security alerts
            </div>
            <div
              className={`font-display mt-2.5 text-2xl font-bold leading-none tabular-nums sm:text-[30px] ${
                stats.securityAlerts > 0 ? 'text-rose-700' : 'text-[#111827]'
              }`}
            >
              {stats.securityAlerts}
            </div>
            <div
              className={`mt-2.5 text-[12px] leading-snug ${
                stats.securityAlerts > 0
                  ? 'font-medium text-rose-700'
                  : 'text-[#6B7280]'
              }`}
            >
              {stats.securityAlerts > 0
                ? 'Needs investigation'
                : 'No alerts raised'}
            </div>
          </div>
      </div>

      {/* Filters + Trail */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        <div className="space-y-3 border-b border-[#E5E7EB] p-3.5 sm:p-5">
          {/* Mobile Toolbar */}
          <div className="space-y-2.5 md:hidden">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search user, event or record..."
                aria-label="Search audit log"
                className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] py-2.5 pl-9 pr-8 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#0F3D2E] focus:bg-white focus:outline-none"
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

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFiltersOpen((prev) => !prev)}
                aria-expanded={filtersOpen}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-[13px] font-semibold transition ${
                  filtersOpen || activeFiltersCount > 0
                    ? 'border-[#0F3D2E]/35 bg-[#0F3D2E]/5 text-[#0F3D2E]'
                    : 'border-[#D1D5DB] bg-white text-[#374151]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Filters</span>
                {activeFiltersCount > 0 && (
                  <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0F3D2E] px-1 text-[11px] font-bold text-white">
                    {activeFiltersCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setRefreshTick((t) => t + 1)}
                aria-label="Refresh audit log"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D1D5DB] bg-white text-[#374151]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>

            {filtersOpen && (
              <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[#4B5563]">
                    Date range
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={fromDate}
                      max={toDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      aria-label="From date"
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827]"
                    />
                    <input
                      type="date"
                      value={toDate}
                      min={fromDate}
                      onChange={(e) => setToDate(e.target.value)}
                      aria-label="To date"
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[#4B5563]">
                    User
                  </label>
                  <select
                    value={user}
                    onChange={(e) => setUser(e.target.value)}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm font-medium text-[#111827]"
                  >
                    {auditLog.users.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[#4B5563]">
                    Activity
                  </label>
                  <select
                    value={activity}
                    onChange={(e) => setActivity(e.target.value)}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm font-medium text-[#111827]"
                  >
                    {AUDIT_ACTIVITIES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[#4B5563]">
                    Record ID
                  </label>
                  <input
                    type="text"
                    value={recordId}
                    onChange={(e) => setRecordId(e.target.value)}
                    placeholder="e.g. RCPT-0004 or PTY-0001"
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827] placeholder-[#9CA3AF]"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-[13px] font-semibold text-[#6B7280]"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    className="rounded-lg bg-[#0F3D2E] px-3 py-1.5 text-[13px] font-semibold text-white"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Desktop Toolbar (md+) */}
          <div className="hidden md:block">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[#4B5563]">
                    Date range
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={fromDate}
                      max={toDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      aria-label="From date"
                      className="h-10 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-[13px] font-medium text-[#111827] focus:border-[#0F3D2E] focus:bg-white focus:outline-none"
                    />
                    <span className="text-[13px] text-[#9CA3AF]">to</span>
                    <input
                      type="date"
                      value={toDate}
                      min={fromDate}
                      onChange={(e) => setToDate(e.target.value)}
                      aria-label="To date"
                      className="h-10 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-[13px] font-medium text-[#111827] focus:border-[#0F3D2E] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[#4B5563]">
                    User
                  </label>
                  <select
                    value={user}
                    onChange={(e) => setUser(e.target.value)}
                    className="max-w-44 h-10 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-[13px] font-medium text-[#111827] focus:border-[#0F3D2E] focus:bg-white focus:outline-none"
                  >
                    {auditLog.users.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[#4B5563]">
                    Activity
                  </label>
                  <select
                    value={activity}
                    onChange={(e) => setActivity(e.target.value)}
                    className="h-10 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-[13px] font-medium text-[#111827] focus:border-[#0F3D2E] focus:bg-white focus:outline-none"
                  >
                    {AUDIT_ACTIVITIES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[#4B5563]">
                    Record ID
                  </label>
                  <input
                    type="text"
                    value={recordId}
                    onChange={(e) => setRecordId(e.target.value)}
                    placeholder="RCPT-0004"
                    className="w-36 h-10 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-[13px] text-[#111827] placeholder-[#9CA3AF] focus:border-[#0F3D2E] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="relative w-52">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search trail..."
                    aria-label="Search audit log"
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] h-10 pl-9 pr-7 text-[13px] text-[#111827] placeholder-[#9CA3AF] focus:border-[#0F3D2E] focus:bg-white focus:outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6B7280]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {(activeFiltersCount > 0 || search) && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-2 text-[13px] font-semibold text-[#0F3D2E] hover:underline"
                  >
                    Reset
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setRefreshTick((t) => t + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#374151] transition hover:bg-[#F9FAFB]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Refresh</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Trail Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-semibold text-[#4B5563]">
                <th className="px-5 py-3">Timestamp</th>
                <th className="px-5 py-3.5">User</th>
                <th className="px-5 py-3.5">Event</th>
                <th className="px-5 py-3.5">Record</th>
                <th className="px-5 py-3.5">Change Summary</th>
                <th className="px-5 py-3">IP / Device</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6] text-[13px]">
              {events.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-sm text-[#6B7280]"
                  >
                    No audit events match the selected filters.
                  </td>
                </tr>
              ) : (
                events.map((event) => (
                  <tr key={event.id} className="transition hover:bg-[#F9FAFB]/80">
                    <td className="whitespace-nowrap px-5 py-3.5 font-medium tabular-nums text-[#374151]">
                      {formatAuditTimestamp(event.timestamp)}
                    </td>
                    <td className="px-5 py-4">
                      <div className="font-semibold text-[#111827]">
                        {event.user}
                      </div>
                      <div className="text-[12px] text-[#6B7280]">
                        {event.userRole}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                          SEVERITY_BADGE[event.severity] || SEVERITY_BADGE.info
                        }`}
                      >
                        {event.event}
                      </span>
                      <div className="mt-1 text-[12px] text-[#6B7280]">
                        {event.activity}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="font-mono font-semibold text-[#374151]">
                        {event.recordId}
                      </div>
                      <div className="text-[12px] text-[#6B7280]">
                        {event.recordLabel}
                      </div>
                    </td>
                    <td className="max-w-xs px-5 py-4 text-[#374151]">
                      {event.changeSummary}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <div className="font-mono text-[#374151]">{event.ip}</div>
                      <div className="text-[12px] text-[#6B7280]">
                        {event.device}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Trail Cards */}
        <div className="divide-y divide-[#F3F4F6] md:hidden">
          {events.length === 0 ? (
            <div className="p-6 text-center text-[13px] text-[#6B7280]">
              No audit events match the selected filters.
            </div>
          ) : (
            events.map((event) => (
              <div key={event.id} className="space-y-2.5 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[12px] tabular-nums text-[#6B7280]">
                      {formatAuditTimestamp(event.timestamp)}
                    </div>
                    <div className="mt-0.5 truncate text-sm font-bold text-[#111827]">
                      {event.event}
                    </div>
                    <div className="truncate text-[12px] text-[#6B7280]">
                      {event.user} · {event.userRole}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                      SEVERITY_BADGE[event.severity] || SEVERITY_BADGE.info
                    }`}
                  >
                    {event.activity}
                  </span>
                </div>

                <div className="space-y-2 rounded-xl bg-[#F9FAFB] p-2.5 text-[13px]">
                  <div>
                    <div className="text-[12px] font-semibold text-[#6B7280]">
                      Record
                    </div>
                    <div className="mt-0.5 font-medium text-[#374151]">
                      <span className="font-mono font-semibold">
                        {event.recordId}
                      </span>
                      <span className="text-[#6B7280]">
                        {' '}
                        · {event.recordLabel}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] font-semibold text-[#6B7280]">
                      Change summary
                    </div>
                    <div className="mt-0.5 text-[#374151]">
                      {event.changeSummary}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 border-t border-[#E5E7EB] pt-2 text-[12px] text-[#6B7280]">
                    <Monitor className="h-3.5 w-3.5 shrink-0" />
                    <span className="font-mono">{event.ip}</span>
                    <span>·</span>
                    <span className="truncate">{event.device}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Retention Footer */}
      <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#6B7280]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F3D2E]/5 px-2.5 py-1 text-[12px] font-semibold text-[#0F3D2E]">
          <ShieldAlert className="h-3.5 w-3.5" />
          Append-only trail
        </span>
        <span className="leading-snug">
          Showing {events.length} of {auditLog.totalCount} recorded events. Audit
          entries cannot be edited or deleted from the application.
        </span>
      </div>
    </div>
  );
}
