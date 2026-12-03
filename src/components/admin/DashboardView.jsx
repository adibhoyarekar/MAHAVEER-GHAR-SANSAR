import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Landmark,
  Trash2,
  Wallet,
} from 'lucide-react';
import { formatDisplayDate, formatInr } from '../../utils/partyStorage';
import { buildDashboardMetrics } from '../../utils/dashboardMetrics';

const CONFIRM_PHRASE = 'DELETE';

/**
 * Admin overview: cash, bank, receivable and payable position, the latest
 * ledger movements, and the irreversible delete-all-data control.
 */
export function DashboardView({
  parties,
  transactionsByParty,
  vouchers,
  canDeleteAllData,
  onDeleteAllData,
}) {
  const [dangerOpen, setDangerOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleted, setDeleted] = useState(false);

  const metrics = useMemo(
    () => buildDashboardMetrics({ parties, transactionsByParty, vouchers }),
    [parties, transactionsByParty, vouchers]
  );

  const closeDangerZone = () => {
    setDangerOpen(false);
    setConfirmText('');
  };

  const handleDelete = () => {
    if (confirmText.trim().toUpperCase() !== CONFIRM_PHRASE) return;
    onDeleteAllData();
    closeDangerZone();
    setDeleted(true);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {deleted && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            All ledger data has been deleted. The books are now empty.
          </span>
        </div>
      )}

      {/* Position Strip */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        <div className="grid grid-cols-2 divide-x divide-y divide-[#F3F4F6] lg:grid-cols-4 lg:divide-y-0">
          <div className="p-3.5 sm:px-5 sm:py-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              <Wallet className="h-3.5 w-3.5" />
              Cash in hand
            </div>
            <div className="font-display mt-1 truncate text-lg font-bold tabular-nums text-[#111827] sm:text-2xl">
              {formatInr(metrics.cashInHand)}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-[#6B7280]">
              Cash account closing
            </div>
          </div>

          <div className="p-3.5 sm:px-5 sm:py-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              <Landmark className="h-3.5 w-3.5" />
              Bank balance
            </div>
            <div className="font-display mt-1 truncate text-lg font-bold tabular-nums text-[#111827] sm:text-2xl">
              {formatInr(metrics.bankBalance)}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-[#6B7280]">
              Across all bank accounts
            </div>
          </div>

          <div className="p-3.5 sm:px-5 sm:py-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              <ArrowDownLeft className="h-3.5 w-3.5" />
              Receivables
            </div>
            <div className="font-display mt-1 truncate text-lg font-bold tabular-nums text-emerald-700 sm:text-2xl">
              {formatInr(metrics.receivables)}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-[#6B7280]">
              Owed to you by parties
            </div>
          </div>

          <div className="p-3.5 sm:px-5 sm:py-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              <ArrowUpRight className="h-3.5 w-3.5" />
              Payables
            </div>
            <div className="font-display mt-1 truncate text-lg font-bold tabular-nums text-amber-700 sm:text-2xl">
              {formatInr(metrics.payables)}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-[#6B7280]">
              Owed by you to parties
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-[#F3F4F6] bg-[#F9FAFB] px-3.5 py-2.5 text-[11px] text-[#6B7280] sm:px-5">
          <span>
            Net position{' '}
            <span
              className={`font-semibold tabular-nums ${
                metrics.netPosition >= 0 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {formatInr(Math.abs(metrics.netPosition))}{' '}
              {metrics.netPosition >= 0 ? 'Dr' : 'Cr'}
            </span>
          </span>
          <span>
            Active parties{' '}
            <span className="font-semibold tabular-nums text-[#374151]">
              {metrics.activeParties}
            </span>
          </span>
          <span>
            Pending vouchers{' '}
            <span className="font-semibold tabular-nums text-[#374151]">
              {metrics.pendingVouchers}
            </span>
          </span>
        </div>
      </section>

      {/* Recent Transactions */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-3.5 py-3 sm:px-5 sm:py-4">
          <h2 className="font-display text-sm font-bold text-[#111827] sm:text-base">
            Recent transactions
          </h2>
          <span className="text-[11px] text-[#6B7280]">
            {metrics.totalTransactions} total
          </span>
        </div>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="px-5 py-3">Date</th>
                <th className="px-4 py-3">Party</th>
                <th className="px-4 py-3">Particulars</th>
                <th className="px-5 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6] text-xs">
              {metrics.recentTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-10 text-center text-sm text-[#6B7280]"
                  >
                    No transactions recorded yet.
                  </td>
                </tr>
              ) : (
                metrics.recentTransactions.map((tx) => (
                  <tr key={tx.id} className="transition hover:bg-[#F9FAFB]/80">
                    <td className="whitespace-nowrap px-5 py-3.5 font-medium tabular-nums text-[#374151]">
                      {formatDisplayDate(tx.date)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[#111827]">
                        {tx.partyName}
                      </div>
                      <div className="font-mono text-[11px] text-[#6B7280]">
                        {tx.partyCode}
                      </div>
                    </td>
                    <td className="max-w-sm px-4 py-3.5 text-[#374151]">
                      {tx.description}
                    </td>
                    <td
                      className={`whitespace-nowrap px-5 py-3.5 text-right font-semibold tabular-nums ${
                        tx.direction === 'Dr'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {formatInr(tx.amount)} {tx.direction}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile cards */}
        <div className="divide-y divide-[#F3F4F6] md:hidden">
          {metrics.recentTransactions.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#6B7280]">
              No transactions recorded yet.
            </div>
          ) : (
            metrics.recentTransactions.map((tx) => (
              <div key={tx.id} className="space-y-1.5 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] tabular-nums text-[#6B7280]">
                      {formatDisplayDate(tx.date)}
                    </div>
                    <div className="mt-0.5 truncate text-sm font-bold text-[#111827]">
                      {tx.partyName}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                      tx.direction === 'Dr'
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {formatInr(tx.amount)} {tx.direction}
                  </span>
                </div>
                <div className="text-xs text-[#6B7280]">{tx.description}</div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Danger Zone — Admin only */}
      {canDeleteAllData && (
        <section className="overflow-hidden rounded-2xl border border-rose-200 bg-white shadow-2xs">
          <div className="border-b border-rose-200 bg-rose-50/60 px-3.5 py-3 sm:px-5 sm:py-4">
            <h2 className="font-display flex items-center gap-2 text-sm font-bold text-rose-900 sm:text-base">
              <AlertTriangle className="h-4 w-4" />
              Danger zone
            </h2>
            <p className="mt-1 text-[11px] text-rose-800 sm:text-xs">
              Admin only. Actions here affect every user and cannot be undone.
            </p>
          </div>

          <div className="space-y-3 p-3.5 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 max-w-xl">
                <div className="text-sm font-semibold text-[#111827]">
                  Delete all data
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
                  Permanently erases every party ledger, transaction, voucher
                  and pending access request — {metrics.totalParties} parties,{' '}
                  {metrics.totalTransactions} transactions and{' '}
                  {metrics.totalVouchers} vouchers. Your own Admin account is
                  kept so you stay signed in.
                </p>
              </div>

              {!dangerOpen && (
                <button
                  type="button"
                  onClick={() => setDangerOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete all data</span>
                </button>
              )}
            </div>

            {dangerOpen && (
              <div className="space-y-3 rounded-xl border border-rose-300 bg-rose-50/60 p-3.5">
                <div className="flex gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <p className="text-xs font-semibold leading-relaxed text-rose-900">
                    This is not recoverable. Once deleted, the data is gone for
                    good — there is no undo, no backup and no way to restore it
                    from the application. Export anything you need first.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="confirm-delete"
                    className="mb-1 block text-[11px] font-semibold text-rose-900"
                  >
                    Type {CONFIRM_PHRASE} to confirm
                  </label>
                  <input
                    id="confirm-delete"
                    type="text"
                    value={confirmText}
                    autoComplete="off"
                    onChange={(e) => setConfirmText(e.target.value)}
                    placeholder={CONFIRM_PHRASE}
                    className="w-full max-w-xs rounded-xl border border-rose-300 bg-white px-3 py-2 text-sm text-[#111827] placeholder-rose-300 focus:border-rose-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={
                      confirmText.trim().toUpperCase() !== CONFIRM_PHRASE
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Permanently delete</span>
                  </button>
                  <button
                    type="button"
                    onClick={closeDangerZone}
                    className="rounded-xl border border-[#D1D5DB] bg-white px-4 py-2 text-xs font-semibold text-[#374151] transition hover:bg-[#F9FAFB]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
