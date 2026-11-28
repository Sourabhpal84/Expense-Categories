# MAGNEETOZ Business Management

Three-cart operating and finance workspace for **MAGNEETOZ — Taste of Attraction**. Built with Next.js 14, TypeScript, Firebase Authentication, Firestore, Firebase Storage, and Netlify.

## Workspace

- Owner dashboard with date and month totals derived from saved entries; empty accounts show zero rather than sample financial figures.
- One daily close for Existing Cart, GNIOT College Cart, and Jagat Market Cart. The dated Firestore document ID is deterministic, so one date has one record. Inputs are controlled in shared state and drafts autosave per date in browser storage.
- Expense entry by cart or central kitchen, category, date, payment mode, description, and optional image/PDF receipt. Central expenses can be split across carts with percentages that total 100%.
- Separate Kotak, Indian Bank, and SBI balances. Deposits, withdrawals, and paired inter-bank transfers are recorded as bank movements; transfers are excluded from sales and expenses.
- Central and cart inventory with purchases, transfers, consumption, wastage, stock thresholds, and immutable movement history. Transfers adjust both locations in one Firestore transaction and are not purchases.
- Daily and monthly reports with date filters, CSV export, A4 PDF download, and browser printing.
- Existing sign-in and Google authentication, Firebase project configuration, Netlify deployment, and ordering/kitchen modules are retained.

## Financial rules

- Gross sales combine the three carts. Swiggy commission is 35% and Zomato commission is 45%, with GST already included. Ownly commission is 0%.
- Cash/UPI closing checks use the opening balance, direct cash/UPI sales, and the optional matching expense breakdown. Marketplace settlements are excluded from those collection balances.
- Itemized cart expenses take precedence when they exceed the daily close total; otherwise the close total is retained. Allocated central expenses are counted once across carts. Unallocated central expenses appear in consolidated totals and stay outside cart comparisons.
- Reports show provisional contribution after recorded commission, expenses, and stock consumption. They do not label it operating profit because complete food-cost capture cannot be inferred from partial stock movements.
- GNIOT and Jagat sales can include optional cash/UPI detail. Their closing balance can be entered as a combined balance with optional closing cash/UPI splits; dashboard payment-mode totals use those splits when provided.

## Firebase setup

The existing `.env.local` provides the Firebase web configuration. Keep it private. For another environment, define:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
```

Enable Email/Password and Google sign-in in Firebase Authentication and create Firestore and Storage. Deploy the updated security rules:

```bash
firebase deploy --only firestore:rules,storage
```

Business records are owner-scoped by authenticated Firebase UID. New collections are `dailyEntries`, `bankAccounts`, `bankTransactions`, `stockItems`, and `stockMovements`; expense detail remains in `expenses`, and audit events are written to `auditLogs`. Receipt files are stored under `receipts/{userId}/...`.

Do not remove the existing restaurant/order rule blocks when deploying Firestore rules; they protect retained app modules.

## Development and deployment

```bash
npm install
npm run dev
npm run typecheck
npm run build
npm run start
```

Netlify configuration remains in `netlify.toml`; Firebase rules are deployed separately through the Firebase CLI.

## Data migration notes

The replacement does not delete existing Firestore records. Existing daily sessions and older generic expense/revenue records are kept for reference. The new dashboard reads the new dated cart records and itemized expenses; historical figures should be entered or migrated into the new format before using it for complete reporting.
