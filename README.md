# Uttara University Website & MYUU ERP (Local Full-Stack Reconstruction)

Complete local full-stack reconstruction of [Uttara University](https://www.uttara.ac.bd/) (`http://127.0.0.1:3000/`) and the [MYUU ERP](https://erp.uttara.ac.bd/) (`erp/`, `http://127.0.0.1:3001/`), built from live inspection and synced university data.

## Developer
- **Name**: FS FERDOWS
- **GitHub**: [https://github.com/fsferdows](https://github.com/fsferdows)
- **Email**: fsferdows@icloud.com

## Architecture

### 1. Main University Website (`/` — Port `3000`)
- **`server.js`**: Express application serving all 285 captured WordPress pages, dynamic single posts, paginated notice & category archives, News & Events 36-page visual card grid (`12` cards per page), site-wide search (`/?s=...`), local faculty/staff APIs, Contact Form 7 handler, and a first-party asset cache-through layer for `/wp-content/*`, `/wp-includes/*`, and `/api/image/*`.
- **`src/rewriter.mjs`**: Deterministic HTML/CSS/JS origin rewriter mapping `uttara.ac.bd` links, scripts, stylesheets, and API endpoints to local paths while preserving external subdomains and stripping third-party analytics trackers.
- **`src/templates.mjs`**: Renders dynamic single posts, 36-page News & Events visual card grids (`renderNewsEventsPage`), notice/category archives (`renderArchivePage`), search results, faculty/staff profiles, and 404 pages inside the exact `utheme` header/footer/CSS shell (`data/shell.json`).
- **`src/api.mjs`**: Local backend handlers for:
  - `GET /api/upload.php?action=departmentEmpList&deptCode=...`
  - `GET /api/upload-school.php?action=schoolEmpList&schoolCode=...`
  - `GET /api/upload-search.php?action=searchEmpList&empNameCode=...&designationKeyword=...`
  - `GET /employee-details?empid=...`
  - `POST /wp-json/contact-form-7/v1/contact-forms/:id/feedback`
  - `ALL /wp-admin/admin-ajax.php`
- **`scripts/sync-site.mjs`** & **`scripts/sync-news-events.mjs`**: Full-site and News & Events card ingestion scripts (`data/news-events-index.json` with 422 cards and cached thumbnails).
- **`scripts/verify-site.mjs`**: Automated verification suite checking all homepage/navigation/sitemap routes, captured pages, deep posts, archives, APIs, forms, and origin-rewrite cleanliness.

### 2. MYUU ERP System (`erp/` — Port `3001`)
- Normalized SQLite database (`erp/data/erp.sqlite`, DDL in `erp/data/schema.sql`) using Node built-in `node:sqlite` (`DatabaseSync`, WAL mode, `PRAGMA foreign_keys = ON`).
- **8 Real Synced Reference Catalog Tables**: `departments` (14), `programs` (40), `fee_structures` (39), `waiver_policies` (137), `payment_methods` (6), `courses` (779), `faculty_directory` (471), and `notices` (15).
- **11 Clean Operational Tables (0 mockup rows)**: `users`, `enrollments`, `attendance`, `grades`, `ledger_items`, `payments`, `admissions`, `convocations`, `applications`, `leave_requests`, and `alumni_requests`. See [`erp/README.md`](erp/README.md) for details.

## Commands

```bash
# Install dependencies (Main site + ERP)
npm install
npm --prefix erp install

# Main Website (http://127.0.0.1:3000/)
npm start
npm run sync
npm run sync:news
npm run verify

# MYUU ERP (http://127.0.0.1:3001/)
npm run migrate:erp
npm run start:erp
npm run verify:erp
```
