import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  formatInr,
  formatSignedBalance,
} from '../../utils/partyStorage';
import { downloadTrialBalanceExcel } from '../../utils/exportExcel';
import { buildTrialBalance, LEDGER_GROUPS } from '../../utils/trialBalance';

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Trial Balance screen showing Total Debits, Total Credits, Difference, Ledgers Included,
 * As-on-date / Ledger Group / Show Zero filters, Excel export, and full ledger table.
 */
export function TrialBalanceView({
  parties,
  transactionsByParty,
  vouchers,
  globalSearch,
}) {
  const defaultDate = useMemo(() => getTodayIso(), []);
  const [asOnDate, setAsOnDate] = useState(defaultDate);
  const [ledgerGroup, setLedgerGroup] = useState('All groups');
  const [showZero, setShowZero] = useState(false);
  const [search, setSearch] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const effectiveSearch = search || globalSearch || '';

  const trialBalance = useMemo(
    () =>
      buildTrialBalance({
        parties,
        transactionsByParty,
        vouchers,
        filters: {
          asOnDate,
          ledgerGroup,
          showZero,
          search: effectiveSearch,
        },
        _tick: refreshTick,
      }),
    [
      parties,
      transactionsByParty,
      vouchers,
      asOnDate,
      ledgerGroup,
      showZero,
      effectiveSearch,
      refreshTick,
    ]
  );

  const isBalanced = trialBalance.difference < 0.01;
  const activeFiltersCount =
    (ledgerGroup !== 'All groups' ? 1 : 0) +
    (showZero ? 1 : 0) +
    (asOnDate !== defaultDate ? 1 : 0);

  const resetFilters = () => {
    setAsOnDate(defaultDate);
    setLedgerGroup('All groups');
    setShowZero(false);
    setSearch('');
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Unified 4-Metric KPI Strip */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        <div className="grid grid-cols-2 divide-x divide-y divide-[#F3F4F6] lg:grid-cols-4 lg:divide-y-0">
          <div className="p-3.5 sm:px-5 sm:py-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Total debits
            </div>
            <div className="font-display mt-1 truncate text-lg font-bold tabular-nums text-[#111827] sm:text-2xl">
              {formatInr(trialBalance.totalDebits)}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-[#6B7280]">
              Selected period
            </div>
          </div>

          <div className="p-3.5 sm:px-5 sm:py-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Total credits
            </div>
            <div className="font-display mt-1 truncate text-lg font-bold tabular-nums text-[#111827] sm:text-2xl">
              {formatInr(trialBalance.totalCredits)}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-[#6B7280]">
              Selected period
            </div>
          </div>

          <div
            className={`p-3.5 sm:px-5 sm:py-4 ${
              isBalanced ? 'bg-emerald-50/40' : 'bg-amber-50/60'
            }`}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Difference
            </div>
            <div
              className={`font-display mt-1 truncate text-lg font-bold tabular-nums sm:text-2xl ${
                isBalanced ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {isBalanced ? '₹ 0.00' : formatInr(trialBalance.difference)}
            </div>
            <div
              className={`mt-0.5 truncate text-[11px] font-medium ${
                isBalanced ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {isBalanced ? 'Books are balanced' : 'Needs reconciliation'}
            </div>
          </div>

          <div className="p-3.5 sm:px-5 sm:py-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Ledgers included
            </div>
            <div className="font-display mt-1 text-lg font-bold tabular-nums text-[#111827] sm:text-2xl">
              {trialBalance.ledgersCount}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-[#6B7280]">
              Active accounts
            </div>
          </div>
        </div>
      </section>

      {/* Filters + Main Trial Balance Table */}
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
                placeholder="Search account code or ledger..."
                aria-label="Search trial balance"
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
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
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
                onClick={() => setRefreshTick((t) => t + 1)}
                aria-label="Refresh trial balance"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D1D5DB] bg-white text-[#374151]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => downloadTrialBalanceExcel(trialBalance, asOnDate)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F3D2E] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#0B2E22]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Export Excel</span>
              </button>
            </div>

            {filtersOpen && (
              <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
                <div className="grid grid-cols-1 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#6B7280]">
                      As on date
                    </label>
                    <input
                      type="date"
                      value={asOnDate}
                      onChange={(e) => setAsOnDate(e.target.value)}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#6B7280]">
                      Ledger group
                    </label>
                    <select
                      value={ledgerGroup}
                      onChange={(e) => setLedgerGroup(e.target.value)}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm font-medium text-[#111827]"
                    >
                      {LEDGER_GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#6B7280]">
                      Show zero balances
                    </label>
                    <div className="grid grid-cols-2 rounded-xl bg-[#E5E7EB]/70 p-0.5">
                      {[false, true].map((val) => (
                        <button
                          key={String(val)}
                          type="button"
                          onClick={() => setShowZero(val)}
                          className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                            showZero === val
                              ? 'bg-white text-[#111827] shadow-2xs'
                              : 'text-[#6B7280]'
                          }`}
                        >
                          {val ? 'Yes' : 'No'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-semibold text-[#6B7280]"
                  >
                    Reset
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
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#6B7280]">
                    As on date
                  </label>
                  <input
                    type="date"
                    value={asOnDate}
                    onChange={(e) => setAsOnDate(e.target.value)}
                    className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs font-medium text-[#111827] focus:border-[#0F3D2E] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#6B7280]">
                    Ledger group
                  </label>
                  <select
                    value={ledgerGroup}
                    onChange={(e) => setLedgerGroup(e.target.value)}
                    className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs font-medium text-[#111827] focus:border-[#0F3D2E] focus:bg-white focus:outline-none"
                  >
                    {LEDGER_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#6B7280]">
                    Show zero balances
                  </label>
                  <div className="inline-flex rounded-xl bg-[#F3F4F6] p-0.5">
                    {[false, true].map((val) => (
                      <button
                        key={String(val)}
                        type="button"
                        onClick={() => setShowZero(val)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          showZero === val
                            ? 'bg-white text-[#111827] shadow-2xs'
                            : 'text-[#6B7280] hover:text-[#111827]'
                        }`}
                      >
                        {val ? 'Yes' : 'No'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative w-56">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search code or ledger..."
                    aria-label="Search trial balance"
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] py-2 pl-8.5 pr-7 text-xs text-[#111827] placeholder-[#9CA3AF] focus:border-[#0F3D2E] focus:bg-white focus:outline-none"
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
                    className="px-2 text-xs font-semibold text-[#0F3D2E] hover:underline"
                  >
                    Reset
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setRefreshTick((t) => t + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs font-semibold text-[#374151] transition hover:bg-[#F9FAFB]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Refresh</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    downloadTrialBalanceExcel(trialBalance, asOnDate)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D2E] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#0B2E22]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Export Excel</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Trial Balance Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="px-5 py-3">Account Code</th>
                <th className="px-4 py-3">Ledger Account</th>
                <th className="px-4 py-3 text-right">Opening Debit</th>
                <th className="px-4 py-3 text-right">Opening Credit</th>
                <th className="px-4 py-3 text-right">Period Debit</th>
                <th className="px-4 py-3 text-right">Period Credit</th>
                <th className="px-5 py-3 text-right">Closing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6] text-xs">
              {trialBalance.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-sm text-[#6B7280]"
                  >
                    No ledger accounts match the selected filters.
                  </td>
                </tr>
              ) : (
                trialBalance.rows.map((row) => (
                  <tr
                    key={`${row.accountCode}-${row.ledgerAccount}`}
                    className="transition hover:bg-[#F9FAFB]/80"
                  >
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono font-semibold text-[#374151]">
                      {row.accountCode}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[#111827]">
                        {row.ledgerAccount}
                      </div>
                      <div className="text-[11px] text-[#6B7280]">
                        {row.group}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-[#374151]">
                      {row.openingDebit > 0 ? formatInr(row.openingDebit) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-[#374151]">
                      {row.openingCredit > 0
                        ? formatInr(row.openingCredit)
                        : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-emerald-700">
                      {row.periodDebit > 0 ? formatInr(row.periodDebit) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-amber-700">
                      {row.periodCredit > 0 ? formatInr(row.periodCredit) : '—'}
                    </td>
                    <td
                      className={`whitespace-nowrap px-5 py-3.5 text-right font-semibold tabular-nums ${
                        row.closingSigned > 0
                          ? 'text-emerald-800'
                          : row.closingSigned < 0
                            ? 'text-amber-800'
                            : 'text-[#6B7280]'
                      }`}
                    >
                      {formatSignedBalance(row.closingSigned)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {trialBalance.rows.length > 0 && (
              <tfoot>
                <tr className="border-t border-[#E5E7EB] bg-[#F9FAFB] text-xs font-bold text-[#111827]">
                  <td className="px-5 py-3.5" colSpan={2}>
                    Total (All active ledgers)
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums">
                    {formatInr(trialBalance.totalOpeningDebit)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums">
                    {formatInr(trialBalance.totalOpeningCredit)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-emerald-700">
                    {formatInr(trialBalance.totalPeriodDebit)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-amber-700">
                    {formatInr(trialBalance.totalPeriodCredit)}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-right tabular-nums">
                    {isBalanced
                      ? 'Dr = Cr'
                      : `Diff ${formatInr(trialBalance.difference)}`}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Mobile Trial Balance Cards */}
        <div className="divide-y divide-[#F3F4F6] md:hidden">
          {trialBalance.rows.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#6B7280]">
              No ledger accounts match the selected filters.
            </div>
          ) : (
            trialBalance.rows.map((row) => (
              <div
                key={`${row.accountCode}-${row.ledgerAccount}`}
                className="space-y-2.5 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#6B7280]">
                      <span className="font-mono font-semibold">
                        {row.accountCode}
                      </span>
                      <span>·</span>
                      <span>{row.group}</span>
                    </div>
                    <div className="mt-0.5 truncate text-sm font-bold text-[#111827]">
                      {row.ledgerAccount}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                      row.closingSigned > 0
                        ? 'bg-emerald-50 text-emerald-800'
                        : row.closingSigned < 0
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-[#F3F4F6] text-[#6B7280]'
                    }`}
                  >
                    {formatSignedBalance(row.closingSigned)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F9FAFB] p-2.5 text-xs">
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-[#6B7280]">
                      Opening Dr / Cr
                    </div>
                    <div className="mt-0.5 font-medium tabular-nums text-[#374151]">
                      {row.openingDebit > 0
                        ? `${formatInr(row.openingDebit)} Dr`
                        : row.openingCredit > 0
                          ? `${formatInr(row.openingCredit)} Cr`
                          : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-[#6B7280]">
                      Period Dr / Cr
                    </div>
                    <div className="mt-0.5 font-medium tabular-nums text-[#374151]">
                      {row.periodDebit > 0 || row.periodCredit > 0
                        ? `${formatInr(row.periodDebit)} / ${formatInr(row.periodCredit)}`
                        : '—'}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Integrity Footer Strip */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280]">
        {isBalanced ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Debit = Credit
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
            <AlertTriangle className="h-3.5 w-3.5" />
            Difference detected
          </span>
        )}
        <span className="leading-snug">
          Totals should agree before period close. Differences require
          investigation through approved entries.
        </span>
      </div>
    </div>
  );
}
