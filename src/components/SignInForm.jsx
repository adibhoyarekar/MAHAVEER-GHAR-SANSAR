import { useState } from 'react';
import { ArrowRight, Clock3 } from 'lucide-react';
import { FormField } from './FormField';

/**
 * Sign In view containing strictly Email, Password, Sign In submit, and Register option.
 */
export function SignInForm({ onSwitchToRegister, onSignIn, pendingRequests }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState(null);

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmedEmail = email.trim();
    const normalizedEmail = trimmedEmail.toLowerCase();

    const matchingPending = pendingRequests.find(
      (req) => req.email.toLowerCase() === normalizedEmail
    );

    if (matchingPending) {
      setStatus({
        type: 'pending',
        message: `Access request for ${matchingPending.email} is currently pending admin approval.`,
      });
      return;
    }

    onSignIn(trimmedEmail);
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827]">
          Sign in
        </h1>
        <p className="mt-1 text-sm text-[#6B7280]">
          Enter your email and password to access LedgerFlow.
        </p>
      </div>

      {status && (
        <div
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs font-medium text-amber-900"
        >
          <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{status.message}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField
          id="signin-email"
          label="Email"
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status) setStatus(null);
          }}
          placeholder="you@company.com"
          autoComplete="email"
        />

        <FormField
          id="signin-password"
          label="Password"
          type="password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (status) setStatus(null);
          }}
          placeholder="Enter your password"
          autoComplete="current-password"
        />

        <button
          type="submit"
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F3D2E] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0B2E22] focus:outline-none focus:ring-3 focus:ring-[#0F3D2E]/30 active:scale-[0.99]"
        >
          <span>Sign In</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      <div className="mt-6 border-t border-[#E5E7EB] pt-5 text-center">
        <p className="text-sm text-[#6B7280]">
          Need workspace access?{' '}
          <button
            type="button"
            onClick={onSwitchToRegister}
            className="font-semibold text-[#0F3D2E] underline-offset-4 transition hover:underline focus:outline-none"
          >
            Register
          </button>
        </p>
      </div>
    </div>
  );
}
