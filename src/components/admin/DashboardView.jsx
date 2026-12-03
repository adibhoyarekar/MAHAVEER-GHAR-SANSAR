import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Landmark,
  Trash2,
  Wallet,
} from 'lucide-react';
import { formatDisplayDate, formatInr } from '../../utils/partyStorage';
import { buildDashboardMetrics } from '../../utils/dashboardMetrics';
import {
  Badge,
  EmptyRow,
  Field,
  MetaStrip,
  PageStack,
  Panel,
  PanelBody,
  PanelHeader,
  StatCard,
  StatGrid,
  Table,
  Td,
  Th,
  buttonDanger,
  buttonSecondary,
  controlClass,
} from './ui';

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
    <PageStack>
      {deleted && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-[13px] font-medium text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>All ledger data has been deleted. The books are now empty.</span>
        </div>
      )}

      <StatGrid>
        <StatCard
          label="Cash in hand"
          value={formatInr(metrics.cashInHand)}
          hint="Cash account closing"
          icon={Wallet}
        />
        <StatCard
          label="Bank balance"
          value={formatInr(metrics.bankBalance)}
          hint="Across all bank accounts"
          icon={Landmark}
        />
        <StatCard
          label="Receivables"
          value={formatInr(metrics.receivables)}
          hint="Owed to you by parties"
          icon={ArrowDownLeft}
          tone="positive"
        />
        <StatCard
          label="Payables"
          value={formatInr(metrics.payables)}
          hint="Owed by you to parties"
          icon={ArrowUpRight}
          tone="negative"
        />
      </StatGrid>

      <MetaStrip
        items={[
          {
            label: 'Net position',
            value: `${formatInr(Math.abs(metrics.netPosition))} ${
              metrics.netPosition >= 0 ? 'Dr' : 'Cr'
            }`,
            tone: metrics.netPosition >= 0 ? 'positive' : 'negative',
          },
          { label: 'Active parties', value: metrics.activeParties },
          { label: 'Pending vouchers', value: metrics.pendingVouchers },
          { label: 'Transactions recorded', value: metrics.totalTransactions },
        ]}
      />

      <Panel>
        <PanelHeader
          title="Recent transactions"
          description="The latest movements posted to any party ledger."
          actions={
            <span className="text-[12px] text-[#6B7280]">
              {metrics.totalTransactions} total
            </span>
          }
        />

        {/* Desktop table */}
        <div className="hidden md:block">
          <Table
            head={
              <>
                <Th>Date</Th>
                <Th>Party</Th>
                <Th>Particulars</Th>
                <Th align="right">Amount</Th>
              </>
            }
          >
            {metrics.recentTransactions.length === 0 ? (
              <EmptyRow colSpan={4}>
                No transactions yet. Record one from Quick Entry.
              </EmptyRow>
            ) : (
              metrics.recentTransactions.map((tx) => (
                <tr key={tx.id} className="transition hover:bg-[#F9FAFB]">
                  <Td className="whitespace-nowrap tabular-nums">
                    {formatDisplayDate(tx.date)}
                  </Td>
                  <Td>
                    <div className="font-semibold text-[#111827]">
                      {tx.partyName}
                    </div>
                    <div className="mt-0.5 font-mono text-[12px] text-[#6B7280]">
                      {tx.partyCode}
                    </div>
                  </Td>
                  <Td className="max-w-md">{tx.description}</Td>
                  <Td align="right">
                    <span
                      className={`font-semibold ${
                        tx.direction === 'Dr'
                          ? 'text-[#047857]'
                          : 'text-[#B45309]'
                      }`}
                    >
                      {formatInr(tx.amount)} {tx.direction}
                    </span>
                  </Td>
                </tr>
              ))
            )}
          </Table>
        </div>

        {/* Mobile cards */}
        <div className="divide-y divide-[#F3F4F6] md:hidden">
          {metrics.recentTransactions.length === 0 ? (
            <p className="px-5 py-12 text-center text-[14px] text-[#4B5563]">
              No transactions yet. Record one from Quick Entry.
            </p>
          ) : (
            metrics.recentTransactions.map((tx) => (
              <div key={tx.id} className="space-y-2 px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[12px] tabular-nums text-[#6B7280]">
                      {formatDisplayDate(tx.date)}
                    </div>
                    <div className="mt-1 truncate text-[15px] font-semibold text-[#111827]">
                      {tx.partyName}
                    </div>
                  </div>
                  <Badge tone={tx.direction === 'Dr' ? 'positive' : 'negative'}>
                    {formatInr(tx.amount)} {tx.direction}
                  </Badge>
                </div>
                <p className="text-[13px] leading-relaxed text-[#4B5563]">
                  {tx.description}
                </p>
              </div>
            ))
          )}
        </div>
      </Panel>

      {canDeleteAllData && (
        <Panel tone="alert">
          <PanelHeader
            tone="alert"
            title="Danger zone"
            description="Admin only. Actions here affect every user and cannot be undone."
          />

          <PanelBody className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 max-w-2xl">
                <h3 className="text-[14px] font-semibold text-[#111827]">
                  Delete all data
                </h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#4B5563]">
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
                  className={`${buttonSecondary} shrink-0 border-[#FDA4AF] text-[#9F1239] hover:bg-[#FFF1F2]`}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete all data
                </button>
              )}
            </div>

            {dangerOpen && (
              <div className="space-y-4 rounded-2xl border border-[#FDA4AF] bg-[#FFF1F2] p-4 sm:p-5">
                <div className="flex gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#BE123C]" />
                  <p className="max-w-2xl text-[13px] font-medium leading-relaxed text-[#9F1239]">
                    This is not recoverable. Once deleted, the data is gone for
                    good — there is no undo, no backup and no way to restore it
                    from the application. Export anything you need first.
                  </p>
                </div>

                <div className="max-w-xs">
                  <Field label={`Type ${CONFIRM_PHRASE} to confirm`} htmlFor="confirm-delete">
                    <input
                      id="confirm-delete"
                      type="text"
                      value={confirmText}
                      autoComplete="off"
                      onChange={(e) => setConfirmText(e.target.value)}
                      placeholder={CONFIRM_PHRASE}
                      className={controlClass}
                    />
                  </Field>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={confirmText.trim().toUpperCase() !== CONFIRM_PHRASE}
                    className={buttonDanger}
                  >
                    <Trash2 className="h-4 w-4" />
                    Permanently delete
                  </button>
                  <button
                    type="button"
                    onClick={closeDangerZone}
                    className={buttonSecondary}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </PanelBody>
        </Panel>
      )}
    </PageStack>
  );
}
