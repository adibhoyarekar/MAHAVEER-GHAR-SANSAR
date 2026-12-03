# LedgerFlow cash books: development stage

This build is a frontend prototype of a cash-only party management and
settlement system. It is **not** a secure production accounting system.

## What this build is

- One account, **Company Cash in Hand**. There is no bank, UPI, NEFT, RTGS,
  IMPS, cheque, UTR or IFSC handling.
- Separate ledgers for contributions, advances, party credit and company cash.
- Settlements, cash verification, daily closing, reversals, reports,
  visualizations, import, backup and audit, all computed in the browser.

## Limits you should know about

- **Storage is the browser's localStorage.** Each browser keeps its own copy
  of the books. Several people opening the deployed site do **not** share the
  same data automatically. Clearing site data deletes the books, so take a
  backup (Administration → Backup) regularly.
- **Sign-in checks no password.** The email typed in decides which access
  record applies. The first email to sign in on a browser with no owner
  becomes the Admin owner, and is told so on screen. Any later unknown email
  gets no access until the Admin grants it.
- **Permissions are enforced in the browser only.** They organise the
  workflow. Anyone with access to the browser's developer tools can change
  the data. This is a UI/workflow prototype, not access control.
- **The audit log is not tamper-proof.** It records real actions taken in
  this app, but it lives in the same localStorage as the books.
- **Dev sync exists only on the local dev server.** `npm run dev` exposes
  `/api/sync` so tabs on one machine can share books during development. A
  static deployment such as Vercel has no such endpoint. The header chip shows
  when sync is unavailable or has failed; failures are not hidden.

## Before production

A production release needs a real backend database, server-side
authentication, server-side authorization on every write, and an append-only
audit store. None of that is part of this phase.

## Tests

```bash
npm run test:accounting
```

Runs 56 checks on the sample books (cash ₹37, gross receivable ₹30, credit
₹2, net receivable ₹28, advances ₹4, advance-return credit ₹4, unallocated
₹15, cash in ₹51, cash out ₹14) and on import duplicate protection.
