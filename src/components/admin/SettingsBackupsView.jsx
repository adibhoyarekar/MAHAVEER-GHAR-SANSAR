import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  FileJson,
  RotateCcw,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import {
  PAYMENT_MODES,
  VOUCHER_TYPES,
} from '../../utils/partyStorage';
import {
  DATE_FORMATS,
  DECIMAL_OPTIONS,
  FINANCIAL_YEAR_STARTS,
  buildBackup,
  countTransactions,
  downloadBackup,
  formatBackupTime,
  readBackupFile,
} from '../../utils/settingsStorage';
import {
  Field,
  PageStack,
  Panel,
  PanelBody,
  PanelHeader,
  StatCard,
  StatGrid,
  buttonPrimary,
  buttonSecondary,
  controlClass,
} from './ui';

/**
 * Organisation details, posting defaults, and the backup / restore pair that
 * makes the books portable between devices.
 */
export function SettingsBackupsView({
  settings,
  onSaveSettings,
  parties,
  transactionsByParty,
  vouchers,
  teamMembers,
  accessRequests,
  backupMeta,
  onBackupTaken,
  onRestoreBackup,
}) {
  const [draft, setDraft] = useState(settings);
  const [savedAt, setSavedAt] = useState(null);

  const [pending, setPending] = useState(null);
  const [restoreError, setRestoreError] = useState('');
  const [restoredAt, setRestoredAt] = useState(null);
  const fileInputRef = useRef(null);

  const counts = useMemo(
    () => ({
      parties: parties.length,
      transactions: countTransactions(transactionsByParty),
      vouchers: vouchers.length,
      drafts: vouchers.filter((v) => v.status !== 'Posted').length,
      users: teamMembers.length,
      requests: accessRequests.length,
    }),
    [parties, transactionsByParty, vouchers, teamMembers, accessRequests]
  );

  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(settings),
    [draft, settings]
  );

  const setField = (key) => (event) =>
    setDraft((prev) => ({ ...prev, [key]: event.target.value }));

  const handleSave = (event) => {
    event.preventDefault();
    onSaveSettings(draft);
    setSavedAt(new Date().toISOString());
  };

  const handleDownload = () => {
    const backup = buildBackup({
      parties,
      transactionsByParty,
      vouchers,
      teamMembers,
      accessRequests,
      settings,
    });
    downloadBackup(backup);
    onBackupTaken({ createdAt: backup.createdAt, counts });
  };

  const handleChooseFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setRestoreError('');
    setPending(null);
    setRestoredAt(null);

    try {
      const { backup, summary } = await readBackupFile(file);
      setPending({ backup, summary, fileName: file.name });
    } catch (error) {
      setRestoreError(error.message || 'That file could not be read.');
    }
  };

  const handleConfirmRestore = () => {
    if (!pending) return;
    onRestoreBackup(pending.backup.data);
    setPending(null);
    setRestoredAt(new Date().toISOString());
  };

  return (
    <PageStack>
      <StatGrid>
        <StatCard
          label="Parties"
          value={counts.parties}
          hint={`${counts.transactions} ledger entries`}
        />
        <StatCard
          label="Vouchers"
          value={counts.vouchers}
          hint={`${counts.drafts} awaiting posting`}
        />
        <StatCard
          label="Users"
          value={counts.users}
          hint={`${counts.requests} access requests`}
        />
        <StatCard
          label="Last backup"
          value={backupMeta ? formatBackupTime(backupMeta.createdAt).split(',')[0] : 'None'}
          hint={
            backupMeta
              ? formatBackupTime(backupMeta.createdAt)
              : 'Download one to keep a copy off this device'
          }
        />
      </StatGrid>

      <form onSubmit={handleSave} className="space-y-5 sm:space-y-6">
        <Panel>
          <PanelHeader
            title="Organisation profile"
            description="Printed on exports and used as the heading on reports."
            actions={
              <Building2 className="h-5 w-5 text-[#9CA3AF]" aria-hidden="true" />
            }
          />
          <PanelBody>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2 lg:col-span-1">
                <Field label="Business name" htmlFor="set-business">
                  <input
                    id="set-business"
                    type="text"
                    value={draft.businessName}
                    onChange={setField('businessName')}
                    placeholder="Your firm's name"
                    className={controlClass}
                  />
                </Field>
              </div>

              <Field label="GSTIN" htmlFor="set-gstin" hint="15 characters, optional.">
                <input
                  id="set-gstin"
                  type="text"
                  value={draft.gstin}
                  onChange={setField('gstin')}
                  placeholder="27AAAAA0000A1Z5"
                  className={controlClass}
                />
              </Field>

              <Field label="PAN" htmlFor="set-pan">
                <input
                  id="set-pan"
                  type="text"
                  value={draft.pan}
                  onChange={setField('pan')}
                  placeholder="AAAAA0000A"
                  className={controlClass}
                />
              </Field>

              <Field label="Phone" htmlFor="set-phone">
                <input
                  id="set-phone"
                  type="tel"
                  value={draft.phone}
                  onChange={setField('phone')}
                  placeholder="+91 98765 43210"
                  className={controlClass}
                />
              </Field>

              <Field label="Email" htmlFor="set-email">
                <input
                  id="set-email"
                  type="email"
                  value={draft.email}
                  onChange={setField('email')}
                  placeholder="accounts@example.com"
                  className={controlClass}
                />
              </Field>

              <Field
                label="Financial year starts"
                htmlFor="set-fy"
                hint="Sets the default period on reports."
              >
                <select
                  id="set-fy"
                  value={draft.financialYearStart}
                  onChange={setField('financialYearStart')}
                  className={controlClass}
                >
                  {FINANCIAL_YEAR_STARTS.map((month) => (
                    <option key={month} value={month}>
                      {month}
                    </option>
                  ))}
                </select>
              </Field>

              <div className="sm:col-span-2 lg:col-span-3">
                <Field label="Address" htmlFor="set-address">
                  <textarea
                    id="set-address"
                    rows={2}
                    value={draft.address}
                    onChange={setField('address')}
                    placeholder="Shop, street, city, state, PIN"
                    className={`${controlClass} resize-y`}
                  />
                </Field>
              </div>
            </div>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            title="Entry preferences"
            description="Defaults applied when a new voucher or report is opened."
            actions={
              <SlidersHorizontal
                className="h-5 w-5 text-[#9CA3AF]"
                aria-hidden="true"
              />
            }
          />
          <PanelBody>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Date format" htmlFor="set-date-format">
                <select
                  id="set-date-format"
                  value={draft.dateFormat}
                  onChange={setField('dateFormat')}
                  className={controlClass}
                >
                  {DATE_FORMATS.map((format) => (
                    <option key={format} value={format}>
                      {format}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Default voucher type" htmlFor="set-voucher-type">
                <select
                  id="set-voucher-type"
                  value={draft.defaultVoucherType}
                  onChange={setField('defaultVoucherType')}
                  className={controlClass}
                >
                  {VOUCHER_TYPES.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.id}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Default payment mode" htmlFor="set-payment-mode">
                <select
                  id="set-payment-mode"
                  value={draft.defaultPaymentMode}
                  onChange={setField('defaultPaymentMode')}
                  className={controlClass}
                >
                  {PAYMENT_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="Decimal places"
                htmlFor="set-decimals"
                hint="Use 0 to show whole rupees."
              >
                <select
                  id="set-decimals"
                  value={draft.decimals}
                  onChange={setField('decimals')}
                  className={controlClass}
                >
                  {DECIMAL_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#E5E7EB] pt-5">
              <button type="submit" disabled={!dirty} className={buttonPrimary}>
                <Save className="h-4 w-4" />
                Save settings
              </button>
              <button
                type="button"
                disabled={!dirty}
                onClick={() => setDraft(settings)}
                className={`${buttonSecondary} disabled:cursor-not-allowed disabled:text-[#9CA3AF]`}
              >
                Discard changes
              </button>
              {savedAt && !dirty && (
                <span className="inline-flex items-center gap-2 text-[13px] font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Saved at {formatBackupTime(savedAt)}
                </span>
              )}
            </div>
          </PanelBody>
        </Panel>
      </form>

      <Panel>
        <PanelHeader
          title="Backups"
          description="Your books are stored in this browser. A backup file is how you move them to another device or get them back after a delete."
          actions={
            <FileJson className="h-5 w-5 text-[#9CA3AF]" aria-hidden="true" />
          }
        />

        <PanelBody className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 sm:p-5">
            <div className="min-w-0 max-w-xl">
              <h3 className="text-[14px] font-semibold text-[#111827]">
                Download a backup
              </h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#4B5563]">
                Saves one JSON file holding {counts.parties} parties,{' '}
                {counts.transactions} ledger entries, {counts.vouchers} vouchers
                and {counts.users} users, plus these settings. Keep it somewhere
                outside this device.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownload}
              className={`${buttonPrimary} shrink-0`}
            >
              <Download className="h-4 w-4" />
              Download backup
            </button>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 max-w-xl">
                <h3 className="text-[14px] font-semibold text-[#111827]">
                  Restore from a backup
                </h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#4B5563]">
                  Replaces everything currently in the books with the contents of
                  the file. You will see what the file holds before anything
                  changes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`${buttonSecondary} shrink-0`}
              >
                <RotateCcw className="h-4 w-4" />
                Choose backup file
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleChooseFile}
                className="hidden"
              />
            </div>

            {restoreError && (
              <p
                role="alert"
                className="mt-4 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] font-medium text-rose-900"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                {restoreError}
              </p>
            )}

            {restoredAt && (
              <p
                role="status"
                className="mt-4 flex gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-medium text-emerald-900"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                Books restored from the backup.
              </p>
            )}

            {pending && (
              <div className="mt-4 space-y-4 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 sm:p-5">
                <div className="flex gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                  <p className="max-w-2xl text-[13px] font-medium leading-relaxed text-[#92400E]">
                    Restoring replaces your current {counts.parties} parties,{' '}
                    {counts.transactions} ledger entries and {counts.vouchers}{' '}
                    vouchers. Download a backup of today first if you want to
                    keep them.
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-[13px] sm:grid-cols-3">
                  {[
                    ['File', pending.fileName],
                    ['Taken on', formatBackupTime(pending.summary.createdAt)],
                    ['Parties', pending.summary.parties],
                    ['Ledger entries', pending.summary.transactions],
                    ['Vouchers', pending.summary.vouchers],
                    ['Users', pending.summary.users],
                    ['Access requests', pending.summary.requests],
                    ['Settings', pending.summary.hasSettings ? 'Included' : 'Not included'],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-[12px] text-[#6B7280]">{label}</dt>
                      <dd className="mt-1 truncate font-semibold text-[#111827]">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleConfirmRestore}
                    className={buttonPrimary}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Restore these books
                  </button>
                  <button
                    type="button"
                    onClick={() => setPending(null)}
                    className={buttonSecondary}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <p className="text-[12px] leading-relaxed text-[#6B7280]">
            Backups are plain JSON, so you can read or archive them anywhere.
            They are not encrypted — store them as you would a ledger book.
          </p>
        </PanelBody>
      </Panel>
    </PageStack>
  );
}
