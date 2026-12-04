/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { computeBooks } from './engine.js';
import { FinanceError, actorName } from './service.js';
import { resolveRoute } from '../data/adminNavigation.js';
import { loadBooks, saveBooks, probeSync, pushBooks, pullBooks, revisionOf, normalizeBooks } from './store.js';
import { makeFormatters } from './format.js';
import { loadSettings, saveSettings as persistSettings } from '../utils/settingsStorage.js';
import { loadUsers, saveUsers as persistUsers, loadRequests, saveRequests as persistRequests, loadOwnerEmail, can as canDo } from './permissions.js';

const FinanceContext = createContext(null);

/* ------------------------------------------------------------------ */
/* Hash routing: #/section/page?key=value                              */
/* ------------------------------------------------------------------ */

function parseHash() {
  const raw = (window.location.hash || '').replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const params = Object.fromEntries(new URLSearchParams(query));
  return resolveRoute({ path: path || 'dashboard/overview', params });
}

export function buildHref(path, params = {}) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
  return `#/${path}${q ? `?${q}` : ''}`;
}

export function FinanceProvider({ user, access, children }) {
  const [state, setState] = useState(loadBooks);
  const stateRef = useRef(state);
  const [settings, setSettings] = useState(loadSettings);
  const [users, setUsers] = useState(loadUsers);
  const [requests, setRequests] = useState(loadRequests);
  const [route, setRoute] = useState(parseHash);
  const [sync, setSync] = useState({ mode: 'checking', message: 'Checking for a sync server…', at: null });
  const pendingPush = useRef(false);

  const actor = useMemo(() => ({ name: user.name, email: user.email }), [user.name, user.email]);
  const fmt = useMemo(() => makeFormatters(settings), [settings]);
  const books = useMemo(() => computeBooks(state), [state]);

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((path, params = {}) => {
    const href = buildHref(path, params);
    if (window.location.hash === href) setRoute(parseHash());
    else window.location.hash = href;
    window.scrollTo({ top: 0 });
  }, []);

  /* ---- persistence + optional dev sync ---- */

  const push = useCallback(async (next) => {
    if (sync.mode !== 'shared-dev' && sync.mode !== 'error') return;
    pendingPush.current = true;
    try {
      await pushBooks(next);
      setSync({ mode: 'shared-dev', message: 'Saved to the local sync server', at: new Date().toISOString() });
    } catch (error) {
      setSync({ mode: 'error', message: `Not synced: ${error.message} Changes are kept in this browser.`, at: null });
    } finally {
      pendingPush.current = false;
    }
  }, [sync.mode]);

  const commit = useCallback((next) => {
    const stamped = { ...next, config: { ...next.config, revision: revisionOf(next) + 1, updatedAt: new Date().toISOString() } };
    const saved = saveBooks(stamped);
    if (!saved.ok) {
      throw new FinanceError([{ field: null, message: `Not saved — the browser refused to store the change (${saved.error}). Nothing was recorded.` }]);
    }
    stateRef.current = stamped;
    setState(stamped);
    push(stamped);
    return stamped;
  }, [push]);

  useEffect(() => {
    let active = true;
    probeSync().then(async ({ available, server }) => {
      if (!active) return;
      if (!available) {
        setSync({ mode: 'local', message: 'Saved in this browser only. Other devices and users do not see these records.', at: null });
        return;
      }
      const remote = normalizeBooks(server?.financeV2);
      if (remote && revisionOf(remote) > revisionOf(stateRef.current)) {
        saveBooks(remote);
        stateRef.current = remote;
        setState(remote);
      } else if (revisionOf(stateRef.current) > 0) {
        try {
          await pushBooks(stateRef.current);
        } catch (error) {
          setSync({ mode: 'error', message: `Not synced: ${error.message}`, at: null });
          return;
        }
      }
      setSync({ mode: 'shared-dev', message: 'Synced with the local sync server (development only)', at: new Date().toISOString() });
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (sync.mode !== 'shared-dev') return undefined;
    const id = window.setInterval(async () => {
      if (pendingPush.current) return;
      try {
        const remote = await pullBooks();
        if (remote && revisionOf(remote) > revisionOf(stateRef.current)) {
          saveBooks(remote);
          stateRef.current = remote;
          setState(remote);
        }
      } catch (error) {
        setSync({ mode: 'error', message: `Sync check failed: ${error.message}`, at: null });
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [sync.mode]);

  const retrySync = useCallback(async () => {
    try {
      await pushBooks(stateRef.current);
      setSync({ mode: 'shared-dev', message: 'Synced with the local sync server (development only)', at: new Date().toISOString() });
    } catch (error) {
      setSync({ mode: 'error', message: `Not synced: ${error.message}`, at: null });
    }
  }, []);

  /* ---- operations ---- */

  /**
   * Runs one service operation against the latest state. Returns
   * { ok, record, duplicate } or { ok: false, errors }.
   */
  const run = useCallback(
    (operation, input, options) => {
      try {
        const result = operation(stateRef.current, input, actor, options);
        if (!result.duplicate) commit(result.state);
        return { ok: true, record: result.record, duplicate: Boolean(result.duplicate) };
      } catch (error) {
        if (error instanceof FinanceError) return { ok: false, errors: error.errors };
        console.error(error);
        return { ok: false, errors: [{ field: null, message: error?.message || 'Something went wrong. Nothing was saved.' }] };
      }
    },
    [actor, commit]
  );

  /** Records a non-financial event (backup, import, users, settings). */
  const logEvent = useCallback(
    (event) => {
      const entry = {
        id: `aud_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
        at: new Date().toISOString(),
        user: actorName(actor),
        userEmail: actor.email,
        previous: null,
        next: null,
        reason: '',
        ...event,
      };
      try {
        commit({ ...stateRef.current, audit: [...(stateRef.current.audit || []), entry] });
      } catch {
        /* the audit write failed with the same storage error the caller saw */
      }
    },
    [actor, commit]
  );

  /** Re-reads the books saved in this browser (another tab may have written). */
  const reload = useCallback(() => {
    const stored = loadBooks();
    stateRef.current = stored;
    setState(stored);
    return stored;
  }, []);

  /** Replaces the whole book (restore, migration). */
  const replaceState = useCallback((next) => commit(next), [commit]);

  const saveSettings = useCallback(
    (next, description = 'Changed company settings.') => {
      const previous = settings;
      setSettings(next);
      persistSettings(next);
      const changed = Object.keys(next).filter((k) => JSON.stringify(next[k]) !== JSON.stringify(previous[k]));
      logEvent({ module: 'Settings', action: 'Settings changed', recordId: 'Company settings', previous: Object.fromEntries(changed.map((k) => [k, k === 'logo' ? '(image)' : previous[k]])), next: Object.fromEntries(changed.map((k) => [k, k === 'logo' ? '(image)' : next[k]])), description });
    },
    [settings, logEvent]
  );

  const saveUsers = useCallback((next) => {
    setUsers(next);
    return persistUsers(next);
  }, []);

  const saveRequests = useCallback((next) => {
    setRequests(next);
    persistRequests(next);
  }, []);

  const value = useMemo(
    () => ({
      state,
      books,
      settings,
      fmt,
      actor,
      user,
      access,
      can: (permission) => canDo(access, permission),
      isAdmin: Boolean(access?.isAdmin),
      ownerEmail: loadOwnerEmail(),
      run,
      logEvent,
      replaceState,
      reload,
      saveSettings,
      setSettingsDirect: (next) => {
        setSettings(next);
        persistSettings(next);
      },
      users,
      saveUsers,
      requests,
      saveRequests,
      sync,
      retrySync,
      route,
      navigate,
    }),
    [state, books, settings, fmt, actor, user, access, run, logEvent, replaceState, reload, saveSettings, users, saveUsers, requests, saveRequests, sync, retrySync, route, navigate]
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
