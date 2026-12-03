const TEAM_MEMBERS_KEY = 'ledgerflow_team_members_v1';
const ACCESS_REQUESTS_KEY = 'ledgerflow_access_requests';

export const USER_ROLES = ['Admin', 'Accountant', 'Entry user', 'Read only'];
export const ACCESS_MODES = ['Edit', 'View only'];
export const USER_STATUSES = ['Active', 'Inactive'];

export const DEFAULT_TEAM_MEMBERS = [
  {
    id: 'usr-1',
    username: 'Aditya Mehta',
    email: 'admin@northstar.in',
    role: 'Admin',
    assignedBy: 'System',
    lastActive: 'Now',
    access: 'Edit',
    status: 'Active',
  },
  {
    id: 'usr-2',
    username: 'Sneha Kulkarni',
    email: 'sneha.k@northstar.in',
    role: 'Accountant',
    assignedBy: 'Aditya',
    lastActive: '14 mins ago',
    access: 'Edit',
    status: 'Active',
  },
  {
    id: 'usr-3',
    username: 'Rohan Verma',
    email: 'rohan.v@northstar.in',
    role: 'Entry user',
    assignedBy: 'Aditya',
    lastActive: 'Today, 02:15 PM',
    access: 'Edit',
    status: 'Active',
  },
  {
    id: 'usr-4',
    username: 'P. Joshi',
    email: 'support@northstar.in',
    role: 'Read only',
    assignedBy: 'Aditya',
    lastActive: '27 Nov 2026',
    access: 'View only',
    status: 'Active',
  },
  {
    id: 'usr-5',
    username: 'M. Desai',
    email: 'branch@northstar.in',
    role: 'Entry user',
    assignedBy: 'Aditya',
    lastActive: '25 Nov 2026',
    access: 'View only',
    status: 'Inactive',
  },
];

const DEFAULT_PENDING_REQUESTS = [
  {
    fullName: 'Karan Malhotra',
    email: 'karan.m@northstar.in',
    requestedAt: '2026-12-02T10:30:00.000Z',
  },
];

export function loadTeamMembers() {
  try {
    const raw = localStorage.getItem(TEAM_MEMBERS_KEY);
    if (!raw) return DEFAULT_TEAM_MEMBERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_TEAM_MEMBERS;
  } catch {
    return DEFAULT_TEAM_MEMBERS;
  }
}

export function saveTeamMembers(members) {
  try {
    localStorage.setItem(TEAM_MEMBERS_KEY, JSON.stringify(members));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAccessRequests() {
  try {
    const raw = localStorage.getItem(ACCESS_REQUESTS_KEY);
    if (!raw) return DEFAULT_PENDING_REQUESTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_PENDING_REQUESTS;
  } catch {
    return DEFAULT_PENDING_REQUESTS;
  }
}

export function saveAccessRequests(requests) {
  try {
    localStorage.setItem(ACCESS_REQUESTS_KEY, JSON.stringify(requests));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatRequestTime(isoString) {
  if (!isoString) return 'Just now';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Recent';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
