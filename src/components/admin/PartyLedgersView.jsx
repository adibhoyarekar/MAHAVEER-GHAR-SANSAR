import { useMemo, useState } from 'react';
import {
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  formatBalanceLabel,
  formatInr,
  PARTY_STATUSES,
  PARTY_TYPES,
} from '../../utils/partyStorage';

/**
 * Displays the Party Ledgers overview metrics, responsive filter toolbar,
 * mobile cards / desktop table, and entry points to View, Create, or Edit a party.
 */
export function PartyLedgersView({
  parties,
  globalSearch,
  onCreateParty,
  onOpenParty,
  onEditParty,
}) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [balanceFilter, setBalanceFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const effectiveQuery = (search || globalSearch || '').trim().toLowerCase();

  const activeFiltersCount =
    (typeFilter !== 'All' ? 1 : 0) +
    (balanceFilter !== 'All' ? 1 : 0) +
    (statusFilter !== 'All' ? 1 : 0);

  const clearAllFilters = () => {
    setSearch('');
    setTypeFilter('All');
    setBalanceFilter('All');
    setStatusFilter('All');
  };

  const metrics = useMemo(() => {
    let receivableTotal = 0;
    let receivableCount = 0;
    let payableTotal = 0;
    let payableCount = 0;
    let openingTotal = 0;

    for (const party of parties) {
      const curr = Number(party.currentAmount) || 0;
      const open = Number(party.openingAmount) || 0;
      openingTotal += open;

      if (curr > 0 && party.currentNature === 'Dr') {
        receivableTotal += curr;
        receivableCount += 1;
      } else if (curr > 0 && party.currentNature === 'Cr') {
        payableTotal += curr;
        payableCount += 1;
      }
    }

    return {
      total: parties.length,
      receivableTotal,
      receivableCount,
      payableTotal,
      payableCount,
      openingTotal,
    };
  }, [parties]);

  const filteredParties = useMemo(() => {
    return parties.filter((party) => {
      if (typeFilter !== 'All' && party.partyType !== typeFilter) return false;
      if (statusFilter !== 'All' && party.status !== statusFilter) return false;

      const curr = Number(party.currentAmount) || 0;
      if (balanceFilter === 'Dr' && !(curr > 0 && party.currentNature === 'Dr'))
        return false;
      if (balanceFilter === 'Cr' && !(curr > 0 && party.currentNature === 'Cr'))
        return false;
      if (balanceFilter === 'Nil' && curr > 0) return false;

      if (effectiveQuery) {
        const haystack = [
          party.partyCode,
          party.name,
          party.mobile,
          party.gstin,
          party.pan,
          party.city,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(effectiveQuery)) return false;
      }

      return true;
    });
  }, [parties, typeFilter, balanceFilter, statusFilter, effectiveQuery]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Unified 4-Metric Summary Strip */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        <div className="grid grid-cols-2 divide-x divide-y divide-[#F3F4F6] lg:grid-cols-4 lg:divide-y-0">
          <div className="p-3.5 sm:px-5 sm:py-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Total parties
            </div>
            <div className="font-display mt-1 text-lg font-bold tabular-nums text-[#111827] sm:text-2xl">
              {metrics.total}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-[#6B7280]">
              Across all party groups
            </div>
          </div>

          <div className="p-3.5 sm:px-5 sm:py-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Receivables
            </div>
            <div className="font-display mt-1 truncate text-lg font-bold tabular-nums text-emerald-700 sm:text-2xl">
              {formatInr(metrics.receivableTotal)}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-[#6B7280]">
              {metrics.receivableCount} debit parties
            </div>
          </div>

          <div className="p-3.5 sm:px-5 sm:py-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Payables
            </div>
            <div className="font-display mt-1 truncate text-lg font-bold tabular-nums text-amber-700 sm:text-2xl">
              {formatInr(metrics.payableTotal)}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-[#6B7280]">
              {metrics.payableCount} credit parties
            </div>
          </div>

          <div className="bg-[#FAFAFA]/70 p-3.5 sm:px-5 sm:py-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Opening balances
            </div>
            <div className="font-display mt-1 truncate text-lg font-bold tabular-nums text-[#111827] sm:text-2xl">
              {formatInr(metrics.openingTotal)}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-[#6B7280]">
              Configured at setup
            </div>
          </div>
        </div>
      </section>

      {/* Main Directory Card (Filters + Table / Mobile Cards) */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        {/* Toolbar */}
        <div className="space-y-3 border-b border-[#E5E7EB] p-3.5 sm:p-5">
          {/* Mobile Search + Filters + Create (< md) */}
          <div className="space-y-2.5 md:hidden">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, mobile, GSTIN, code"
                aria-label="Search party"
                className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] py-2.5 pl-9 pr-9 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#0F3D2E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/15"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear party search"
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
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
                  filtersOpen || activeFiltersCount > 0
                    ? 'border-[#0F3D2E]/35 bg-[#0F3D2E]/5 text-[#0F3D2E]'
                    : 'border-[#D1D5DB] bg-white text-[#374151]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Filters</span>
                {activeFiltersCount > 0 && (
                  <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0F3D2E] px-1 text-[10px] font-bold text-white">
                    {activeFiltersCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onCreateParty}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F3D2E] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#0B2E22] active:scale-[0.99]"
              >
                <Plus className="h-4 w-4" />
                <span>Create party</span>
              </button>
            </div>

            {!filtersOpen && activeFiltersCount > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {typeFilter !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setTypeFilter('All')}
                    className="inline-flex items-center gap-1 rounded-full bg-[#F3F4F6] px-2.5 py-1 text-[11px] font-medium text-[#374151]"
                  >
                    <span>Type: {typeFilter}</span>
                    <X className="h-3 w-3" />
                  </button>
                )}
                {balanceFilter !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setBalanceFilter('All')}
                    className="inline-flex items-center gap-1 rounded-full bg-[#F3F4F6] px-2.5 py-1 text-[11px] font-medium text-[#374151]"
                  >
                    <span>Balance: {balanceFilter}</span>
                    <X className="h-3 w-3" />
                  </button>
                )}
                {statusFilter !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter('All')}
                    className="inline-flex items-center gap-1 rounded-full bg-[#F3F4F6] px-2.5 py-1 text-[11px] font-medium text-[#374151]"
                  >
                    <span>Status: {statusFilter}</span>
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}

            {filtersOpen && (
              <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#6B7280]">
                      Party type
                    </label>
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value)}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm font-medium text-[#111827] focus:border-[#0F3D2E] focus:outline-none"
                    >
                      <option value="All">All parties</option>
                      {PARTY_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#6B7280]">
                      Balance type
                    </label>
                    <select
                      value={balanceFilter}
                      onChange={(e) => setBalanceFilter(e.target.value)}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm font-medium text-[#111827] focus:border-[#0F3D2E] focus:outline-none"
                    >
                      <option value="All">All balances</option>
                      <option value="Dr">Dr — Receivable</option>
                      <option value="Cr">Cr — Payable</option>
                      <option value="Nil">Nil</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#6B7280]">
                      Status
                    </label>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm font-medium text-[#111827] focus:border-[#0F3D2E] focus:outline-none"
                    >
                      <option value="All">All statuses</option>
                      {PARTY_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="text-xs font-semibold text-[#6B7280] hover:text-[#111827]"
                  >
                    Reset filters
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    className="rounded-lg bg-[#0F3D2E] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Desktop Toolbar (md+) */}
          <div className="hidden space-y-3 md:block">
            {/* Row 1: Search + Create Party */}
            <div className="flex items-center justify-between gap-3">
              <div className="relative max-w-md flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by party name, code, mobile or GSTIN..."
                  aria-label="Search party"
                  className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] py-2 pl-9 pr-8 text-xs text-[#111827] placeholder-[#9CA3AF] transition focus:border-[#0F3D2E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/10"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear party search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6B7280] hover:text-[#111827]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={onCreateParty}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0F3D2E] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#0B2E22] focus:outline-none focus:ring-3 focus:ring-[#0F3D2E]/25"
              >
                <Plus className="h-4 w-4" />
                <span>Create party</span>
              </button>
            </div>

            {/* Row 2: Segmented Type Tabs + Balance/Status Selects + Reset */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter by party type"
                className="inline-flex rounded-xl bg-[#F3F4F6] p-0.5"
              >
                {['All', ...PARTY_TYPES].map((type) => {
                  const active = typeFilter === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTypeFilter(type)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-white text-[#111827] shadow-2xs'
                          : 'text-[#6B7280] hover:text-[#111827]'
                      }`}
                    >
                      {type === 'All' ? 'All parties' : type}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Balance type"
                  value={balanceFilter}
                  onChange={(e) => setBalanceFilter(e.target.value)}
                  className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-xs font-medium text-[#111827] focus:border-[#0F3D2E] focus:bg-white focus:outline-none"
                >
                  <option value="All">All balances</option>
                  <option value="Dr">Dr — Receivable</option>
                  <option value="Cr">Cr — Payable</option>
                  <option value="Nil">Nil</option>
                </select>

                <select
                  aria-label="Status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-xs font-medium text-[#111827] focus:border-[#0F3D2E] focus:bg-white focus:outline-none"
                >
                  <option value="All">All statuses</option>
                  {PARTY_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>

                {(activeFiltersCount > 0 || search) && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="ml-1 text-xs font-semibold text-[#0F3D2E] hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Table (6 clean, non-overflowing columns) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="px-5 py-3">Party</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Opening</th>
                <th className="px-4 py-3 text-right">Current Balance</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-5 py-3 text-right">Status / Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6] text-xs">
              {filteredParties.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-sm text-[#6B7280]"
                  >
                    No parties match the current filters.
                  </td>
                </tr>
              ) : (
                filteredParties.map((party) => {
                  const openingLabel = formatBalanceLabel(
                    party.openingAmount,
                    party.balanceNature
                  );
                  const currentLabel = formatBalanceLabel(
                    party.currentAmount,
                    party.currentNature
                  );
                  return (
                    <tr
                      key={party.id}
                      onClick={() => onOpenParty(party)}
                      className="cursor-pointer transition hover:bg-[#F9FAFB]"
                    >
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-[#111827]">
                          {party.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#6B7280]">
                          <span className="font-mono font-semibold text-[#4B5563]">
                            {party.partyCode}
                          </span>
                          {party.gstin && (
                            <>
                              <span>·</span>
                              <span className="font-mono">
                                GSTIN: {party.gstin}
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-[#4B5563]">
                        {party.partyType || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-[#374151]">
                        {openingLabel}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums ${
                          currentLabel.startsWith('Dr')
                            ? 'text-emerald-700'
                            : currentLabel.startsWith('Cr')
                              ? 'text-amber-700'
                              : 'text-[#6B7280]'
                        }`}
                      >
                        {currentLabel}
                      </td>
                      <td className="px-4 py-3.5 text-[#4B5563]">
                        {party.mobile || party.email || '—'}
                      </td>
                      <td
                        className="px-5 py-3.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              party.status === 'Active'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-[#F3F4F6] text-[#6B7280]'
                            }`}
                          >
                            {party.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => onEditParty(party)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-semibold text-[#374151] transition hover:border-[#0F3D2E]/40 hover:text-[#0F3D2E]"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Edit</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-[#F3F4F6] md:hidden">
          {filteredParties.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#6B7280]">
              <p>No parties match the current filters.</p>
              {(activeFiltersCount > 0 || search) && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="mt-2 font-semibold text-[#0F3D2E] underline underline-offset-4"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            filteredParties.map((party) => {
              const currentLabel = formatBalanceLabel(
                party.currentAmount,
                party.currentNature
              );
              return (
                <div
                  key={party.id}
                  onClick={() => onOpenParty(party)}
                  className="p-3.5 active:bg-[#F9FAFB]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] text-[#6B7280]">
                        <span className="font-mono font-semibold">
                          {party.partyCode}
                        </span>
                        <span>·</span>
                        <span>{party.partyType || 'Other'}</span>
                      </div>
                      <div className="mt-0.5 truncate text-sm font-bold text-[#111827]">
                        {party.name}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        party.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-[#F3F4F6] text-[#6B7280]'
                      }`}
                    >
                      {party.status}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[#F9FAFB] p-2.5 text-xs">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">
                        Opening
                      </div>
                      <div className="mt-0.5 font-semibold tabular-nums text-[#374151]">
                        {formatBalanceLabel(
                          party.openingAmount,
                          party.balanceNature
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">
                        Current
                      </div>
                      <div
                        className={`mt-0.5 font-bold tabular-nums ${
                          currentLabel.startsWith('Dr')
                            ? 'text-emerald-700'
                            : currentLabel.startsWith('Cr')
                              ? 'text-amber-700'
                              : 'text-[#6B7280]'
                        }`}
                      >
                        {currentLabel}
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-[#6B7280]">
                    <span className="truncate">
                      {party.mobile || party.email || 'No contact added'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditParty(party);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F3D2E]"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Footer note */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
          <ShieldCheck className="h-3.5 w-3.5" />
          Opening balances verified
        </span>
        <span className="leading-snug">
          Use debit (Dr) for receivable balances and credit (Cr) for payable
          balances.
        </span>
      </div>
    </div>
  );
}
