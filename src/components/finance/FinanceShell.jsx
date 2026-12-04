/**
 * The signed-in app: sidebar, header (global search, sync status, user),
 * and the page router. Pages the user may not open are hidden in the
 * sidebar and refused if opened by link.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, BookOpen, ChevronDown, Cloud, CloudOff, Download, HandCoins, HardDrive, LayoutGrid, LogOut, Menu, Plus, ReceiptText, Search, Undo2, Users, Wallet, X } from 'lucide-react';
import { NAV_SECTIONS, allowed, findPage } from '../../data/adminNavigation.js';
import { useFinance } from '../../finance/FinanceContext.jsx';
import { REPORTS } from './ReportsPage.jsx';
import { NoAccess, Notice, PageStack } from './kit.jsx';
import { Dashboard } from './Dashboard.jsx';
import { GroupsPage, PartiesList, PartyDetails, PartyForm } from './PartiesPage.jsx';
import { TransactionsPage } from './TransactionsPage.jsx';
import { CombinedPaymentForm, CombinedReceiptForm, ContributionDueForm, QuickCashEntry } from './TxForms.jsx';
import { AdvanceReturnPage, AdvancesPage, AllLedgers, GiveAdvancePage, LedgerByType, StatementPage } from './LedgerPages.jsx';
import { CollectionsPage, PartySettlementPage, RecoveriesPage, SettlementCreditsPage, SettlementDashboard, SettlementHistory, UnallocatedPage } from './SettlementPages.jsx';
import { CashAdjustmentsPage, CashBookPage, CompanyCashPage, DayClosingPage, DenominationCounter, VerificationPage } from './CashPages.jsx';
import { AdvanceVisualPage, AnalyticsOverview, ContributionVisualPage, CustomGroupPage, MoneyFlowPage, PartyVisualPage, SettlementVisualPage, TimelinePage } from './AnalyticsPages.jsx';
import { ReportPage } from './ReportsPage.jsx';
import { AuditPage, BackupPage, CategoriesPage, CompanySettingsPage, DataManagementPage, ImportExportPage, UsersPage, VoucherSettingsPage } from './AdminPages.jsx';

const PAGES = {
  'dashboard/overview': () => <Dashboard key="overview" />,
  'dashboard/summary': () => <Dashboard key="summary" view="summary" />,
  'dashboard/today': () => <Dashboard key="today" view="today" />,
  'parties/all': () => <PartiesList />,
  'parties/add': () => <PartyForm key="new" />,
  'parties/groups': () => <GroupsPage />,
  'parties/details': () => <PartyDetails />,
  'parties/import': () => <ImportExportPage />,
  'cash/all': () => <TransactionsPage key="all" />,
  'cash/quick': () => <QuickCashEntry key="quick" />,
  'cash/received': () => <QuickCashEntry key="in" fixedDirection="in" />,
  'cash/paid': () => <QuickCashEntry key="out" fixedDirection="out" />,
  'cash/combined-receipt': () => <CombinedReceiptForm />,
  'cash/combined-payment': () => <CombinedPaymentForm />,
  'cash/due': () => <ContributionDueForm />,
  'ledgers/all': () => <AllLedgers />,
  'ledgers/contribution': (r) => <LedgerByType key={`c-${r.params.id || ''}`} ledger="contribution" />,
  'ledgers/advance': (r) => <LedgerByType key={`a-${r.params.id || ''}`} ledger="advance" />,
  'ledgers/credit': (r) => <LedgerByType key={`r-${r.params.id || ''}`} ledger="credit" />,
  'ledgers/statement': () => <StatementPage />,
  'advances/all': () => <AdvancesPage key="all" />,
  'advances/give': () => <GiveAdvancePage />,
  'advances/return': () => <AdvanceReturnPage />,
  'advances/pending': () => <AdvancesPage key="pending" view="pending" />,
  'advances/history': () => <AdvancesPage key="history" view="history" />,
  'settlement/dashboard': () => <SettlementDashboard />,
  'settlement/party': (r) => <PartySettlementPage key={`${r.params.id || ''}-${r.params.settlement || ''}-${r.params.done || ''}`} />,
  'settlement/collections': () => <CollectionsPage />,
  'settlement/recoveries': () => <RecoveriesPage />,
  'settlement/credits': () => <SettlementCreditsPage />,
  'settlement/unallocated': () => <UnallocatedPage />,
  'settlement/history': (r) => <SettlementHistory key={r.params.status || 'all'} />,
  'cashmgmt/company': () => <CompanyCashPage />,
  'cashmgmt/book': (r) => <CashBookPage key={`${r.params.from || ''}-${r.params.to || ''}`} />,
  'cashmgmt/verify': () => <VerificationPage />,
  'cashmgmt/counter': () => <DenominationCounter record={false} />,
  'cashmgmt/closing': () => <DayClosingPage />,
  'cashmgmt/adjustments': () => <CashAdjustmentsPage />,
  'visual/overview': () => <AnalyticsOverview />,
  'visual/money-flow': () => <MoneyFlowPage />,
  'visual/party': () => <PartyVisualPage />,
  'visual/custom': (r) => <CustomGroupPage key={r.params.group || 'custom'} />,
  'visual/contribution': () => <ContributionVisualPage />,
  'visual/advance': () => <AdvanceVisualPage />,
  'visual/timeline': () => <TimelinePage />,
  'visual/settlement': () => <SettlementVisualPage />,
  ...Object.fromEntries(Object.keys(REPORTS).map((id) => [`reports/${id}`, () => <ReportPage key={id} report={id} />])),
  'admin/users': () => <UsersPage />,
  'admin/company': () => <CompanySettingsPage />,
  'admin/vouchers': () => <VoucherSettingsPage />,
  'admin/categories': () => <CategoriesPage />,
  'admin/import-export': () => <ImportExportPage />,
  'admin/backup': () => <BackupPage />,
  'admin/audit': () => <AuditPage />,
  'admin/data': () => <DataManagementPage />,
};

/** Pages reached by link only (not in the sidebar). */
const HIDDEN = {
  'parties/edit': { title: 'Edit party', section: 'Party Management', perm: 'editParty', render: (r) => <PartyForm key={r.params.id} partyId={r.params.id} /> },
};

export function FinanceShell({ onSignOut, installPrompt, onInstallClick }) {
  const { route, navigate, can, user, access } = useFinance();
  const [mobileOpen, setMobileOpen] = useState(false);
  // Close the phone menu whenever the page changes, and on Escape.
  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo(0, 0);
  }, [route.path]);
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setMobileOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);
  const found = findPage(route.path);
  const hidden = HIDDEN[route.path];

  let title = 'Page not found';
  let sectionLabel = '';
  let body = (
    <Notice tone="info" title="This page does not exist">
      <button type="button" className="font-semibold underline" onClick={() => navigate('dashboard/overview')}>
        Go to the dashboard
      </button>
    </Notice>
  );
  if (found) {
    title = found.page.label;
    sectionLabel = found.section.label;
    body = allowed(found.page, can) ? PAGES[route.path](route) : <NoAccess />;
  } else if (hidden) {
    title = hidden.title;
    sectionLabel = hidden.section;
    body = can(hidden.perm) ? hidden.render(route) : <NoAccess />;
  }

  useEffect(() => {
    document.title = `${title} · LedgerFlow`;
  }, [title]);

  return (
    <div className="flex min-h-screen bg-[#F6F7F5]">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} onSignOut={onSignOut} user={user} access={access} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header title={title} section={sectionLabel} onMenu={() => setMobileOpen(true)} installPrompt={installPrompt} onInstallClick={onInstallClick} />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-3 py-4 sm:px-6 sm:py-5 lg:px-8">
          <PageStack>{body}</PageStack>
        </main>
        <footer className="px-6 pb-24 text-center text-[11px] text-[#9CA3AF] lg:pb-5">Development build: books and permissions are stored in this browser and are not a secure production accounting system.</footer>
      </div>
      <TabBar current={route.path} onMore={() => setMobileOpen(true)} />
    </div>
  );
}

function Sidebar({ mobileOpen, onClose, onSignOut, user, access }) {
  const { route, navigate, can } = useFinance();
  const current = route.path.split('/')[0];
  const [open, setOpen] = useState(() => new Set([current]));
  useEffect(() => {
    setOpen((s) => (s.has(current) ? s : new Set([...s, current])));
  }, [current]);
  const sections = NAV_SECTIONS.map((s) => ({ ...s, pages: s.pages.filter((p) => allowed(p, can)) })).filter((s) => s.pages.length);
  const go = (path) => {
    navigate(path);
    onClose();
  };
  const initials = (user.name || user.email).split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  // A hairline before these sections groups the menu: daily work, then
  // cash and insight, then administration.
  const startsGroup = new Set(['cashmgmt', 'admin']);
  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={onClose} aria-hidden="true" />}
      <aside aria-label="Main navigation" className={`fixed inset-y-0 left-0 z-40 flex w-[288px] max-w-[86vw] shrink-0 flex-col bg-[#0F3D2E] text-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:w-[264px] lg:max-w-none lg:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-between px-5 pb-4 pt-5">
          <div className="flex items-center gap-3">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#0F3D2E]" aria-hidden="true">
              <span className="font-display text-lg font-extrabold tracking-tight">L</span>
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            </div>
            <div className="leading-tight">
              <div className="font-display text-[17px] font-bold tracking-tight">LedgerFlow</div>
              <div className="text-[11.5px] text-white/60">Cash books</div>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close navigation menu" className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white lg:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4 [scrollbar-color:rgba(255,255,255,0.2)_transparent] [scrollbar-width:thin]">
          {sections.map((s) => {
            const Icon = s.icon;
            const isOpen = open.has(s.id);
            const active = current === s.id;
            return (
              <div key={s.id} className={startsGroup.has(s.id) ? 'mt-2 border-t border-white/10 pt-2' : ''}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen((x) => { const n = new Set(x); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })}
                  className={`group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-[13.5px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${active ? 'text-white' : 'text-white/75 hover:bg-white/[0.06] hover:text-white'}`}
                >
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${active ? 'bg-white text-[#0F3D2E]' : 'bg-white/[0.08] text-white/80 group-hover:bg-white/[0.12]'}`}>
                    <Icon className="h-[17px] w-[17px]" />
                  </span>
                  <span className="flex-1 truncate">{s.label}</span>
                  <ChevronDown className={`h-4 w-4 text-white/40 transition ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <ul className="mb-1.5 ml-[23px] mt-0.5 border-l border-white/15 pl-3">
                    {s.pages.map((p) => {
                      const path = `${s.id}/${p.id}`;
                      const on = route.path === path;
                      return (
                        <li key={p.id} className="relative">
                          {on && <span className="absolute -left-[16.5px] top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-[#34D399] ring-4 ring-[#0F3D2E]" aria-hidden="true" />}
                          <a
                            href={`#/${path}`}
                            onClick={(e) => { e.preventDefault(); go(path); }}
                            aria-current={on ? 'page' : undefined}
                            className={`block rounded-lg px-2.5 py-1.5 text-[13px] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${on ? 'bg-white/[0.12] font-semibold text-white' : 'text-white/65 hover:bg-white/[0.06] hover:text-white'}`}
                          >
                            {p.label}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.07] px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-xs font-bold text-[#0F3D2E]">{initials}</div>
              <div className="min-w-0 leading-tight">
                <div className="truncate text-[13px] font-semibold">{user.name}</div>
                <div className="truncate text-[11.5px] text-white/60">{access.isAdmin ? 'Admin' : access.user?.role || 'User'}</div>
              </div>
            </div>
            <button type="button" onClick={onSignOut} title="Sign out" aria-label="Sign out" className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

function SyncChip() {
  const { sync, retrySync } = useFinance();
  const [show, setShow] = useState(false);
  const Icon = sync.mode === 'shared-dev' ? Cloud : sync.mode === 'error' ? CloudOff : HardDrive;
  const label = sync.mode === 'shared-dev' ? 'Dev sync' : sync.mode === 'error' ? 'Not synced' : sync.mode === 'checking' ? 'Checking…' : 'This browser only';
  const tone = sync.mode === 'error' ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C]' : sync.mode === 'shared-dev' ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]' : 'border-[#E5E7EB] bg-white text-[#4B5563]';
  return (
    <div className="relative">
      <button type="button" onClick={() => setShow((x) => !x)} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-semibold ${tone}`}>
        <Icon className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{label}</span>
      </button>
      {show && (
        <div className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-[#E5E7EB] bg-white p-3 text-[12px] text-[#374151] shadow-lg">
          <p>{sync.message}</p>
          <p className="mt-2 text-[#6B7280]">Records are saved in this browser’s storage. The development sync server only exists when running the app locally; a deployed site does not share data between users or devices.</p>
          {sync.mode === 'error' && (
            <button type="button" className="mt-2 font-semibold text-[#0F3D2E] underline" onClick={retrySync}>
              Retry sync
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Header({ title, section, onMenu, installPrompt, onInstallClick }) {
  return (
    <header className="sticky top-0 z-20 border-b border-[#E5E7EB] bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1400px] items-center gap-2 px-4 py-2.5 sm:gap-3 sm:px-6 sm:py-3 lg:px-8">
        <button type="button" onClick={onMenu} aria-label="Open navigation menu" className="hidden rounded-lg p-2 text-[#374151] hover:bg-[#F3F4F6] sm:block lg:hidden">
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          {section && <div className="truncate text-[11px] font-medium text-[#6B7280]">{section}</div>}
          <h1 className="font-display truncate text-[17px] font-bold text-[#111827]">{title}</h1>
        </div>
        <GlobalSearch />
        <SyncChip />
        {installPrompt && (
          <button type="button" onClick={onInstallClick} className="hidden items-center gap-1.5 rounded-full border border-[#D1D5DB] bg-white px-3 py-1 text-[12px] font-semibold text-[#0F3D2E] sm:inline-flex">
            <Download className="h-3.5 w-3.5" /> Install
          </button>
        )}
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Global search                                                       */
/* ------------------------------------------------------------------ */

function GlobalSearch() {
  const { state, books, navigate, fmt, can } = useFinance();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
        setTimeout(() => ref.current?.focus(), 0);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const results = useMemo(() => searchAll(q, state, books, fmt, can), [q, state, books, fmt, can]);
  const pick = (r) => {
    navigate(r.path, r.params);
    setOpen(false);
    setQ('');
  };
  const total = results.reduce((a, g) => a + g.items.length, 0);
  return (
    <div className="relative">
      <button type="button" onClick={() => { setOpen(true); setTimeout(() => ref.current?.focus(), 0); }} aria-label="Search" className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-[13px] text-[#6B7280] hover:border-[#D1D5DB]">
        <Search className="h-4 w-4" />
        <span className="hidden md:inline">Search</span>
        <kbd className="hidden rounded border border-[#E5E7EB] bg-white px-1 text-[10px] md:inline">Ctrl K</kbd>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 px-4 pt-[10vh]" onClick={() => setOpen(false)}>
          <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Search everything">
            <div className="flex items-center gap-2 border-b border-[#E5E7EB] px-4">
              <Search className="h-4 w-4 text-[#6B7280]" />
              <input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Party, code, group, voucher, transaction ID, settlement, description…" aria-label="Search everything" className="w-full py-3.5 text-[14px] outline-none" />
              <button type="button" aria-label="Close search" onClick={() => setOpen(false)} className="text-[#6B7280]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto py-2">
              {q.trim().length < 1 ? (
                <p className="px-4 py-6 text-center text-[13px] text-[#6B7280]">Type to search parties, groups, vouchers, advances, settlements and reports.</p>
              ) : total === 0 ? (
                <p className="px-4 py-6 text-center text-[13px] text-[#6B7280]">Nothing matches “{q}”.</p>
              ) : (
                results.map((g) =>
                  g.items.length ? (
                    <div key={g.label} className="px-2 pb-2">
                      <div className="px-2 py-1 text-[11px] font-semibold text-[#6B7280]">
                        {g.label} ({g.items.length})
                      </div>
                      {g.items.slice(0, 8).map((r) => (
                        <button key={r.key} type="button" onClick={() => pick(r)} className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left hover:bg-[#F3F4F6]">
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-medium text-[#111827]">{r.title}</span>
                            {r.sub && <span className="block truncate text-[12px] text-[#6B7280]">{r.sub}</span>}
                          </span>
                          {r.right && <span className="shrink-0 text-[12px] tabular-nums text-[#374151]">{r.right}</span>}
                        </button>
                      ))}
                    </div>
                  ) : null
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function searchAll(query, state, books, fmt, can) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const has = (...v) => v.filter(Boolean).join(' ').toLowerCase().includes(q);
  const pname = new Map(state.parties.map((p) => [p.id, p.name]));
  const groups = { Parties: [], Transactions: [], Groups: [], Advances: [], Settlements: [], Reports: [] };
  if (can('viewParties')) {
    for (const p of state.parties) if (has(p.name, p.code, p.mobile, p.email, p.city)) groups.Parties.push({ key: p.id, title: `${p.name} (${p.code})`, sub: [p.type, p.city, p.status].filter(Boolean).join(' · '), path: 'parties/details', params: { id: p.id } });
    for (const g of state.groups) if (has(g.name, g.code, g.description)) groups.Groups.push({ key: g.id, title: g.name, sub: g.type === 'financial' ? 'Financial contribution group' : 'Reporting group', path: 'visual/custom', params: { group: g.id } });
  }
  if (can('viewTransactions')) {
    for (const t of state.transactions) {
      const names = (t.allocations || []).map((a) => pname.get(a.partyId)).join(' ');
      if (has(t.voucherNo, t.id, t.description, t.remarks, t.reference, t.payeeName, names)) groups.Transactions.push({ key: t.id, title: `${t.voucherNo} · ${t.description || t.category}`, sub: `${fmt.date(t.date)} · ${names || t.payeeName || '—'}`, right: fmt.money(t.amount), path: 'cash/all', params: { tx: t.id } });
    }
    for (const s of books.parties.values())
      for (const a of s.advances)
        if (has(a.voucherNo, a.purpose, s.party.name)) groups.Advances.push({ key: a.id, title: `${a.voucherNo} · ${s.party.name}`, sub: `${a.purpose || 'Advance'} · ${a.status}`, right: fmt.money(a.outstanding), path: 'ledgers/advance', params: { id: s.party.id } });
  }
  if (can('viewSettlement')) {
    for (const s of state.settlements || []) if (has(s.number, s.id, pname.get(s.partyId), s.notes)) groups.Settlements.push({ key: s.id, title: `${s.number} · ${pname.get(s.partyId) || ''}`, sub: s.status, path: 'settlement/party', params: { settlement: s.id } });
  }
  if (can('viewReports')) {
    for (const [id, r] of Object.entries(REPORTS)) if (has(r.title)) groups.Reports.push({ key: id, title: r.title, path: `reports/${id}`, params: {} });
  }
  return Object.entries(groups).map(([label, items]) => ({ label, items }));
}

/* ------------------------------------------------------------------ */
/* Phone tab bar                                                       */
/* ------------------------------------------------------------------ */

const TABS = [
  { path: 'dashboard/overview', section: 'dashboard', label: 'Home', icon: LayoutGrid },
  { path: 'parties/all', section: 'parties', label: 'Parties', icon: Users },
  { add: true, label: 'New entry', icon: Plus },
  { path: 'cashmgmt/book', section: 'cashmgmt', label: 'Cash book', icon: BookOpen },
];

const NEW_ENTRIES = [
  { path: 'cash/received', label: 'Cash received', hint: 'From a party', icon: ArrowDownLeft, tone: 'text-[#047857] bg-[#ECFDF5]' },
  { path: 'cash/paid', label: 'Cash paid', hint: 'To a party or an expense', icon: ArrowUpRight, tone: 'text-[#B91C1C] bg-[#FEF2F2]' },
  { path: 'advances/give', label: 'Give advance', hint: 'Cash out, to be returned', icon: HandCoins, tone: 'text-[#C2410C] bg-[#FFF7ED]' },
  { path: 'advances/return', label: 'Advance return', hint: 'Cash back from a party', icon: Undo2, tone: 'text-[#047857] bg-[#ECFDF5]' },
  { path: 'cash/combined-receipt', label: 'Combined receipt', hint: 'One amount from several parties', icon: Wallet, tone: 'text-[#0F3D2E] bg-[#0F3D2E]/8' },
  { path: 'cash/due', label: 'Contribution due', hint: 'Record what parties owe', icon: ReceiptText, tone: 'text-[#6D28D9] bg-[#F5F3FF]' },
];

function TabBar({ current, onMore }) {
  const { navigate, can } = useFinance();
  const [sheet, setSheet] = useState(false);
  const section = current.split('/')[0];
  const entries = NEW_ENTRIES.filter((e) => {
    const f = findPage(e.path);
    return f && allowed(f.page, can);
  });
  const go = (path) => {
    setSheet(false);
    navigate(path);
  };
  useEffect(() => {
    if (!sheet) return undefined;
    const onKey = (e) => e.key === 'Escape' && setSheet(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet]);

  return (
    <>
      {sheet && (
        <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setSheet(false)} aria-hidden="true" />
      )}
      {sheet && (
        <div role="dialog" aria-label="New entry" className="fixed inset-x-0 bottom-0 z-50 rounded-t-3xl bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl lg:hidden">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#D1D5DB]" />
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="font-display text-[16px] font-bold text-[#111827]">New entry</h2>
            <button type="button" onClick={() => setSheet(false)} aria-label="Close" className="rounded-full p-1.5 text-[#6B7280] hover:bg-[#F3F4F6]">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {entries.map((e) => (
              <button key={e.path} type="button" onClick={() => go(e.path)} className="flex flex-col items-start gap-2 rounded-2xl border border-[#E5E7EB] p-3 text-left active:bg-[#F9FAFB]">
                <span className={`rounded-xl p-2 ${e.tone}`}>
                  <e.icon className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-[13px] font-semibold text-[#111827]">{e.label}</span>
                  <span className="block text-[11.5px] leading-snug text-[#6B7280]">{e.hint}</span>
                </span>
              </button>
            ))}
            {entries.length === 0 && <p className="col-span-2 py-6 text-center text-[13px] text-[#6B7280]">Your access does not include making entries.</p>}
          </div>
        </div>
      )}
      <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E7EB] bg-white/95 backdrop-blur lg:hidden">
        <div className="lf-safe-bottom mx-auto grid max-w-md grid-cols-5">
          {TABS.map((t) => {
            if (t.add) {
              return (
                <div key="add" className="flex justify-center">
                  <button type="button" onClick={() => setSheet(true)} aria-label="New entry" aria-expanded={sheet} className="-mt-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F3D2E] text-white shadow-lg shadow-[#0F3D2E]/30 ring-4 ring-[#F6F7F5] active:scale-95">
                    <Plus className="h-6 w-6" />
                  </button>
                </div>
              );
            }
            const f = findPage(t.path);
            const ok = f && allowed(f.page, can);
            const active = section === t.section;
            return (
              <button
                key={t.path}
                type="button"
                disabled={!ok}
                onClick={() => navigate(t.path)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-semibold disabled:opacity-30 ${active ? 'text-[#0F3D2E]' : 'text-[#6B7280]'}`}
              >
                <t.icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : ''}`} />
                {t.label}
              </button>
            );
          })}
          <button type="button" onClick={onMore} className="flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-semibold text-[#6B7280]">
            <Menu className="h-5 w-5" />
            More
          </button>
        </div>
      </nav>
    </>
  );
}
