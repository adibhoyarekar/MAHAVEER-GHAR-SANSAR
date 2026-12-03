import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { BrandHeader } from './components/BrandHeader';
import { SignInForm } from './components/SignInForm';
import { RegisterForm } from './components/RegisterForm';
import { AdminLayout } from './components/admin/AdminLayout';
import { fetchSharedState, pushSyncPatch } from './utils/syncClient';
import { loadAccessRequests, saveAccessRequests } from './utils/userStorage';

const SESSION_KEY = 'ledgerflow_admin_session';

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Derives a clean Admin display name and initials from the sign-in email.
 */
function deriveAdminProfile(email) {
  const localPart = (email.split('@')[0] || '').trim();
  const normalized = localPart.toLowerCase();

  if (!normalized || normalized === 'admin' || normalized.startsWith('aditya')) {
    return { name: 'Aditya', initials: 'AD', email };
  }

  const parts = localPart
    .split(/[._-]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const first = parts[0]
    ? parts[0].charAt(0).toUpperCase() + parts[0].slice(1).toLowerCase()
    : 'Aditya';
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : first.slice(0, 2).toUpperCase();

  return { name: first, initials, email };
}

export default function App() {
  const [mode, setMode] = useState('signin');
  const [pendingRequests, setPendingRequests] = useState(loadAccessRequests);
  const [adminUser, setAdminUser] = useState(loadSession);
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    fetchSharedState()
      .then((server) => {
        if (Array.isArray(server?.accessRequests)) {
          setPendingRequests(server.accessRequests);
          saveAccessRequests(server.accessRequests);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
    };
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleSubmitAccessRequest = (request) => {
    setPendingRequests((prev) => {
      const next = [
        request,
        ...prev.filter(
          (item) => item.email.toLowerCase() !== request.email.toLowerCase()
        ),
      ];
      saveAccessRequests(next);
      pushSyncPatch({ accessRequests: next });
      return next;
    });
  };

  const handleSignIn = (email) => {
    const profile = deriveAdminProfile(email);
    setAdminUser(profile);
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(profile));
    } catch {
      // Ignore storage quota errors in private browsing
    }
  };

  const handleSignOut = () => {
    setAdminUser(null);
    setMode('signin');
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  if (adminUser) {
    return (
      <AdminLayout
        adminUser={adminUser}
        onSignOut={handleSignOut}
        installPrompt={installPrompt}
        onInstallClick={handleInstallClick}
      />
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col justify-between bg-[#F6F7F5] px-4 py-6 sm:px-6">
      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-md items-center justify-between">
        <BrandHeader />

        {installPrompt && (
          <button
            type="button"
            onClick={handleInstallClick}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F3D2E] shadow-xs transition hover:border-[#0F3D2E]/40 hover:bg-[#F9FAFB]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Install App</span>
          </button>
        )}
      </header>

      {/* Main Auth Card */}
      <main className="mx-auto my-8 w-full max-w-md">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm sm:p-8">
          {/* Mode Switcher */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mb-6 grid grid-cols-2 rounded-xl bg-[#F3F4F6] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => setMode('signin')}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'signin'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => setMode('register')}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'register'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Register
            </button>
          </div>

          {mode === 'signin' ? (
            <SignInForm
              onSwitchToRegister={() => setMode('register')}
              onSignIn={handleSignIn}
              pendingRequests={pendingRequests}
            />
          ) : (
            <RegisterForm
              onSwitchToSignIn={() => setMode('signin')}
              onSubmitAccessRequest={handleSubmitAccessRequest}
            />
          )}
        </div>
      </main>

      {/* Minimal Footer */}
      <footer className="mx-auto w-full max-w-md text-center text-xs text-[#9CA3AF]">
        LedgerFlow Accounting ERP · PWA
      </footer>
    </div>
  );
}
