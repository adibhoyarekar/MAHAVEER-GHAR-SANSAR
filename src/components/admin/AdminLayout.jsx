import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { ADMIN_NAV_GROUPS } from '../../data/adminNavigation';
import {
  generateNextPartyCode,
  loadAllTransactions,
  loadParties,
  loadVouchers,
  recalculatePartyClosing,
  saveAllTransactions,
  saveParties,
  saveVouchers,
  VOUCHER_TYPES,
} from '../../utils/partyStorage';
import {
  loadAccessRequests,
  loadTeamMembers,
  saveAccessRequests,
  saveTeamMembers,
} from '../../utils/userStorage';
import {
  loadBackupMeta,
  loadSettings,
  saveBackupMeta,
  saveSettings,
} from '../../utils/settingsStorage';
import {
  bootstrapSharedState,
  fetchSharedState,
  pushSyncPatch,
} from '../../utils/syncClient';
import { AdminSidebar } from './AdminSidebar';
import { AdminHeader } from './AdminHeader';
import { PartyLedgersView } from './PartyLedgersView';
import { PartyFormView } from './PartyFormView';
import { PartyDetailView } from './PartyDetailView';
import { UsersPermissionsView } from './UsersPermissionsView';
import { QuickEntryView } from './QuickEntryView';
import { TrialBalanceView } from './TrialBalanceView';
import { AuditLogView } from './AuditLogView';
import { DashboardView } from './DashboardView';
import { ReportsExportsView } from './ReportsExportsView';
import { SettingsBackupsView } from './SettingsBackupsView';

/**
 * Main Admin shell featuring the sidebar, top header with
 * personalized Admin welcome note, and modular content area.
 */
export function AdminLayout({
  adminUser,
  onSignOut,
  installPrompt,
  onInstallClick,
}) {
  const [activeNav, setActiveNav] = useState('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [parties, setParties] = useState(loadParties);
  const [transactionsByParty, setTransactionsByParty] =
    useState(loadAllTransactions);
  const [vouchers, setVouchers] = useState(loadVouchers);
  const [teamMembers, setTeamMembers] = useState(loadTeamMembers);
  const [accessRequests, setAccessRequests] = useState(loadAccessRequests);
  const lastSyncTimestampRef = useRef(0);

  const [partyMode, setPartyMode] = useState('list'); // 'list' | 'detail' | 'create' | 'edit'
  const [selectedPartyId, setSelectedPartyId] = useState(null);
  const [returnModeAfterEdit, setReturnModeAfterEdit] = useState('list');
  const [savedNotice, setSavedNotice] = useState(null);

  const [settings, setSettings] = useState(() => loadSettings());
  const [backupMeta, setBackupMeta] = useState(() => loadBackupMeta());

  const handleSaveSettings = (next) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleBackupTaken = (meta) => {
    setBackupMeta(meta);
    saveBackupMeta(meta);
  };

  const applyServerState = useCallback((server) => {
    if (!server || typeof server !== 'object') return;
    if (server.updatedAt) {
      lastSyncTimestampRef.current = server.updatedAt;
    }
    if (Array.isArray(server.parties)) {
      setParties(server.parties);
      saveParties(server.parties);
    }
    if (
      server.transactionsByParty &&
      typeof server.transactionsByParty === 'object'
    ) {
      setTransactionsByParty(server.transactionsByParty);
      saveAllTransactions(server.transactionsByParty);
    }
    if (Array.isArray(server.vouchers)) {
      setVouchers(server.vouchers);
      saveVouchers(server.vouchers);
    }
    if (Array.isArray(server.teamMembers)) {
      setTeamMembers(server.teamMembers);
      saveTeamMembers(server.teamMembers);
    }
    if (Array.isArray(server.accessRequests)) {
      setAccessRequests(server.accessRequests);
      saveAccessRequests(server.accessRequests);
    }
  }, []);

  // Bootstrap shared state and poll so mobile & desktop stay live-synced
  useEffect(() => {
    let active = true;

    bootstrapSharedState({
      parties,
      transactionsByParty,
      vouchers,
      teamMembers,
      accessRequests,
    })
      .then((server) => {
        if (active) applyServerState(server);
      })
      .catch(() => {});

    const pullLatest = () => {
      fetchSharedState()
        .then((server) => {
          if (
            active &&
            server?.updatedAt &&
            server.updatedAt > lastSyncTimestampRef.current
          ) {
            applyServerState(server);
          }
        })
        .catch(() => {});
    };

    const intervalId = window.setInterval(pullLatest, 3000);
    window.addEventListener('focus', pullLatest);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', pullLatest);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeItem = useMemo(() => {
    for (const group of ADMIN_NAV_GROUPS) {
      const found = group.items.find((item) => item.id === activeNav);
      if (found) return found;
    }
    return ADMIN_NAV_GROUPS[0].items[0];
  }, [activeNav]);

  const selectedParty = useMemo(
    () => parties.find((item) => item.id === selectedPartyId) || null,
    [parties, selectedPartyId]
  );

  // Push browser history entries for sub-views so phone Back button navigates cleanly
  const navigatePartyView = useCallback(
    (nextMode, nextPartyId = null, nextReturnMode = 'list') => {
      if (nextMode !== 'list') {
        window.history.pushState(
          {
            ledgerflowSubView: true,
            activeNav: 'party-ledgers',
            partyMode: nextMode,
            selectedPartyId: nextPartyId,
            returnModeAfterEdit: nextReturnMode,
          },
          ''
        );
      }
      setPartyMode(nextMode);
      setSelectedPartyId(nextPartyId);
      setReturnModeAfterEdit(nextReturnMode);
    },
    []
  );

  useEffect(() => {
    const handlePopState = (event) => {
      const state = event.state;
      if (state && state.ledgerflowSubView) {
        setActiveNav(state.activeNav || 'party-ledgers');
        setPartyMode(state.partyMode || 'list');
        setSelectedPartyId(state.selectedPartyId || null);
        setReturnModeAfterEdit(state.returnModeAfterEdit || 'list');
        return;
      }

      if (partyMode === 'edit' && returnModeAfterEdit === 'detail') {
        setPartyMode('detail');
      } else if (partyMode !== 'list') {
        setPartyMode('list');
        setSelectedPartyId(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [partyMode, returnModeAfterEdit]);

  const handleSelectNav = (navId) => {
    setActiveNav(navId);
    setPartyMode('list');
    setSelectedPartyId(null);
    setSavedNotice(null);
  };

  const handleSaveParty = (partyRecord) => {
    const partyTxns = transactionsByParty[partyRecord.id] || [];
    const syncedParty = recalculatePartyClosing(partyRecord, partyTxns);

    setParties((prev) => {
      const exists = prev.some((item) => item.id === syncedParty.id);
      const next = exists
        ? prev.map((item) => (item.id === syncedParty.id ? syncedParty : item))
        : [syncedParty, ...prev];
      saveParties(next);
      pushSyncPatch({ parties: next });
      return next;
    });

    const isUpdate = partyMode === 'edit';
    setSelectedPartyId(syncedParty.id);

    if (isUpdate && returnModeAfterEdit === 'detail') {
      setPartyMode('detail');
      setSavedNotice(null);
      return;
    }

    setSavedNotice({
      party: syncedParty,
      text: isUpdate
        ? `${syncedParty.name} (${syncedParty.partyCode}) updated.`
        : `${syncedParty.name} (${syncedParty.partyCode}) created.`,
    });
    setPartyMode('list');
  };

  const applyPostedVoucherToLedger = useCallback(
    (voucher, nextVouchersSnapshot) => {
      const meta =
        VOUCHER_TYPES.find((v) => v.id === voucher.voucherType) ||
        VOUCHER_TYPES[0];
      const isCredit = meta.partyEffect === 'credit';
      const descParts = [
        `${voucher.voucherType} · ${voucher.voucherNumber}`,
        voucher.narration || voucher.mode,
        voucher.reference ? `Ref: ${voucher.reference}` : null,
        voucher.receiverName ? `Receiver: ${voucher.receiverName}` : null,
      ].filter(Boolean);

      const newTxn = {
        id: `tx-${voucher.id}`,
        date: voucher.date,
        description: descParts.join(' · '),
        debit: isCredit ? 0 : voucher.amount,
        credit: isCredit ? voucher.amount : 0,
      };

      const nextTxMap = {
        ...transactionsByParty,
        [voucher.partyId]: [
          ...(transactionsByParty[voucher.partyId] || []),
          newTxn,
        ],
      };
      setTransactionsByParty(nextTxMap);
      saveAllTransactions(nextTxMap);

      const nextParties = parties.map((party) =>
        party.id === voucher.partyId
          ? recalculatePartyClosing(party, nextTxMap[party.id] || [])
          : party
      );
      setParties(nextParties);
      saveParties(nextParties);

      pushSyncPatch({
        vouchers: nextVouchersSnapshot,
        transactionsByParty: nextTxMap,
        parties: nextParties,
      });
    },
    [parties, transactionsByParty]
  );

  const handleSaveVoucher = (voucher) => {
    const nextVouchers = [voucher, ...vouchers];
    setVouchers(nextVouchers);
    saveVouchers(nextVouchers);

    if (voucher.status === 'Posted') {
      applyPostedVoucherToLedger(voucher, nextVouchers);
    } else {
      pushSyncPatch({ vouchers: nextVouchers });
    }
  };

  const handlePostDraftVoucher = (voucherId) => {
    const target = vouchers.find((v) => v.id === voucherId);
    if (!target || target.status === 'Posted') return;

    const updated = { ...target, status: 'Posted' };
    const nextVouchers = vouchers.map((v) =>
      v.id === voucherId ? updated : v
    );
    setVouchers(nextVouchers);
    saveVouchers(nextVouchers);
    applyPostedVoucherToLedger(updated, nextVouchers);
  };

  const isAdminUser = useMemo(() => {
    const email = (adminUser.email || '').toLowerCase();
    const match = teamMembers.find(
      (member) => (member.email || '').toLowerCase() === email
    );
    return match ? match.role === 'Admin' : true;
  }, [adminUser.email, teamMembers]);

  const handleDeleteAllData = () => {
    const keptMembers = teamMembers.filter(
      (member) =>
        (member.email || '').toLowerCase() ===
        (adminUser.email || '').toLowerCase()
    );

    setParties([]);
    setTransactionsByParty({});
    setVouchers([]);
    setAccessRequests([]);
    setTeamMembers(keptMembers);
    setSelectedPartyId(null);
    setPartyMode('list');
    setSavedNotice(null);

    saveParties([]);
    saveAllTransactions({});
    saveVouchers([]);
    saveAccessRequests([]);
    saveTeamMembers(keptMembers);

    pushSyncPatch({
      parties: [],
      transactionsByParty: {},
      vouchers: [],
      accessRequests: [],
      teamMembers: keptMembers,
    });
  };

  const handleImportParties = (records) => {
    const byId = new Map(parties.map((item) => [item.id, item]));
    records.forEach((record) => {
      const existing = byId.get(record.id);
      byId.set(record.id, existing ? { ...existing, ...record } : record);
    });
    const next = Array.from(byId.values()).map((item) =>
      recalculatePartyClosing(item, transactionsByParty[item.id] || [])
    );

    setParties(next);
    saveParties(next);
    pushSyncPatch({ parties: next });
  };

  const handleImportVouchers = (records) => {
    const nextVouchers = [...records, ...vouchers];
    setVouchers(nextVouchers);
    saveVouchers(nextVouchers);

    const posted = records.filter((voucher) => voucher.status === 'Posted');
    if (posted.length === 0) {
      pushSyncPatch({ vouchers: nextVouchers });
      return;
    }

    const nextTxMap = { ...transactionsByParty };
    posted.forEach((voucher) => {
      const meta =
        VOUCHER_TYPES.find((v) => v.id === voucher.voucherType) ||
        VOUCHER_TYPES[0];
      const isCredit = meta.partyEffect === 'credit';
      const descParts = [
        `${voucher.voucherType} · ${voucher.voucherNumber}`,
        voucher.narration || voucher.mode,
        voucher.reference ? `Ref: ${voucher.reference}` : null,
      ].filter(Boolean);

      nextTxMap[voucher.partyId] = [
        ...(nextTxMap[voucher.partyId] || []),
        {
          id: `tx-${voucher.id}`,
          date: voucher.date,
          description: descParts.join(' · '),
          debit: isCredit ? 0 : voucher.amount,
          credit: isCredit ? voucher.amount : 0,
        },
      ];
    });

    const nextParties = parties.map((item) =>
      recalculatePartyClosing(item, nextTxMap[item.id] || [])
    );

    setTransactionsByParty(nextTxMap);
    saveAllTransactions(nextTxMap);
    setParties(nextParties);
    saveParties(nextParties);
    pushSyncPatch({
      vouchers: nextVouchers,
      transactionsByParty: nextTxMap,
      parties: nextParties,
    });
  };

  const handleUpdateMembersAndRequests = (nextMembers, nextRequests) => {
    setTeamMembers(nextMembers);
    setAccessRequests(nextRequests);
    saveTeamMembers(nextMembers);
    saveAccessRequests(nextRequests);
    pushSyncPatch({
      teamMembers: nextMembers,
      accessRequests: nextRequests,
    });
  };

  /** Replaces every book with the contents of a backup file. */
  const handleRestoreBackup = (data) => {
    applyServerState({
      parties: data.parties,
      transactionsByParty: data.transactionsByParty,
      vouchers: data.vouchers,
      teamMembers: data.teamMembers,
      accessRequests: data.accessRequests,
    });

    if (data.settings) handleSaveSettings(data.settings);

    setSelectedPartyId(null);
    setPartyMode('list');
    setSavedNotice(null);

    pushSyncPatch({
      parties: data.parties || [],
      transactionsByParty: data.transactionsByParty || {},
      vouchers: data.vouchers || [],
      teamMembers: data.teamMembers || [],
      accessRequests: data.accessRequests || [],
    });
  };

  const isDashboard = activeNav === 'dashboard';
  const isPartyLedgers = activeNav === 'party-ledgers';
  const isUsersPermissions = activeNav === 'users-permissions';
  const isQuickEntry = activeNav === 'quick-entry';
  const isTrialBalance = activeNav === 'trial-balance';
  const isAuditLog = activeNav === 'audit-log';
  const isReportsExports = activeNav === 'reports-exports';
  const isSettingsBackups = activeNav === 'settings-backups';

  let headerTitle = activeItem.label;
  let headerSubtitle = '';

  if (isSettingsBackups) {
    headerTitle = 'Settings & Backups';
    headerSubtitle =
      'Set your organisation details and entry defaults, and keep a backup of the books.';
  } else if (isReportsExports) {
    headerTitle = 'Reports & Exports';
    headerSubtitle =
      'Filter any dataset, export it to Excel, or import parties and vouchers from a spreadsheet.';
  } else if (isAuditLog) {
    headerTitle = 'Audit Log';
    headerSubtitle =
      'Trace every posting, change and access event with user, record and device details.';
  } else if (isTrialBalance) {
    headerTitle = 'Trial Balance';
    headerSubtitle =
      'Verify debit and credit balances for the selected accounting period.';
  } else if (isQuickEntry) {
    headerTitle = 'Quick Entry';
    headerSubtitle =
      'Record a transaction with date, party, receiver name, and amount.';
  } else if (isUsersPermissions) {
    headerTitle = 'Users & Permissions';
    headerSubtitle =
      'Review access requests, assign roles, and manage edit or view permissions.';
  } else if (isPartyLedgers) {
    if (partyMode === 'create') {
      headerTitle = 'Create Party';
      headerSubtitle =
        'Create a customer, supplier or other ledger with optional details and initial balance.';
    } else if (partyMode === 'edit') {
      headerTitle = `Edit Party · ${selectedParty?.partyCode || ''}`;
      headerSubtitle =
        'Update party details, initial / opening balance, or active status.';
    } else if (partyMode === 'detail' && selectedParty) {
      headerTitle = 'Party Ledger';
      headerSubtitle = 'Account summary, running statement and Excel export.';
    } else {
      headerTitle = 'Party Ledgers';
      headerSubtitle =
        'Create customers, suppliers and other parties with opening balances.';
    }
  }

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-[#F6F7F5] text-[#111827]">
      <AdminSidebar
        activeNav={activeNav}
        onSelectNav={handleSelectNav}
        adminName={adminUser.name}
        adminInitials={adminUser.initials}
        onSignOut={onSignOut}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminHeader
          activeLabel={headerTitle}
          subtitleOverride={headerSubtitle}
          isDashboard={isDashboard}
          adminName={adminUser.name}
          adminInitials={adminUser.initials}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenMobileMenu={() => setMobileOpen(true)}
          installPrompt={installPrompt}
          onInstallClick={onInstallClick}
        />

        <main className="flex-1 px-4 pt-5 pb-10 sm:px-6 sm:pt-6 lg:px-10 lg:py-8">
          <div className="mx-auto max-w-7xl">
            {isDashboard ? (
              <DashboardView
                parties={parties}
                transactionsByParty={transactionsByParty}
                vouchers={vouchers}
                canDeleteAllData={isAdminUser}
                onDeleteAllData={handleDeleteAllData}
              />
            ) : isPartyLedgers ? (
              partyMode === 'detail' && selectedParty ? (
                <PartyDetailView
                  party={selectedParty}
                  transactions={transactionsByParty[selectedParty.id] || []}
                  onBack={() => {
                    setPartyMode('list');
                    setSelectedPartyId(null);
                  }}
                  onEditParty={(party) => {
                    setSavedNotice(null);
                    navigatePartyView('edit', party.id, 'detail');
                  }}
                />
              ) : partyMode === 'list' ? (
                <div className="space-y-4">
                  {savedNotice && (
                    <div
                      role="status"
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900"
                    >
                      <div className="flex items-center gap-2 font-medium">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{savedNotice.text}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSavedNotice(null);
                            navigatePartyView('detail', savedNotice.party.id);
                          }}
                          className="font-semibold text-[#0F3D2E] underline underline-offset-4"
                        >
                          Open ledger
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSavedNotice(null);
                            navigatePartyView(
                              'edit',
                              savedNotice.party.id,
                              'list'
                            );
                          }}
                          className="font-semibold text-[#374151] underline underline-offset-4"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  )}

                  <PartyLedgersView
                    parties={parties}
                    globalSearch={searchQuery}
                    onCreateParty={() => {
                      setSavedNotice(null);
                      navigatePartyView('create', null, 'list');
                    }}
                    onOpenParty={(party) => {
                      setSavedNotice(null);
                      navigatePartyView('detail', party.id, 'list');
                    }}
                    onEditParty={(party) => {
                      setSavedNotice(null);
                      navigatePartyView('edit', party.id, 'list');
                    }}
                  />
                </div>
              ) : (
                <PartyFormView
                  key={selectedParty?.id || 'new-party'}
                  initialParty={partyMode === 'edit' ? selectedParty : null}
                  suggestedCode={generateNextPartyCode(parties)}
                  onCancel={() => {
                    if (partyMode === 'edit' && returnModeAfterEdit === 'detail') {
                      setPartyMode('detail');
                    } else {
                      setPartyMode('list');
                      setSelectedPartyId(null);
                    }
                  }}
                  onSave={handleSaveParty}
                />
              )
            ) : isUsersPermissions ? (
              <UsersPermissionsView
                adminName={adminUser.name}
                globalSearch={searchQuery}
                members={teamMembers}
                requests={accessRequests}
                onUpdateMembersAndRequests={handleUpdateMembersAndRequests}
              />
            ) : isQuickEntry ? (
              <QuickEntryView
                parties={parties}
                vouchers={vouchers}
                adminName={adminUser.name}
                onSaveVoucher={handleSaveVoucher}
                onPostDraft={handlePostDraftVoucher}
              />
            ) : isTrialBalance ? (
              <TrialBalanceView
                parties={parties}
                transactionsByParty={transactionsByParty}
                vouchers={vouchers}
                globalSearch={searchQuery}
              />
            ) : isReportsExports ? (
              <ReportsExportsView
                parties={parties}
                transactionsByParty={transactionsByParty}
                vouchers={vouchers}
                teamMembers={teamMembers}
                accessRequests={accessRequests}
                adminName={adminUser.name}
                globalSearch={searchQuery}
                onImportParties={handleImportParties}
                onImportVouchers={handleImportVouchers}
              />
            ) : isSettingsBackups ? (
              <SettingsBackupsView
                settings={settings}
                onSaveSettings={handleSaveSettings}
                parties={parties}
                transactionsByParty={transactionsByParty}
                vouchers={vouchers}
                teamMembers={teamMembers}
                accessRequests={accessRequests}
                backupMeta={backupMeta}
                onBackupTaken={handleBackupTaken}
                onRestoreBackup={handleRestoreBackup}
              />
            ) : isAuditLog ? (
              <AuditLogView
                vouchers={vouchers}
                parties={parties}
                teamMembers={teamMembers}
                accessRequests={accessRequests}
                adminName={adminUser.name}
                globalSearch={searchQuery}
              />
            ) : (
              <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xs sm:p-8">
                <h2 className="font-display text-lg font-bold text-[#111827]">
                  {activeItem.label}
                </h2>
              </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
