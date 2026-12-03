# LedgerFlow cash books: delivery report

Pull request (draft): https://github.com/adibhoyarekar/MAHAVEER-GHAR-SANSAR/pull/6

## 1. Updated application architecture

The app has four layers:

- **Data:** `src/finance/store.js` keeps `financeV2` in localStorage. `normalizeBooks` rejects anything that is not a v2 book.
- **Rules:** `src/finance/service.js` holds every write operation. Each one validates its input, throws `FinanceError` when it fails, appends a real audit event and returns new state. Nothing is mutated in place.
- **Derived figures:** `src/finance/engine.js` `computeBooks(state)` is the single source of every derived figure: cash, ledgers, receivables, credits, unallocated amounts and settlements. The dashboard, ledgers, reports, visuals and exports all read from it.
- **UI:**
  - `FinanceProvider` (`FinanceContext.jsx`) runs operations, saves them and pushes to dev sync.
  - `FinanceShell` holds hash routing (`#/section/page?params`), the permission-filtered sidebar, global search and the sync chip.
  - The page modules live in `src/components/finance/`.

Supporting modules:

| Module | Purpose |
|---|---|
| `money.js` | Integer paise |
| `importer.js` | Import |
| `backup.js` | Backup v2 |
| `migration.js` | v1 migration |
| `viz.js` | Diagram data |
| `exporters.js` / `pdf.js` | Exports |

The app adds no new dependencies or backend.

## 2. Updated sidebar and navigation

There are 10 groups and 66 pages:

- **Dashboard (3):** Overview, Financial Summary, Today's Activity.
- **Party Management (5):** All, Add, Groups, Details, Import.
- **Cash Transactions (7):** All, Quick Cash Entry, Cash Received, Cash Paid, Combined Receipt, Combined Payment, Contribution Due Entry.
- **Party Ledgers (5):** All, Contribution, Advance, Party Credit, Complete Party Statement.
- **Advance Management (5):** All, Give, Receive Return, Pending Recovery, History.
- **Settlement (7):** Dashboard, Party-wise, Pending Collections, Pending Recoveries, Party Credits, Unallocated, History.
- **Cash Management (6):** Company Cash, Cash Book, Verification, Denomination Counter, Daily Closing, Adjustment History.
- **Visual Analytics (8):** Overview, Money Flow, Party-wise, Custom Group, Contribution Flow, Advance Flow, Timeline, Settlement.
- **Reports (12):** see section 19.
- **Administration (8):** Users, Company Settings, Voucher Settings, Categories, Import/Export, Backup/Restore, Audit History, Data Management.

Navigation details:

- Pages are hidden when the user lacks the permission.
- The sidebar is collapsible and works as a drawer on mobile.
- Global search opens with Ctrl+K.

## 3. Existing pages modified

- `App.jsx`:
  - New session.
  - Owner bootstrap with an on-screen notice.
  - A "No access yet" screen with Request access.
  - Display name taken from the user record or email; no hardcoded names.
- Sign-in and Register forms are reused.
- `adminNavigation.js` is rewritten.
- `exportExcel.js` and `settingsStorage.js` are adjusted for the cash-only model.

## 4. Old features removed

- Bank, UPI, NEFT, RTGS, IMPS, cheque, UTR and IFSC fields and payment modes.
- The old voucher types as live entry types (Sales, Purchase, Contra, Journal).
- The fake IP/device audit entries.
- The hardcoded team list.
- Automatic Admin for unknown emails.

The old `src/components/admin/*` views and old `src/utils/*` storage helpers are no longer imported, so they are not in the bundle. The files still exist in the repo; a cleanup PR can remove them. The exception is `admin/ui.jsx`, which is still used.

## 5. New features created

- Company Cash in Hand.
- Contribution, advance, credit and cash ledgers.
- Reporting and financial groups.
- Combined receipts and payments.
- Unallocated receipts with allocation.
- Party credit refund, retain and adjust.
- 7-status settlements.
- Cash verification with a denomination counter.
- Daily closing.
- Reversals.
- Dashboard with 14 cards and 8 charts.
- 8 visual analytics pages.
- 12 reports.
- Users with 31 permissions.
- Import into 7 targets.
- Backup v2 with a safety snapshot.
- Audit history.
- Global search.
- v1 migration with legacy review.
- Sample data loader.

## 6. Complete form inventory

1. Add/Edit Party
2. Party Group
3. Quick Cash Entry
4. Cash Received
5. Cash Paid
6. Combined Receipt
7. Combined Payment
8. Contribution Due
9. Give Advance
10. Advance Return
11. Allocate Unallocated Receipt
12. Credit Action (refund/adjust/new)
13. New Settlement
14. Settlement Cash
15. Cash Verification
16. Daily Closing
17. Reversal
18. Custom Group Visualization
19. Report filters
20. User
21. Company Settings
22. Voucher Settings
23. Category
24. Import
25. Backup restore
26. Access request

## 7. Complete form fields (key forms)

- **User (13 fields):** User ID (assigned automatically), full name, email, mobile, assigned role, access mode, account status, access start date, access expiry date (optional), description, added by, created date, and permissions (checkboxes, starting at View Only).
- **New Settlement:** settlement ID, voucher number, date, party, period from/to, prepared by, status and notes. It also shows the contribution, advance and credit figures computed from the books, and the approved adjustment.
- **Custom Group Visualization:** party group, a party picker, selection name, date from/to, visualization type, save selection and open a saved selection.
- **Cash entries:** date, party, category, amount, remarks, voucher number (auto).

The UI is the full reference for every field.

## 8. Updated data structures

`financeV2` contains:

- `parties`
- `groups`
- `transactions`, each with:
  - `direction` in/out/none
  - `ledger`
  - `allocations[]`
  - `status`: Posted/Reversed
  - `reversalOf`
- `settlements`, each with status history, `periodFrom`, `periodTo` and `approvedAdjustment`
- `verifications`
- `closings`
- `audit[]`
- `settings`
- `counters`

All amounts are integer paise.

## 9. Migration summary

`migration.js`:

1. **Previews** v1 data.
2. **Maps records:**
   - Cash Receipt and Cash Payment are suggested as cash entries.
   - Sales, Purchase and Journal are kept as legacy records for review.
   - Contra is archived as unsupported (a bank transfer).
3. **Applies** after confirmation.

Legacy records keep `oldNumber`, `oldType` and `oldMode`, with `reviewStatus` "Pending review". v1 data is never deleted automatically.

## 10. Financial calculation logic

- **Cash:** opening cash + posted cash in − posted cash out.
- **Contribution receivable** for each party: dues − contribution receipts.
  - When receipts exceed dues, the excess is credit.
  - Net receivable = gross receivable − credit.
- **Advances outstanding:** advances given − returns.
  - Returns above the amount given become advance-return credit.
- **Unallocated:** a group receipt amount minus its allocations.
  - Allocation moves the ledger effect only. Cash is counted once.
- **Reversed records** drop out of every figure.
- **Settlement figures** come from `calculateSettlement(books, partyId)`.
- **Verification differences** are recorded and need Admin approval. They are never posted silently.

## 11. Admin and user permission configuration

- There are 31 permissions.
- New users start at View Only.
- Admin-only permissions are disabled for non-Admin roles.
- Access start and expiry dates are enforced at sign-in.
- Access requests can be granted or declined.
- The first sign-in on a browser with no owner becomes the Admin owner and is told so. Every other unknown email gets no access.

## 12. Party management workflow

1. Add a party.
2. Assign it to groups.
3. Open the profile, which has 9 summary cards and these tabs:
   - Statement
   - Contribution
   - Advance
   - Credit
   - Settlement
   - Diagrams
4. Use the profile's actions: receive, pay, advance, return, credit action and settle.

## 13. Group management workflow

- **Reporting groups** only collect parties for views and reports.
- **Financial groups** can receive one combined receipt. It is held as unallocated until it is allocated to member parties. Allocation never duplicates cash.

## 14. Transaction workflow

1. Enter the record. A voucher number is assigned automatically.
2. Validation runs.
3. The record is posted to the cash book and the party ledger.
4. An audit event is written.
5. Corrections are made by reversal only. Posted records are never deleted.

## 15. Settlement workflow

1. **Draft.** Preparing a settlement does not move cash.
2. **Pending Approval.**
3. **Approved** or **Rejected**.
4. Collect or pay cash. This posts a linked receipt or payment.
5. **Partially Settled** or **Settled**.

A settlement can be **Cancelled** while it is open. Every status change is kept in the settlement's history.

## 16. Visualization components

Built with SVG and no chart library:

- Money flow diagram
- Sankey
- Relationship diagram
- Waterfall
- Step diagrams
- Timeline
- Bar, line and donut charts

Each page has a Diagram, Chart and Table view switch. Diagrams export as SVG or PNG; tables export as CSV or Excel.

## 17. Party-wise visualization details

For any party you get:

- Contribution and advance step diagrams.
- A relationship diagram linking the party to company cash.
- A waterfall from dues to net.
- The party's timeline.
- A settlement breakdown.

## 18. Custom group visualization details

- Choose any combination of parties and/or groups, a period, ledgers and transaction types. Selections can be saved and reloaded (`?group=`).
- The result shows the combined money flow, a table for each party and the totals.
- Every number comes from `computeBooks`.

## 19. Report and export functionality

There are 12 reports:

1. Daily
2. Monthly
3. Party
4. Group
5. Contribution
6. Advance
7. Cash receipts
8. Cash payments
9. Outstanding
10. Credit
11. Settlement
12. Audit

- Every report has filters and exports to CSV, Excel and PDF/print.
- The same tables are used on screen and in exports.
- A full workbook export has 9 sheets.

## 20. Backup and restore changes

- Backup version 2 holds the books, settings, users, requests and owner.
- Restore validates the file and saves a safety snapshot of the current data first. The snapshot can be restored from the same page.

## 21. Testing results

| Test | Result |
|---|---|
| `npx vite build` | Passes |
| `npm run test:accounting` | **56 / 56 checks pass** |
| Playwright crawl of all 66 navigation routes, plus party pages and tabs | 0 page errors |
| Playwright workflows | 16 / 16 ok, 0 page errors |

The 56 accounting checks cover:

| Figure | Result |
|---|---|
| Cash | ₹37 |
| Gross receivable | ₹30 |
| Contribution credit | ₹2 |
| Net receivable | ₹28 |
| Outstanding advances | ₹4 |
| Advance-return credit | ₹4 |
| Unallocated | ₹15 |
| Cash in | ₹51 |
| Cash out | ₹14 |

They also cover reversals, settlements, verification and 6 import-safety checks.

The workflow checks confirmed that:

- Allocating 5/5/5 keeps cash at ₹37 and brings unallocated to ₹0.
- A settlement leaves cash unchanged until collection, then cash rises to ₹42 and the status shows Settled.
- A count difference without remarks is refused, and book cash stays ₹42.
- The money flow SVG exports.
- The custom group shows 3 parties.
- On iPhone 13 the sidebar works and there is no horizontal overflow.

## 22. Known frontend/localStorage limitations

- Data lives in each browser's localStorage. Users on the Vercel site do **not** share data.
- Sign-in checks no password.
- Permissions are enforced client-side only. They are a UI/workflow prototype.
- The audit log is not tamper-proof.
- `/api/sync` exists only on the local dev server. Sync failures are shown in the header chip.
- The JS bundle is about 680 KB.

This is **not** a secure production accounting system.

## 23. Future backend integration requirements

- A server database with the same v2 data structure. Amounts stay in paise, and transactions are append-only.
- Real authentication.
- Server-side authorization on every write, mirroring the 31 permissions.
- Running the `service.js` validations on the server.
- An append-only audit store.
- Multi-user concurrency and conflict handling.
- Server backups.
- A one-time import of each browser's localStorage books through the existing backup v2 file.
