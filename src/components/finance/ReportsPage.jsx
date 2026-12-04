/**
 * The twelve reports. Each report is a builder that turns the books and
 * the chosen filters into tables; the same tables are shown on screen and
 * sent to Excel, CSV, PDF and Print, so exports always match the screen.
 */
import { useMemo, useState } from 'react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import { cashForPeriod, dailyCashSummary, ledgerForPeriod, calculateSettlement, isLedgerEffective } from '../../finance/engine.js';
import { CATEGORY_LABELS, CREDIT_LABELS, monthLabel, monthKey, todayIso } from '../../finance/format.js';
import { add, maxMoney, sum } from '../../finance/money.js';
import { EmptyRow, ExportMenu, FilterPanel, FormField, PageStack, Panel, PanelHeader, Table, Td, Th, controlClass, partyNames, txStatus, usePartyMaps } from './kit.jsx';

export const REPORTS = {
  daily: { title: 'Daily report', needs: ['date'] },
  monthly: { title: 'Monthly report', needs: ['month'] },
  party: { title: 'Party report', needs: ['range', 'party'] },
  group: { title: 'Group report', needs: ['group'] },
  contribution: { title: 'Contribution report', needs: ['range'] },
  advance: { title: 'Advance report', needs: ['range'] },
  receipts: { title: 'Cash received report', needs: ['range', 'party'] },
  payments: { title: 'Cash paid report', needs: ['range', 'party'] },
  outstanding: { title: 'Balance left report', needs: [] },
  credit: { title: 'Money owed report', needs: [] },
  settlement: { title: 'Settle-up report', needs: ['range'] },
  audit: { title: 'Activity log report', needs: ['range'] },
};

const R = (label) => ({ label, align: 'right' });
const L = (label) => ({ label });

function cashRows(books, from, to, direction, partyId, fmt, parties, groups) {
  const list = cashForPeriod(books, from, to).entries.filter((e) => (direction === 'in' ? e.cashIn : e.cashOut) && (!partyId || e.tx.allocations.some((a) => a.partyId === partyId)));
  return {
    list,
    total: sum(list, (e) => (direction === 'in' ? e.cashIn : e.cashOut)),
    rows: list.map((e) => [fmt.date(e.tx.date), e.tx.voucherNo, partyNames(e.tx, parties, groups), CATEGORY_LABELS[e.tx.category] || e.tx.category, e.tx.description || '', fmt.money(direction === 'in' ? e.cashIn : e.cashOut), e.tx.createdBy || '', txStatus(e.tx)]),
  };
}

const cashColumns = (dir) => [L('Date'), L('Entry'), L(dir === 'in' ? 'Received from' : 'Paid to'), L('Category'), L('Description'), R('Amount'), L('Entered by'), L('Status')];

function buildReport(id, ctx) {
  const { state, books, fmt, f, parties, groups } = ctx;
  const t = books.totals;
  switch (id) {
    case 'daily': {
      const day = cashForPeriod(books, f.date, f.date);
      const rin = cashRows(books, f.date, f.date, 'in', '', fmt, parties, groups);
      const rout = cashRows(books, f.date, f.date, 'out', '', fmt, parties, groups);
      const closing = (state.dayClosings || []).find((d) => d.date === f.date);
      return [
        { title: `Cash on ${fmt.date(f.date)}`, columns: [L('Item'), R('Amount')], rows: [['Cash at start', fmt.money(day.opening)], ['Cash received', fmt.money(day.received)], ['Cash paid', fmt.money(day.paid)], ['Cash at end', fmt.money(day.closing)], ['Day status', closing ? `${closing.status} by ${closing.closedBy}` : 'Open']] },
        { title: 'Receipts', columns: cashColumns('in'), rows: rin.rows, totalRow: ['', '', '', '', 'Total', fmt.money(rin.total), '', ''] },
        { title: 'Payments', columns: cashColumns('out'), rows: rout.rows, totalRow: ['', '', '', '', 'Total', fmt.money(rout.total), '', ''] },
      ];
    }
    case 'monthly': {
      const from = `${f.month}-01`;
      const to = `${f.month}-31`;
      const p = cashForPeriod(books, from, to);
      const days = dailyCashSummary(books, from, to);
      const byCat = new Map();
      for (const e of p.entries) {
        const k = `${e.cashIn ? 'In' : 'Out'} · ${CATEGORY_LABELS[e.tx.category] || e.tx.category}`;
        byCat.set(k, add(byCat.get(k) || 0, e.cashIn || e.cashOut));
      }
      return [
        { title: `Summary — ${monthLabel(f.month)}`, columns: [L('Item'), R('Amount')], rows: [['Cash at start', fmt.money(p.opening)], ['Cash received', fmt.money(p.received)], ['Cash paid', fmt.money(p.paid)], ['Cash at end', fmt.money(p.closing)], ['Records', String(p.count)]] },
        { title: 'By category', columns: [L('Category'), R('Amount')], rows: [...byCat.entries()].map(([k, v]) => [k, fmt.money(v)]) },
        { title: 'By day', columns: [L('Date'), R('Opening'), R('Received'), R('Paid'), R('Closing')], rows: days.map((d) => [fmt.date(d.date), fmt.money(d.opening), fmt.money(d.received), fmt.money(d.paid), fmt.money(d.closing)]) },
      ];
    }
    case 'party': {
      if (!f.partyId) return [];
      const s = books.parties.get(f.partyId);
      const c = ledgerForPeriod(s, 'contribution', f.from, f.to);
      const a = ledgerForPeriod(s, 'advance', f.from, f.to);
      const pos = calculateSettlement(books, f.partyId);
      return [
        { title: `${s.party.name} (${s.party.code})`, columns: [L('Item'), R('Amount')], rows: [['Contribution unpaid at start of period', fmt.money(c.opening)], ['Contribution unpaid at end of period', fmt.money(maxMoney(c.closing, 0))], ['Advance at start of period', fmt.money(a.opening)], ['Advance at end of period', fmt.money(maxMoney(a.closing, 0))], ['Extra contribution paid', fmt.money(pos.contributionCredit)], ['Extra advance returned', fmt.money(pos.advanceReturnCredit)], ['Other amount', fmt.money(pos.otherCredit)], ['To collect', fmt.money(pos.amountToCollect)], ['To pay back', fmt.money(pos.amountToPay)]] },
        { title: 'Contribution account', columns: [L('Date'), L('Entry'), R('Charge'), R('Received'), R('Adjustment'), R('Balance created'), R('Remaining')], rows: c.rows.map((e) => [fmt.date(e.date), e.voucherNo, fmt.money(e.charge), fmt.money(e.received), fmt.money(e.adjustment), fmt.money(e.creditCreated), fmt.money(maxMoney(e.remaining, 0))]) },
        { title: 'Advance account', columns: [L('Date'), L('Entry'), R('Given'), R('Returned'), R('Applied'), R('Extra returned'), R('Outstanding')], rows: a.rows.map((e) => [fmt.date(e.date), e.voucherNo, fmt.money(e.given), fmt.money(e.returned), fmt.money(e.applied), fmt.money(e.excessCredit), fmt.money(maxMoney(e.outstanding, 0))]) },
        { title: 'Money owed', columns: [L('Date'), L('Type'), L('Source'), R('Original'), R('Used'), R('Refunded'), R('Available')], rows: s.credits.map((x) => [fmt.date(x.date), CREDIT_LABELS[x.type], x.sourceLabel, fmt.money(x.original), fmt.money(x.used), fmt.money(x.refunded), fmt.money(x.available)]) },
      ];
    }
    case 'group': {
      const list = f.groupId ? [books.groups.get(f.groupId)].filter(Boolean) : [...books.groups.values()];
      return list.map((g) => ({
        title: `${g.group.name} — ${g.group.type === 'financial' ? 'financial contribution group' : 'reporting group'}`,
        summary: [['Members', String(g.memberIds.length)], ['Group opening due', fmt.money(g.openingDue)], ['Group charges', fmt.money(g.charges)], ['Member outstanding', fmt.money(g.memberOutstanding)], ['Group receipts not yet split', fmt.money(g.unallocatedPool)], ['Group outstanding', fmt.money(g.outstanding)]],
        columns: [L('Code'), L('Member'), R('Contribution due'), R('Paid'), R('Outstanding'), R('Advance not yet returned'), R('Credit')],
        rows: g.memberIds.map((id) => {
          const s = books.parties.get(id);
          return [s.party.code, s.party.name, fmt.money(add(s.contribution.opening, s.contribution.charges)), fmt.money(s.contribution.received), fmt.money(maxMoney(s.contribution.outstanding, 0)), fmt.money(maxMoney(s.advance.outstanding, 0)), fmt.money(s.totalCredit)];
        }),
        totalRow: ['', 'Group outstanding', '', '', fmt.money(g.outstanding), '', ''],
      }));
    }
    case 'contribution': {
      const list = [...books.parties.values()].filter((s) => s.contribution.opening || s.contribution.charges || s.contribution.received);
      const rows = list.map((s) => {
        const p = ledgerForPeriod(s, 'contribution', f.from, f.to);
        return { s, p, charges: sum(p.rows, (e) => e.charge), received: sum(p.rows, (e) => e.received) };
      });
      return [
        { title: 'Totals', columns: [L('Item'), R('Amount')], rows: [['Total contribution to collect', fmt.money(t.grossContributionReceivable)], ['Extra contribution paid', fmt.money(t.contributionCredits)], ['Contribution to collect after extra paid', fmt.money(t.netContributionReceivable)], ['Group receipts not yet split', fmt.money(t.groupPoolTotal)]] },
        { title: 'By party', columns: [L('Code'), L('Party'), R('Opening'), R('Charges'), R('Received'), R('Still unpaid at end'), R('Credit')], rows: rows.map((r) => [r.s.party.code, r.s.party.name, fmt.money(r.p.opening), fmt.money(r.charges), fmt.money(r.received), fmt.money(maxMoney(r.p.closing, 0)), fmt.money(r.s.creditTotals.excess_contribution)]), totalRow: ['', 'Total', fmt.money(sum(rows, (r) => r.p.opening)), fmt.money(sum(rows, (r) => r.charges)), fmt.money(sum(rows, (r) => r.received)), fmt.money(sum(rows, (r) => maxMoney(r.p.closing, 0))), fmt.money(t.contributionCredits)] },
      ];
    }
    case 'advance': {
      const list = [];
      for (const s of books.parties.values()) for (const a of s.advances) if ((!f.from || a.date >= f.from) && (!f.to || a.date <= f.to)) list.push({ ...a, party: s.party });
      return [
        { title: 'Totals', columns: [L('Item'), R('Amount')], rows: [['Advances not yet returned', fmt.money(t.outstandingAdvances)], ['Extra advance returned', fmt.money(t.advanceReturnCredits)]] },
        { title: 'Advances', columns: [L('Entry'), L('Date'), L('Party'), L('Purpose'), L('Expected return'), R('Given'), R('Returned'), R('Outstanding'), L('Status')], rows: list.map((a) => [a.voucherNo, fmt.date(a.date), a.party.name, a.purpose || '', a.expectedReturnDate ? fmt.date(a.expectedReturnDate) : '', fmt.money(a.given), fmt.money(a.returned), fmt.money(maxMoney(a.outstanding, 0)), a.status]), totalRow: ['', '', 'Total', '', '', fmt.money(sum(list, (a) => a.given)), fmt.money(sum(list, (a) => a.returned)), fmt.money(sum(list, (a) => maxMoney(a.outstanding, 0))), ''] },
      ];
    }
    case 'receipts':
    case 'payments': {
      const dir = id === 'receipts' ? 'in' : 'out';
      const r = cashRows(books, f.from, f.to, dir, f.partyId, fmt, parties, groups);
      return [{ title: id === 'receipts' ? 'Cash received' : 'Cash paid', columns: cashColumns(dir), rows: r.rows, totalRow: ['', '', '', '', `Total (${r.list.length})`, fmt.money(r.total), '', ''] }];
    }
    case 'outstanding': {
      const list = [...books.parties.values()].filter((s) => s.contribution.outstanding > 0 || s.advance.outstanding > 0);
      const gs = [...books.groups.values()].filter((g) => g.group.type === 'financial' && g.outstanding > 0);
      return [
        { title: 'Party outstanding', columns: [L('Code'), L('Party'), L('Group'), R('Contribution due'), R('Advance not yet returned'), R('Total to collect')], rows: list.map((s) => [s.party.code, s.party.name, state.groups.find((g) => g.id === s.groupId)?.name || '', fmt.money(maxMoney(s.contribution.outstanding, 0)), fmt.money(maxMoney(s.advance.outstanding, 0)), fmt.money(add(maxMoney(s.contribution.outstanding, 0), maxMoney(s.advance.outstanding, 0)))]), totalRow: ['', 'Total', '', fmt.money(sum(list, (s) => maxMoney(s.contribution.outstanding, 0))), fmt.money(sum(list, (s) => maxMoney(s.advance.outstanding, 0))), ''] },
        { title: 'Shared-money groups (after receipts not yet split)', columns: [L('Group'), R('Member outstanding'), R('Unallocated receipts'), R('Group outstanding')], rows: gs.map((g) => [g.group.name, fmt.money(g.memberOutstanding), fmt.money(g.unallocatedPool), fmt.money(g.outstanding)]) },
      ];
    }
    case 'credit': {
      const list = [];
      for (const s of books.parties.values()) for (const c of s.credits) list.push({ ...c, party: s.party });
      return [{ title: 'Money owed to parties', columns: [L('Date'), L('Party'), L('Type'), L('Source'), R('Original'), R('Used'), R('Refunded'), R('Available'), L('Status')], rows: list.map((c) => [fmt.date(c.date), c.party.name, CREDIT_LABELS[c.type], c.sourceLabel, fmt.money(c.original), fmt.money(c.used), fmt.money(c.refunded), fmt.money(c.available), c.status]), totalRow: ['', 'Total', '', '', fmt.money(sum(list, (c) => c.original)), fmt.money(sum(list, (c) => c.used)), fmt.money(sum(list, (c) => c.refunded)), fmt.money(t.totalCredits), ''] }];
    }
    case 'settlement': {
      const list = (state.settlements || []).filter((s) => (!f.from || s.date >= f.from) && (!f.to || s.date <= f.to));
      const positions = [...books.parties.values()].map((s) => ({ s, pos: calculateSettlement(books, s.party.id) })).filter((x) => !x.pos.isSettled);
      return [
        { title: 'Current positions', columns: [L('Party'), R('Contribution to collect'), R('Advance to get back'), R('Money owed'), R('To collect'), R('To pay back')], rows: positions.map((x) => [x.s.party.name, fmt.money(x.pos.contributionReceivable), fmt.money(x.pos.advanceReceivable), fmt.money(x.pos.amountToPay), fmt.money(x.pos.amountToCollect), fmt.money(x.pos.amountToPay)]), totalRow: ['Total', '', '', '', fmt.money(sum(positions, (x) => x.pos.amountToCollect)), fmt.money(sum(positions, (x) => x.pos.amountToPay))] },
        { title: 'Settle-ups', columns: [L('Number'), L('Date'), L('Party'), R('To collect'), R('To pay'), L('Prepared by'), L('Approved by'), L('Status')], rows: list.map((s) => [s.number, fmt.date(s.date), parties.get(s.partyId)?.name || '', fmt.money(s.position.amountToCollect), fmt.money(s.position.amountToPay), s.preparedBy, s.approvedBy || '', s.status]) },
      ];
    }
    case 'audit': {
      const list = [...(state.audit || [])].filter((a) => (!f.from || a.at.slice(0, 10) >= f.from) && (!f.to || a.at.slice(0, 10) <= f.to)).reverse();
      return [{ title: 'Audit events', columns: [L('Date and time'), L('User'), L('Module'), L('Action'), L('Record'), L('Description'), L('Reason')], rows: list.map((a) => [fmt.dateTime(a.at), a.user, a.module, a.action, a.recordId || '', a.description || '', a.reason || '']) }];
    }
    default:
      return [];
  }
}

export function ReportPage({ report }) {
  const { state, books, fmt } = useFinance();
  const { parties, groups } = usePartyMaps();
  const def = REPORTS[report];
  const today = todayIso();
  const [f, setF] = useState({ date: today, month: monthKey(today), from: '', to: '', partyId: '', groupId: '' });
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const tables = useMemo(() => buildReport(report, { state, books, fmt, f, parties, groups }), [report, state, books, fmt, f, parties, groups]);
  const needs = def.needs;
  const filterLine = [needs.includes('date') && fmt.date(f.date), needs.includes('month') && monthLabel(f.month), f.from && `From ${fmt.date(f.from)}`, f.to && `To ${fmt.date(f.to)}`, f.partyId && parties.get(f.partyId)?.name, f.groupId && groups.get(f.groupId)?.name].filter(Boolean).join(' · ');
  return (
    <PageStack>
      {needs.length > 0 && (
        <FilterPanel>
          {needs.includes('date') && (
            <FormField label="Date" htmlFor="rp-date">
              <input id="rp-date" type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} className={controlClass} />
            </FormField>
          )}
          {needs.includes('month') && (
            <FormField label="Month" htmlFor="rp-month">
              <input id="rp-month" type="month" value={f.month} onChange={(e) => set({ month: e.target.value })} className={controlClass} />
            </FormField>
          )}
          {needs.includes('range') && (
            <>
              <FormField label="From" htmlFor="rp-from">
                <input id="rp-from" type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} className={controlClass} />
              </FormField>
              <FormField label="To" htmlFor="rp-to">
                <input id="rp-to" type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} className={controlClass} />
              </FormField>
            </>
          )}
          {needs.includes('party') && (
            <FormField label="Party" htmlFor="rp-party">
              <select id="rp-party" value={f.partyId} onChange={(e) => set({ partyId: e.target.value })} className={controlClass}>
                <option value="">{report === 'party' ? 'Choose a party' : 'All parties'}</option>
                {[...state.parties].sort((a, b) => a.name.localeCompare(b.name)).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </select>
            </FormField>
          )}
          {needs.includes('group') && (
            <FormField label="Group" htmlFor="rp-group">
              <select id="rp-group" value={f.groupId} onChange={(e) => set({ groupId: e.target.value })} className={controlClass}>
                <option value="">All groups</option>
                {state.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </FormField>
          )}
        </FilterPanel>
      )}
      <Panel>
        <PanelHeader title={def.title} description={filterLine || 'All records'} actions={<ExportMenu title={def.title} getTables={() => tables} filterLine={filterLine} />} />
        {tables.length === 0 ? (
          <div className="px-5 py-10 text-center text-[13px] text-[#6B7280]">{report === 'party' ? 'Choose a party to build the report.' : 'Nothing to report.'}</div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {tables.map((tb) => (
              <ReportTable key={tb.title} table={tb} />
            ))}
          </div>
        )}
      </Panel>
    </PageStack>
  );
}

export function ReportTable({ table }) {
  return (
    <div className="py-2">
      <h3 className="px-5 pt-3 text-[13px] font-semibold text-[#111827]">{table.title}</h3>
      {table.summary && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 px-5 py-3 text-[13px] sm:grid-cols-3">
          {table.summary.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-dashed border-[#E5E7EB] py-1">
              <dt className="text-[#4B5563]">{k}</dt>
              <dd className="font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <Table
        head={table.columns.map((c) => (
          <Th key={c.label} align={c.align}>
            {c.label}
          </Th>
        ))}
      >
        {table.rows.length === 0 ? (
          <EmptyRow colSpan={table.columns.length}>No rows.</EmptyRow>
        ) : (
          table.rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, j) => (
                <Td key={j} align={table.columns[j]?.align} className="tabular-nums">
                  {cell}
                </Td>
              ))}
            </tr>
          ))
        )}
        {table.totalRow && (
          <tr className="border-t-2 border-[#E5E7EB] bg-[#F9FAFB] font-semibold">
            {table.totalRow.map((cell, j) => (
              <Td key={j} align={table.columns[j]?.align}>
                {cell}
              </Td>
            ))}
          </tr>
        )}
      </Table>
    </div>
  );
}

export { isLedgerEffective };
