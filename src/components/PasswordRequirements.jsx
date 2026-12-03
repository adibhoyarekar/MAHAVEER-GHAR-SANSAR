import { Check, ShieldCheck } from 'lucide-react';
import {
  evaluatePassword,
  MIN_PASSWORD_LENGTH,
} from '../utils/passwordValidation';

const RULE_META = {
  length: { shortLabel: 'At least 8 characters' },
  uppercase: { shortLabel: 'Uppercase', badge: 'A–Z' },
  lowercase: { shortLabel: 'Lowercase', badge: 'a–z' },
  number: { shortLabel: 'Number', badge: '0–9' },
  special: { shortLabel: 'Special', badge: '!@#' },
};

/**
 * Displays a compact, live password strength bar and rule chips
 * clearly separating completed rules from remaining requirements.
 */
export function PasswordRequirements({ password }) {
  const { rules, metCount, remainingCount, totalCount, isValid } =
    evaluatePassword(password);

  const progressPct = Math.round((metCount / totalCount) * 100);
  const charsEntered = Math.min(password.length, MIN_PASSWORD_LENGTH);
  const charsRemaining = Math.max(0, MIN_PASSWORD_LENGTH - password.length);

  const barColor =
    metCount === 0
      ? 'bg-transparent'
      : isValid
        ? 'bg-emerald-600'
        : metCount >= 3
          ? 'bg-[#0F3D2E]'
          : 'bg-amber-500';

  return (
    <div
      className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB]/80 p-3.5"
      aria-live="polite"
    >
      {/* Header + remaining pill */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ShieldCheck
            className={`h-3.5 w-3.5 ${
              isValid ? 'text-emerald-600' : 'text-[#6B7280]'
            }`}
          />
          <span className="text-xs font-semibold text-[#111827]">
            Password requirements
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors ${
            isValid
              ? 'bg-emerald-100 text-emerald-800'
              : 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
          }`}
        >
          {isValid ? 'All met' : `${remainingCount} remaining`}
        </span>
      </div>

      {/* Smooth continuous progress bar */}
      <div
        className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]"
        aria-hidden="true"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ease-out ${barColor}`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* 2-column compact rule tiles */}
      <div className="grid grid-cols-2 gap-1.5">
        {rules.map((rule) => {
          const meta = RULE_META[rule.id];
          const isLength = rule.id === 'length';

          return (
            <div
              key={rule.id}
              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition-all duration-200 ${
                isLength ? 'col-span-2' : ''
              } ${
                rule.met
                  ? 'border-emerald-200 bg-emerald-50/75 text-emerald-900'
                  : 'border-[#E5E7EB] bg-white text-[#4B5563]'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    rule.met
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-[#D1D5DB] bg-white'
                  }`}
                >
                  {rule.met && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                </span>
                <span className={`truncate ${rule.met ? 'font-medium' : ''}`}>
                  {meta.shortLabel}
                </span>
              </span>

              {isLength ? (
                <span
                  className={`shrink-0 text-[11px] font-semibold tabular-nums ${
                    rule.met ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {rule.met
                    ? `${MIN_PASSWORD_LENGTH}+ chars`
                    : `${charsEntered}/${MIN_PASSWORD_LENGTH} · ${charsRemaining} left`}
                </span>
              ) : (
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                    rule.met
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-[#F3F4F6] text-[#6B7280]'
                  }`}
                >
                  {meta.badge}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
