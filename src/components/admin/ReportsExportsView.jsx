import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  FileUp,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import {
  ANY,
  FILTER_OPTIONS,
  REPORT_COLUMNS,
  REPORT_FILTERS,
  REPORT_TYPES,
  buildReportRows,
  describeFilters,
} from '../../utils/reportBuilder';
import { AUDIT_ACTIVITIES, buildAuditLog, todayIso } from '../../utils/auditLog';
import {
  downloadImportTemplate,
  downloadReportExcel,
} from '../../utils/exportExcel';
import { readSpreadsheetFile } from '../../utils/importExcel';
import { IMPORT_TARGETS, mapImportRows } from '../../utils/importMapping';

const PREVIEW_LIMIT = 25;

function Field({ label, children }) {
  return (
    <div>
      <label className="mb-1.5 block text-[12px] font-medium text-[#4B5563]">
        {label}
      </label>
      {children}
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#0F3D2E] focus:outline-none md:rounded-xl md:border-[#E5E7EB] md:bg-[#F9FAFB] md:py-2 md:text-[13px] md:font-medium md:focus:bg-white';

/**
 * Reports & Exports: pick a dataset, narrow it with the same filters the
 * rest of the app offers, export exactly what is on screen, or bring
 * parties and vouchers in from a spreadsheet.
 */
export function ReportsExportsView({
  parties,
  transactionsByParty,
  vouchers,
  teamMembers,
  accessRequests,
  adminName,
  globalSearch,
  onImportParties,
  onImportVouchers,
}) {
  const today = useMemo(() => todayIso(), []);

  const [reportId, setReportId] = useState('party-ledgers');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [asOnDate, setAsOnDate] = useState(today);
  const [party, setParty] = useState(ANY.party);
  const [partyType, setPartyType] = useState(ANY.partyType);
  const [status, setStatus] = useState(ANY.status);
  const [voucherType, setVoucherType] = useState(ANY.voucherType);
  const [voucherStatus, setVoucherStatus] = useState(ANY.voucherStatus);
  const [mode, setMode] = useState(ANY.mode);
  const [account, setAccount] = useState(ANY.account);
  const [direction, setDirection] = useState(ANY.direction);
  const [auditUser, setAuditUser] = useState('All users');
  const [auditActivity, setAuditActivity] = useState('All activities');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [search, setSearch] = useState('');

  const [importTarget, setImportTarget] = useState('parties');
  const [importPreview, setImportPreview] = useState(null);
  const [importError, setImportError] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const fileInputRef = useRef(null);

  const effectiveSearch = search || globalSearch || '';

  const filters = {
    fromDate,
    toDate,
    asOnDate,
    party,
    partyType,
    status,
    voucherType,
    voucherStatus,
    mode,
    account,
    direction,
    auditUser,
    auditActivity,
    minAmount,
    maxAmount,
    search: effectiveSearch,
  };

  const applies = REPORT_FILTERS[reportId] || [];
  const columns = REPORT_COLUMNS[reportId] || [];
  const reportLabel =
    REPORT_TYPES.find((type) => type.id === reportId)?.label || 'Report';

  const rows = useMemo(
    () =>
      buildReportRows(reportId, {
        parties,
        transactionsByParty,
        vouchers,
        teamMembers,
        accessRequests,
        adminName,
        filters,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      reportId,
      parties,
      transactionsByParty,
      vouchers,
      teamMembers,
      accessRequests,
      adminName,
      fromDate,
      toDate,
      asOnDate,
      party,
      partyType,
      status,
      voucherType,
      voucherStatus,
      mode,
      account,
      direction,
      auditUser,
      auditActivity,
      minAmount,
      maxAmount,
      effectiveSearch,
    ]
  );

  const auditUsers = useMemo(
    () =>
      buildAuditLog({
        parties,
        vouchers,
        teamMembers,
        accessRequests,
        adminName,
        filters: {},
      }).users,
    [parties, vouchers, teamMembers, accessRequests, adminName]
  );

  const activeFilterCount = [
    applies.includes('dateRange') && (fromDate || toDate),
    applies.includes('asOnDate') && asOnDate !== today,
    applies.includes('party') && party !== ANY.party,
    applies.includes('partyType') && partyType !== ANY.partyType,
    applies.includes('status') && status !== ANY.status,
    applies.includes('voucherType') && voucherType !== ANY.voucherType,
    applies.includes('voucherStatus') && voucherStatus !== ANY.voucherStatus,
    applies.includes('mode') && mode !== ANY.mode,
    applies.includes('account') && account !== ANY.account,
    applies.includes('direction') && direction !== ANY.direction,
    applies.includes('auditUser') && auditUser !== 'All users',
    applies.includes('auditActivity') && auditActivity !== 'All activities',
    applies.includes('amount') && (minAmount || maxAmount),
  ].filter(Boolean).length;

  const resetFilters = () => {
    setFromDate('');
    setToDate('');
    setAsOnDate(today);
    setParty(ANY.party);
    setPartyType(ANY.partyType);
    setStatus(ANY.status);
    setVoucherType(ANY.voucherType);
    setVoucherStatus(ANY.voucherStatus);
    setMode(ANY.mode);
    setAccount(ANY.account);
    setDirection(ANY.direction);
    setAuditUser('All users');
    setAuditActivity('All activities');
    setMinAmount('');
    setMaxAmount('');
    setSearch('');
  };

  const handleExport = () => {
    downloadReportExcel({
      reportLabel,
      columns,
      rows,
      filterSummary: describeFilters(reportId, filters, parties),
      filename: `${reportId}-${today}.xlsx`,
    });
  };

  const handleFileChosen = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImportError('');
    setImportNotice('');
    setImportPreview(null);

    try {
      const { rows: parsed } = await readSpreadsheetFile(
        file,
        activeTarget.headers
      );
      if (parsed.length === 0) {
        setImportError('That file has a header row but no data rows.');
        return;
      }
      const result = mapImportRows(importTarget, parsed, { parties, vouchers });
      if (result.valid.length === 0 && result.invalid.length === 0) {
        setImportError('No rows could be read from that file.');
        return;
      }
      setImportPreview({ ...result, fileName: file.name });
    } catch (error) {
      setImportError(error.message || 'That file could not be read.');
    }
  };

  const applyImport = () => {
    if (!importPreview) return;
    const records = importPreview.valid.map((item) => item.record);
    if (importTarget === 'parties') onImportParties(records);
    else onImportVouchers(records);

    setImportNotice(
      `Imported ${records.length} ${
        importTarget === 'parties' ? 'party ledger' : 'voucher'
      }${records.length === 1 ? '' : 's'} from ${importPreview.fileName}.`
    );
    setImportPreview(null);
  };

  const activeTarget = IMPORT_TARGETS.find((t) => t.id === importTarget);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Report picker */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] p-3.5 sm:p-5">
          {REPORT_TYPES.map((type) => (
            <button
              key={type.id}
              type="button"
              onClick={() => setReportId(type.id)}
              className={`rounded-xl px-3.5 py-2 text-[13px] font-semibold transition ${
                reportId === type.id
                  ? 'bg-[#0F3D2E] text-white shadow-xs'
                  : 'border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F9FAFB]'
              }`}
            >
              {type.label}
            </button>
          ))}
        </div>

        {/* Toolbar */}
        <div className="space-y-3 border-b border-[#E5E7EB] p-3.5 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full min-w-0 sm:w-auto sm:flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${reportLabel.toLowerCase()}...`}
                aria-label="Search report"
                className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] py-2.5 pl-9 pr-8 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#0F3D2E] focus:bg-white focus:outline-none sm:py-2 sm:text-[13px]"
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

            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              aria-expanded={filtersOpen}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[13px] font-semibold transition ${
                filtersOpen || activeFilterCount > 0
                  ? 'border-[#0F3D2E]/35 bg-[#0F3D2E]/5 text-[#0F3D2E]'
                  : 'border-[#D1D5DB] bg-white text-[#374151]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0F3D2E] px-1 text-[11px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {(activeFilterCount > 0 || search) && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-1 text-[13px] font-semibold text-[#0F3D2E] hover:underline"
              >
                Reset
              </button>
            )}

            <button
              type="button"
              onClick={handleExport}
              disabled={rows.length === 0}
              className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D2E] px-4 py-2 text-[13px] font-semibold text-white shadow-xs transition hover:bg-[#0B2E22] disabled:cursor-not-allowed disabled:bg-[#9CA3AF]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export Excel</span>
            </button>
          </div>

          {filtersOpen && (
            <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 sm:grid-cols-2 lg:grid-cols-4">
              {applies.includes('dateRange') && (
                <>
                  <Field label="From date">
                    <input
                      type="date"
                      value={fromDate}
                      max={toDate || undefined}
                      onChange={(e) => setFromDate(e.target.value)}
                      className={inputClass}
                    />
                  </Field>
                  <Field label="To date">
                    <input
                      type="date"
                      value={toDate}
                      min={fromDate || undefined}
                      onChange={(e) => setToDate(e.target.value)}
                      className={inputClass}
                    />
                  </Field>
                </>
              )}

              {applies.includes('asOnDate') && (
                <Field label="As on date">
                  <input
                    type="date"
                    value={asOnDate}
                    onChange={(e) => setAsOnDate(e.target.value)}
                    className={inputClass}
                  />
                </Field>
              )}

              {applies.includes('party') && (
                <Field label="Party">
                  <select
                    value={party}
                    onChange={(e) => setParty(e.target.value)}
                    className={inputClass}
                  >
                    <option value={ANY.party}>{ANY.party}</option>
                    {parties.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.partyCode} · {item.name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              {[
                ['partyType', 'Party type', partyType, setPartyType],
                ['status', 'Status', status, setStatus],
                ['voucherType', 'Voucher type', voucherType, setVoucherType],
                ['voucherStatus', 'Voucher status', voucherStatus, setVoucherStatus],
                ['mode', 'Payment mode', mode, setMode],
                ['account', 'Account', account, setAccount],
                ['direction', 'Direction', direction, setDirection],
              ].map(([key, label, value, setValue]) =>
                applies.includes(key) ? (
                  <Field key={key} label={label}>
                    <select
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      className={inputClass}
                    >
                      {FILTER_OPTIONS[key].map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : null
              )}

              {applies.includes('auditUser') && (
                <Field label="User">
                  <select
                    value={auditUser}
                    onChange={(e) => setAuditUser(e.target.value)}
                    className={inputClass}
                  >
                    {auditUsers.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              {applies.includes('auditActivity') && (
                <Field label="Activity">
                  <select
                    value={auditActivity}
                    onChange={(e) => setAuditActivity(e.target.value)}
                    className={inputClass}
                  >
                    {AUDIT_ACTIVITIES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              {applies.includes('amount') && (
                <>
                  <Field label="Min amount">
                    <input
                      type="number"
                      inputMode="decimal"
                      value={minAmount}
                      onChange={(e) => setMinAmount(e.target.value)}
                      placeholder="0"
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Max amount">
                    <input
                      type="number"
                      inputMode="decimal"
                      value={maxAmount}
                      onChange={(e) => setMaxAmount(e.target.value)}
                      placeholder="Any"
                      className={inputClass}
                    />
                  </Field>
                </>
              )}
            </div>
          )}

          <p className="text-[12px] text-[#6B7280]">
            {rows.length} row{rows.length === 1 ? '' : 's'} match ·{' '}
            {describeFilters(reportId, filters, parties)}
          </p>
        </div>

        {/* Preview table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-semibold text-[#4B5563]">
                {columns.map((column) => (
                  <th
                    key={column.key}
                    className={`whitespace-nowrap px-5 py-3.5 ${
                      column.numeric ? 'text-right' : ''
                    }`}
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6] text-[13px]">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="px-5 py-10 text-center text-sm text-[#6B7280]"
                  >
                    No rows match the selected filters.
                  </td>
                </tr>
              ) : (
                rows.slice(0, PREVIEW_LIMIT).map((row) => (
                  <tr
                    key={row.id}
                    className="transition hover:bg-[#F9FAFB]/80"
                  >
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={`px-5 py-3.5 ${
                          column.numeric
                            ? 'whitespace-nowrap text-right tabular-nums'
                            : ''
                        } text-[#374151]`}
                      >
                        {column.numeric
                          ? Number(row[column.key])
                            ? Number(row[column.key]).toLocaleString('en-IN')
                            : '—'
                          : row[column.key] || '—'}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {rows.length > PREVIEW_LIMIT && (
          <div className="border-t border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-[12px] text-[#6B7280]">
            Showing the first {PREVIEW_LIMIT} of {rows.length} rows. The export
            contains all {rows.length}.
          </div>
        )}
      </section>

      {/* Import */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        <div className="border-b border-[#E5E7EB] p-3.5 sm:p-5">
          <h2 className="font-display flex items-center gap-2 text-sm font-bold text-[#111827] sm:text-base">
            <FileUp className="h-4 w-4" />
            Import from Excel
          </h2>
          <p className="mt-1 text-[12px] text-[#6B7280] sm:text-[13px]">
            Upload a .xlsx or .csv file. Rows are checked before anything is
            saved, and you confirm the import after reviewing the preview.
          </p>
        </div>

        <div className="space-y-3 p-3.5 sm:p-5">
          {importNotice && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] font-medium text-emerald-900"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{importNotice}</span>
            </div>
          )}

          {importError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] font-medium text-rose-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{importError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-end gap-2.5">
            <Field label="Import into">
              <select
                value={importTarget}
                onChange={(e) => {
                  setImportTarget(e.target.value);
                  setImportPreview(null);
                  setImportError('');
                  setImportNotice('');
                }}
                className={`${inputClass} sm:w-44`}
              >
                {IMPORT_TARGETS.map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.label}
                  </option>
                ))}
              </select>
            </Field>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv"
              onChange={handleFileChosen}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D2E] px-4 py-2 text-[13px] font-semibold text-white shadow-xs transition hover:bg-[#0B2E22]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Choose file</span>
            </button>

            <button
              type="button"
              onClick={() =>
                downloadImportTemplate(
                  activeTarget.label,
                  activeTarget.headers,
                  `${importTarget}-import-template.xlsx`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-4 py-2 text-[13px] font-semibold text-[#374151] transition hover:bg-[#F9FAFB]"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Download template</span>
            </button>
          </div>

          <p className="text-[12px] text-[#6B7280]">
            Expected columns: {activeTarget.headers.join(', ')}.
          </p>

          {importPreview && (
            <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
                <span className="font-semibold text-[#111827]">
                  {importPreview.fileName}
                </span>
                <span className="text-emerald-700">
                  {importPreview.valid.length} ready
                </span>
                {importPreview.invalid.length > 0 && (
                  <span className="text-rose-700">
                    {importPreview.invalid.length} with problems
                  </span>
                )}
              </div>

              {importPreview.invalid.length > 0 && (
                <div className="max-h-40 overflow-y-auto rounded-lg border border-rose-200 bg-white p-2.5 text-[12px] text-rose-900">
                  {importPreview.invalid.slice(0, 20).map((item) => (
                    <div key={item.rowNumber} className="py-0.5">
                      <span className="font-semibold">Row {item.rowNumber}:</span>{' '}
                      {item.errors.join('; ')}
                    </div>
                  ))}
                  {importPreview.invalid.length > 20 && (
                    <div className="pt-1 font-semibold">
                      …and {importPreview.invalid.length - 20} more.
                    </div>
                  )}
                </div>
              )}

              {importPreview.valid.length > 0 && (
                <div className="max-h-48 overflow-auto rounded-lg border border-[#E5E7EB] bg-white">
                  <table className="w-full text-left text-[12px]">
                    <tbody className="divide-y divide-[#F3F4F6]">
                      {importPreview.valid.slice(0, 10).map((item) => (
                        <tr key={item.rowNumber}>
                          <td className="px-2.5 py-1.5 text-[#6B7280]">
                            Row {item.rowNumber}
                          </td>
                          <td className="px-2.5 py-1.5 font-medium text-[#111827]">
                            {importTarget === 'parties'
                              ? `${item.record.partyCode} · ${item.record.name}`
                              : `${item.record.voucherNumber} · ${item.record.partyName}`}
                          </td>
                          <td className="px-2.5 py-1.5 text-[#6B7280]">
                            {importTarget === 'parties'
                              ? `${item.record.partyType} · ${item.record.openingAmount} ${item.record.balanceNature}`
                              : `${item.record.voucherType} · ${item.record.amount} · ${item.record.status}`}
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-[#6B7280]">
                            {item.isUpdate ? 'Update' : 'New'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={applyImport}
                  disabled={importPreview.valid.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D2E] px-4 py-2 text-[13px] font-semibold text-white shadow-xs transition hover:bg-[#0B2E22] disabled:cursor-not-allowed disabled:bg-[#9CA3AF]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Import {importPreview.valid.length} rows</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImportPreview(null)}
                  className="rounded-xl border border-[#D1D5DB] bg-white px-4 py-2 text-[13px] font-semibold text-[#374151] transition hover:bg-[#F9FAFB]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
