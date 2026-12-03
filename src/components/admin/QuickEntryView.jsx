import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileCheck2,
  PlusCircle,
  Save,
  Scale,
} from 'lucide-react';
import {
  formatDisplayDate,
  formatInr,
  generateNextVoucherNumber,
  LEDGER_ACCOUNTS,
  PAYMENT_MODES,
  VOUCHER_TYPES,
} from '../../utils/partyStorage';

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Quick Entry view for recording Receipt, Payment, Sales, Purchase, Contra, or Journal
 * vouchers with Date, Party dropdown, Receiver name, Account, Amount, Mode, Reference,
 * and live balanced posting preview.
 */
export function QuickEntryView({
  parties,
  vouchers,
  adminName,
  onSaveVoucher,
  onPostDraft,
}) {
  const [voucherType, setVoucherType] = useState('Receipt');
  const [date, setDate] = useState(getTodayIso);
  const [partyId, setPartyId] = useState('');
  const [receiverName, setReceiverName] = useState(adminName || '');
  const [account, setAccount] = useState(LEDGER_ACCOUNTS[0]);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState('Cash');
  const [reference, setReference] = useState('');
  const [narration, setNarration] = useState('');

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const sortedParties = useMemo(() => {
    return [...parties].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'Active' ? -1 : 1;
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [parties]);

  const selectedParty = useMemo(
    () => parties.find((p) => p.id === partyId) || null,
    [parties, partyId]
  );

  const voucherMeta = useMemo(
    () => VOUCHER_TYPES.find((v) => v.id === voucherType) || VOUCHER_TYPES[0],
    [voucherType]
  );

  const nextVoucherNo = useMemo(
    () => generateNextVoucherNumber(voucherType, vouchers),
    [voucherType, vouchers]
  );

  const parsedAmount = parseFloat(amount);
  const validAmount =
    Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;

  const isPartyCredit = voucherMeta.partyEffect === 'credit';
  const accountActionLabel = isPartyCredit ? 'Received into' : 'Paid from';

  const handleAction = (status, resetAfter = false) => {
    if (!date) {
      setError('Please select a transaction date.');
      return;
    }
    if (!selectedParty) {
      setError('Please select a party from the list.');
      return;
    }
    if (validAmount <= 0) {
      setError('Please enter an amount greater than 0.');
      return;
    }

    const voucher = {
      id: `vch-${Date.now()}`,
      voucherNumber: nextVoucherNo,
      voucherType,
      date,
      partyId: selectedParty.id,
      partyName: selectedParty.name,
      partyCode: selectedParty.partyCode,
      receiverName: receiverName.trim(),
      account,
      amount: validAmount,
      mode,
      reference: reference.trim(),
      narration: narration.trim(),
      status,
      createdAt: new Date().toISOString(),
    };

    onSaveVoucher(voucher);
    setError('');
    setNotice(
      status === 'Posted'
        ? `${voucher.voucherNumber} (${formatInr(validAmount)}) posted to ${selectedParty.name}.`
        : `${voucher.voucherNumber} saved as draft.`
    );

    if (resetAfter) {
      setAmount('');
      setReference('');
      setNarration('');
    } else {
      setPartyId('');
      setAmount('');
      setReference('');
      setNarration('');
    }
  };

  const inputClass =
    'w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-base text-[#111827] placeholder-[#9CA3AF] transition focus:border-[#0F3D2E] focus:outline-none focus:ring-3 focus:ring-[#0F3D2E]/12 sm:text-sm';
  const labelClass = 'mb-1.5 block text-[13px] font-semibold text-[#374151]';

  return (
    <div className="space-y-5">
      {/* Voucher Type Tabs */}
      <div
        role="tablist"
        aria-label="Voucher type"
        className="flex gap-1.5 overflow-x-auto pb-1"
      >
        {VOUCHER_TYPES.map((type) => {
          const active = voucherType === type.id;
          return (
            <button
              key={type.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setVoucherType(type.id);
                setError('');
                setNotice('');
              }}
              className={`shrink-0 rounded-xl border px-3.5 py-2 text-[13px] font-semibold transition ${
                active
                  ? 'border-[#0F3D2E] bg-[#0F3D2E] text-white shadow-xs'
                  : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827]'
              }`}
            >
              {type.id}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-medium text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-medium text-red-800"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* Main Transaction Form */}
        <div className="space-y-5 xl:col-span-2">
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-2xs sm:p-6">
            {/* Voucher Header Row */}
            <div className="mb-5 grid grid-cols-1 gap-3 border-b border-[#F3F4F6] pb-5 sm:grid-cols-3">
              <div>
                <label className={labelClass}>Voucher number</label>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 font-mono text-sm font-semibold text-[#374151]">
                  {nextVoucherNo} · Auto
                </div>
              </div>

              <div>
                <label htmlFor="qe-date" className={labelClass}>
                  Date <span className="text-red-600">*</span>
                </label>
                <input
                  id="qe-date"
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    if (error) setError('');
                  }}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Voucher type</label>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-sm font-semibold text-[#0F3D2E]">
                  {voucherType} Voucher
                </div>
              </div>
            </div>

            {/* Transaction Details */}
            <div className="mb-3 text-[12px] font-semibold text-[#4B5563]">
              Transaction Details
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="qe-party" className={labelClass}>
                  Party name <span className="text-red-600">*</span>
                </label>
                <select
                  id="qe-party"
                  value={partyId}
                  onChange={(e) => {
                    setPartyId(e.target.value);
                    if (error) setError('');
                  }}
                  className={inputClass}
                >
                  <option value="">Select party from list...</option>
                  {sortedParties.map((party) => (
                    <option key={party.id} value={party.id}>
                      {party.name} ({party.partyCode} · {party.partyType || 'Other'}
                      {party.status === 'Inactive' ? ' · Inactive' : ''})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="qe-receiver" className={labelClass}>
                  Receiver name
                </label>
                <input
                  id="qe-receiver"
                  type="text"
                  value={receiverName}
                  onChange={(e) => setReceiverName(e.target.value)}
                  placeholder="Who received / handled payment"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="qe-account" className={labelClass}>
                  {accountActionLabel}
                </label>
                <select
                  id="qe-account"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  className={inputClass}
                >
                  {LEDGER_ACCOUNTS.map((acc) => (
                    <option key={acc} value={acc}>
                      {acc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="qe-amount" className={labelClass}>
                  Amount (₹) <span className="text-red-600">*</span>
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3.5 text-sm font-semibold text-[#6B7280]">
                    ₹
                  </span>
                  <input
                    id="qe-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="0.00"
                    className={`${inputClass} pl-8 tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="qe-mode" className={labelClass}>
                  Payment mode
                </label>
                <select
                  id="qe-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  className={inputClass}
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="qe-ref" className={labelClass}>
                  Reference / UTR / Bill No.
                </label>
                <input
                  id="qe-ref"
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Optional UTR, cheque or invoice reference"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="qe-narration" className={labelClass}>
                  Description / Narration
                </label>
                <textarea
                  id="qe-narration"
                  rows={2}
                  value={narration}
                  onChange={(e) => setNarration(e.target.value)}
                  placeholder="Enter transaction notes or purpose"
                  className={inputClass}
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-6 flex flex-col gap-2.5 border-t border-[#F3F4F6] pt-5 sm:flex-row sm:items-center sm:justify-end">
              <button
                type="button"
                onClick={() => handleAction('Draft', false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#374151] transition hover:bg-[#F9FAFB]"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save as draft</span>
              </button>

              <button
                type="button"
                onClick={() => handleAction('Posted', true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#0F3D2E]/30 bg-[#0F3D2E]/5 px-4 py-2.5 text-[13px] font-semibold text-[#0F3D2E] transition hover:bg-[#0F3D2E]/10"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Save & add another</span>
              </button>

              <button
                type="button"
                onClick={() => handleAction('Posted', false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F3D2E] px-5 py-2.5 text-[13px] font-semibold text-white shadow-xs transition hover:bg-[#0B2E22]"
              >
                <FileCheck2 className="h-4 w-4" />
                <span>Post voucher</span>
              </button>
            </div>
          </section>
        </div>

        {/* Right Column: Posting Preview */}
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex items-center justify-between gap-2 border-b border-[#F3F4F6] pb-3.5">
              <div>
                <h2 className="font-display text-sm font-bold text-[#111827]">
                  Posting preview
                </h2>
                <p className="mt-0.5 text-[12px] text-[#6B7280]">
                  Balanced double-entry summary
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[12px] font-semibold text-emerald-700">
                <Scale className="h-3 w-3" />
                Balanced
              </span>
            </div>

            <div className="mt-4 space-y-2.5 text-[13px]">
              <div className="flex items-center justify-between rounded-xl bg-[#F9FAFB] px-3 py-2.5">
                <span className="font-medium text-[#374151]">
                  {isPartyCredit
                    ? `Dr · ${account.split('·')[0].trim()}`
                    : `Dr · ${selectedParty?.name || 'Party ledger'}`}
                </span>
                <span className="font-bold tabular-nums text-emerald-700">
                  {formatInr(validAmount)}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-[#F9FAFB] px-3 py-2.5">
                <span className="font-medium text-[#374151]">
                  {isPartyCredit
                    ? `Cr · ${selectedParty?.name || 'Party ledger'}`
                    : `Cr · ${account.split('·')[0].trim()}`}
                </span>
                <span className="font-bold tabular-nums text-amber-700">
                  {formatInr(validAmount)}
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-2 border-t border-[#F3F4F6] pt-3.5 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-[#6B7280]">Date</span>
                <span className="font-medium text-[#111827]">
                  {formatDisplayDate(date)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#6B7280]">Receiver</span>
                <span className="font-medium text-[#111827]">
                  {receiverName.trim() || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#6B7280]">Mode</span>
                <span className="font-medium text-[#111827]">{mode}</span>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Recent Quick Entries */}
      {vouchers.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4 sm:px-6">
            <h2 className="font-display text-sm font-bold text-[#111827]">
              Recent quick entries
            </h2>
            <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[12px] font-semibold text-[#4B5563]">
              {vouchers.length}
            </span>
          </div>

          <div className="divide-y divide-[#F3F4F6]">
            {vouchers.slice(0, 10).map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-[13px] sm:px-6"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-semibold text-[#111827]">
                      {v.voucherNumber}
                    </span>
                    <span className="text-[#9CA3AF]">·</span>
                    <span className="font-semibold text-[#111827]">
                      {v.partyName}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        v.status === 'Posted'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {v.status}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#6B7280]">
                    {formatDisplayDate(v.date)} · {v.voucherType} · {v.mode}
                    {v.receiverName ? ` · Receiver: ${v.receiverName}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-display text-sm font-bold tabular-nums text-[#111827]">
                    {formatInr(v.amount)}
                  </span>
                  {v.status === 'Draft' && (
                    <button
                      type="button"
                      onClick={() => onPostDraft(v.id)}
                      className="rounded-lg bg-[#0F3D2E] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#0B2E22]"
                    >
                      Post
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
