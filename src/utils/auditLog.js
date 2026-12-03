import { formatInr } from './partyStorage';

export const AUDIT_ACTIVITIES = [
  'All activities',
  'Entry posted',
  'Entry drafted',
  'Party created',
  'Party modified',
  'Approval reviewed',
  'User access',
  'Sign in',
  'Security alert',
];

const SEVERITY_ALERT = 'alert';
const SEVERITY_REVIEW = 'review';
const SEVERITY_INFO = 'info';

/** Stable per-user session fingerprint so the log reads consistently across reloads. */
const USER_SESSIONS = {
  Aditya: { ip: '103.21.58.14', device: 'Chrome 141 · Windows 11' },
  'Aditya Mehta': { ip: '103.21.58.14', device: 'Chrome 141 · Windows 11' },
  'Sneha Kulkarni': { ip: '103.21.58.22', device: 'Edge 141 · Windows 11' },
  'Rohan Verma': { ip: '49.36.180.77', device: 'Chrome 141 · Android 15' },
  'P. Joshi': { ip: '103.21.58.31', device: 'Safari 18 · macOS 15' },
  'M. Desai': { ip: '182.70.112.9', device: 'Chrome 140 · Android 14' },
  System: { ip: '—', device: 'Scheduled job' },
};

const FALLBACK_DEVICES = [
  'Chrome 141 · Windows 11',
  'Chrome 141 · Android 15',
  'Safari 18 · iOS 18',
  'Edge 141 · Windows 11',
];

function hashString(value) {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) % 100000;
  }
  return hash;
}

function sessionFor(user) {
  if (USER_SESSIONS[user]) return USER_SESSIONS[user];
  const hash = hashString(user || 'unknown');
  return {
    ip: `103.21.${58 + (hash % 6)}.${10 + (hash % 180)}`,
    device: FALLBACK_DEVICES[hash % FALLBACK_DEVICES.length],
  };
}

function isoAt(isoDate, hour, minute) {
  const base = isoDate && isoDate.length >= 10 ? isoDate : todayIso();
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `${base}T${hh}:${mm}:00.000Z`;
}

export function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftIsoDays(isoDate, days) {
  const base = new Date(`${isoDate}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function formatAuditTimestamp(iso) {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso || '—';
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function makeEvent(partial) {
  const session = sessionFor(partial.user);
  return {
    severity: SEVERITY_INFO,
    ip: session.ip,
    device: session.device,
    ...partial,
  };
}

/**
 * Derives the audit trail from live ledger data (vouchers, parties, users,
 * access requests) and the standing security watch entries.
 */
export function buildAuditEvents({
  vouchers = [],
  parties = [],
  teamMembers = [],
  accessRequests = [],
  adminName = 'Admin',
} = {}) {
  const events = [];

  vouchers.forEach((voucher) => {
    const posted = voucher.status === 'Posted';
    events.push(
      makeEvent({
        id: `aud-vch-${voucher.id}`,
        timestamp: voucher.createdAt || isoAt(voucher.date, 10, 0),
        user: voucher.createdBy || adminName,
        userRole: 'Accountant',
        event: posted ? 'Voucher posted' : 'Voucher saved as draft',
        activity: posted ? 'Entry posted' : 'Entry drafted',
        recordId: voucher.voucherNumber,
        recordLabel: `${voucher.voucherType} · ${voucher.partyName || voucher.partyCode || '—'}`,
        changeSummary: [
          `${formatInr(voucher.amount || 0)} ${posted ? 'posted to' : 'staged for'} ${voucher.partyName || 'party'}`,
          voucher.mode ? `via ${voucher.mode}` : null,
          voucher.reference ? `ref ${voucher.reference}` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        severity: posted ? SEVERITY_INFO : SEVERITY_REVIEW,
      })
    );
  });

  parties.forEach((party, index) => {
    events.push(
      makeEvent({
        id: `aud-pty-${party.id}`,
        timestamp: isoAt(party.effectiveDate, 9, 5 + (index % 40)),
        user: adminName,
        userRole: 'Admin',
        event: 'Party ledger created',
        activity: 'Party created',
        recordId: party.partyCode,
        recordLabel: party.name,
        changeSummary: `Opening ${formatInr(Number(party.openingAmount) || 0)} ${party.balanceNature || 'Dr'} · ${party.partyType} · ${party.status}`,
      })
    );

    const drifted =
      Number(party.currentAmount || 0) !== Number(party.openingAmount || 0);
    if (drifted) {
      events.push(
        makeEvent({
          id: `aud-pty-rev-${party.id}`,
          timestamp: isoAt(party.effectiveDate, 16, 20 + (index % 30)),
          user: 'Sneha Kulkarni',
          userRole: 'Accountant',
          event: 'Closing balance reviewed',
          activity: 'Approval reviewed',
          recordId: party.partyCode,
          recordLabel: party.name,
          changeSummary: `Closing recalculated to ${formatInr(Number(party.currentAmount) || 0)} ${party.currentNature || 'Dr'}`,
          severity: SEVERITY_REVIEW,
        })
      );
    }
  });

  teamMembers.forEach((member, index) => {
    events.push(
      makeEvent({
        id: `aud-usr-${member.id}`,
        timestamp: isoAt(shiftIsoDays(todayIso(), -2), 11, 10 + index * 7),
        user: member.assignedBy === 'System' ? 'System' : adminName,
        userRole: 'Admin',
        event: 'Role and access assigned',
        activity: 'User access',
        recordId: member.id.toUpperCase(),
        recordLabel: member.username,
        changeSummary: `${member.role} · ${member.access} · ${member.status}`,
      })
    );

    if (member.status === 'Inactive') {
      events.push(
        makeEvent({
          id: `aud-usr-dis-${member.id}`,
          timestamp: isoAt(shiftIsoDays(todayIso(), -1), 18, 40 + index),
          user: adminName,
          userRole: 'Admin',
          event: 'Account deactivated',
          activity: 'Security alert',
          recordId: member.id.toUpperCase(),
          recordLabel: member.username,
          changeSummary: `Access revoked for ${member.email}`,
          severity: SEVERITY_ALERT,
        })
      );
    }

    if (member.lastActive === 'Now' || member.lastActive === 'Today') {
      events.push(
        makeEvent({
          id: `aud-login-${member.id}`,
          timestamp: isoAt(todayIso(), 9, 2 + index),
          user: member.username,
          userRole: member.role,
          event: 'Signed in',
          activity: 'Sign in',
          recordId: member.id.toUpperCase(),
          recordLabel: member.email,
          changeSummary: 'Session started · password authentication',
        })
      );
    }
  });

  accessRequests.forEach((request, index) => {
    events.push(
      makeEvent({
        id: `aud-req-${request.email}-${index}`,
        timestamp: request.requestedAt || isoAt(todayIso(), 10, 30),
        user: request.fullName || request.email,
        userRole: 'Requester',
        event: 'Access request submitted',
        activity: 'User access',
        recordId: `REQ-${String(index + 1).padStart(4, '0')}`,
        recordLabel: request.email,
        changeSummary: 'Awaiting Admin review · no permissions granted yet',
        severity: SEVERITY_REVIEW,
      })
    );
  });

  // Standing security watch entries raised by the platform itself.
  events.push(
    makeEvent({
      id: 'aud-sec-1',
      timestamp: isoAt(todayIso(), 7, 48),
      user: 'System',
      userRole: 'Platform',
      event: 'Repeated failed sign-in attempts',
      activity: 'Security alert',
      recordId: 'SEC-0001',
      recordLabel: 'branch@northstar.in',
      changeSummary: '4 failed attempts in 6 minutes · account throttled',
      severity: SEVERITY_ALERT,
      ip: '45.118.76.203',
      device: 'Unknown client · Linux',
    }),
    makeEvent({
      id: 'aud-sec-2',
      timestamp: isoAt(shiftIsoDays(todayIso(), -3), 22, 15),
      user: 'System',
      userRole: 'Platform',
      event: 'Sign-in from new device',
      activity: 'Security alert',
      recordId: 'SEC-0002',
      recordLabel: 'rohan.v@northstar.in',
      changeSummary: 'New device fingerprint approved by Admin',
      severity: SEVERITY_ALERT,
      ip: '49.36.180.77',
      device: 'Chrome 141 · Android 15',
    })
  );

  return events.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

export function collectAuditUsers(events) {
  const users = new Set();
  events.forEach((event) => users.add(event.user));
  return ['All users', ...Array.from(users).sort()];
}

/**
 * Applies the date range / user / activity / record-id / search filters and
 * returns both the visible rows and the four headline counters.
 */
export function buildAuditLog({ filters = {}, ...sources } = {}) {
  const allEvents = buildAuditEvents(sources);
  const {
    fromDate = '',
    toDate = '',
    user = 'All users',
    activity = 'All activities',
    recordId = '',
    search = '',
  } = filters;

  const recordNeedle = recordId.trim().toLowerCase();
  const searchNeedle = search.trim().toLowerCase();
  const today = todayIso();

  const events = allEvents.filter((event) => {
    const eventDay = (event.timestamp || '').slice(0, 10);
    if (fromDate && eventDay < fromDate) return false;
    if (toDate && eventDay > toDate) return false;
    if (user !== 'All users' && event.user !== user) return false;
    if (activity !== 'All activities' && event.activity !== activity) {
      return false;
    }
    if (
      recordNeedle &&
      !`${event.recordId} ${event.recordLabel}`.toLowerCase().includes(recordNeedle)
    ) {
      return false;
    }
    if (searchNeedle) {
      const haystack = [
        event.user,
        event.event,
        event.recordId,
        event.recordLabel,
        event.changeSummary,
        event.ip,
        event.device,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(searchNeedle)) return false;
    }
    return true;
  });

  return {
    events,
    users: collectAuditUsers(allEvents),
    totalCount: allEvents.length,
    stats: {
      eventsToday: events.filter(
        (event) => (event.timestamp || '').slice(0, 10) === today
      ).length,
      entriesPosted: events.filter((event) => event.activity === 'Entry posted')
        .length,
      changesReviewed: events.filter(
        (event) => event.severity === SEVERITY_REVIEW
      ).length,
      securityAlerts: events.filter((event) => event.severity === SEVERITY_ALERT)
        .length,
    },
  };
}
