import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Info, Save } from 'lucide-react';
import {
  BALANCE_NATURES,
  PARTY_STATUSES,
  PARTY_TYPES,
} from '../../utils/partyStorage';

/**
 * Create and Edit Party form with Basic Details, Initial / Opening Balance,
 * and Record Control (Active / Inactive). Only Legal / Trade Name is required.
 */
export function PartyFormView({
  initialParty,
  suggestedCode,
  onCancel,
  onSave,
}) {
  const isEditing = Boolean(initialParty);

  const [form, setForm] = useState({
    partyCode: initialParty?.partyCode || suggestedCode,
    name: initialParty?.name || '',
    partyType: initialParty?.partyType || 'Customer',
    mobile: initialParty?.mobile || '',
    email: initialParty?.email || '',
    pan: initialParty?.pan || '',
    gstin: initialParty?.gstin || '',
    address: initialParty?.address || '',
    city: initialParty?.city || '',
    state: initialParty?.state || '',
    pin: initialParty?.pin || '',
    notes: initialParty?.notes || '',
    openingAmount: initialParty?.openingAmount || '',
    balanceNature: initialParty?.balanceNature || 'Dr',
    effectiveDate: initialParty?.effectiveDate || '2026-04-01',
    status: initialParty?.status || 'Active',
  });

  const [nameError, setNameError] = useState('');

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (field === 'name' && nameError) {
      setNameError('');
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setNameError('Legal / Trade Name is required.');
      return;
    }

    const parsedOpening = parseFloat(form.openingAmount);
    const cleanOpening =
      Number.isFinite(parsedOpening) && parsedOpening > 0
        ? String(parsedOpening)
        : '';

    onSave({
      ...(initialParty || {}),
      id: initialParty?.id || `pty-${Date.now()}`,
      partyCode: form.partyCode.trim() || suggestedCode,
      name: trimmedName,
      partyType: form.partyType,
      mobile: form.mobile.trim(),
      email: form.email.trim(),
      pan: form.pan.trim().toUpperCase(),
      gstin: form.gstin.trim().toUpperCase(),
      address: form.address.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      pin: form.pin.trim(),
      notes: form.notes.trim(),
      openingAmount: cleanOpening,
      balanceNature: form.balanceNature || 'Dr',
      effectiveDate: form.effectiveDate,
      status: form.status,
      // Keep existing current balance movement when editing, or initialize from opening balance
      currentAmount: isEditing
        ? Number(initialParty.currentAmount) ||
          (cleanOpening ? Number(cleanOpening) : 0)
        : cleanOpening
          ? Number(cleanOpening)
          : 0,
      currentNature: isEditing
        ? initialParty.currentNature || form.balanceNature || 'Dr'
        : form.balanceNature || 'Dr',
    });
  };

  const inputClass =
    'w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-base text-[#111827] placeholder-[#9CA3AF] transition focus:border-[#0F3D2E] focus:outline-none focus:ring-3 focus:ring-[#0F3D2E]/12 sm:text-sm';
  const labelClass =
    'mb-1.5 block text-[13px] font-semibold text-[#374151]';

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Top Back Bar (back button desktop-only; mobile uses system back) */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={onCancel}
          className="hidden w-fit items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#374151] transition hover:bg-[#F9FAFB] md:inline-flex"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Party Ledgers</span>
        </button>

        <span className="text-[13px] text-[#6B7280]">
          Only <span className="font-semibold text-[#111827]">Legal / Trade Name</span> is mandatory; all other fields are optional.
        </span>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="grid grid-cols-1 gap-6 xl:grid-cols-3"
      >
        {/* Main Left Form (2 cols on xl) */}
        <div className="space-y-6 xl:col-span-2">
          {/* 1. Basic Details */}
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs sm:p-6">
            <div className="mb-5 flex items-center justify-between border-b border-[#F3F4F6] pb-3.5">
              <div>
                <h2 className="font-display text-base font-bold text-[#111827]">
                  Basic Details
                </h2>
                <p className="mt-0.5 text-[13px] text-[#6B7280]">
                  {isEditing
                    ? `Editing ${initialParty.partyCode}`
                    : 'Enter legal / trade name and optional party contact details.'}
                </p>
              </div>
              <span className="rounded-full bg-[#F3F4F6] px-2.5 py-1 font-mono text-[13px] font-semibold text-[#374151]">
                {form.partyCode || suggestedCode}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="party-code" className={labelClass}>
                  Party Code
                </label>
                <input
                  id="party-code"
                  type="text"
                  value={form.partyCode}
                  onChange={(e) => updateField('partyCode', e.target.value)}
                  placeholder={`${suggestedCode} · Auto`}
                  className={`${inputClass} bg-[#F9FAFB] font-mono`}
                />
              </div>

              <div>
                <label htmlFor="party-type" className={labelClass}>
                  Party Type
                </label>
                <select
                  id="party-type"
                  value={form.partyType}
                  onChange={(e) => updateField('partyType', e.target.value)}
                  className={inputClass}
                >
                  <option value="">Select type (optional)</option>
                  {PARTY_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="party-name" className={labelClass}>
                  Legal / Trade Name <span className="text-red-600">*</span>
                </label>
                <input
                  id="party-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="Enter legal / trade name"
                  className={`${inputClass} ${
                    nameError
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-500/15'
                      : ''
                  }`}
                />
                {nameError && (
                  <p className="mt-1.5 text-[13px] font-medium text-red-600">
                    {nameError}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="party-mobile" className={labelClass}>
                  Mobile (+91)
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3.5 text-sm font-medium text-[#6B7280]">
                    +91
                  </span>
                  <input
                    id="party-mobile"
                    type="tel"
                    value={form.mobile.replace(/^\+91\s*/, '')}
                    onChange={(e) =>
                      updateField(
                        'mobile',
                        e.target.value ? `+91 ${e.target.value}` : ''
                      )
                    }
                    placeholder="98XXXXXXXX"
                    className={`${inputClass} pl-12`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="party-email" className={labelClass}>
                  Email
                </label>
                <input
                  id="party-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="name@example.com"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="party-pan" className={labelClass}>
                  PAN
                </label>
                <input
                  id="party-pan"
                  type="text"
                  maxLength={10}
                  value={form.pan}
                  onChange={(e) =>
                    updateField('pan', e.target.value.toUpperCase())
                  }
                  placeholder="Enter PAN if applicable"
                  className={`${inputClass} font-mono uppercase`}
                />
              </div>

              <div>
                <label htmlFor="party-gstin" className={labelClass}>
                  GSTIN
                </label>
                <input
                  id="party-gstin"
                  type="text"
                  maxLength={15}
                  value={form.gstin}
                  onChange={(e) =>
                    updateField('gstin', e.target.value.toUpperCase())
                  }
                  placeholder="Enter GSTIN if applicable"
                  className={`${inputClass} font-mono uppercase`}
                />
              </div>

              {/* Registered Address */}
              <div className="sm:col-span-2 pt-2">
                <div className="mb-2.5 text-[12px] font-semibold text-[#4B5563]">
                  Registered Address
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-3">
                    <label htmlFor="party-address" className={labelClass}>
                      Address
                    </label>
                    <input
                      id="party-address"
                      type="text"
                      value={form.address}
                      onChange={(e) => updateField('address', e.target.value)}
                      placeholder="Street, building, area"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="party-city" className={labelClass}>
                      City
                    </label>
                    <input
                      id="party-city"
                      type="text"
                      value={form.city}
                      onChange={(e) => updateField('city', e.target.value)}
                      placeholder="City"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="party-state" className={labelClass}>
                      State
                    </label>
                    <input
                      id="party-state"
                      type="text"
                      value={form.state}
                      onChange={(e) => updateField('state', e.target.value)}
                      placeholder="State"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="party-pin" className={labelClass}>
                      PIN
                    </label>
                    <input
                      id="party-pin"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={form.pin}
                      onChange={(e) => updateField('pin', e.target.value)}
                      placeholder="PIN code"
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="party-notes" className={labelClass}>
                  Notes
                </label>
                <textarea
                  id="party-notes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => updateField('notes', e.target.value)}
                  placeholder="Relationship context and additional details"
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          {/* 2. Initial / Opening Balance Form */}
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs sm:p-6">
            <div className="mb-5 border-b border-[#F3F4F6] pb-3.5">
              <h2 className="font-display text-base font-bold text-[#111827]">
                Initial / Opening Balance
              </h2>
              <p className="mt-0.5 text-[13px] text-[#6B7280]">
                Optional opening ledger balance when setting up this party.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="opening-amount" className={labelClass}>
                  Opening Amount (₹)
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3.5 text-sm font-semibold text-[#6B7280]">
                    ₹
                  </span>
                  <input
                    id="opening-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.openingAmount}
                    onChange={(e) =>
                      updateField('openingAmount', e.target.value)
                    }
                    placeholder="0.00"
                    className={`${inputClass} pl-8 tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="balance-nature" className={labelClass}>
                  Balance Nature
                </label>
                <select
                  id="balance-nature"
                  value={form.balanceNature}
                  onChange={(e) =>
                    updateField('balanceNature', e.target.value)
                  }
                  className={inputClass}
                >
                  {BALANCE_NATURES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="effective-date" className={labelClass}>
                  Effective Date
                </label>
                <input
                  id="effective-date"
                  type="date"
                  value={form.effectiveDate}
                  onChange={(e) =>
                    updateField('effectiveDate', e.target.value)
                  }
                  className={inputClass}
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right Side Panel: Record Control + Guide + Save */}
        <div className="flex flex-col gap-4 sm:gap-5">
          {/* 3. Record Control */}
          <section className="order-1 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs sm:p-6">
            <h2 className="font-display text-sm font-bold text-[#111827]">
              Record Control
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-[#6B7280]">
              Party records can be made inactive without deleting transaction
              history.
            </p>

            <div className="mt-4 grid grid-cols-2 rounded-xl bg-[#F3F4F6] p-1">
              {PARTY_STATUSES.map((statusOption) => {
                const active = form.status === statusOption;
                return (
                  <button
                    key={statusOption}
                    type="button"
                    onClick={() => updateField('status', statusOption)}
                    className={`rounded-lg py-2 text-[13px] font-semibold transition ${
                      active
                        ? statusOption === 'Active'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-white text-[#111827] shadow-xs'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {statusOption}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Reference Guide */}
          <section className="order-3 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs sm:p-6 xl:order-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
              <Info className="h-4 w-4 text-[#0F3D2E]" />
              <span>Balance Guide</span>
            </div>

            <div className="mt-3 space-y-2.5 text-[13px]">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                <div className="font-semibold text-emerald-900">
                  Dr — Receivable (Debit)
                </div>
                <div className="mt-0.5 text-emerald-800/85">
                  Money the party owes you (usually a Customer).
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                <div className="font-semibold text-amber-900">
                  Cr — Payable (Credit)
                </div>
                <div className="mt-0.5 text-amber-800/85">
                  Money you owe the party (usually a Supplier).
                </div>
              </div>
            </div>

            <ul className="mt-4 space-y-1.5 text-[13px] text-[#6B7280]">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0F3D2E]" />
                <span>Legal / Trade Name is the only required field.</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0F3D2E]" />
                <span>Initial balance can be added or edited anytime.</span>
              </li>
            </ul>
          </section>

          {/* Save / Cancel Actions */}
          <div className="order-2 flex flex-col gap-2.5 xl:order-3">
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F3D2E] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0B2E22] focus:outline-none focus:ring-3 focus:ring-[#0F3D2E]/30"
            >
              <Save className="h-4 w-4" />
              <span>{isEditing ? 'Update party' : 'Save party'}</span>
            </button>

            <button
              type="button"
              onClick={onCancel}
              className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#374151] transition hover:bg-[#F9FAFB]"
            >
              Cancel
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
