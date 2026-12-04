/**
 * Cash entry forms. New Cash Entry is one page that shows the right form for
 * what happened: money in or out, from one party or several. The forms are
 * Quick (one party), Combined Receipt, Combined Payment, Contribution Charge,
 * Give Advance and Advance Return. Every form saves through the financial
 * service; none of them changes a balance itself.
 */
import { useId, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Eye, Plus, RotateCcw, Save, Send, Trash2 } from 'lucide-react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import * as svc from '../../finance/service.js';
import { computeBooks } from '../../finance/engine.js';
import { add, sub, sum, toPaise, parseAmount, maxMoney, minMoney } from '../../finance/money.js';
import { PARTY_TYPES, RECEIPT_CATEGORIES, PAYMENT_CATEGORIES, CREDIT_TYPES } from '../../finance/constants.js';
import { todayIso, nowTime, CATEGORY_LABELS } from '../../finance/format.js';
import {
  AttachmentField,
  Dialog,
  ChoiceGroup,
  FormErrors,
  FormField,
  FormSection,
  Money,
  Notice,
  PageStack,
  Panel,
  PanelBody,
  PanelHeader,
  PartySelect,
  ReadOnlyField,
  buttonPrimary,
  buttonSecondary,
  controlClass,
  errorRing,
  fieldError,
  useSubmit,
} from './kit.jsx';

/* ------------------------------------------------------------------ */
/* Shared pieces                                                       */
/* ------------------------------------------------------------------ */

function amountOf(v) {
  const n = parseAmount(v);
  return Number.isNaN(n) ? 0 : n;
}

function VoucherHeader({ kindKey, form, set, errors, showTime = true, idLabel = 'Entry ID' }) {
  const { state, user } = useFinance();
  const uid = useId();
  const next = svc.nextVoucherNo(state, kindKey);
  return (
    <FormSection title="Entry details">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <ReadOnlyField label={idLabel} value="Assigned when saved" />
      <FormField label="Entry number" htmlFor={`${uid}-v`} error={fieldError(errors, 'voucherNo')} hint={`Leave blank for ${next}`}>
        <input id={`${uid}-v`} value={form.voucherNo} onChange={(e) => set({ voucherNo: e.target.value.toUpperCase() })} placeholder={next} className={controlClass + errorRing(fieldError(errors, 'voucherNo'))} />
      </FormField>
      <FormField label="Date" htmlFor={`${uid}-d`} required error={fieldError(errors, 'date')}>
        <input id={`${uid}-d`} type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} className={controlClass + errorRing(fieldError(errors, 'date'))} />
      </FormField>
      {showTime ? (
        <FormField label="Time" htmlFor={`${uid}-t`}>
          <input id={`${uid}-t`} type="time" value={form.time} onChange={(e) => set({ time: e.target.value })} className={controlClass} />
        </FormField>
      ) : (
        <ReadOnlyField label="Entered by" value={user.name} />
      )}
    </div>
    </FormSection>
  );
}

function NotesBlock({ form, set, errors, descriptionLabel = 'Description', descriptionRequired = false }) {
  const { user } = useFinance();
  const uid = useId();
  return (
    <FormSection title="Notes">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <FormField label={descriptionLabel} htmlFor={`${uid}-desc`} required={descriptionRequired} error={fieldError(errors, 'description')}>
        <input id={`${uid}-desc`} value={form.description} onChange={(e) => set({ description: e.target.value })} className={controlClass + errorRing(fieldError(errors, 'description'))} maxLength={200} />
      </FormField>
      <FormField label="Remarks" htmlFor={`${uid}-rem`}>
        <input id={`${uid}-rem`} value={form.remarks} onChange={(e) => set({ remarks: e.target.value })} className={controlClass} maxLength={200} />
      </FormField>
      <AttachmentField value={form.attachment} onChange={(attachment) => set({ attachment })} />
      <ReadOnlyField label="Entered by" value={user.name} hint="Taken from the signed-in user." />
    </div>
    </FormSection>
  );
}

/**
 * Runs an operation on a copy of the books to show what posting would do,
 * without saving anything.
 */
function useDryRun() {
  const { state, actor } = useFinance();
  return (operation, input) => {
    try {
      const result = operation(state, { ...input, status: 'Posted', submissionKey: null }, actor);
      return { ok: true, before: computeBooks(state), after: computeBooks(result.state), record: result.record };
    } catch (error) {
      return { ok: false, errors: error.errors || [{ message: error.message }] };
    }
  };
}

function PreviewDialog({ preview, onClose, onPost, busy }) {
  const { fmt, state } = useFinance();
  if (!preview) return null;
  if (!preview.ok) {
    return (
      <Dialog title="Preview" onClose={onClose}>
        <FormErrors errors={preview.errors} />
      </Dialog>
    );
  }
  const { before, after, record } = preview;
  const rows = [
    ['Company cash', before.totals.currentCash, after.totals.currentCash],
    ['Total contribution to collect', before.totals.grossContributionReceivable, after.totals.grossContributionReceivable],
    ['Advances not yet returned', before.totals.outstandingAdvances, after.totals.outstandingAdvances],
    ['Money owed to parties', before.totals.totalCredits, after.totals.totalCredits],
    ['Receipts not yet split', before.totals.unallocatedReceipts, after.totals.unallocatedReceipts],
  ];
  const partyIds = [...new Set((record.allocations || []).map((a) => a.partyId))];
  return (
    <Dialog
      title={`Preview ${record.voucherNo}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className={buttonSecondary} onClick={onClose}>
            Back to form
          </button>
          {onPost && (
            <button type="button" className={buttonPrimary} disabled={busy} onClick={onPost}>
              <Send className="h-4 w-4" /> Save entry
            </button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        <p className="text-[13px] text-[#4B5563]">Nothing is saved until you press Save entry. This shows how the books would change.</p>
        <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
          <table className="w-full text-[13px]">
            <thead className="bg-[#F9FAFB] text-[12px] text-[#4B5563]">
              <tr>
                <th className="px-4 py-2 text-left font-semibold">Figure</th>
                <th className="px-4 py-2 text-right font-semibold">Before</th>
                <th className="px-4 py-2 text-right font-semibold">After</th>
                <th className="px-4 py-2 text-right font-semibold">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {rows.map(([label, b, a]) => (
                <tr key={label}>
                  <td className="px-4 py-2">{label}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{fmt.money(b)}</td>
                  <td className="px-4 py-2 text-right tabular-nums font-semibold">{fmt.money(a)}</td>
                  <td className={`px-4 py-2 text-right tabular-nums ${a > b ? 'text-[#047857]' : a < b ? 'text-[#B91C1C]' : 'text-[#6B7280]'}`}>{a === b ? '—' : `${a > b ? '+' : '−'}${fmt.money(Math.abs(sub(a, b)))}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {partyIds.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
            <table className="w-full text-[13px]">
              <thead className="bg-[#F9FAFB] text-[12px] text-[#4B5563]">
                <tr>
                  <th className="px-4 py-2 text-left font-semibold">Party</th>
                  <th className="px-4 py-2 text-right font-semibold">Contribution charged</th>
                  <th className="px-4 py-2 text-right font-semibold">Advance not yet returned</th>
                  <th className="px-4 py-2 text-right font-semibold">Money owed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {partyIds.map((id) => {
                  const b = before.parties.get(id);
                  const a = after.parties.get(id);
                  const cell = (x, y) => (x === y ? fmt.money(y) : `${fmt.money(x)} → ${fmt.money(y)}`);
                  return (
                    <tr key={id}>
                      <td className="px-4 py-2">{state.parties.find((p) => p.id === id)?.name}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{cell(maxMoney(b.contribution.outstanding, 0), maxMoney(a.contribution.outstanding, 0))}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{cell(maxMoney(b.advance.outstanding, 0), maxMoney(a.advance.outstanding, 0))}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-[#6D28D9]">{cell(b.totalCredit, a.totalCredit)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Dialog>
  );
}

function FormButtons({ busy, onDraft, onPost, onPostAnother, onPreview, onReset, onCancel, canDraft = true, postLabel = 'Save entry' }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 border-t border-[#E5E7EB] pt-5">
      <button type="button" className={buttonPrimary} disabled={busy} onClick={onPost}>
        <Send className="h-4 w-4" /> {busy ? 'Saving…' : postLabel}
      </button>
      {onPostAnother && (
        <button type="button" className={buttonSecondary} disabled={busy} onClick={onPostAnother}>
          <Plus className="h-4 w-4" /> {postLabel} and add another
        </button>
      )}
      {canDraft && onDraft && (
        <button type="button" className={buttonSecondary} disabled={busy} onClick={onDraft}>
          <Save className="h-4 w-4" /> Save draft
        </button>
      )}
      {onPreview && (
        <button type="button" className={buttonSecondary} disabled={busy} onClick={onPreview}>
          <Eye className="h-4 w-4" /> Preview
        </button>
      )}
      <button type="button" className={buttonSecondary} disabled={busy} onClick={onReset}>
        <RotateCcw className="h-4 w-4" /> Clear form
      </button>
      {onCancel && (
        <button type="button" className="ml-auto text-[13px] font-semibold text-[#6B7280] hover:text-[#111827]" onClick={onCancel}>
          Cancel
        </button>
      )}
    </div>
  );
}

function SavedNotice({ saved, onClose }) {
  const { navigate } = useFinance();
  if (!saved) return null;
  return (
    <Notice tone="success" title={saved.title} onClose={onClose}>
      {saved.body}{' '}
      {saved.txId && (
        <button type="button" className="font-semibold underline underline-offset-2" onClick={() => navigate('cash/all', { tx: saved.txId })}>
          View record
        </button>
      )}
    </Notice>
  );
}

/**
 * Wraps one operation with the submit guard, success / error state and
 * "add another". `build(status, key)` returns { operation, input } or throws.
 */
function useFormRunner({ build, describe, onReset }) {
  const { run, fmt } = useFinance();
  const { busy, submit, renew } = useSubmit();
  const [errors, setErrors] = useState([]);
  const [saved, setSaved] = useState(null);
  const go = (status, again = false) =>
    submit(async (key) => {
      setSaved(null);
      const { operation, input } = build(status);
      const result = run(operation, { ...input, status, submissionKey: key });
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      setErrors([]);
      renew();
      const r = result.record;
      setSaved({
        title: status === 'Draft' ? `Draft ${r.voucherNo} saved` : `${r.voucherNo} saved`,
        body: describe ? describe(r, fmt) : `${fmt.money(r.amount)} recorded.`,
        txId: r.id,
      });
      onReset({ keepDate: true });
    });
  return { busy, errors, setErrors, saved, setSaved, go };
}

/* ------------------------------------------------------------------ */
/* Quick Cash Entry / Cash Received / Cash Paid                        */
/* ------------------------------------------------------------------ */

const blankQuick = (direction, date) => ({
  voucherNo: '',
  date: date || todayIso(),
  time: nowTime(),
  direction,
  partyType: '',
  partyId: '',
  groupId: '',
  allocationMode: 'single',
  receiptCategory: 'contribution',
  paymentCategory: 'advance',
  amount: '',
  description: '',
  remarks: '',
  attachment: '',
  recoverable: 'yes',
  expectedReturnDate: '',
  settlementId: '',
  expenseCategory: '',
  payeeName: '',
  creditType: 'excess_contribution',
  advanceRef: '',
  purpose: '',
});

function QuickCashEntry({ fixedDirection, onSeveral }) {
  const { state, books, settings, can, navigate } = useFinance();
  const [form, setForm] = useState(() => blankQuick(fixedDirection));
  const [preview, setPreview] = useState(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const uid = useId();
  const dryRun = useDryRun();
  const direction = fixedDirection;
  const amount = amountOf(form.amount);
  const party = state.parties.find((p) => p.id === form.partyId);
  const summary = party ? books.parties.get(party.id) : null;
  const parties = state.parties.filter((p) => !form.partyType || p.type === form.partyType);
  const financialGroups = state.groups.filter((g) => g.type === 'financial');
  const approvedSettlements = (state.settlements || []).filter((s) => ['Approved', 'Partially Settled'].includes(s.status));

  const build = () => {
    const base = { ...form, amount: form.amount, recoverable: form.recoverable === 'yes' };
    if (direction === 'in') {
      if (form.allocationMode === 'group') {
        return { operation: svc.createCombinedReceipt, input: { ...base, category: 'contribution', groupId: form.groupId, allocations: [] } };
      }
      if (form.receiptCategory === 'advance_return') return { operation: svc.createAdvanceReturn, input: base };
      return { operation: svc.createCashReceipt, input: { ...base, category: form.receiptCategory } };
    }
    if (form.paymentCategory === 'settlement' && form.settlementId) {
      return { operation: svc.postSettlementPayment, input: { ...base, settlementId: form.settlementId, creditType: form.creditType } };
    }
    return { operation: svc.createCashPayment, input: { ...base, category: form.paymentCategory } };
  };
  const reset = ({ keepDate } = {}) => setForm((f) => blankQuick(fixedDirection, keepDate ? f.date : undefined));
  const { busy, errors, setErrors, saved, setSaved, go } = useFormRunner({
    build,
    onReset: reset,
    describe: (r, fmt) => `${fmt.money(r.amount)} ${r.direction === 'in' ? 'received' : 'paid'} — ${CATEGORY_LABELS[r.category] || r.category}.`,
  });

  const permitted = direction === 'in' ? can('createCashReceipt') : can('createCashPayment');

  // Conditional figures shown beside the form.
  let outstanding = null;
  let excess = 0;
  if (direction === 'in' && summary) {
    if (form.receiptCategory === 'contribution') {
      outstanding = maxMoney(summary.contribution.outstanding, 0);
      excess = maxMoney(sub(amount, outstanding), 0);
    } else if (form.receiptCategory === 'advance_return') {
      outstanding = maxMoney(summary.advance.outstanding, 0);
      excess = maxMoney(sub(amount, outstanding), 0);
    }
  }
  const availableCredit = summary ? summary.creditTotals[form.creditType] || 0 : 0;
  const ledgerCategory = direction === 'in'
    ? form.allocationMode === 'group'
      ? 'Group pool (not yet split)'
      : form.receiptCategory === 'contribution'
        ? 'Contribution account'
        : form.receiptCategory === 'advance_return'
          ? 'Advance account'
          : 'Company cash only'
    : form.paymentCategory === 'advance' && form.recoverable === 'yes'
      ? 'Advance account'
      : form.paymentCategory === 'refund' || form.paymentCategory === 'settlement'
        ? 'Money owed to party'
        : 'Company cash only (expense)';

  if (!permitted) {
    return <Notice tone="warning" title="You cannot record this">Ask the Admin for the “{direction === 'in' ? 'Create cash receipt' : 'Create cash payment'}” permission.</Notice>;
  }

  const showParty = direction === 'out' || form.allocationMode === 'single';

  return (
    <PageStack>
      <SavedNotice saved={saved} onClose={() => setSaved(null)} />
      <FormErrors errors={errors} />
      <Panel>
        <PanelHeader
          title={direction === 'in' ? 'Money came in' : 'Money went out'}
          description="Cash only. Each saved entry changes your cash in hand exactly once."
        />
        <PanelBody className="space-y-4">
          <VoucherHeader kindKey={direction === 'in' ? 'cashReceived' : 'cashPaid'} form={form} set={set} errors={errors} />

          <FormSection title="What is it for?">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <ReadOnlyField label="Type" value={direction === 'in' ? 'Money came in (cash in)' : 'Money went out (cash out)'} />
              {direction === 'in' ? (
                <FormField label="What is it for?" htmlFor={`${uid}-rc`} required error={fieldError(errors, 'category')}>
                  <select id={`${uid}-rc`} value={form.receiptCategory} onChange={(e) => set({ receiptCategory: e.target.value, allocationMode: e.target.value === 'contribution' ? form.allocationMode : 'single' })} className={controlClass}>
                    {RECEIPT_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              ) : (
                <FormField label="What is it for?" htmlFor={`${uid}-pc`} required error={fieldError(errors, 'category')}>
                  <select id={`${uid}-pc`} value={form.paymentCategory} onChange={(e) => set({ paymentCategory: e.target.value })} className={controlClass}>
                    {PAYMENT_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              )}
              <ReadOnlyField label="Goes to" value={ledgerCategory} />
              {direction === 'in' && form.receiptCategory === 'contribution' && (
                <FormField label="Who paid?" htmlFor={`${uid}-am`}>
                  <select id={`${uid}-am`} value={form.allocationMode} onChange={(e) => (e.target.value === 'split' ? onSeveral() : set({ allocationMode: e.target.value }))} className={controlClass}>
                    <option value="single">One party</option>
                    <option value="group">Whole group — split later</option>
                    {onSeveral && <option value="split">Several parties…</option>}
                  </select>
                </FormField>
              )}
            </div>
          </FormSection>

          <FormSection title={direction === 'in' ? 'Who paid and how much?' : 'Paid to whom and how much?'}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {form.allocationMode === 'group' && direction === 'in' ? (
                <FormField label="Group" htmlFor={`${uid}-g`} required error={fieldError(errors, 'groupId')} hint="Only shared-money groups can hold a receipt that is not yet split.">
                  <select id={`${uid}-g`} value={form.groupId} onChange={(e) => set({ groupId: e.target.value })} className={controlClass + errorRing(fieldError(errors, 'groupId'))}>
                    <option value="">Choose a group</option>
                    {financialGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              ) : (
                showParty && (
                  <>
                    <FormField label="Party type" htmlFor={`${uid}-pt`}>
                      <select id={`${uid}-pt`} value={form.partyType} onChange={(e) => set({ partyType: e.target.value, partyId: '' })} className={controlClass}>
                        <option value="">All types</option>
                        {PARTY_TYPES.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </FormField>
                    <FormField
                      label="Party"
                      htmlFor={`${uid}-p`}
                      required={!(direction === 'in' ? form.receiptCategory === 'other' : ['expense', 'other'].includes(form.paymentCategory))}
                      error={fieldError(errors, 'partyId')}
                      hint={direction === 'out' && ['expense', 'other'].includes(form.paymentCategory) ? 'Optional for expenses.' : party?.groupId ? `Group: ${state.groups.find((g) => g.id === party.groupId)?.name}` : undefined}
                    >
                      <PartySelect id={`${uid}-p`} value={form.partyId} onChange={(partyId) => set({ partyId, advanceRef: '' })} parties={parties} error={fieldError(errors, 'partyId')} />
                    </FormField>
                  </>
                )
              )}
              <FormField label="Amount (₹)" htmlFor={`${uid}-a`} required error={fieldError(errors, 'amount')}>
                <input id={`${uid}-a`} inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} placeholder="0.00" className={controlClass + errorRing(fieldError(errors, 'amount'))} />
              </FormField>
              {direction === 'out' && form.paymentCategory === 'expense' && (
                <>
                  <FormField label="Expense category" htmlFor={`${uid}-ec`}>
                    <select id={`${uid}-ec`} value={form.expenseCategory} onChange={(e) => set({ expenseCategory: e.target.value })} className={controlClass}>
                      <option value="">Choose</option>
                      {(settings.expenseCategories || []).map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </FormField>
                  {!form.partyId && (
                    <FormField label="Paid to" htmlFor={`${uid}-payee`} required error={fieldError(errors, 'payeeName')}>
                      <input id={`${uid}-payee`} value={form.payeeName} onChange={(e) => set({ payeeName: e.target.value })} className={controlClass + errorRing(fieldError(errors, 'payeeName'))} />
                    </FormField>
                  )}
                </>
              )}
            </div>

            {direction === 'out' && form.paymentCategory === 'advance' && (
              <div className="grid grid-cols-1 gap-4 border-t border-[#EEF0F2] pt-4 sm:grid-cols-2 lg:grid-cols-4">
                <FormField label="Will it be returned?" htmlFor={`${uid}-rec`} hint={form.recoverable === 'no' ? 'Recorded as an expense, not an advance.' : 'The party must return it.'}>
                  <select id={`${uid}-rec`} value={form.recoverable} onChange={(e) => set({ recoverable: e.target.value })} className={controlClass}>
                    <option value="yes">Yes — to be returned</option>
                    <option value="no">No — it is an expense</option>
                  </select>
                </FormField>
                {form.recoverable === 'yes' && (
                  <>
                    <FormField label="Return by" htmlFor={`${uid}-erd`}>
                      <input id={`${uid}-erd`} type="date" value={form.expectedReturnDate} onChange={(e) => set({ expectedReturnDate: e.target.value })} className={controlClass} />
                    </FormField>
                    <FormField label="Purpose" htmlFor={`${uid}-pur`}>
                      <select id={`${uid}-pur`} value={form.purpose} onChange={(e) => set({ purpose: e.target.value })} className={controlClass}>
                        <option value="">Choose</option>
                        {(settings.advancePurposes || []).map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </FormField>
                  </>
                )}
              </div>
            )}

            {direction === 'out' && (form.paymentCategory === 'refund' || form.paymentCategory === 'settlement') && (
              <div className="grid grid-cols-1 gap-4 border-t border-[#EEF0F2] pt-4 sm:grid-cols-2 lg:grid-cols-4">
                <FormField label="Which money is paid back?" htmlFor={`${uid}-ct`}>
                  <select id={`${uid}-ct`} value={form.creditType} onChange={(e) => set({ creditType: e.target.value })} className={controlClass}>
                    {CREDIT_TYPES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </FormField>
                <ReadOnlyField label="Money available" value={party ? <Money value={availableCredit} tone="credit" /> : 'Choose a party'} />
                {form.paymentCategory === 'settlement' && (
                  <FormField label="For settle-up" htmlFor={`${uid}-ls`} hint="Only approved settle-ups can be paid.">
                    <select id={`${uid}-ls`} value={form.settlementId} onChange={(e) => set({ settlementId: e.target.value, partyId: approvedSettlements.find((s) => s.id === e.target.value)?.partyId || form.partyId })} className={controlClass}>
                      <option value="">None</option>
                      {approvedSettlements.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.number} — {state.parties.find((p) => p.id === s.partyId)?.name}
                        </option>
                      ))}
                    </select>
                  </FormField>
                )}
              </div>
            )}

            {direction === 'in' && form.receiptCategory === 'advance_return' && summary && summary.advances.some((a) => a.outstanding > 0) && (
              <FormField label="Return against which advance? (optional)" htmlFor={`${uid}-ar`} hint="Applied to this advance first, then to the oldest.">
                <select id={`${uid}-ar`} value={form.advanceRef} onChange={(e) => set({ advanceRef: e.target.value })} className={controlClass}>
                  <option value="">Oldest first</option>
                  {summary.advances
                    .filter((a) => a.outstanding > 0)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.voucherNo} · {a.date} · balance left ₹{a.outstanding}
                      </option>
                    ))}
                </select>
              </FormField>
            )}

            {direction === 'in' && outstanding !== null && (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 sm:grid-cols-4">
                <Figure label={form.receiptCategory === 'contribution' ? 'Contribution unpaid now' : 'Advance not yet returned now'} value={<Money value={outstanding} tone="out" />} />
                <Figure label="Applied by this receipt" value={<Money value={minMoney(amount, outstanding)} />} />
                <Figure label="Unpaid after" value={<Money value={maxMoney(sub(outstanding, amount), 0)} />} />
                <Figure label="Extra kept with us" value={<Money value={excess} tone="credit" />} hint={excess > 0 ? (form.receiptCategory === 'contribution' ? 'Extra contribution paid' : 'Extra advance returned') : 'None'} />
              </div>
            )}
          </FormSection>

          <NotesBlock form={form} set={set} errors={errors} />

          <FormButtons
            busy={busy}
            onPost={() => go('Posted')}
            onPostAnother={() => go('Posted', true)}
            onDraft={() => go('Draft')}
            onPreview={() => setPreview(dryRun(build().operation, build().input))}
            onReset={() => {
              setErrors([]);
              reset();
            }}
            onCancel={() => navigate('cash/all')}
          />
        </PanelBody>
      </Panel>
      <PreviewDialog
        preview={preview}
        busy={busy}
        onClose={() => setPreview(null)}
        onPost={() => {
          setPreview(null);
          go('Posted');
        }}
      />
    </PageStack>
  );
}

/**
 * One page for every cash entry. Two choices decide the form: did money come
 * in or go out, and was it one party or several together. The forms below are
 * the same forms as before, so what gets saved does not change.
 */
export function CashEntryPage() {
  const { can, route } = useFinance();
  const allowedNow = {
    in: { one: can('createCashReceipt'), several: can('createCombinedReceipt') },
    out: { one: can('createCashPayment'), several: can('createCombinedPayment') },
  };
  const firstAllowed = () => {
    for (const type of ['in', 'out']) for (const who of ['one', 'several']) if (allowedNow[type][who]) return { type, who };
    return null;
  };
  const wanted = { type: route.params.type === 'out' ? 'out' : 'in', who: route.params.who === 'several' ? 'several' : 'one' };
  const [choice, setChoice] = useState(() => (allowedNow[wanted.type][wanted.who] ? wanted : firstAllowed()));
  if (!choice) {
    return <Notice tone="warning" title="You cannot record cash entries">Ask the Admin for a cash entry permission.</Notice>;
  }
  const pickType = (type) => setChoice({ type, who: allowedNow[type][choice.who] ? choice.who : allowedNow[type].one ? 'one' : 'several' });
  const pickWho = (who) => setChoice({ type: choice.type, who });
  const canSeveralIn = allowedNow.in.several;
  return (
    <PageStack>
      <Panel>
        <PanelHeader title="New cash entry" description="Choose what happened. The form below changes to match. Each saved entry changes your cash in hand once." />
        <PanelBody>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ChoiceGroup
              label="What happened?"
              value={choice.type}
              onChange={pickType}
              options={[
                { id: 'in', label: 'Money came in', hint: 'Cash received from a party', tone: 'in', disabled: !allowedNow.in.one && !allowedNow.in.several },
                { id: 'out', label: 'Money went out', hint: 'Cash paid to a party or for an expense', tone: 'out', disabled: !allowedNow.out.one && !allowedNow.out.several },
              ]}
            />
            <ChoiceGroup
              label="How many parties?"
              value={choice.who}
              onChange={pickWho}
              options={[
                { id: 'one', label: 'One party', hint: choice.type === 'in' ? 'One party paid you' : 'One party, or an expense with no party', disabled: !allowedNow[choice.type].one },
                { id: 'several', label: 'Several parties together', hint: choice.type === 'in' ? 'One amount from many parties' : 'One amount paid out to many parties', disabled: !allowedNow[choice.type].several },
              ]}
            />
          </div>
        </PanelBody>
      </Panel>
      {choice.who === 'one' && <QuickCashEntry key={`${choice.type}-one`} fixedDirection={choice.type} onSeveral={choice.type === 'in' && canSeveralIn ? () => pickWho('several') : undefined} />}
      {choice.type === 'in' && choice.who === 'several' && <CombinedReceiptForm key="in-several" />}
      {choice.type === 'out' && choice.who === 'several' && <CombinedPaymentForm key="out-several" />}
    </PageStack>
  );
}

function Figure({ label, value, hint }) {
  return (
    <div>
      <div className="text-[12px] text-[#6B7280]">{label}</div>
      <div className="mt-1 text-[16px] font-semibold">{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-[#6B7280]">{hint}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Combined receipt                                                    */
/* ------------------------------------------------------------------ */

const blankRow = () => ({ key: Math.random().toString(36).slice(2), partyId: '', amount: '', purpose: '', recoverable: 'yes', expectedReturnDate: '' });

function CombinedReceiptForm() {
  const { state, books, navigate } = useFinance();
  const uid = useId();
  const blank = (date) => ({ voucherNo: '', date: date || todayIso(), time: nowTime(), groupId: '', amount: '', payerDescription: '', category: 'contribution', allocationMode: 'manual', rows: [blankRow()], allocationNotes: '', description: '', remarks: '', attachment: '' });
  const [form, setForm] = useState(() => blank());
  const [preview, setPreview] = useState(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const dryRun = useDryRun();
  const group = state.groups.find((g) => g.id === form.groupId);
  const members = group ? state.parties.filter((p) => p.groupId === group.id && p.status !== 'Inactive') : [];
  const total = amountOf(form.amount);
  const allocated = sum(form.rows, (r) => amountOf(r.amount));
  const unallocated = sub(total, allocated);

  const applyMode = (mode) => {
    if (mode === 'saved' && group) {
      set({ allocationMode: mode, rows: members.length ? members.map((m) => ({ ...blankRow(), partyId: m.id })) : [blankRow()] });
    } else if (mode === 'pending') {
      set({ allocationMode: mode, rows: [] });
    } else if (mode === 'outstanding' && group) {
      // Split by what each member still owes, oldest first, up to the amount.
      let left = total;
      set({
        allocationMode: mode,
        rows: members.map((m) => {
          const owe = maxMoney(books.parties.get(m.id)?.contribution.outstanding || 0, 0);
          const take = minMoney(owe, maxMoney(left, 0));
          left = sub(left, take);
          return { ...blankRow(), partyId: m.id, amount: take ? String(take) : '' };
        }),
      });
    } else {
      set({ allocationMode: mode, rows: form.rows.length ? form.rows : [blankRow()] });
    }
  };

  const build = () => ({
    operation: svc.createCombinedReceipt,
    input: {
      ...form,
      allocations: form.rows.filter((r) => r.partyId || r.amount).map((r) => ({ partyId: r.partyId, amount: r.amount })),
    },
  });
  const reset = ({ keepDate } = {}) => setForm((f) => blank(keepDate ? f.date : undefined));
  const { busy, errors, setErrors, saved, setSaved, go } = useFormRunner({
    build,
    onReset: reset,
    describe: (r, fmt) => `${fmt.money(r.amount)} received in one amount; ${fmt.money(sum(r.allocations, (a) => a.amount))} allocated${r.groupId ? `, ${fmt.money(sub(r.amount, sum(r.allocations, (a) => a.amount)))} held against the group until split` : ''}. Cash was counted once.`,
  });

  return (
    <PageStack>
      <SavedNotice saved={saved} onClose={() => setSaved(null)} />
      <FormErrors errors={errors} />
      <Panel>
        <PanelHeader title="Money came in — several parties" description="One amount of cash received from several parties together. It adds to company cash once. Any part not yet split stays visible as a group receipt that is not yet split." />
        <PanelBody className="space-y-4">
          <VoucherHeader kindKey="cashReceived" form={form} set={set} errors={errors} idLabel="Entry ID" />
          <FormSection title="Who paid and how much?">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label="Group" htmlFor={`${uid}-g`} error={fieldError(errors, 'groupId')} hint="Needed if any part is not yet split.">
              <select id={`${uid}-g`} value={form.groupId} onChange={(e) => set({ groupId: e.target.value })} className={controlClass + errorRing(fieldError(errors, 'groupId'))}>
                <option value="">No group</option>
                {state.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.type === 'financial' ? 'financial' : 'reporting'})
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Total amount (₹)" htmlFor={`${uid}-a`} required error={fieldError(errors, 'amount')}>
              <input id={`${uid}-a`} inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} className={controlClass + errorRing(fieldError(errors, 'amount'))} placeholder="0.00" />
            </FormField>
            <FormField label="Who handed over the cash?" htmlFor={`${uid}-pd`} hint="A name or note. Optional.">
              <input id={`${uid}-pd`} value={form.payerDescription} onChange={(e) => set({ payerDescription: e.target.value })} className={controlClass} />
            </FormField>
            <FormField label="What is it for?" htmlFor={`${uid}-c`}>
              <select id={`${uid}-c`} value={form.category} onChange={(e) => set({ category: e.target.value })} className={controlClass}>
                {RECEIPT_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <FormField label="How to divide it" htmlFor={`${uid}-m`}>
              <select id={`${uid}-m`} value={form.allocationMode} onChange={(e) => applyMode(e.target.value)} className={controlClass}>
                <option value="manual">I will enter each share</option>
                <option value="saved" disabled={!group}>
                  Group members (I enter amounts)
                </option>
                <option value="outstanding" disabled={!group}>
                  By what each member owes
                </option>
                <option value="pending">Split later</option>
              </select>
            </FormField>
            <p className="max-w-xl pb-2 text-[12px] text-[#6B7280]">Partial split is allowed: the rest stays against the group. Split it later from Settle-up → Pending Money → Not yet split, without a second cash entry.</p>
          </div>

          <AllocationTable rows={form.rows} setRows={(rows) => set({ rows })} errors={errors} ledger="contribution" parties={group && form.allocationMode !== 'manual' ? members : state.parties} />

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 sm:grid-cols-3">
            <Figure label="Total split" value={<Money value={allocated} />} />
            <Figure label="Amount not yet split" value={<Money value={unallocated} tone={unallocated < 0 ? 'out' : unallocated > 0 ? 'pending' : undefined} />} hint={unallocated < 0 ? 'More split than received' : unallocated > 0 ? 'Held against the group' : 'Fully split'} />
            <Figure label="Company cash increases by" value={<Money value={total} tone="in" />} hint="Once, whatever the split" />
          </div>

          <FormField label="Notes about the split" htmlFor={`${uid}-an`}>
            <input id={`${uid}-an`} value={form.allocationNotes} onChange={(e) => set({ allocationNotes: e.target.value })} className={controlClass} />
          </FormField>
          </FormSection>
          <NotesBlock form={form} set={set} errors={errors} />
          <FormButtons
            busy={busy}
            onPost={() => go('Posted')}
            onPostAnother={() => go('Posted', true)}
            onDraft={() => go('Draft')}
            onPreview={() => setPreview(dryRun(build().operation, build().input))}
            onReset={() => {
              setErrors([]);
              reset();
            }}
            onCancel={() => navigate('cash/all')}
          />
        </PanelBody>
      </Panel>
      <PreviewDialog preview={preview} busy={busy} onClose={() => setPreview(null)} onPost={() => { setPreview(null); go('Posted'); }} />
    </PageStack>
  );
}

/** Rows of party + amount, with before / after balances for each party. */
function AllocationTable({ rows, setRows, errors, ledger, parties, showAdvanceFields = false }) {
  const { books, settings } = useFinance();
  const update = (key, patch) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const rowError = (i) => (errors || []).find((e) => e.field && e.field.startsWith(`allocations.${i}.`))?.message;
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
        <table className="w-full min-w-[720px] text-[13px]">
          <thead className="bg-[#F9FAFB] text-[12px] text-[#4B5563]">
            <tr>
              <th className="px-3 py-2 text-left font-semibold">Party</th>
              <th className="px-3 py-2 text-left font-semibold">Amount (₹)</th>
              {showAdvanceFields && <th className="px-3 py-2 text-left font-semibold">Purpose</th>}
              {showAdvanceFields && <th className="px-3 py-2 text-left font-semibold">Expected return</th>}
              <th className="px-3 py-2 text-right font-semibold">{ledger === 'advance' ? 'Advance before' : 'Balance before'}</th>
              <th className="px-3 py-2 text-right font-semibold">{ledger === 'advance' ? 'Advance after' : 'Balance after'}</th>
              {ledger === 'contribution' && <th className="px-3 py-2 text-right font-semibold">Extra paid</th>}
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3F4F6]">
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-[13px] text-[#6B7280]">
                  No rows. The whole amount will be held against the group.
                </td>
              </tr>
            )}
            {rows.map((r, i) => {
              const s = r.partyId ? books.parties.get(r.partyId) : null;
              const amt = amountOf(r.amount);
              const before = s ? maxMoney(ledger === 'advance' ? s.advance.outstanding : s.contribution.outstanding, 0) : 0;
              const after = ledger === 'advance' ? add(before, amt) : maxMoney(sub(before, amt), 0);
              const credit = ledger === 'contribution' ? maxMoney(sub(amt, before), 0) : 0;
              const err = rowError(i);
              return (
                <tr key={r.key} className={err ? 'bg-[#FEF2F2]' : ''}>
                  <td className="px-3 py-2">
                    <PartySelect value={r.partyId} onChange={(partyId) => update(r.key, { partyId })} parties={parties} />
                    {err && <div className="mt-1 text-[12px] text-[#B91C1C]">{err}</div>}
                  </td>
                  <td className="px-3 py-2">
                    <input aria-label={`Row ${i + 1} amount`} inputMode="decimal" value={r.amount} onChange={(e) => update(r.key, { amount: e.target.value })} className={controlClass} placeholder="0.00" />
                  </td>
                  {showAdvanceFields && (
                    <td className="px-3 py-2">
                      <select aria-label={`Row ${i + 1} purpose`} value={r.purpose} onChange={(e) => update(r.key, { purpose: e.target.value })} className={controlClass}>
                        <option value="">—</option>
                        {(settings.advancePurposes || []).map((p) => (
                          <option key={p}>{p}</option>
                        ))}
                      </select>
                    </td>
                  )}
                  {showAdvanceFields && (
                    <td className="px-3 py-2">
                      <input aria-label={`Row ${i + 1} expected return`} type="date" value={r.expectedReturnDate} onChange={(e) => update(r.key, { expectedReturnDate: e.target.value })} className={controlClass} />
                    </td>
                  )}
                  <td className="px-3 py-2 text-right tabular-nums">{s ? <Money value={before} /> : '—'}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{s ? <Money value={after} /> : '—'}</td>
                  {ledger === 'contribution' && <td className="px-3 py-2 text-right tabular-nums">{credit > 0 ? <Money value={credit} tone="credit" /> : '—'}</td>}
                  <td className="px-3 py-2 text-right">
                    <button type="button" aria-label={`Remove row ${i + 1}`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))} className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#B91C1C]">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button type="button" className={buttonSecondary} onClick={() => rows.length < 200 && setRows([...rows, blankRow()])} disabled={rows.length >= 200}>
        <Plus className="h-4 w-4" /> Add party
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Combined payment                                                    */
/* ------------------------------------------------------------------ */

function CombinedPaymentForm() {
  const { state, settings, navigate } = useFinance();
  const uid = useId();
  const blank = (date) => ({ voucherNo: '', date: date || todayIso(), time: nowTime(), amount: '', category: 'advance', recoverable: 'yes', expectedReturnDate: '', expenseCategory: '', creditType: 'excess_contribution', rows: [blankRow()], description: '', remarks: '', attachment: '' });
  const [form, setForm] = useState(() => blank());
  const [preview, setPreview] = useState(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const dryRun = useDryRun();
  const total = amountOf(form.amount);
  const allocated = sum(form.rows, (r) => amountOf(r.amount));
  const unallocated = sub(total, allocated);
  const isAdvance = form.category === 'advance' && form.recoverable === 'yes';
  const build = () => {
    const category = form.category === 'advance' && form.recoverable === 'no' ? 'expense' : form.category;
    return {
      operation: svc.createCombinedPayment,
      input: {
        ...form,
        category,
        expenseCategory: form.category === 'advance' && form.recoverable === 'no' ? 'Non-recoverable advance' : form.expenseCategory,
        allocations: form.rows
          .filter((r) => r.partyId || r.amount)
          .map((r) => ({ partyId: r.partyId, amount: r.amount, purpose: r.purpose, expectedReturnDate: r.expectedReturnDate || form.expectedReturnDate, creditType: form.creditType })),
      },
    };
  };
  const reset = ({ keepDate } = {}) => setForm((f) => blank(keepDate ? f.date : undefined));
  const { busy, errors, setErrors, saved, setSaved, go } = useFormRunner({ build, onReset: reset, describe: (r, fmt) => `${fmt.money(r.amount)} paid to ${r.allocations.length} parties. Each has its own ${r.category === 'advance' ? 'advance' : r.category} record.` });
  return (
    <PageStack>
      <SavedNotice saved={saved} onClose={() => setSaved(null)} />
      <FormErrors errors={errors} />
      <Panel>
        <PanelHeader title="Money went out — several parties" description="One amount of cash paid out to several parties. Every party gets its own advance or expense line; rows must add up to the total." />
        <PanelBody className="space-y-4">
          <VoucherHeader kindKey="cashPaid" form={form} set={set} errors={errors} idLabel="Entry ID" />
          <FormSection title="Paid to whom and how much?">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label="Total cash paid (₹)" htmlFor={`${uid}-a`} required error={fieldError(errors, 'amount')}>
              <input id={`${uid}-a`} inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} className={controlClass + errorRing(fieldError(errors, 'amount'))} placeholder="0.00" />
            </FormField>
            <FormField label="What is it for?" htmlFor={`${uid}-c`}>
              <select id={`${uid}-c`} value={form.category} onChange={(e) => set({ category: e.target.value })} className={controlClass}>
                {PAYMENT_CATEGORIES.filter((c) => c.id !== 'settlement').map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </FormField>
            {form.category === 'advance' && (
              <FormField label="Will it be returned?" htmlFor={`${uid}-r`}>
                <select id={`${uid}-r`} value={form.recoverable} onChange={(e) => set({ recoverable: e.target.value })} className={controlClass}>
                  <option value="yes">Yes — to be returned</option>
                  <option value="no">No — it is an expense</option>
                </select>
              </FormField>
            )}
            {isAdvance && (
              <FormField label="Return by" htmlFor={`${uid}-e`} hint="Used for rows without their own date.">
                <input id={`${uid}-e`} type="date" value={form.expectedReturnDate} onChange={(e) => set({ expectedReturnDate: e.target.value })} className={controlClass} />
              </FormField>
            )}
            {form.category === 'expense' && (
              <FormField label="Expense category" htmlFor={`${uid}-ec`}>
                <select id={`${uid}-ec`} value={form.expenseCategory} onChange={(e) => set({ expenseCategory: e.target.value })} className={controlClass}>
                  <option value="">Choose</option>
                  {(settings.expenseCategories || []).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </FormField>
            )}
            {form.category === 'refund' && (
              <FormField label="Which money is paid back?" htmlFor={`${uid}-ct`}>
                <select id={`${uid}-ct`} value={form.creditType} onChange={(e) => set({ creditType: e.target.value })} className={controlClass}>
                  {CREDIT_TYPES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
          </div>
          <AllocationTable rows={form.rows} setRows={(rows) => set({ rows })} errors={errors} ledger={isAdvance ? 'advance' : 'none'} parties={state.parties} showAdvanceFields={isAdvance} />
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 sm:grid-cols-3">
            <Figure label="Split total" value={<Money value={allocated} />} />
            <Figure label="Amount not yet split" value={<Money value={unallocated} tone={toPaise(unallocated) !== 0 ? 'out' : undefined} />} hint={toPaise(unallocated) !== 0 ? 'Must be zero to save' : 'Fully split'} />
            <Figure label="Company cash decreases by" value={<Money value={total} tone="out" />} />
          </div>
          </FormSection>
          <NotesBlock form={form} set={set} errors={errors} />
          <FormButtons busy={busy} onPost={() => go('Posted')} onPostAnother={() => go('Posted', true)} onDraft={() => go('Draft')} onPreview={() => setPreview(dryRun(build().operation, build().input))} onReset={() => { setErrors([]); reset(); }} onCancel={() => navigate('cash/all')} />
        </PanelBody>
      </Panel>
      <PreviewDialog preview={preview} busy={busy} onClose={() => setPreview(null)} onPost={() => { setPreview(null); go('Posted'); }} />
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Contribution due                                                    */
/* ------------------------------------------------------------------ */

export function ContributionDueForm() {
  const { state, settings, navigate } = useFinance();
  const uid = useId();
  const blank = (date) => ({ voucherNo: '', date: date || todayIso(), target: 'parties', groupId: '', contributionCategory: '', amount: '', dueDate: '', rows: [blankRow()], description: '', remarks: '', attachment: '' });
  const [form, setForm] = useState(() => blank());
  const [preview, setPreview] = useState(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const dryRun = useDryRun();
  const financial = state.groups.filter((g) => g.type === 'financial');
  const build = () => ({
    operation: svc.createContributionDue,
    input: form.target === 'group'
      ? { ...form, allocations: [], groupId: form.groupId }
      : { ...form, groupId: null, allocations: form.rows.filter((r) => r.partyId || r.amount).map((r) => ({ partyId: r.partyId, amount: r.amount })) },
  });
  const reset = ({ keepDate } = {}) => setForm((f) => blank(keepDate ? f.date : undefined));
  const { busy, errors, setErrors, saved, setSaved, go } = useFormRunner({ build, onReset: reset, describe: (r, fmt) => `${fmt.money(r.amount)} added to contribution to collect. Company cash did not change.` });
  const fillMembers = (groupId) => {
    const members = state.parties.filter((p) => p.groupId === groupId && p.status !== 'Inactive');
    set({ rows: members.length ? members.map((m) => ({ ...blankRow(), partyId: m.id })) : [blankRow()] });
  };
  return (
    <PageStack>
      <SavedNotice saved={saved} onClose={() => setSaved(null)} />
      <FormErrors errors={errors} />
      <Panel>
        <PanelHeader title="Add contribution charge" description="Records what parties owe, without receiving cash. It raises contribution to collect only; company cash is not touched." />
        <PanelBody className="space-y-4">
          <VoucherHeader kindKey="contributionDue" form={form} set={set} errors={errors} showTime={false} idLabel="Entry ID" />
          <FormSection title="Who is charged and how much?">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label="Charge to" htmlFor={`${uid}-t`}>
              <select id={`${uid}-t`} value={form.target} onChange={(e) => set({ target: e.target.value })} className={controlClass}>
                <option value="parties">Individual parties</option>
                <option value="group">A shared-money group</option>
              </select>
            </FormField>
            {form.target === 'group' ? (
              <>
                <FormField label="Shared-money group" htmlFor={`${uid}-g`} required error={fieldError(errors, 'groupId')}>
                  <select id={`${uid}-g`} value={form.groupId} onChange={(e) => set({ groupId: e.target.value })} className={controlClass + errorRing(fieldError(errors, 'groupId'))}>
                    <option value="">Choose a group</option>
                    {financial.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Amount to charge (₹)" htmlFor={`${uid}-a`} required error={fieldError(errors, 'amount')}>
                  <input id={`${uid}-a`} inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} className={controlClass + errorRing(fieldError(errors, 'amount'))} />
                </FormField>
              </>
            ) : (
              <FormField label="Fill from group" htmlFor={`${uid}-fg`} hint="Adds a row per member; you enter the amounts.">
                <select id={`${uid}-fg`} value="" onChange={(e) => e.target.value && fillMembers(e.target.value)} className={controlClass}>
                  <option value="">Choose a group</option>
                  {state.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
            <FormField label="Contribution category" htmlFor={`${uid}-cc`}>
              <select id={`${uid}-cc`} value={form.contributionCategory} onChange={(e) => set({ contributionCategory: e.target.value })} className={controlClass}>
                <option value="">Choose</option>
                {(settings.contributionCategories || []).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Pay by date" htmlFor={`${uid}-dd`}>
              <input id={`${uid}-dd`} type="date" value={form.dueDate} onChange={(e) => set({ dueDate: e.target.value })} className={controlClass} />
            </FormField>
          </div>
          {form.target === 'parties' && <AllocationTable rows={form.rows} setRows={(rows) => set({ rows })} errors={errors} ledger="due" parties={state.parties} />}
          </FormSection>
          <NotesBlock form={form} set={set} errors={errors} descriptionRequired />
          <FormButtons busy={busy} onPost={() => go('Posted')} onPostAnother={() => go('Posted', true)} onDraft={() => go('Draft')} onPreview={() => setPreview(dryRun(build().operation, build().input))} onReset={() => { setErrors([]); reset(); }} onCancel={() => navigate('ledgers/contribution')} />
        </PanelBody>
      </Panel>
      <PreviewDialog preview={preview} busy={busy} onClose={() => setPreview(null)} onPost={() => { setPreview(null); go('Posted'); }} />
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Give advance / advance return                                       */
/* ------------------------------------------------------------------ */

export function GiveAdvanceForm() {
  const { state, settings, navigate } = useFinance();
  const uid = useId();
  const blank = (date) => ({ voucherNo: '', date: date || todayIso(), time: nowTime(), partyId: '', amount: '', purpose: '', recoverable: 'yes', expectedReturnDate: '', description: '', remarks: '', attachment: '' });
  const [form, setForm] = useState(() => blank());
  const [preview, setPreview] = useState(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const dryRun = useDryRun();
  const party = state.parties.find((p) => p.id === form.partyId);
  const build = () =>
    form.recoverable === 'yes'
      ? { operation: svc.createAdvance, input: form }
      : { operation: svc.createCashPayment, input: { ...form, category: 'expense', expenseCategory: 'Non-recoverable advance' } };
  const reset = ({ keepDate } = {}) => setForm((f) => blank(keepDate ? f.date : undefined));
  const { busy, errors, setErrors, saved, setSaved, go } = useFormRunner({ build, onReset: reset, describe: (r, fmt) => `${fmt.money(r.amount)} paid out as ${r.category === 'advance' ? 'a recoverable advance' : 'a non-recoverable expense'}.` });
  const limit = party?.advanceLimit;
  return (
    <PageStack>
      <SavedNotice saved={saved} onClose={() => setSaved(null)} />
      <FormErrors errors={errors} />
      <Panel>
        <PanelHeader title="Give advance" description="Cash paid to a party that they are expected to return. It is tracked on the advance account, never mixed with contributions." />
        <PanelBody className="space-y-4">
          <VoucherHeader kindKey="cashPaid" form={form} set={set} errors={errors} idLabel="Entry ID" />
          <FormSection title="Who gets the advance and how much?">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label="Party" htmlFor={`${uid}-p`} required error={fieldError(errors, 'partyId')}>
              <PartySelect id={`${uid}-p`} value={form.partyId} onChange={(partyId) => set({ partyId })} parties={state.parties} error={fieldError(errors, 'partyId')} />
            </FormField>
            <FormField label="Amount (₹)" htmlFor={`${uid}-a`} required error={fieldError(errors, 'amount')} hint={limit ? `Advance limit for this party: ₹${limit}` : undefined}>
              <input id={`${uid}-a`} inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} className={controlClass + errorRing(fieldError(errors, 'amount'))} />
            </FormField>
            <FormField label="Purpose" htmlFor={`${uid}-pu`}>
              <select id={`${uid}-pu`} value={form.purpose} onChange={(e) => set({ purpose: e.target.value })} className={controlClass}>
                <option value="">Choose</option>
                {(settings.advancePurposes || []).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Will it be returned?" htmlFor={`${uid}-r`}>
              <select id={`${uid}-r`} value={form.recoverable} onChange={(e) => set({ recoverable: e.target.value })} className={controlClass}>
                <option value="yes">Yes — to be returned</option>
                <option value="no">No — it is an expense</option>
              </select>
            </FormField>
            {form.recoverable === 'yes' && (
              <FormField label="Return by" htmlFor={`${uid}-e`}>
                <input id={`${uid}-e`} type="date" value={form.expectedReturnDate} onChange={(e) => set({ expectedReturnDate: e.target.value })} className={controlClass} />
              </FormField>
            )}
          </div>
          {limit && amountOf(form.amount) > limit && <Notice tone="warning">This advance is above the party's advance limit of ₹{limit}.</Notice>}
          </FormSection>
          <NotesBlock form={form} set={set} errors={errors} />
          <FormButtons busy={busy} onPost={() => go('Posted')} onPostAnother={() => go('Posted', true)} onDraft={() => go('Draft')} onPreview={() => setPreview(dryRun(build().operation, build().input))} onReset={() => { setErrors([]); reset(); }} onCancel={() => navigate('advances/all')} />
        </PanelBody>
      </Panel>
      <PreviewDialog preview={preview} busy={busy} onClose={() => setPreview(null)} onPost={() => { setPreview(null); go('Posted'); }} />
    </PageStack>
  );
}

export function AdvanceReturnForm({ initialPartyId = '' }) {
  const { state, books, navigate } = useFinance();
  const uid = useId();
  const blank = (date) => ({ voucherNo: '', date: date || todayIso(), time: nowTime(), partyId: initialPartyId, advanceRef: '', amount: '', description: '', remarks: '', attachment: '' });
  const [form, setForm] = useState(() => blank());
  const [preview, setPreview] = useState(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const dryRun = useDryRun();
  const s = form.partyId ? books.parties.get(form.partyId) : null;
  const open = s ? s.advances.filter((a) => a.outstanding > 0) : [];
  const ref = s ? s.advances.find((a) => a.id === form.advanceRef) : null;
  const outstanding = s ? maxMoney(s.advance.outstanding, 0) : 0;
  const amount = amountOf(form.amount);
  const build = () => ({ operation: svc.createAdvanceReturn, input: form });
  const reset = ({ keepDate } = {}) => setForm((f) => blank(keepDate ? f.date : undefined));
  const { busy, errors, setErrors, saved, setSaved, go } = useFormRunner({ build, onReset: reset, describe: (r, fmt) => `${fmt.money(r.amount)} returned. Anything above the outstanding advance is kept as an excess advance return credit.` });
  const withParties = state.parties.filter((p) => (books.parties.get(p.id)?.advance.outstanding || 0) > 0 || p.id === form.partyId);
  return (
    <PageStack>
      <SavedNotice saved={saved} onClose={() => setSaved(null)} />
      <FormErrors errors={errors} />
      <Panel>
        <PanelHeader title="Take advance back" description="Cash returned against an advance. It reduces the advance, not contributions. A return above the outstanding advance becomes a separate credit." />
        <PanelBody className="space-y-4">
          <VoucherHeader kindKey="cashReceived" form={form} set={set} errors={errors} idLabel="Entry ID" />
          <FormSection title="Who returned it and how much?">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label="Party" htmlFor={`${uid}-p`} required error={fieldError(errors, 'partyId')} hint="Parties whose advance is not yet returned are listed.">
              <PartySelect id={`${uid}-p`} value={form.partyId} onChange={(partyId) => set({ partyId, advanceRef: '' })} parties={withParties.length ? withParties : state.parties} error={fieldError(errors, 'partyId')} />
            </FormField>
            <FormField label="Return against which advance?" htmlFor={`${uid}-r`}>
              <select id={`${uid}-r`} value={form.advanceRef} onChange={(e) => set({ advanceRef: e.target.value })} className={controlClass} disabled={!open.length}>
                <option value="">Oldest first</option>
                {open.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.voucherNo} · {a.date}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Return amount (₹)" htmlFor={`${uid}-a`} required error={fieldError(errors, 'amount')}>
              <input id={`${uid}-a`} inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} className={controlClass + errorRing(fieldError(errors, 'amount'))} />
            </FormField>
          </div>
          {s && (
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 lg:grid-cols-6">
              <Figure label="Original amount" value={<Money value={ref ? ref.given : add(s.advance.opening, s.advance.given)} />} />
              <Figure label="Previous returns" value={<Money value={ref ? ref.returned : s.advance.applied} />} />
              <Figure label="Balance left now" value={<Money value={ref ? ref.outstanding : outstanding} tone="out" />} />
              <Figure label="This return" value={<Money value={amount} tone="in" />} />
              <Figure label="Balance left after" value={<Money value={maxMoney(sub(outstanding, amount), 0)} />} />
              <Figure label="Extra amount" value={<Money value={maxMoney(sub(amount, outstanding), 0)} tone="credit" />} hint="Kept as extra advance returned" />
            </div>
          )}
          </FormSection>
          <NotesBlock form={form} set={set} errors={errors} />
          <FormButtons busy={busy} onPost={() => go('Posted')} onPostAnother={() => go('Posted', true)} onDraft={() => go('Draft')} onPreview={() => setPreview(dryRun(build().operation, build().input))} onReset={() => { setErrors([]); reset(); }} onCancel={() => navigate('advances/all')} />
        </PanelBody>
      </Panel>
      <PreviewDialog preview={preview} busy={busy} onClose={() => setPreview(null)} onPost={() => { setPreview(null); go('Posted'); }} />
    </PageStack>
  );
}

export const DirectionIcon = ({ direction }) =>
  direction === 'in' ? <ArrowDownLeft className="h-4 w-4 text-[#047857]" /> : direction === 'out' ? <ArrowUpRight className="h-4 w-4 text-[#B91C1C]" /> : null;

