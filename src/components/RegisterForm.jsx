import { useState } from 'react';
import { Send, CheckCircle2, ArrowLeft } from 'lucide-react';
import { FormField } from './FormField';
import { PasswordRequirements } from './PasswordRequirements';
import { evaluatePassword } from '../utils/passwordValidation';

/**
 * Register view with Full Name, Email, Password, visible password checklist,
 * and Send Access Request workflow.
 */
export function RegisterForm({ onSwitchToSignIn, onSubmitAccessRequest }) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submittedRequest, setSubmittedRequest] = useState(null);

  const passwordStatus = evaluatePassword(password);
  const canSubmit =
    fullName.trim().length > 0 &&
    email.trim().length > 0 &&
    passwordStatus.isValid;

  const handleSubmit = (event) => {
    event.preventDefault();

    if (!passwordStatus.isValid) {
      setError(
        `Please complete all password requirements (${passwordStatus.remainingCount} remaining).`
      );
      return;
    }

    const request = {
      fullName: fullName.trim(),
      email: email.trim(),
      requestedAt: new Date().toISOString(),
    };

    onSubmitAccessRequest(request);
    setSubmittedRequest(request);
    setError('');
  };

  if (submittedRequest) {
    return (
      <div className="py-2 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h2 className="font-display text-xl font-bold text-[#111827]">
          Access request sent
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#6B7280]">
          Your request for{' '}
          <span className="font-semibold text-[#111827]">
            {submittedRequest.fullName}
          </span>{' '}
          ({submittedRequest.email}) has been submitted for admin approval.
        </p>

        <div className="mt-5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3 text-left text-xs text-[#4B5563]">
          <div className="flex items-center justify-between">
            <span className="font-medium text-[#6B7280]">Status</span>
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              Pending Approval
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onSwitchToSignIn}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F3D2E] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0B2E22] focus:outline-none focus:ring-3 focus:ring-[#0F3D2E]/30"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Sign In</span>
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827]">
          Request access
        </h1>
        <p className="mt-1 text-sm text-[#6B7280]">
          Fill in your details and set a strong password to send an access
          request.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField
          id="register-fullname"
          label="Full Name"
          type="text"
          value={fullName}
          onChange={(e) => {
            setFullName(e.target.value);
            if (error) setError('');
          }}
          placeholder="Aditya Bhoyarekar"
          autoComplete="name"
        />

        <FormField
          id="register-email"
          label="Email"
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError('');
          }}
          placeholder="you@company.com"
          autoComplete="email"
        />

        <FormField
          id="register-password"
          label="Password"
          type="password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (error) setError('');
          }}
          placeholder="Create a strong password"
          autoComplete="new-password"
        />

        <PasswordRequirements password={password} />

        <button
          type="submit"
          disabled={!canSubmit}
          className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F3D2E] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0B2E22] focus:outline-none focus:ring-3 focus:ring-[#0F3D2E]/30 disabled:cursor-not-allowed disabled:bg-[#9CA3AF] disabled:shadow-none"
        >
          <Send className="h-4 w-4" />
          <span>Send Access Request</span>
        </button>
      </form>

      <div className="mt-6 border-t border-[#E5E7EB] pt-5 text-center">
        <p className="text-sm text-[#6B7280]">
          Already have an account?{' '}
          <button
            type="button"
            onClick={onSwitchToSignIn}
            className="font-semibold text-[#0F3D2E] underline-offset-4 transition hover:underline focus:outline-none"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
}
