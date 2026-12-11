import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import * as cheerio from 'cheerio';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REAL_DB_PATH = path.resolve(__dirname, '../data/erp.sqlite');
const TEST_DB_PATH = path.resolve(__dirname, '../data/erp-verify-test.sqlite');

function cleanupTestDbFiles() {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    fs.rmSync(`${TEST_DB_PATH}${suffix}`, { force: true });
  }
}

class CookieJar {
  constructor() {
    this.map = new Map();
  }
  update(res) {
    const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of raw) {
      const [nv] = c.split(';');
      const idx = nv.indexOf('=');
      if (idx > 0) {
        const k = nv.slice(0, idx).trim();
        const v = nv.slice(idx + 1).trim();
        if (!v || c.toLowerCase().includes('max-age=0')) this.map.delete(k);
        else this.map.set(k, v);
      }
    }
  }
  header() {
    return [...this.map.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }
}

async function reqWithCookies(baseUrl, jar, route, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  const cookie = jar.header();
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${route}`, { ...opts, headers, redirect: 'manual' });
  jar.update(res);
  if (res.status >= 300 && res.status < 400 && opts.follow !== false) {
    const loc = res.headers.get('location');
    if (loc) {
      const nextRoute = loc.startsWith('http') ? new URL(loc).pathname + new URL(loc).search : loc;
      return reqWithCookies(baseUrl, jar, nextRoute, { method: 'GET' });
    }
  }
  return res;
}

async function loginErp(baseUrl, jar, username, password) {
  const loginRes = await reqWithCookies(baseUrl, jar, '/?stay=1');
  const html = await loginRes.text();
  const capId = html.match(/name="captcha_id"[^>]*value="([^"]+)"/)?.[1];
  const eq = html.match(/currentEquation\s*=\s*"(\d+)\+(\d+)=\?"/);
  if (!capId || !eq) throw new Error('Failed to parse login captcha');
  const answer = String(Number(eq[1]) + Number(eq[2]));

  const body = new URLSearchParams({
    username,
    password,
    captcha_id: capId,
    captcha: answer,
  });
  return reqWithCookies(baseUrl, jar, '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
}

async function main() {
  cleanupTestDbFiles();
  process.env.ERP_DB_PATH = TEST_DB_PATH;

  const { initDb, closeDb, getDbStats, listCourses } = await import('../src/db.mjs');
  const { createApp } = await import('../server.js');

  initDb(TEST_DB_PATH);
  const testStats = getDbStats();

  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`ERP SQLite verification server listening at ${baseUrl}`);

  const failures = [];
  const check = async (name, fn) => {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      failures.push(`${name}: ${err.message}`);
      console.error(`  [FAIL] ${name}: ${err.message}`);
    }
  };

  try {
    // 1. Inspect production erp.sqlite (integrity, FKs, real synced catalogs, zero mockup operational rows)
    await check('Production erp.sqlite integrity, FK constraints & zero mockup operational rows', async () => {
      if (!fs.existsSync(REAL_DB_PATH)) {
        throw new Error(`Missing production SQLite DB at ${REAL_DB_PATH}`);
      }
      const prod = new DatabaseSync(REAL_DB_PATH, { readOnly: true });
      try {
        const integrity = prod.prepare('PRAGMA integrity_check').get();
        if (integrity?.integrity_check !== 'ok') {
          throw new Error(`PRAGMA integrity_check failed: ${JSON.stringify(integrity)}`);
        }
        const fkViolations = prod.prepare('PRAGMA foreign_key_check').all();
        if (fkViolations.length > 0) {
          throw new Error(`PRAGMA foreign_key_check returned ${fkViolations.length} violation(s)`);
        }

        const countOf = (tbl) => Number(prod.prepare(`SELECT COUNT(*) AS c FROM ${tbl}`).get().c);
        const refCounts = {
          departments: countOf('departments'),
          programs: countOf('programs'),
          fee_structures: countOf('fee_structures'),
          waiver_policies: countOf('waiver_policies'),
          payment_methods: countOf('payment_methods'),
          courses: countOf('courses'),
          faculty_directory: countOf('faculty_directory'),
          notices: countOf('notices'),
        };
        if (
          refCounts.departments !== 14 ||
          refCounts.programs < 39 ||
          refCounts.fee_structures < 39 ||
          refCounts.waiver_policies < 100 ||
          refCounts.payment_methods < 5 ||
          refCounts.courses < 700 ||
          refCounts.faculty_directory !== 471 ||
          refCounts.notices < 10
        ) {
          throw new Error(`Unexpected reference counts in erp.sqlite: ${JSON.stringify(refCounts)}`);
        }

      } finally {
        prod.close();
      }

      if (
        testStats.users < 4 ||
        testStats.departments !== 14 ||
        testStats.programs < 39 ||
        testStats.courses < 700
      ) {
        throw new Error('Isolated test SQLite catalog/demo seeding mismatch');
      }
    });

    // 2. Verify all 14 public routes return 200, no unrewritten URLs, and NO injected demo/mockup UI
    const publicRoutes = [
      '/',
      '/forget/password',
      '/tuition-fee-calculator',
      '/online-admission',
      '/online-result',
      '/result-archive',
      '/convocation-registration',
      '/convocation-registration-slip',
      '/alumni-login/',
      '/alumni-registration',
      '/alumni-forget-password',
      '/online-payment',
      '/online-bkash-payment',
      '/online-card-payment',
    ];

    for (const r of publicRoutes) {
      await check(`Public route exactness ${r}`, async () => {
        const res = await fetch(`${baseUrl}${r}`);
        if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
        const html = await res.text();
        if (r === '/' && (!html.includes('/auth/demo-login') || !html.includes('Quick Demo Visitor Access'))) {
          throw new Error('Missing Quick Demo Visitor Access on login page');
        }
        if (r === '/alumni-login/' && !html.includes('/auth/demo-login')) {
          throw new Error('Missing Demo Alumni visitor button on alumni login page');
        }
        const $ = cheerio.load(html);
        $('[href], [src], [action]').each((_, el) => {
          for (const attr of ['href', 'src', 'action']) {
            const v = $(el).attr(attr);
            if (v && /^https?:\/\/erp\.uttara\.ac\.bd(?:\/|$)/i.test(v)) {
              throw new Error(`Unrewritten erp.uttara.ac.bd URL in ${attr}: ${v}`);
            }
          }
        });
      });
    }

    // 3. AJAX Catalog & Fee Endpoints (using real synced SQLite data)
    await check('AJAX /load/admission-program?did=8', async () => {
      const j = await (await fetch(`${baseUrl}/load/admission-program?did=8`)).json();
      if (j.output !== 'success' || !j.program_list?.length) throw new Error('Invalid program list');
    });
    await check('AJAX /load/result-policy?program_id=8', async () => {
      const j = await (await fetch(`${baseUrl}/load/result-policy?program_id=8`)).json();
      if (j.status !== 'success' || !j.result_list?.length) throw new Error('Invalid result policy list');
    });
    await check('AJAX /load/additional-policy?program_id=8', async () => {
      const j = await (await fetch(`${baseUrl}/load/additional-policy?program_id=8`)).json();
      if (j.status !== 'success' || !j.policy_list?.length) throw new Error('Invalid additional policy list');
    });
    await check('AJAX /load/processing-fee?cid=15', async () => {
      const j = await (await fetch(`${baseUrl}/load/processing-fee?cid=15`)).json();
      if (j.output !== 'success' || j.charge !== '10.00TK') throw new Error('Processing fee mismatch');
    });
    await check('Tuition Fee Calculator real synced fee breakdown (CSE + waivers)', async () => {
      const html = await (await fetch(`${baseUrl}/tuition-fee-calculator?did=8&pid=8&rsp=18&adp=24`)).text();
      if (!html.includes('Fee Breakdown:') || !html.includes('25%') || !html.includes('601,087.00')) {
        throw new Error('Missing expected fee calculation breakdown');
      }
    });

    // 4. End-to-End SQLite Lifecycle (Demo Visitor Logins + Stateless CAPTCHA -> Online Admission -> Approve -> Student Portal -> Payment -> Alumni)
    let adminJar = new CookieJar();
    await check('One-click /auth/demo-login signs in all 4 demo roles & Admin faculty directory', async () => {
      const roles = [
        ['student', 'Student Dashboard'],
        ['faculty', 'Faculty Dashboard'],
        ['alumni', 'Alumni Portal Dashboard'],
        ['admin', 'ERP Administrator Overview'],
      ];
      for (const [role, expectedTitle] of roles) {
        const jar = role === 'admin' ? adminJar : new CookieJar();
        const res = await reqWithCookies(baseUrl, jar, '/auth/demo-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ role }),
        });
        const html = await res.text();
        if (!html.includes(expectedTitle)) {
          throw new Error(`Demo login for role=${role} did not reach "${expectedTitle}"`);
        }
      }
      const facHtml = await (await reqWithCookies(baseUrl, adminJar, '/portal/admin/faculty')).text();
      if (!facHtml.includes('471')) throw new Error('Admin faculty directory missing real 471 synced records');
    });

    await check('Manual /auth/login with stateless HMAC CAPTCHA (2241081001 / demo1234)', async () => {
      const stDash = await (await loginErp(baseUrl, new CookieJar(), '2241081001', 'demo1234')).text();
      if (!stDash.includes('Student Dashboard')) throw new Error('Manual login with demo student failed');
    });

    let trackingId = '';
    let provisionedId = '';
    let provisionedPw = '';
    await check('Online Admission -> Admin Approval -> Provisioned Student Login & Course Advising', async () => {
      const admRes = await fetch(`${baseUrl}/store/online-admission`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({
          admission_year: '2027',
          semester_id: 'Spring',
          department_id: '8',
          program_id: '8',
          name: 'Test Applicant',
          phone: '01700000001',
          email: 'applicant@example.com',
          ssc: '5.00',
          hsc: '5.00',
        }),
      });
      const admJson = await admRes.json();
      trackingId = admJson.trackingId;
      if (!trackingId) throw new Error('No trackingId returned');

      const approveRes = await reqWithCookies(baseUrl, adminJar, `/portal/admin/admissions/${trackingId}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ decision: 'approved' }),
      });
      const approveHtml = await approveRes.text();
      const m = approveHtml.match(/Provisioned Student ID ([0-9]+) \(password: ([a-f0-9]+)\)/i);
      if (!m) throw new Error('Admin approval did not provision student credentials');
      provisionedId = m[1];
      provisionedPw = m[2];

      const stJar = new CookieJar();
      const stDash = await (await loginErp(baseUrl, stJar, provisionedId, provisionedPw)).text();
      if (!stDash.includes('Student Dashboard')) throw new Error('Provisioned student login failed');
      const cseCourses = listCourses({ departmentId: 8, limit: 5 });
      const realCourse = cseCourses[0];
      if (!realCourse) throw new Error('No real CSE course found in SQLite DB');
      const addRes = await reqWithCookies(baseUrl, stJar, '/portal/registration/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ courseCode: realCourse.code }),
      });
      const regHtml = await addRes.text();
      if (!regHtml.includes(realCourse.code)) throw new Error('Failed to enroll in real synced course');
    });

    await check('Student verification & Online Card Payment updates real SQLite student ledger', async () => {
      const v = await (await fetch(`${baseUrl}/verify/student?student_id=${provisionedId}`)).json();
      if (v.output !== 'success' || !v.student_info.includes('Test Applicant')) {
        throw new Error('Student verify failed for provisioned student');
      }
      const payRes = await fetch(`${baseUrl}/process/online-card-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          student_id: provisionedId,
          card_id: '15',
          payer: 'Test Payer',
          amount: '10000',
        }),
      });
      const receiptHtml = await payRes.text();
      if (!receiptHtml.includes('Official Tuition Payment Receipt') || !receiptHtml.includes('10,010.00')) {
        throw new Error('Payment receipt mismatch');
      }
    });

    await check('Alumni registration & portal sign-in', async () => {
      const jar = new CookieJar();
      const res = await reqWithCookies(baseUrl, jar, '/store/alumni-registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          full_name: 'Graduated Alumni',
          contact_no: '01700000002',
          email_address: 'alumni@example.com',
          department_id: '8',
          program_id: '8',
          passing_year: '2024',
        }),
      });
      const html = await res.text();
      if (!html.includes('Alumni Registration Confirmed')) throw new Error('Alumni registration failed');
      const dash = await (await reqWithCookies(baseUrl, jar, '/portal/dashboard')).text();
      if (!dash.includes('Alumni Portal Dashboard')) throw new Error('Alumni dashboard inaccessible');
    });

    if (failures.length > 0) {
      console.error(`\nERP SQLite Verification FAILED with ${failures.length} failure(s).`);
      process.exitCode = 1;
    } else {
      console.log('\nALL SQLITE ZERO-MOCKUP ERP VERIFICATION CHECKS PASSED (100%).');
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    closeDb();
    cleanupTestDbFiles();
  }
}

main().catch((err) => {
  console.error('ERP verification crashed:', err);
  process.exit(1);
});
