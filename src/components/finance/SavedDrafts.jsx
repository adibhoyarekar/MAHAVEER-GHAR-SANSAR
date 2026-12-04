/**
 * Saved drafts from New Cash Entry. A draft never touched the books; opening
 * one loads it into the same form so it can be changed and then saved, saved
 * as a draft again, previewed or cleared.
 */
import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import { FormField, Money, NoAccess, Notice, PageStack, Panel, PanelBody, PanelHeader, Pill, Table, Td, Th, EmptyRow, buttonSecondary, controlClass } from './kit.jsx';

const CREATE_PERMS = ['createCashReceipt', 'createCashPayment', 'createCombinedReceipt', 'createCombinedPayment'];

function draftPerm(t) {
  const several = t.allocations.length > 1 || (t.direction === 'in' && Boolean(t.groupId) && t.allocations.length >= 1);
  return { in: { one: 'createCashReceipt', several: 'createCombinedReceipt' }, out: { one: 'createCashPayment', several: 'createCombinedPayment' } }[t.direction][several ? 'several' : 'one'];
}

export function SavedDraftsPage() {
  const { state, fmt, can, navigate, route } = useFinance();
  const [q, setQ] = useState('');
  if (!CREATE_PERMS.some((p) => can(p))) return <NoAccess />;

  const partyName = (id) => state.parties.find((p) => p.id === id)?.name || '';
  const whoOf = (t) => {
    if (t.allocations.length) return t.allocations.map((a) => partyName(a.partyId)).filter(Boolean).join(', ');
    if (t.groupId) return state.groups.find((g) => g.id === t.groupId)?.name || 'Group';
    return t.payeeName || 'Company';
  };
  const drafts = state.transactions
    .filter((t) => t.status === 'Draft' && (t.direction === 'in' || t.direction === 'out'))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const text = q.trim().toLowerCase();
  const list = drafts.filter((t) => !text || `${t.voucherNo} ${whoOf(t)} ${t.description} ${t.remarks}`.toLowerCase().includes(text));
  const savedNo = route.params.saved;

  return (
    <PageStack>
      {savedNo && (
        <Notice tone="success" title={route.params.as === 'Draft' ? `Draft ${savedNo} saved` : `${savedNo} saved`} onClose={() => navigate('drafts/list')} />
      )}
      <Panel>
        <PanelHeader title={`Saved drafts (${drafts.length})`} description="Entries you saved as a draft from New Cash Entry. A draft does not change any balance until it is saved as an entry." />
        <PanelBody className="space-y-4">
          <FormField label="Search" htmlFor="sd-q">
            <input id="sd-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Entry ID, party name or note" className={controlClass} />
          </FormField>
          <Table
            head={
              <>
                <Th mobile="wide">Entry ID</Th>
                <Th>Date</Th>
                <Th>Type</Th>
                <Th>Party / paid to</Th>
                <Th align="right">Amount</Th>
                <Th>Note</Th>
                <Th>Saved by</Th>
                <Th>Open</Th>
              </>
            }
          >
            {list.length === 0 && <EmptyRow colSpan={8}>{drafts.length ? 'No draft matches your search.' : 'No saved drafts yet. Use Save draft in New Cash Entry to keep an entry for later.'}</EmptyRow>}
            {list.map((t) => (
              <tr key={t.id} className="align-top">
                <Td className="font-semibold text-[#111827]">{t.voucherNo}</Td>
                <Td>{fmt.date(t.date)}</Td>
                <Td>
                  <Pill tone={t.direction === 'in' ? 'green' : 'red'}>{t.direction === 'in' ? 'Money in' : 'Money out'}</Pill>
                </Td>
                <Td>{whoOf(t)}</Td>
                <Td align="right">
                  <Money value={t.amount} tone={t.direction === 'in' ? 'in' : 'out'} strong />
                </Td>
                <Td>{t.description || t.remarks || '—'}</Td>
                <Td>{t.createdBy}</Td>
                <Td>
                  <button type="button" className={buttonSecondary} disabled={!can(draftPerm(t))} onClick={() => navigate('cash/new', { draft: t.id })} aria-label={`Edit draft ${t.voucherNo}`}>
                    <Pencil className="h-4 w-4" /> Edit
                  </button>
                </Td>
              </tr>
            ))}
          </Table>
        </PanelBody>
      </Panel>
    </PageStack>
  );
}
