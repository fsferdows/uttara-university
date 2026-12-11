# Uttara University MYUU ERP (Normalized SQLite Architecture)

Exact local reconstruction of [https://erp.uttara.ac.bd/](https://erp.uttara.ac.bd/) built in `/Users/user/Desktop/UU/erp` backed by a normalized SQLite relational database (`data/erp.sqlite`) with **zero mockup operational data**.

## Developer
- **Name**: FS FERDOWS
- **GitHub**: [https://github.com/fsferdows](https://github.com/fsferdows)
- **Email**: fsferdows@icloud.com

## Normalized SQLite Schema (`data/schema.sql`)
- **8 Real Reference / Catalog Tables** (synced idempotently on startup and via `npm run migrate`):
  - `departments` (14 university departments)
  - `programs` (40 academic programs with FK -> `departments`)
  - `fee_structures` (39 program tuition/fee breakdowns with FK -> `programs`)
  - `waiver_policies` (137 GPA & additional waiver policies with FK -> `programs`)
  - `payment_methods` (6 live online bank/gateway fee schedules)
  - `courses` (779 real courses extracted from university department pages)
  - `faculty_directory` (471 real faculty/staff records imported from `../data/faculty/directory.json`)
  - `notices` (15 real official notices imported from `../data/posts.json`)
- **11 Clean Operational Tables** (`PRAGMA foreign_keys = ON`, indexed, 0 initial mockup rows):
  - `users`, `enrollments`, `attendance`, `grades`, `ledger_items`, `payments`, `admissions`, `convocations`, `applications`, `leave_requests`, `alumni_requests`

## First-Run Initialization (`/setup`)
When no administrator exists in `data/erp.sqlite`, open `http://127.0.0.1:3001/setup` (or set `ERP_ADMIN_ID` and `ERP_ADMIN_PASSWORD` environment variables) to initialize the first Administrator account. Real university credentials cannot be imported locally without an authorized live portal session.

## Commands

```bash
cd /Users/user/Desktop/UU/erp
npm install
npm run migrate            # Syncs/verifies normalized SQLite database (add -- --rebuild for clean reset)
npm start                  # Starts MYUU ERP at http://127.0.0.1:3001/
npm run verify             # Verifies SQLite integrity, FK checks, zero-mockup state & end-to-end flows
npm run sync               # Re-syncs public pages, assets, and fee catalog from live erp.uttara.ac.bd
```
