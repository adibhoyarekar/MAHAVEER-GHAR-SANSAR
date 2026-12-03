import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  FileSpreadsheet,
  Pencil,
  Search,
  X,
} from 'lucide-react';
import {
  buildPartyStatement,
  formatDisplayDate,
  formatInr,
  formatSignedBalance,
} from '../../utils/partyStorage';
import { downloadPartyStatementExcel } from '../../utils/exportExcel';

const ENTRY_TYPES = [
  { id: 'All', label: 'All' },
  { id: 'Debit', label: 'Debit' },
  { id: 'Credit', label: 'Credit' },
];

/**
 * Unified Party Ledger view: single party header with metrics,
 * sleek segmented/date filters, statement rows, and Excel (.xlsx) export.
 */
export function PartyDetailView({
  party,
  transactions,
  onBack,
  onEditParty,
}) {
  const [search, setSearch] = useState('');
  const [entryType, setEntryType] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [dateFilterOpen, setDateFilterOpen] = useState(false);

  const statement = useMemo(
    () =>
      buildPartyStatement(party, transactions, {
        search,
        entryType,
        fromDate,
        toDate,
      }),
    [party, transactions, search, entryType, fromDate, toDate]
  );

  const hasDateFilter = Boolean(fromDate || toDate);
  const hasAnyFilter = Boolean(search) || entryType !== 'All' || hasDateFilter;

  const clearFilters = () => {
    setSearch('');
    setEntryType('All');
    setFromDate('');
    setToDate('');
  };

  const closingLabel = formatSignedBalance(statement.closingSigned);
  const closingStatus =
    statement.closingSigned > 0
      ? 'Receivable'
      : statement.closingSigned < 0
        ? 'Payable'
        : 'Settled';

  const locationText = [party.city, party.state].filter(Boolean).join(', ');
  const metaParts = [
    party.partyCode,
    party.partyType || 'Other',
    locationText || null,
    party.mobile || null,
    party.gstin ? `GSTIN ${party.gstin}` : null,
  ].filter(Boolean);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Desktop-only Back link */}
      <div className="hidden md:block">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#374151] transition hover:bg-[#F9FAFB]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Party Ledgers</span>
        </button>
      </div>

      {/* Unified Party Overview & Financial Summary Card */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        {/* Party Identity + Actions */}
        <div className="flex flex-col gap-3.5 border-b border-[#F3F4F6] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display truncate text-xl font-bold tracking-tight text-[#111827] sm:text-[30px]">
                {party.name}
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                  party.status === 'Active'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-[#F3F4F6] text-[#6B7280]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    party.status === 'Active' ? 'bg-emerald-500' : 'bg-[#9CA3AF]'
                  }`}
                />
                {party.status}
              </span>
            </div>

            <p className="mt-1 text-[13px] leading-relaxed text-[#6B7280]">
              {metaParts.join(' · ')}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onEditParty(party)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#374151] transition hover:bg-[#F9FAFB]"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              onClick={() => downloadPartyStatementExcel(party, statement)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F3D2E] px-4 py-2 text-[13px] font-semibold text-white shadow-xs transition hover:bg-[#0B2E22] sm:flex-none"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        {/* Integrated 4-Metric Financial Strip */}
        <div className="grid grid-cols-2 gap-3 bg-[#FAFAFA]/70 p-4 sm:gap-4 sm:p-6 md:grid-cols-4">
          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="text-[12px] font-semibold text-[#4B5563]">
              Opening balance
            </div>
            <div className="font-display mt-2.5 truncate text-xl font-bold leading-none tabular-nums text-[#111827] sm:text-[26px]">
              {formatSignedBalance(statement.openingSigned)}
            </div>
            <div className="mt-2.5 text-[12px] leading-snug text-[#6B7280]">
              {statement.openingNum > 0
                ? `As on ${formatDisplayDate(statement.effectiveDate)}`
                : 'No opening balance'}
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="text-[12px] font-semibold text-[#4B5563]">
              Total debit
            </div>
            <div className="font-display mt-2.5 truncate text-xl font-bold leading-none tabular-nums text-emerald-700 sm:text-[26px]">
              {formatInr(statement.totalDebit)}
            </div>
            <div className="mt-2.5 text-[12px] leading-snug text-[#6B7280]">
              {statement.hasFilter ? 'Filtered debit' : 'Period debit'}
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="text-[12px] font-semibold text-[#4B5563]">
              Total credit
            </div>
            <div className="font-display mt-2.5 truncate text-xl font-bold leading-none tabular-nums text-amber-700 sm:text-[26px]">
              {formatInr(statement.totalCredit)}
            </div>
            <div className="mt-2.5 text-[12px] leading-snug text-[#6B7280]">
              {statement.hasFilter ? 'Filtered credit' : 'Period credit'}
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="text-[12px] font-semibold text-[#0F3D2E]">
              Closing balance
            </div>
            <div
              className={`font-display mt-2.5 truncate text-xl font-bold leading-none tabular-nums sm:text-[26px] ${
                statement.closingSigned > 0
                  ? 'text-[#0F3D2E]'
                  : statement.closingSigned < 0
                    ? 'text-amber-800'
                    : 'text-[#6B7280]'
              }`}
            >
              {closingLabel}
            </div>
            <div className="mt-2.5 text-[12px] leading-snug text-[#6B7280]">
              {closingStatus}
            </div>
          </div>
        </div>
      </section>

      {/* Unified Ledger Statement & Filters Card */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        {/* Header + Segmented Filter + Search/Dates */}
        <div className="space-y-3 border-b border-[#E5E7EB] p-5 sm:px-6 sm:py-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm font-bold text-[#111827] sm:text-base">
                Ledger statement
              </h3>
              <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[12px] font-semibold text-[#4B5563]">
                {statement.rows.length}
              </span>
            </div>

            {/* Segmented Entry Type Filter */}
            <div
              role="tablist"
              aria-label="Filter entries by type"
              className="inline-flex rounded-xl bg-[#F3F4F6] p-0.5"
            >
              {ENTRY_TYPES.map((tab) => {
                const active = entryType === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setEntryType(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold transition ${
                      active
                        ? 'bg-white text-[#111827] shadow-2xs'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search + Date Controls */}
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <div className="flex flex-1 items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search description or voucher..."
                  aria-label="Search ledger entries"
                  className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] py-2.5 pl-9 pr-8 text-sm text-[#111827] placeholder-[#9CA3AF] transition focus:border-[#0F3D2E] focus:bg-white focus:outline-none md:text-[13px]"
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

              {/* Mobile Date Toggle Button */}
              <button
                type="button"
                onClick={() => setDateFilterOpen((prev) => !prev)}
                aria-expanded={dateFilterOpen}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-[13px] font-semibold transition md:hidden ${
                  dateFilterOpen || hasDateFilter
                    ? 'border-[#0F3D2E]/35 bg-[#0F3D2E]/5 text-[#0F3D2E]'
                    : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151]'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>Dates</span>
                {hasDateFilter && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0F3D2E]" />
                )}
              </button>
            </div>

            {/* Desktop Inline Date Range */}
            <div className="hidden items-center gap-2 md:flex">
              <input
                type="date"
                aria-label="From date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-[13px] text-[#111827] focus:border-[#0F3D2E] focus:bg-white focus:outline-none"
              />
              <span className="text-[13px] text-[#9CA3AF]">to</span>
              <input
                type="date"
                aria-label="To date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-[13px] text-[#111827] focus:border-[#0F3D2E] focus:bg-white focus:outline-none"
              />
              {hasAnyFilter && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="ml-1 text-[13px] font-semibold text-[#0F3D2E] hover:underline"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Mobile Expandable Date Range */}
          {dateFilterOpen && (
            <div className="grid grid-cols-2 gap-2 pt-1 md:hidden">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#6B7280]">
                  From
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 py-2.5 text-[13px] text-[#111827]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#6B7280]">
                  To
                </label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 py-2.5 text-[13px] text-[#111827]"
                />
              </div>
            </div>
          )}

          {hasAnyFilter && (
            <div className="flex items-center justify-between pt-0.5 text-[13px] md:hidden">
              <span className="text-[#6B7280]">
                Showing {statement.rows.length} filtered entries
              </span>
              <button
                type="button"
                onClick={clearFilters}
                className="font-semibold text-[#0F3D2E]"
              >
                Reset all
              </button>
            </div>
          )}
        </div>

        {/* Desktop Statement Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-semibold text-[#4B5563]">
                <th className="px-6 py-3">Date</th>
                <th className="px-5 py-3.5">Description</th>
                <th className="px-5 py-3.5 text-right">Debit</th>
                <th className="px-5 py-3.5 text-right">Credit</th>
                <th className="px-6 py-3 text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6] text-[13px]">
              {statement.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-10 text-center text-sm text-[#6B7280]"
                  >
                    No ledger entries found for the selected filters.
                  </td>
                </tr>
              ) : (
                statement.rows.map((row) => (
                  <tr
                    key={row.id}
                    className={`transition hover:bg-[#F9FAFB]/80 ${
                      row.isOpening ? 'bg-[#F9FAFB]/60' : ''
                    }`}
                  >
                    <td className="whitespace-nowrap px-6 py-3.5 font-medium text-[#374151]">
                      {formatDisplayDate(row.date)}
                    </td>
                    <td className="px-5 py-4 font-medium text-[#111827]">
                      {row.description}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right font-medium tabular-nums text-emerald-700">
                      {row.debit > 0 ? formatInr(row.debit) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right font-medium tabular-nums text-amber-700">
                      {row.credit > 0 ? formatInr(row.credit) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-6 py-3.5 text-right font-semibold tabular-nums text-[#111827]">
                      {formatSignedBalance(row.runningSigned)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Clean Ledger Rows (unified inside the card) */}
        <div className="divide-y divide-[#F3F4F6] md:hidden">
          {statement.rows.length === 0 ? (
            <div className="px-4 py-8 text-center text-[13px] text-[#6B7280]">
              No ledger entries found for the selected filters.
            </div>
          ) : (
            statement.rows.map((row) => {
              const hasDebit = row.debit > 0;
              return (
                <div
                  key={row.id}
                  className={`flex items-start justify-between gap-3 px-5 py-4 ${
                    row.isOpening ? 'bg-[#F9FAFB]/70' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[#111827]">
                      {row.description}
                    </div>
                    <div className="mt-0.5 text-[12px] font-medium text-[#6B7280]">
                      {formatDisplayDate(row.date)}
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <div
                      className={`text-sm font-bold tabular-nums ${
                        hasDebit ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {hasDebit
                        ? `+ ${formatInr(row.debit)}`
                        : `− ${formatInr(row.credit)}`}
                    </div>
                    <div className="mt-0.5 text-[12px] font-medium tabular-nums text-[#6B7280]">
                      Bal: {formatSignedBalance(row.runningSigned)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
