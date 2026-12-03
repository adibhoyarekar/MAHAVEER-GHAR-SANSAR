const MIGRATION_FLAG_KEY = 'ledgerflow_migrated_to_sync_v1';

function mergeArrayByKey(serverList = [], localList = [], keyFn) {
  const map = new Map();
  for (const item of serverList) {
    map.set(keyFn(item), item);
  }
  for (const item of localList) {
    const k = keyFn(item);
    if (!map.has(k)) {
      map.set(k, item);
    }
  }
  return Array.from(map.values());
}

function mergeTransactionsMap(serverMap = {}, localMap = {}) {
  const merged = { ...serverMap };
  for (const [partyId, localList] of Object.entries(localMap || {})) {
    merged[partyId] = mergeArrayByKey(
      merged[partyId] || [],
      localList || [],
      (tx) => tx.id
    );
  }
  return merged;
}

export async function fetchSharedState() {
  const response = await fetch('/api/sync', { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Sync fetch failed: ${response.status}`);
  }
  return response.json();
}

export async function pushSyncPatch(patch) {
  try {
    const response = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patch }),
    });
    if (!response.ok) return null;
    return response.json();
  } catch {
    return null;
  }
}

/**
 * Loads shared state from /api/sync, seeds missing collections, and merges
 * any pre-existing local browser items once so mobile & desktop stay in sync.
 */
export async function bootstrapSharedState(localSnapshot) {
  const server = await fetchSharedState();
  const alreadyMigrated = (() => {
    try {
      return localStorage.getItem(MIGRATION_FLAG_KEY) === '1';
    } catch {
      return false;
    }
  })();

  const patch = {};

  if (!Array.isArray(server.parties)) {
    patch.parties = localSnapshot.parties;
  } else if (!alreadyMigrated) {
    const merged = mergeArrayByKey(
      server.parties,
      localSnapshot.parties,
      (p) => p.id
    );
    if (merged.length !== server.parties.length) {
      patch.parties = merged;
    }
  }

  if (!server.transactionsByParty || typeof server.transactionsByParty !== 'object') {
    patch.transactionsByParty = localSnapshot.transactionsByParty;
  } else if (!alreadyMigrated) {
    patch.transactionsByParty = mergeTransactionsMap(
      server.transactionsByParty,
      localSnapshot.transactionsByParty
    );
  }

  if (!Array.isArray(server.vouchers)) {
    patch.vouchers = localSnapshot.vouchers;
  } else if (!alreadyMigrated) {
    const merged = mergeArrayByKey(
      server.vouchers,
      localSnapshot.vouchers,
      (v) => v.id
    );
    if (merged.length !== server.vouchers.length) {
      patch.vouchers = merged;
    }
  }

  if (!Array.isArray(server.teamMembers)) {
    patch.teamMembers = localSnapshot.teamMembers;
  } else if (!alreadyMigrated) {
    const merged = mergeArrayByKey(
      server.teamMembers,
      localSnapshot.teamMembers,
      (m) => (m.email || m.id).toLowerCase()
    );
    if (merged.length !== server.teamMembers.length) {
      patch.teamMembers = merged;
    }
  }

  if (!Array.isArray(server.accessRequests)) {
    patch.accessRequests = localSnapshot.accessRequests;
  } else if (!alreadyMigrated) {
    const merged = mergeArrayByKey(
      server.accessRequests,
      localSnapshot.accessRequests,
      (r) => (r.email || '').toLowerCase()
    );
    if (merged.length !== server.accessRequests.length) {
      patch.accessRequests = merged;
    }
  }

  try {
    localStorage.setItem(MIGRATION_FLAG_KEY, '1');
  } catch {
    // Ignore storage errors
  }

  if (Object.keys(patch).length > 0) {
    const updated = await pushSyncPatch(patch);
    return updated || { ...server, ...patch };
  }

  return server;
}
