import { useEffect, useMemo, useState } from 'react';
import { Download, ShieldAlert } from 'lucide-react';
import { BrandHeader } from './components/BrandHeader';
import { SignInForm } from './components/SignInForm';
import { RegisterForm } from './components/RegisterForm';
import { UpdateBanner } from './components/UpdateBanner.jsx';
import { FinanceProvider } from './finance/FinanceContext.jsx';
import { FinanceShell } from './components/finance/FinanceShell.jsx';
import { loadOwnerEmail, loadRequests, loadUsers, resolveAccess, saveOwnerEmail, saveRequests } from './finance/permissions.js';

/**
 * Development-stage sign-in. There is no password check and no server
 * session: the email typed in decides which access record applies. This
 * organises who sees what while the app is being built; it is not
 * authentication. A production backend must replace it.
 */
const SESSION_KEY = 'ledgerflow_session_v2';

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && parsed.email ? parsed : null;
  } catch {
    return null;
  }
}

/** A display name from the user record, else from the email itself. */
function displayName(email, record) {
  if (record?.name) return record.name;
  const local = (email.split('@')[0] || email).split(/[._-]+/).filter(Boolean);
  return local.map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ') || email;
}

function AppContent() {
  const [mode, setMode] = useState('signin');
  const [session, setSession] = useState(loadSession);
  const [requests, setRequests] = useState(loadRequests);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [bootstrapNotice, setBootstrapNotice] = useState(false);

  useEffect(() => {
    const onPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const access = useMemo(() => (session ? resolveAccess(session.email, { ownerEmail: loadOwnerEmail(), users: loadUsers() }) : null), [session]);
  const user = useMemo(() => (session ? { email: session.email, name: displayName(session.email, access?.user) } : null), [session, access]);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const submitRequest = (request) => {
    const next = [{ ...request, name: request.fullName || request.name || '' }, ...requests.filter((r) => r.email.toLowerCase() !== request.email.toLowerCase())];
    setRequests(next);
    saveRequests(next);
  };

  const signIn = (email) => {
    const key = email.trim().toLowerCase();
    // The very first sign-in on a browser with no owner becomes the Admin
    // owner, and is told so. Any later unknown email gets no access.
    if (!loadOwnerEmail()) {
      saveOwnerEmail(key);
      setBootstrapNotice(true);
    }
    const next = { email: key, at: new Date().toISOString() };
    setSession(next);
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    } catch {
      /* private browsing: the session lasts until the tab closes */
    }
  };

  const signOut = () => {
    setSession(null);
    setMode('signin');
    setBootstrapNotice(false);
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  };

  if (session && access && (access.status === 'owner' || access.status === 'granted')) {
    return (
      <FinanceProvider user={user} access={access}>
        {bootstrapNotice && (
          <div role="status" className="flex items-start gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-left text-[11.5px] leading-snug text-amber-900 sm:justify-center sm:text-center sm:text-[12px]">
            <span className="min-w-0 flex-1 sm:flex-none">
              <span className="max-sm:line-clamp-2">{session.email} is now the Admin owner of the books in this browser, because no owner was set. Other people need access granted in Administration → Users.</span>
            </span>
            <button type="button" className="shrink-0 font-semibold underline" onClick={() => setBootstrapNotice(false)}>
              Dismiss
            </button>
          </div>
        )}
        <FinanceShell onSignOut={signOut} installPrompt={installPrompt} onInstallClick={handleInstallClick} />
      </FinanceProvider>
    );
  }

  if (session && access) {
    const pending = requests.some((r) => r.email.toLowerCase() === session.email);
    const reason = {
      none: 'This email has not been given access to these books.',
      inactive: 'Your access has been switched off by the Admin.',
      'not-started': `Your access starts on ${access.user?.accessStart}.`,
      expired: `Your access expired on ${access.user?.accessExpiry}.`,
    }[access.status];
    return (
      <AuthFrame installPrompt={installPrompt} onInstallClick={handleInstallClick}>
        <div className="space-y-4 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#C2410C]" />
          <h1 className="font-display text-xl font-bold text-[#111827]">No access yet</h1>
          <p className="text-sm text-[#4B5563]">
            Signed in as <strong>{session.email}</strong>. {reason}
          </p>
          {access.status === 'none' &&
            (pending ? (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">Your request is waiting for the Admin.</p>
            ) : (
              <button type="button" className="w-full rounded-xl bg-[#0F3D2E] py-2.5 text-sm font-semibold text-white" onClick={() => submitRequest({ email: session.email, fullName: '', requestedAt: new Date().toISOString() })}>
                Request access
              </button>
            ))}
          <button type="button" className="text-sm font-semibold text-[#0F3D2E] underline" onClick={signOut}>
            Use a different email
          </button>
        </div>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame installPrompt={installPrompt} onInstallClick={handleInstallClick}>
      <div role="tablist" aria-label="Authentication mode" className="mb-6 grid grid-cols-2 rounded-xl bg-[#F3F4F6] p-1">
        {[
          ['signin', 'Sign In'],
          ['register', 'Register'],
        ].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => setMode(id)} className={`rounded-lg py-2 text-xs font-semibold transition ${mode === id ? 'bg-white text-[#111827] shadow-xs' : 'text-[#6B7280] hover:text-[#111827]'}`}>
            {label}
          </button>
        ))}
      </div>
      {mode === 'signin' ? <SignInForm onSwitchToRegister={() => setMode('register')} onSignIn={signIn} pendingRequests={requests} /> : <RegisterForm onSwitchToSignIn={() => setMode('signin')} onSubmitAccessRequest={submitRequest} />}
      <p className="mt-5 text-center text-[11px] leading-relaxed text-[#9CA3AF]">Development build: sign-in does not check passwords, and records are kept in this browser only.</p>
    </AuthFrame>
  );
}

function AuthFrame({ children, installPrompt, onInstallClick }) {
  return (
    <div className="relative flex min-h-screen flex-col justify-between bg-[#F6F7F5] px-4 py-6 sm:px-6">
      <header className="mx-auto flex w-full max-w-md items-center justify-between">
        <BrandHeader />
        {installPrompt && (
          <button type="button" onClick={onInstallClick} className="inline-flex items-center gap-1.5 rounded-full border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F3D2E]">
            <Download className="h-3.5 w-3.5" />
            <span>Install App</span>
          </button>
        )}
      </header>
      <main className="mx-auto my-8 w-full max-w-md">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm sm:p-8">{children}</div>
      </main>
      <footer className="mx-auto w-full max-w-md text-center text-xs text-[#9CA3AF]">LedgerFlow · cash books</footer>
    </div>
  );
}

export default function App() {
  return (
    <>
      <AppContent />
      <UpdateBanner />
    </>
  );
}
