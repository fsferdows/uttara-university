import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const REPORTS_DIR = path.join(ROOT_DIR, 'reports');
const PDF_PATH = path.join(REPORTS_DIR, 'Uttara-University-Security-Bug-Audit-Report.pdf');
const HTML_TMP_PATH = path.join(REPORTS_DIR, '.audit-report-tmp.html');
const CHROME_BIN = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const FINDINGS = [
  {
    id: 'BUG-01',
    severity: 'Critical',
    component: 'MYUU ERP',
    title: 'Unauthenticated Password Reset / Account Takeover (POST /reset/password)',
    cwe: 'CWE-640 / OWASP A01',
    locations: ['erp/src/public-routes.mjs:424-480', 'erp/src/public-routes.mjs:1146-1167'],
    rootCause:
      'POST /verify/account and POST /alumni-verify-account render a reset form containing only a hidden user_id field targeting POST /reset/password. The /reset/password handler reads req.body.user_id, looks up the account, and calls updateUserPassword(user.id, hashPassword(pw)) without checking any cryptographic verification token or proving that the caller completed identity verification.',
    impact:
      'Any unauthenticated caller who knows or guesses a user ID (Administrator, Faculty, Student, or Alumni) can directly overwrite that user password and hijack the account.',
    remediation:
      'Issue a cryptographically random, single-use, short-lived reset token (stored hashed in SQLite with expires_at and used_at) upon verification, validate and atomically consume that token in POST /reset/password, and revoke existing user sessions.',
  },
  {
    id: 'BUG-02',
    severity: 'Critical',
    component: 'MYUU ERP',
    title: 'Hardcoded Default Session Secret & Non-Expiring / Unrevocable Session Tokens',
    cwe: 'CWE-798 / CWE-613',
    locations: ['erp/src/auth.mjs:5-109'],
    rootCause:
      'SESSION_SECRET defaults to a static hardcoded string ("uttara-university-myuu-erp-local-secret-2026") stored in source control when ERP_SESSION_SECRET is unset. verifySessionToken checks the HMAC signature but never validates token expiration (issuedAt) or server-side revocation; /logout clears only the browser cookie. setSessionCookie also omits the secure flag.',
    impact:
      'An attacker knowing the default secret can forge valid myuu_session cookies for any userId and role (including admin), and previously issued cookies cannot be invalidated after logout or password reset.',
    remediation:
      'Remove the static fallback secret (require ERP_SESSION_SECRET in production or generate an ephemeral runtime secret), enforce explicit token TTL plus server-side session revocation (sessions table or token_version on users), and set secure: true under HTTPS.',
  },
  {
    id: 'BUG-03',
    severity: 'Critical',
    component: 'MYUU ERP',
    title: 'Unauthenticated Payment Forgery & Financial Ledger Manipulation',
    cwe: 'CWE-840 / OWASP A04',
    locations: ['erp/src/public-routes.mjs:927-998'],
    rootCause:
      'POST /bkash/checkout and POST /process/online-card-payment invoke processPayment(), which immediately persists a status: "COMPLETED" payment record in SQLite and credits the student ledger solely from client-supplied POST parameters without gateway verification, signed callbacks, or server-to-server settlement confirmation.',
    impact:
      'Any unauthenticated user can record arbitrary tuition payments against any student ID without real settlement, falsifying balances due and exam admit-card clearance (/portal/admit-card).',
    remediation:
      'Create PENDING payment intents on checkout initiation and transition payments to COMPLETED only after verified server-to-server gateway settlement / HMAC-signed webhook verification with strict idempotency checks.',
  },
  {
    id: 'BUG-04',
    severity: 'High',
    component: 'MYUU ERP',
    title: 'Missing Object-Level Authorization (IDOR) in Faculty Attendance, Marks & Advising',
    cwe: 'CWE-639 / OWASP A01',
    locations: ['erp/src/portal-routes.mjs:738-917'],
    rootCause:
      'GET/POST /portal/faculty/attendance and GET/POST /portal/faculty/marks enforce requireRole("faculty"), but never verify that courseCode is assigned to req.user.id or that submitted student IDs belong to that course roster. Similarly, POST /portal/faculty/advising updates any enrollmentId without verifying advisor ownership.',
    impact:
      'Any signed-in faculty account can inspect other instructors class rosters, alter student attendance, overwrite published course grades, and approve or reject other advisors enrollment requests.',
    remediation:
      'Verify course.faculty_id === req.user.id, confirm student enrollment membership before saving attendance or grades, and require enrollment.advisor_id === req.user.id on advising approval endpoints.',
  },
  {
    id: 'BUG-05',
    severity: 'High',
    component: 'MYUU ERP',
    title: 'Unauthenticated PII & Academic Record Disclosure (Optional DOB & Public Lookups)',
    cwe: 'CWE-200 / CWE-287',
    locations: [
      'erp/src/public-routes.mjs:644-680',
      'erp/src/public-routes.mjs:683-796',
      'erp/src/public-routes.mjs:804-885',
      'erp/src/public-routes.mjs:904-916',
      'erp/src/public-routes.mjs:1000-1038',
    ],
    rootCause:
      'GET /online-result and POST /store/convocation-registration treat DOB verification as optional ((dob && student.dob !== dob)), allowing lookup without DOB, while convocation redirects reflect student.dob in the query string. /result-archive and /verify/student expose full transcripts, student names, and tuition balances without auth, and /admission-confirmation/:trackingId and /payment-receipt/:trxId use predictable timestamp-derived IDs.',
    impact:
      'Unauthorized enumeration and exposure of student/applicant PII (phone numbers, emails, DOBs, SSC/HSC scores), transcripts, and tuition ledger balances.',
    remediation:
      'Require authenticated session ownership or unguessable 128-bit random capability tokens for receipts, slips, and transcripts; make secondary identity fields mandatory; never put PII in redirect URLs; and minimize data returned by /verify/student.',
  },
  {
    id: 'BUG-06',
    severity: 'High',
    component: 'MYUU ERP',
    title: 'First-Run /setup Leaves Admin Bootstrap Open After Non-Admin Signup',
    cwe: 'CWE-284 / OWASP A01',
    locations: ['erp/src/public-routes.mjs:241-353'],
    rootCause:
      'GET /setup and POST /setup only close once hasAnyAdmin() returns true, while permitting the role selector to create a student or faculty account first. Until an administrator exists, /setup stays publicly accessible to create an admin account.',
    impact:
      'On freshly provisioned instances where a non-admin account is registered first, any unauthenticated visitor can subsequently register an Administrator account via /setup.',
    remediation:
      'Restrict /setup strictly to initial Administrator provisioning, disable /setup immediately once any user record exists, or gate bootstrap with a one-time environment setup token.',
  },
  {
    id: 'BUG-07',
    severity: 'High',
    component: 'MYUU ERP',
    title: 'Missing CSRF Protection Across All State-Changing Routes & GET /logout',
    cwe: 'CWE-352 / OWASP A01',
    locations: [
      'erp/server.js:17-26',
      'erp/src/public-routes.mjs:383-386',
      'erp/src/portal-routes.mjs:331-1402',
    ],
    rootCause:
      'State-changing POST routes across both public and authenticated portals (student/faculty provisioning, finance posting, grade publishing, advising approvals, course drops) validate no CSRF token or Origin/Sec-Fetch-Site headers, and /logout executes on GET.',
    impact:
      'Cross-site or same-site request forgery can trigger privileged administrative actions, academic mutations, or forced logouts against authenticated users.',
    remediation:
      'Enforce per-session synchronizer CSRF tokens on all HTML forms alongside Origin/Sec-Fetch-Site checks, and convert /logout into a CSRF-protected POST route.',
  },
  {
    id: 'BUG-08',
    severity: 'Medium',
    component: 'MYUU ERP',
    title: 'No Rate Limiting, Unbounded CAPTCHA Map, Weak Password Entropy & URL Credential Leaks',
    cwe: 'CWE-307 / CWE-598',
    locations: [
      'erp/src/auth.mjs:25-53',
      'erp/src/public-routes.mjs:155-158',
      'erp/src/public-routes.mjs:1054-1092',
      'erp/src/portal-routes.mjs:1013-1090',
    ],
    rootCause:
      '/auth/login, /alumni-authenticate (which has no CAPTCHA), /verify/account, /alumni-verify-account, and /captcha/refresh lack rate limiting. captchaStore is an uncapped in-memory Map with the arithmetic string sent directly in HTML/JSON. Provisioned student/alumni passwords use only 4 random bytes (32 bits) and admin creation redirects place plaintext passwords inside ?msg= query parameters.',
    impact:
      'Credential brute-forcing, memory growth exhaustion via repeated CAPTCHA requests, and password leakage in browser history, proxy logs, and server access logs.',
    remediation:
      'Add per-IP and per-account rate limiting, cap captchaStore capacity, generate high-entropy credentials (or one-time setup links), and render provisioned credentials once in a POST response rather than URL query strings.',
  },
  {
    id: 'BUG-09',
    severity: 'Medium',
    component: 'Main Website',
    title: 'Unbounded Cache-Through Disk Writes & Non-Atomic CF7 JSON Storage',
    cwe: 'CWE-400 / CWE-362',
    locations: ['server.js:105-166', 'src/api.mjs:131-165', 'src/api.mjs:196-265'],
    rootCause:
      'Unmatched requests to /wp-content/*, /wp-includes/*, /api/image/*, and /employee-details?empid=... trigger upstream fetches and write responses to local disk without file-size caps, extension allowlists, or throttling. Contact Form 7 submissions perform read-modify-write JSON updates on data/submissions.json without file locking and omit server-side checks for schema-required fields.',
    impact:
      'Potential disk exhaustion and outbound request amplification on cache misses, plus lost updates or unbounded file growth under concurrent form submissions.',
    remediation:
      'Gate runtime disk cache-through behind strict extension/MIME allowlists, byte limits, and rate limits (or disable writes in production); enforce required-field CF7 validation; and persist submissions in SQLite.',
  },
  {
    id: 'BUG-10',
    severity: 'Medium',
    component: 'Both Apps',
    title: 'Missing HTTP Security Headers & Query-Parameter Flash Banner Spoofing',
    cwe: 'CWE-693 / CWE-79',
    locations: [
      'server.js:54-59',
      'erp/server.js:17-23',
      'erp/src/public-routes.mjs:179-189',
      'erp/src/portal-routes.mjs:53-59',
      'erp/src/auth.mjs:133',
    ],
    rootCause:
      'Both Express apps expose X-Powered-By and omit Content-Security-Policy, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, and HSTS. Public and portal pages render arbitrary URL ?error= and ?msg= query parameters inside trusted alert banners, and auth.mjs line 133 interpolates req.user.role without escapeHtml().',
    impact:
      'Clickjacking exposure, MIME-sniffing risks, and spoofed security/status notices on login and portal pages via crafted links.',
    remediation:
      'Disable x-powered-by, configure Helmet/CSP/frame-ancestors/nosniff headers, replace arbitrary query-parameter flash strings with allowlisted codes or server-side flash storage, and escape all interpolated values consistently.',
  },
  {
    id: 'BUG-11',
    severity: 'Low',
    component: 'MYUU ERP',
    title: 'Academic & Transaction Logic Bugs (Approved-Course Self-Drop & trxId Collision Risk)',
    cwe: 'CWE-840 / CWE-330',
    locations: [
      'erp/src/portal-routes.mjs:449-453',
      'erp/src/portal-routes.mjs:1216',
      'erp/src/public-routes.mjs:947',
    ],
    rootCause:
      'POST /portal/registration/drop deletes any enrollment for the logged-in student without checking whether status is already approved or within an open advising period. Payment transaction IDs use Date.now().toString().slice(-8), which can collide under same-millisecond concurrent requests against the SQLite UNIQUE constraint.',
    impact:
      'Students can bypass advisor-approved registration locks, and concurrent payment postings within the same millisecond can fail with a SQLite UNIQUE constraint error.',
    remediation:
      'Restrict student self-drops to pending enrollments (or verified open add/drop windows) and generate unique transaction identifiers using crypto.randomUUID() or crypto.randomBytes(8).toString("hex").',
  },
];

function badgeClass(sev) {
  return `badge-${sev.toLowerCase()}`;
}

function buildHtml() {
  const counts = {
    Critical: FINDINGS.filter((f) => f.severity === 'Critical').length,
    High: FINDINGS.filter((f) => f.severity === 'High').length,
    Medium: FINDINGS.filter((f) => f.severity === 'Medium').length,
    Low: FINDINGS.filter((f) => f.severity === 'Low').length,
  };
  const total = FINDINGS.length;
  const barWidth = 460;
  const wCrit = Math.round((counts.Critical / total) * barWidth);
  const wHigh = Math.round((counts.High / total) * barWidth);
  const wMed = Math.round((counts.Medium / total) * barWidth);
  const wLow = barWidth - wCrit - wHigh - wMed;

  const indexRows = FINDINGS.map(
    (f) => `
      <tr>
        <td class="mono fw-bold">${escapeHtml(f.id)}</td>
        <td><span class="badge ${badgeClass(f.severity)}">${escapeHtml(f.severity)}</span></td>
        <td>${escapeHtml(f.component)}</td>
        <td>${escapeHtml(f.title)}</td>
        <td class="mono small">${escapeHtml(f.cwe)}</td>
        <td class="mono small">${f.locations.map(escapeHtml).join('<br>')}</td>
      </tr>`
  ).join('');

  const detailCards = FINDINGS.map(
    (f) => `
      <div class="finding-card finding-${f.severity.toLowerCase()}">
        <div class="finding-header">
          <div>
            <span class="finding-id">${escapeHtml(f.id)}</span>
            <span class="finding-title">${escapeHtml(f.title)}</span>
          </div>
          <div class="finding-tags">
            <span class="badge badge-comp">${escapeHtml(f.component)}</span>
            <span class="badge badge-cwe">${escapeHtml(f.cwe)}</span>
            <span class="badge ${badgeClass(f.severity)}">${escapeHtml(f.severity)}</span>
          </div>
        </div>
        <div class="finding-loc">
          <strong>Affected Files:</strong> ${f.locations.map((l) => `<code>${escapeHtml(l)}</code>`).join(' &nbsp;|&nbsp; ')}
        </div>
        <div class="finding-grid">
          <div class="finding-block">
            <div class="block-label">Root Cause</div>
            <p>${escapeHtml(f.rootCause)}</p>
          </div>
          <div class="finding-block">
            <div class="block-label">Security &amp; Business Impact</div>
            <p>${escapeHtml(f.impact)}</p>
          </div>
        </div>
        <div class="finding-remediation">
          <div class="block-label">Recommended Defensive Remediation</div>
          <p>${escapeHtml(f.remediation)}</p>
        </div>
      </div>`
  ).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Uttara University Security & Bug Audit Report — FS FERDOWS</title>
<style>
  @page {
    size: A4 portrait;
    margin: 15mm 14mm 16mm 14mm;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  body {
    margin: 0;
    padding: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    color: #1e293b;
    font-size: 10.2pt;
    line-height: 1.48;
    background: #ffffff;
  }
  .mono, code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 8.6pt;
  }
  code {
    background: #f1f5f9;
    color: #0f172a;
    padding: 1px 5px;
    border-radius: 4px;
    border: 1px solid #e2e8f0;
  }

  /* Cover Page */
  .cover {
    min-height: 256mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    page-break-after: always;
    border: 1px solid #cbd5e1;
    border-top: 10px solid #0b499d;
    border-radius: 8px;
    padding: 26mm 20mm 18mm 20mm;
    background: linear-gradient(180deg, #f8fbff 0%, #ffffff 38%);
  }
  .cover-eyebrow {
    display: inline-block;
    background: #e8f0fe;
    color: #0b499d;
    border: 1px solid #bfdbfe;
    font-weight: 700;
    font-size: 9pt;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    padding: 5px 12px;
    border-radius: 999px;
    margin-bottom: 16px;
  }
  .cover h1 {
    font-size: 27pt;
    line-height: 1.15;
    color: #0f172a;
    margin: 0 0 12px 0;
    font-weight: 800;
  }
  .cover-sub {
    font-size: 12.5pt;
    color: #475569;
    margin: 0 0 24px 0;
    max-width: 92%;
  }
  .cover-divider {
    width: 72px;
    height: 4px;
    background: #0b499d;
    border-radius: 4px;
    margin: 20px 0 28px 0;
  }
  .cover-meta-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
    margin-top: 10px;
  }
  .cover-meta-box {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-left: 4px solid #0b499d;
    border-radius: 6px;
    padding: 12px 14px;
  }
  .cover-meta-label {
    font-size: 8pt;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #64748b;
    font-weight: 700;
    margin-bottom: 3px;
  }
  .cover-meta-val {
    font-size: 10.5pt;
    font-weight: 700;
    color: #0f172a;
  }
  .cover-scope-box {
    margin-top: 24px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 14px 16px;
  }
  .cover-scope-box h3 {
    margin: 0 0 6px 0;
    font-size: 10.5pt;
    color: #0b499d;
  }
  .cover-scope-box p {
    margin: 0;
    font-size: 9.5pt;
    color: #334155;
  }
  .cover-footer {
    border-top: 1px solid #e2e8f0;
    padding-top: 12px;
    display: flex;
    justify-content: space-between;
    font-size: 8.8pt;
    color: #64748b;
  }

  /* Section Headings */
  h2.section-title {
    color: #0b499d;
    font-size: 15pt;
    font-weight: 800;
    margin: 0 0 12px 0;
    padding-bottom: 6px;
    border-bottom: 2px solid #0b499d;
  }
  .page-break {
    page-break-before: always;
  }

  /* KPI Strip & Chart */
  .kpi-row {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 10px;
    margin-bottom: 14px;
  }
  .kpi-card {
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 10px 10px;
    text-align: center;
    background: #f8fafc;
  }
  .kpi-num {
    font-size: 20pt;
    font-weight: 800;
    line-height: 1.1;
  }
  .kpi-lbl {
    font-size: 8pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #475569;
    margin-top: 4px;
  }
  .c-total { color: #0b499d; }
  .c-crit { color: #b91c1c; }
  .c-high { color: #c2410c; }
  .c-med { color: #b45309; }
  .c-low { color: #0369a1; }

  .chart-panel {
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 12px 14px;
    margin-bottom: 16px;
    background: #ffffff;
  }
  .chart-title {
    font-size: 9.5pt;
    font-weight: 700;
    color: #334155;
    margin-bottom: 8px;
  }

  /* Tables */
  table.summary-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 8.8pt;
    margin-bottom: 16px;
  }
  table.summary-table th {
    background: #0b499d;
    color: #ffffff;
    text-align: left;
    padding: 7px 8px;
    font-weight: 700;
    font-size: 8.3pt;
  }
  table.summary-table td {
    border-bottom: 1px solid #e2e8f0;
    padding: 6px 8px;
    vertical-align: top;
  }
  table.summary-table tr:nth-child(even) td {
    background: #f8fafc;
  }
  .fw-bold { font-weight: 700; }
  .small { font-size: 8pt; }

  /* Badges */
  .badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 7.8pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    white-space: nowrap;
  }
  .badge-critical { background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5; }
  .badge-high { background: #ffedd5; color: #9a3412; border: 1px solid #fdba74; }
  .badge-medium { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
  .badge-low { background: #e0f2fe; color: #075985; border: 1px solid #7dd3fc; }
  .badge-comp { background: #e2e8f0; color: #1e293b; }
  .badge-cwe { background: #eef2ff; color: #3730a3; }

  /* Finding Cards */
  .finding-card {
    border: 1px solid #cbd5e1;
    border-left-width: 5px;
    border-radius: 6px;
    padding: 12px 14px;
    margin-bottom: 13px;
    background: #ffffff;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .finding-critical { border-left-color: #dc2626; }
  .finding-high { border-left-color: #ea580c; }
  .finding-medium { border-left-color: #d97706; }
  .finding-low { border-left-color: #0284c7; }

  .finding-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 10px;
    margin-bottom: 6px;
  }
  .finding-id {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-weight: 800;
    color: #0b499d;
    font-size: 10.5pt;
    margin-right: 6px;
  }
  .finding-title {
    font-weight: 700;
    font-size: 10.5pt;
    color: #0f172a;
  }
  .finding-tags {
    display: flex;
    gap: 5px;
    flex-shrink: 0;
  }
  .finding-loc {
    font-size: 8.8pt;
    color: #475569;
    margin-bottom: 8px;
    padding-bottom: 6px;
    border-bottom: 1px dashed #e2e8f0;
  }
  .finding-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-bottom: 8px;
  }
  .finding-block p, .finding-remediation p {
    margin: 2px 0 0 0;
    font-size: 9.2pt;
    color: #334155;
  }
  .block-label {
    font-size: 8pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #0f172a;
    margin-bottom: 2px;
  }
  .finding-remediation {
    background: #f0fdf4;
    border: 1px solid #bbf7d0;
    border-radius: 5px;
    padding: 8px 10px;
  }
  .finding-remediation .block-label {
    color: #166534;
  }

  /* Roadmap */
  .roadmap-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 10px;
    margin-top: 10px;
  }
  .roadmap-phase {
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    padding: 11px 14px;
    background: #f8fafc;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .roadmap-phase h4 {
    margin: 0 0 6px 0;
    font-size: 10.2pt;
    color: #0b499d;
  }
  .roadmap-phase ul {
    margin: 0;
    padding-left: 18px;
    font-size: 9.4pt;
    color: #334155;
  }
  .roadmap-phase li {
    margin-bottom: 4px;
  }
  .report-signoff {
    margin-top: 18px;
    padding-top: 10px;
    border-top: 1px solid #cbd5e1;
    display: flex;
    justify-content: space-between;
    font-size: 9pt;
    color: #475569;
  }
</style>
</head>
<body>

  <!-- COVER PAGE -->
  <section class="cover">
    <div>
      <div class="cover-eyebrow">Static Source-Code Security &amp; Bug Audit</div>
      <h1>Security &amp; Bug Audit Report</h1>
      <p class="cover-sub">Uttara University Full-Stack Web Portal &amp; Normalized SQLite MYUU ERP Codebase</p>
      <div class="cover-divider"></div>

      <div class="cover-meta-grid">
        <div class="cover-meta-box">
          <div class="cover-meta-label">Prepared By (Developer &amp; Auditor)</div>
          <div class="cover-meta-val">FS FERDOWS</div>
        </div>
        <div class="cover-meta-box">
          <div class="cover-meta-label">Report Date</div>
          <div class="cover-meta-val">December 12, 2026</div>
        </div>
        <div class="cover-meta-box">
          <div class="cover-meta-label">Contact &amp; Repository</div>
          <div class="cover-meta-val">fsferdows@icloud.com &bull; github.com/fsferdows/uttara-university</div>
        </div>
        <div class="cover-meta-box">
          <div class="cover-meta-label">Audit Verdict Summary</div>
          <div class="cover-meta-val">11 Verified Bugs (3 Critical, 4 High, 3 Medium, 1 Low)</div>
        </div>
      </div>

      <div class="cover-scope-box">
        <h3>Scope &amp; Methodology</h3>
        <p>
          This report documents genuine, code-verified security vulnerabilities and reliability bugs identified via static source-code inspection of the local full-stack repository (<code>/Users/user/Desktop/UU</code>): the Express-based Main Website (<code>server.js</code>, <code>src/api.mjs</code>, <code>src/templates.mjs</code>, <code>src/rewriter.mjs</code>) and the normalized SQLite MYUU ERP application (<code>erp/server.js</code>, <code>erp/src/auth.mjs</code>, <code>erp/src/db.mjs</code>, <code>erp/src/public-routes.mjs</code>, <code>erp/src/portal-routes.mjs</code>). All findings reference exact verified files and line numbers; no external systems were probed or attacked.
        </p>
      </div>
    </div>

    <div class="cover-footer">
      <span>Uttara University Website &amp; MYUU ERP Audit</span>
      <span>Confidential &mdash; Prepared by FS FERDOWS</span>
    </div>
  </section>

  <!-- EXECUTIVE SUMMARY & INDEX -->
  <section>
    <h2 class="section-title">1. Executive Summary &amp; Findings Matrix</h2>

    <div class="kpi-row">
      <div class="kpi-card"><div class="kpi-num c-total">${total}</div><div class="kpi-lbl">Total Findings</div></div>
      <div class="kpi-card"><div class="kpi-num c-crit">${counts.Critical}</div><div class="kpi-lbl">Critical</div></div>
      <div class="kpi-card"><div class="kpi-num c-high">${counts.High}</div><div class="kpi-lbl">High</div></div>
      <div class="kpi-card"><div class="kpi-num c-med">${counts.Medium}</div><div class="kpi-lbl">Medium</div></div>
      <div class="kpi-card"><div class="kpi-num c-low">${counts.Low}</div><div class="kpi-lbl">Low</div></div>
    </div>

    <div class="chart-panel">
      <div class="chart-title">Severity Distribution Across 11 Verified Issues</div>
      <svg width="100%" height="44" viewBox="0 0 680 44" xmlns="http://www.w3.org/2000/svg">
        <rect x="0" y="6" width="${wCrit}" height="18" rx="3" fill="#dc2626"/>
        <rect x="${wCrit}" y="6" width="${wHigh}" height="18" fill="#ea580c"/>
        <rect x="${wCrit + wHigh}" y="6" width="${wMed}" height="18" fill="#d97706"/>
        <rect x="${wCrit + wHigh + wMed}" y="6" width="${wLow}" height="18" rx="3" fill="#0284c7"/>
        <text x="0" y="40" font-size="11" font-family="sans-serif" fill="#991b1b" font-weight="700">Critical: ${counts.Critical}</text>
        <text x="90" y="40" font-size="11" font-family="sans-serif" fill="#9a3412" font-weight="700">High: ${counts.High}</text>
        <text x="165" y="40" font-size="11" font-family="sans-serif" fill="#92400e" font-weight="700">Medium: ${counts.Medium}</text>
        <text x="260" y="40" font-size="11" font-family="sans-serif" fill="#075985" font-weight="700">Low: ${counts.Low}</text>
        <text x="480" y="19" font-size="11" font-family="sans-serif" fill="#334155" font-weight="600">10 ERP / 1 Main Website</text>
      </svg>
    </div>

    <table class="summary-table">
      <thead>
        <tr>
          <th style="width:9%;">ID</th>
          <th style="width:10%;">Severity</th>
          <th style="width:12%;">Component</th>
          <th style="width:36%;">Verified Issue</th>
          <th style="width:13%;">CWE / OWASP</th>
          <th style="width:20%;">Source Location</th>
        </tr>
      </thead>
      <tbody>${indexRows}</tbody>
    </table>
  </section>

  <!-- DETAILED FINDINGS -->
  <section class="page-break">
    <h2 class="section-title">2. Detailed Technical Findings</h2>
    ${detailCards}
  </section>

  <!-- REMEDIATION ROADMAP -->
  <section class="page-break">
    <h2 class="section-title">3. Prioritized Remediation Roadmap</h2>
    <div class="roadmap-grid">
      <div class="roadmap-phase">
        <h4>Phase 1 &mdash; Immediate Priority (24&ndash;48 Hours): Critical Auth &amp; Payment Integrity</h4>
        <ul>
          <li><strong>Fix BUG-01:</strong> Replace hidden <code>user_id</code> form submission in <code>POST /reset/password</code> with cryptographically random, single-use, expiring verification tokens stored hashed in SQLite.</li>
          <li><strong>Fix BUG-02:</strong> Remove the hardcoded <code>SESSION_SECRET</code> fallback in <code>erp/src/auth.mjs</code>, add token expiration checks and server-side revocation on <code>/logout</code> and password changes, and enable <code>secure: true</code> for HTTPS.</li>
          <li><strong>Fix BUG-03:</strong> Record checkout requests as <code>PENDING</code> and mark tuition payments <code>COMPLETED</code> only upon verified payment gateway webhook / server-to-server callback confirmation.</li>
        </ul>
      </div>

      <div class="roadmap-phase">
        <h4>Phase 2 &mdash; Short-Term Priority (1 Week): Authorization, Privacy &amp; CSRF Hardening</h4>
        <ul>
          <li><strong>Fix BUG-04:</strong> Enforce strict object-level ownership checks on faculty attendance, grade submission, and advising approval endpoints (<code>course.faculty_id === req.user.id</code>, roster membership, and <code>advisor_id</code>).</li>
          <li><strong>Fix BUG-05:</strong> Require authenticated ownership or unguessable 128-bit tokens for transcripts, admission slips, and payment receipts; enforce mandatory secondary verification (non-empty DOB); and remove PII from redirect URLs.</li>
          <li><strong>Fix BUG-06:</strong> Close <code>/setup</code> as soon as any account exists (and limit it strictly to initial Administrator setup or env-token gated bootstrap).</li>
          <li><strong>Fix BUG-07:</strong> Add per-session CSRF tokens and <code>Origin</code> / <code>Sec-Fetch-Site</code> checks on all mutating routes; convert <code>/logout</code> to <code>POST</code>.</li>
        </ul>
      </div>

      <div class="roadmap-phase">
        <h4>Phase 3 &mdash; Defense-in-Depth &amp; Production Hardening</h4>
        <ul>
          <li><strong>Fix BUG-08:</strong> Apply rate limiting across authentication and verification endpoints, enforce bounded CAPTCHA storage, increase temporary credential entropy, and eliminate plaintext credentials from redirect query strings.</li>
          <li><strong>Fix BUG-09:</strong> Lock down runtime disk cache-through fetches on the Main Website with extension/size allowlists and move CF7 submissions to SQLite with full server-side schema validation.</li>
          <li><strong>Fix BUG-10 &amp; BUG-11:</strong> Add standard HTTP security headers (<code>CSP</code>, <code>X-Frame-Options</code>, <code>nosniff</code>, HSTS), replace raw query-string alert banners, restrict self-drops to <code>pending</code> enrollments, and switch <code>trxId</code> generation to <code>crypto.randomUUID()</code>.</li>
        </ul>
      </div>
    </div>

    <div class="report-signoff">
      <span><strong>Auditor &amp; Developer:</strong> FS FERDOWS (fsferdows@icloud.com)</span>
      <span><strong>Target Repository:</strong> github.com/fsferdows/uttara-university</span>
      <span><strong>Date:</strong> December 12, 2026</span>
    </div>
  </section>

</body>
</html>`;
}

function main() {
  if (!fs.existsSync(CHROME_BIN)) {
    throw new Error(`Google Chrome binary not found at ${CHROME_BIN}`);
  }
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  fs.writeFileSync(HTML_TMP_PATH, buildHtml(), 'utf8');

  try {
    execFileSync(
      CHROME_BIN,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-pdf-header-footer',
        `--print-to-pdf=${PDF_PATH}`,
        `file://${HTML_TMP_PATH}`,
      ],
      { stdio: 'pipe' }
    );
  } finally {
    fs.rmSync(HTML_TMP_PATH, { force: true });
  }

  const stat = fs.statSync(PDF_PATH);
  console.log(`Generated PDF audit report: ${PDF_PATH} (${stat.size} bytes)`);
}

main();
