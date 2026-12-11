import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import {
  clearSessionCookie,
  createCaptcha,
  hashPassword,
  setSessionCookie,
  verifyCaptcha,
  verifyPassword,
} from './auth.mjs';
import {
  computeGpa,
  countUsers,
  createAdmission,
  createConvocation,
  createPayment,
  createUser,
  findConvocation,
  findUserByAlumniOrStudentId,
  findUserById,
  getAdmissionByTrackingId,
  getDepartmentById,
  getDropdownCatalog,
  getFeeStructure,
  getPaymentMethod,
  getPaymentByTrxId,
  getProgramById,
  hasAnyAdmin,
  listDepartments,
  listGradesByStudent,
  listPrograms,
  listWaiverPolicies,
  recomputeStudentLedger,
  updateUserPassword,
} from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAW_DIR = path.resolve(__dirname, '../data/raw-pages');
const MAIN_SITE_URL =
  process.env.MAIN_SITE_URL ||
  (process.env.VERCEL ? 'https://uttara-university-three.vercel.app/' : 'http://127.0.0.1:3000/');

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(n) {
  return Number(n || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function loadAndPrepareRaw(key) {
  const html = fs.readFileSync(path.join(RAW_DIR, `${key}.html`), 'utf8');
  const $ = cheerio.load(html);

  $('script').each((_, el) => {
    const src = $(el).attr('src') || '';
    const body = $(el).html() || '';
    if (
      src.includes('googletagmanager.com') ||
      body.includes('dataLayer') ||
      body.includes('contextmenu') ||
      body.includes('$num1 + $num2') ||
      body.includes('drawCaptchaCanvas')
    ) {
      $(el).remove();
    }
  });

  const rewriteUrl = (val) => {
    if (!val || typeof val !== 'string') return val;
    const t = val.trim();
    if (/^https?:\/\/erp\.uttara\.ac\.bd\/?$/i.test(t)) return '/';
    if (/^https?:\/\/erp\.uttara\.ac\.bd\//i.test(t)) {
      return t.replace(/^https?:\/\/erp\.uttara\.ac\.bd\//i, '/');
    }
    const imgMatch = t.match(
      /https?:\/\/(?:www\.)?uttara\.ac\.bd\/wp-content\/uploads\/[^/]+\/[^/]+\/(Admission_Spring_rise_2027\.jpeg|bkash\.png|Online_card_payment\.jpeg)/i
    );
    if (imgMatch) {
      return `/temp/assets/img/${imgMatch[1]}`;
    }
    if (/^https?:\/\/(?:www\.)?uttara\.ac\.bd\/?$/i.test(t)) {
      return MAIN_SITE_URL;
    }
    if (/^https?:\/\/(?:www\.)?uttara\.ac\.bd\//i.test(t)) {
      return t.replace(/^https?:\/\/(?:www\.)?uttara\.ac\.bd\//i, MAIN_SITE_URL.replace(/\/?$/, '/'));
    }
    return val;
  };

  for (const attr of ['href', 'src', 'action']) {
    $(`[${attr}]`).each((_, el) => {
      const v = $(el).attr(attr);
      const rw = rewriteUrl(v);
      if (rw !== v) $(el).attr(attr, rw);
    });
  }

  return $;
}

function renderStandaloneCardPage({ title, subtitle, bodyHtml }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta content="width=device-width, initial-scale=1.0" name="viewport">
  <title>${escapeHtml(title)} - Uttara University ERP</title>
  <link href="/temp/assets/img/favicon.png" rel="icon">
  <link href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700&display=swap" rel="stylesheet">
  <link href="/temp/assets/css/bootstrap.min.css" rel="stylesheet">
  <link href="/temp/assets/css/bootstrap-icons.css" rel="stylesheet">
  <link href="/temp/assets/css/style.css" rel="stylesheet">
  <link href="/temp/assets/css/custom.css" rel="stylesheet">
  <style>
    @media print { .no-print { display: none !important; } body { background: #fff !important; } .card { box-shadow: none !important; border: 1px solid #ddd !important; } }
  </style>
</head>
<body class="bg-light">
  <div class="container py-4">
    <div class="row justify-content-center">
      <div class="col-lg-9">
        <div class="card shadow-sm border-0">
          <div class="card-body p-4 p-md-5">
            <div class="text-center mb-4">
              <img src="/temp/assets/img/uu_brand_logo.png" alt="Uttara University" style="height:75px;">
              <h4 class="mt-3 fw-bold" style="color:#1D45B5;">${escapeHtml(title)}</h4>
              ${subtitle ? `<p class="text-muted small mb-0">${escapeHtml(subtitle)}</p>` : ''}
            </div>
            ${bodyHtml}
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function createPublicRouter() {
  const router = express.Router();

  // 1. CAPTCHA, LOGIN, SETUP & LOGOUT
  router.get('/captcha/refresh', (_req, res) => {
    const cap = createCaptcha();
    res.json({ id: cap.id, equation: cap.equation });
  });

  router.get('/', (req, res) => {
    if (req.user && req.query.stay !== '1') {
      return res.redirect('/portal/dashboard');
    }

    const $ = loadAndPrepareRaw('login');
    const cap = createCaptcha();
    const form = $('form').first();
    form.attr('id', 'loginForm');
    form.attr('action', '/auth/login');
    form.attr('method', 'POST');
    form.find('input[name="payload"]').remove();
    form.find('input[name="captcha_id"]').remove();
    form.prepend(`<input type="hidden" name="captcha_id" id="captcha_id" value="${cap.id}">`);

    if (!$('#captcha_error').length) {
      $('#captcha_input').closest('.col-6').append('<div id="captcha_error" class="text-danger small mt-1" style="display:none;"></div>');
    }

    if (req.query.error) {
      const errText = String(req.query.error);
      const needsSetup = req.query.setup === '1';
      const setupLink = needsSetup
        ? ' <a href="/setup" class="alert-link fw-bold text-decoration-underline">Initialize a local account (/setup)</a>.'
        : '';
      form.prepend(`<div class="col-12"><div class="alert alert-danger py-2 small mb-2">${escapeHtml(errText)}${setupLink}</div></div>`);
    }
    if (req.query.msg) {
      form.prepend(`<div class="col-12"><div class="alert alert-success py-2 small mb-2">${escapeHtml(String(req.query.msg))}</div></div>`);
    }

    form.after(`
      <div class="mt-3 pt-3 border-top text-center" id="demo-visitor-panel">
        <div class="small fw-bold text-primary mb-2">Quick Demo Visitor Access</div>
        <div class="d-flex justify-content-center gap-2 flex-wrap">
          <form method="POST" action="/auth/demo-login" class="d-inline">
            <input type="hidden" name="role" value="student">
            <button type="submit" class="btn btn-sm btn-outline-primary">Student Demo</button>
          </form>
          <form method="POST" action="/auth/demo-login" class="d-inline">
            <input type="hidden" name="role" value="faculty">
            <button type="submit" class="btn btn-sm btn-outline-primary">Faculty Demo</button>
          </form>
          <form method="POST" action="/auth/demo-login" class="d-inline">
            <input type="hidden" name="role" value="admin">
            <button type="submit" class="btn btn-sm btn-outline-primary">Admin Demo</button>
          </form>
        </div>
        <div class="text-muted mt-2" style="font-size:11px;">
          IDs: <code>2241081001</code> &middot; <code>FAC-CSE-01</code> &middot; <code>admin</code> &nbsp;|&nbsp; Password: <code>demo1234</code>
        </div>
      </div>
    `);

    $('body').append(`
      <script>
      (function() {
        var currentEquation = ${JSON.stringify(cap.equation)};
        function drawCaptcha(eq) {
          var canvas = document.getElementById('captcha_canvas');
          if (!canvas) return;
          var ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          for (var i = 0; i < 24; i++) {
            ctx.fillStyle = 'rgba(' + Math.floor(Math.random()*180) + ',' + Math.floor(Math.random()*180) + ',' + Math.floor(Math.random()*180) + ',0.22)';
            ctx.beginPath();
            ctx.arc(Math.random()*canvas.width, Math.random()*canvas.height, Math.random()*2.5+1, 0, Math.PI*2);
            ctx.fill();
          }
          var chars = eq.split('');
          var startX = 14;
          var spacing = (canvas.width - 28) / chars.length;
          chars.forEach(function(ch, idx) {
            ctx.save();
            ctx.translate(startX + idx * spacing, canvas.height / 2 + (Math.random()*4-2));
            ctx.rotate((Math.random()-0.5)*0.25);
            ctx.font = '800 22px Arial, sans-serif';
            ctx.fillStyle = '#142b5f';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(ch, 0, 0);
            ctx.restore();
          });
        }
        drawCaptcha(currentEquation);

        var refreshBtn = document.getElementById('refresh_captcha');
        if (refreshBtn) {
          refreshBtn.addEventListener('click', function() {
            fetch('/captcha/refresh').then(function(r){ return r.json(); }).then(function(d){
              document.getElementById('captcha_id').value = d.id;
              currentEquation = d.equation;
              drawCaptcha(d.equation);
              document.getElementById('captcha_input').value = '';
            });
          });
        }
      })();
      </script>
    `);

    res.type('html').send($.html());
  });

  router.get('/setup', (_req, res) => {
    if (hasAnyAdmin()) {
      return res.redirect('/');
    }
    const depts = listDepartments();
    const progs = listPrograms();
    const deptOpts = depts.map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('');
    const progOpts = progs.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');

    return res.send(
      renderStandaloneCardPage({
        title: 'MYUU ERP Local Account Setup',
        subtitle: 'This local server uses SQLite and does not store live erp.uttara.ac.bd passwords. Create a local Administrator, Student, or Faculty account below.',
        bodyHtml: `
          <div class="alert alert-info small">
            <strong>Security note:</strong> Use a new local password here rather than your real live university password.
          </div>
          <form method="POST" action="/setup" class="row g-3">
            <div class="col-md-4">
              <label class="form-label fw-bold">Account Role</label>
              <select name="role" class="form-select" required>
                <option value="admin">Administrator</option>
                <option value="student">Student</option>
                <option value="faculty">Faculty</option>
              </select>
            </div>
            <div class="col-md-4">
              <label class="form-label fw-bold">ID Number</label>
              <input type="text" name="id" class="form-control" required placeholder="e.g. Your ID">
            </div>
            <div class="col-md-4">
              <label class="form-label fw-bold">Full Name</label>
              <input type="text" name="name" class="form-control" required placeholder="Full Name">
            </div>
            <div class="col-md-6">
              <label class="form-label fw-bold">Department (for Student / Faculty)</label>
              <select name="department_id" class="form-select">
                <option value="0">-- Administration / None --</option>
                ${deptOpts}
              </select>
            </div>
            <div class="col-md-6">
              <label class="form-label fw-bold">Program (for Student)</label>
              <select name="program_id" class="form-select">
                <option value="0">-- Not Applicable --</option>
                ${progOpts}
              </select>
            </div>
            <div class="col-md-6">
              <label class="form-label fw-bold">Email</label>
              <input type="email" name="email" class="form-control" required placeholder="name@uttarauniversity.edu.bd">
            </div>
            <div class="col-md-6">
              <label class="form-label fw-bold">Local Password</label>
              <input type="password" name="password" class="form-control" required minlength="6" placeholder="Minimum 6 characters">
            </div>
            <div class="col-12 d-flex justify-content-between mt-3">
              <a href="/" class="btn btn-outline-secondary">Back to Login</a>
              <button type="submit" class="btn btn-primary" style="background:#1D45B5;">Create Local Account &amp; Sign In</button>
            </div>
          </form>`,
      })
    );
  });

  router.post('/setup', (req, res) => {
    if (hasAnyAdmin()) {
      return res.redirect('/');
    }
    const roleRaw = String(req.body.role || 'admin').trim();
    const role = ['admin', 'student', 'faculty'].includes(roleRaw) ? roleRaw : 'admin';
    const id = String(req.body.id || '').trim();
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim();
    const password = String(req.body.password || '');
    if (!id || !name || !email || password.length < 6) {
      return res.status(400).send(
        renderStandaloneCardPage({
          title: 'Setup Validation Error',
          bodyHtml: `<div class="alert alert-danger">All fields are required and password must be at least 6 characters.</div><a href="/setup" class="btn btn-primary">Try Again</a>`,
        })
      );
    }
    if (findUserById(id)) {
      return res.status(400).send(
        renderStandaloneCardPage({
          title: 'Duplicate ID',
          bodyHtml: `<div class="alert alert-danger">An account with ID <strong>${escapeHtml(id)}</strong> already exists.</div><a href="/" class="btn btn-primary">Sign In</a>`,
        })
      );
    }

    const deptId = Number(req.body.department_id) || 0;
    const progId = Number(req.body.program_id) || 0;
    const dept = deptId > 0 ? getDepartmentById(deptId) : null;
    const prog = progId > 0 ? getProgramById(progId) : null;

    const newUser = createUser({
      id,
      role,
      name,
      designation: role === 'admin' ? 'ERP Administrator' : role === 'faculty' ? 'Faculty Member' : '',
      email,
      departmentId: dept?.id || 0,
      programId: prog?.id || 0,
      batch: role === 'student' ? '2027' : '',
      semesterLabel: role === 'student' ? 'Spring 2027' : '',
      passwordHash: hashPassword(password),
    });

    setSessionCookie(res, newUser);
    return res.redirect('/portal/dashboard');
  });

  router.post('/auth/login', (req, res) => {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    const captchaId = String(req.body.captcha_id || '');
    const captchaVal = String(req.body.captcha || '');

    if (!verifyCaptcha(captchaId, captchaVal, true)) {
      return res.redirect('/?error=' + encodeURIComponent('Incorrect CAPTCHA answer. Please try again.'));
    }

    if (countUsers() === 0) {
      return res.redirect(
        '/?setup=1&error=' +
          encodeURIComponent(
            'No local ERP accounts exist yet (this local server is separate from live erp.uttara.ac.bd and does not hold university passwords).'
          )
      );
    }

    const user = findUserById(username);
    if (!user || user.role === 'alumni' || !verifyPassword(password, user.passwordHash)) {
      return res.redirect('/?error=' + encodeURIComponent('Invalid ID Number or Password.'));
    }

    setSessionCookie(res, user);
    return res.redirect('/portal/dashboard');
  });

  const DEMO_ROLE_IDS = {
    student: '2241081001',
    faculty: 'FAC-CSE-01',
    admin: 'admin',
    alumni: 'ALM-2024-001',
  };

  router.post('/auth/demo-login', (req, res) => {
    const role = String(req.body.role || 'student').trim().toLowerCase();
    const targetId = DEMO_ROLE_IDS[role];
    const user = targetId ? findUserById(targetId) : null;
    if (!user) {
      return res.redirect('/?error=' + encodeURIComponent('Demo visitor account is unavailable.'));
    }
    setSessionCookie(res, user);
    return res.redirect('/portal/dashboard');
  });

  router.get('/logout', (_req, res) => {
    clearSessionCookie(res);
    res.redirect('/?msg=' + encodeURIComponent('You have been signed out.'));
  });

  // 2. FORGET PASSWORD
  router.get('/forget/password', (req, res) => {
    const $ = loadAndPrepareRaw('forget-password');
    const cap = createCaptcha();
    const form = $('form').first();
    form.attr('action', '/verify/account').attr('method', 'POST');
    form.find('input[name="captcha_id"]').remove();
    form.prepend(`<input type="hidden" name="captcha_id" id="captcha_id" value="${cap.id}">`);
    $('#captcha_display').text(cap.equation);

    if (req.query.error) {
      form.prepend(`<div class="col-12"><div class="alert alert-danger py-2 small">${escapeHtml(String(req.query.error))}</div></div>`);
    }

    $('body').append(`
      <script>
      (function(){
        var btn = document.getElementById('refresh_captcha_btn');
        if (btn) {
          btn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopImmediatePropagation();
            fetch('/captcha/refresh').then(function(r){ return r.json(); }).then(function(d){
              document.getElementById('captcha_id').value = d.id;
              document.getElementById('captcha_display').textContent = d.equation;
              document.getElementById('captcha_input').value = '';
            });
          }, true);
        }
      })();
      </script>
    `);

    res.type('html').send($.html());
  });

  router.post('/verify/account', (req, res) => {
    const username = String(req.body.username || '').trim();
    const phone = String(req.body.phone || '').trim();
    const dob = String(req.body.dob || '').trim();
    const captchaId = String(req.body.captcha_id || '');
    const captchaInput = String(req.body.captcha_input || '');

    if (!verifyCaptcha(captchaId, captchaInput, true)) {
      return res.redirect('/forget/password?error=' + encodeURIComponent('Invalid Captcha code.'));
    }

    const user = findUserById(username);
    if (!user || user.phone !== phone || user.dob !== dob) {
      return res.redirect('/forget/password?error=' + encodeURIComponent('No account matched the provided ID, Phone, and Date of Birth.'));
    }

    return res.send(
      renderStandaloneCardPage({
        title: 'Reset Your Password',
        subtitle: `Verified Identity: ${user.name} (${user.id})`,
        bodyHtml: `
          <form method="POST" action="/reset/password" class="row g-3">
            <input type="hidden" name="user_id" value="${escapeHtml(user.id)}">
            <div class="col-md-6">
              <label class="form-label fw-bold">New Password</label>
              <input type="password" name="new_password" class="form-control" required minlength="6" placeholder="Minimum 6 characters">
            </div>
            <div class="col-md-6">
              <label class="form-label fw-bold">Confirm Password</label>
              <input type="password" name="confirm_password" class="form-control" required minlength="6" placeholder="Repeat new password">
            </div>
            <div class="col-12 d-flex justify-content-between mt-3">
              <a href="/" class="btn btn-outline-secondary">Back to Login</a>
              <button type="submit" class="btn btn-primary" style="background:#1D45B5;">Update Password</button>
            </div>
          </form>`,
      })
    );
  });

  router.post('/reset/password', (req, res) => {
    const userId = String(req.body.user_id || '').trim();
    const pw = String(req.body.new_password || '');
    const confirm = String(req.body.confirm_password || '');
    if (!pw || pw.length < 6 || pw !== confirm) {
      return res.status(400).send(
        renderStandaloneCardPage({
          title: 'Password Reset Error',
          bodyHtml: `<div class="alert alert-danger">Passwords must match and be at least 6 characters.</div><a href="/forget/password" class="btn btn-primary">Try Again</a>`,
        })
      );
    }
    const user = findUserById(userId);
    if (!user) return res.redirect('/forget/password');
    updateUserPassword(user.id, hashPassword(pw));
    return res.redirect('/?msg=' + encodeURIComponent('Password updated successfully. You can now sign in.'));
  });

  // 3. TUITION FEE CALCULATOR & CATALOG AJAX ENDPOINTS
  router.get('/load/admission-program', (req, res) => {
    const did = Number(req.query.did);
    const list = listPrograms(did);
    if (!list.length) {
      return res.json({ output: 'error', msg: 'No programs found for selected department', program_list: [] });
    }
    return res.json({ output: 'success', msg: 'data found', program_list: list });
  });

  router.get('/load/result-policy', (req, res) => {
    const pid = Number(req.query.program_id);
    return res.json({ status: 'success', msg: 'data found', result_list: listWaiverPolicies(pid, 'result') });
  });

  router.get('/load/additional-policy', (req, res) => {
    const pid = Number(req.query.program_id);
    return res.json({ status: 'success', msg: 'data found', policy_list: listWaiverPolicies(pid, 'additional') });
  });

  router.get('/tuition-fee-calculator', (req, res) => {
    const $ = loadAndPrepareRaw('tuition-fee-calculator');
    const did = String(req.query.did || '');
    const pid = String(req.query.pid || '');
    const rsp = String(req.query.rsp || '');
    const adp = String(req.query.adp || '');

    if (did) {
      $('#department_option').val(did);
      const progs = listPrograms(Number(did));
      const $prog = $('#program_option');
      $prog.html('<option value="">-- Select --</option>');
      for (const p of progs) {
        $prog.append(`<option value="${p.id}"${String(p.id) === pid ? ' selected' : ''}>${escapeHtml(p.name)}</option>`);
      }
    }

    if (pid) {
      const rPolicies = listWaiverPolicies(Number(pid), 'result');
      const $rp = $('#result_policy');
      $rp.html('<option value="">-- Select --</option>');
      for (const r of rPolicies) {
        $rp.append(`<option value="${r.id}"${String(r.id) === rsp ? ' selected' : ''}>${escapeHtml(r.title)} (${r.waiver_percentage}%)</option>`);
      }

      const aPolicies = listWaiverPolicies(Number(pid), 'additional');
      const $ap = $('#additional_policy');
      $ap.html('<option value="">-- Select --</option>');
      for (const a of aPolicies) {
        $ap.append(`<option value="${a.id}"${String(a.id) === adp ? ' selected' : ''}>${escapeHtml(a.title)} (${a.waiver_percentage}%)</option>`);
      }

      const fee = getFeeStructure(Number(pid));
      if (fee) {
        const chosenRp = rPolicies.find((x) => String(x.id) === rsp);
        const chosenAp = aPolicies.find((x) => String(x.id) === adp);
        const rpPct = Number(chosenRp?.waiver_percentage || 0);
        const apPct = Number(chosenAp?.waiver_percentage || 0);
        const totalWaiverPct = Math.min(100, rpPct + apPct);
        const waiverAmount = Math.round((fee.tuitionFees * totalWaiverPct) / 100);
        const payableTuition = Math.max(0, fee.tuitionFees - waiverAmount);
        const netTotalCost = payableTuition + fee.otherFees;
        const semesters = parseInt(fee.durationText, 10) || 12;
        const perSemester = Math.round(netTotalCost / semesters);

        $('table').closest('.table-responsive, .mt-4, .card').filter((_, el) => $(el).find('table').length > 0 && $(el).find('form').length === 0).remove();

        $('form').first().after(`
          <div class="mt-4 p-3 border rounded bg-white shadow-sm" id="fee-breakdown-result">
            <h5 class="fw-bold mb-3" style="color:#1D45B5;">Fee Breakdown: ${escapeHtml(fee.programName)}</h5>
            <div class="table-responsive">
              <table class="table table-bordered table-sm align-middle mb-3">
                <thead class="table-primary">
                  <tr>
                    <th>Duration</th><th>Total Credit</th><th>Per Credit Fee</th><th>Total Cost</th><th>Tuition Fees</th><th>Other Fees</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>${escapeHtml(fee.durationText)}</td>
                    <td>${formatMoney(fee.totalCredit)}</td>
                    <td>BDT ${formatMoney(fee.perCreditFee)}</td>
                    <td>BDT ${formatMoney(fee.totalCost)}</td>
                    <td>BDT ${formatMoney(fee.tuitionFees)}</td>
                    <td>BDT ${formatMoney(fee.otherFees)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="row g-2 text-center">
              <div class="col-md-3"><div class="p-2 border rounded bg-light"><div class="small text-muted">Total Waiver</div><div class="fw-bold text-success fs-5">${totalWaiverPct}%</div></div></div>
              <div class="col-md-3"><div class="p-2 border rounded bg-light"><div class="small text-muted">Waiver Amount</div><div class="fw-bold text-success fs-5">BDT ${formatMoney(waiverAmount)}</div></div></div>
              <div class="col-md-3"><div class="p-2 border rounded bg-light"><div class="small text-muted">Net Payable Total</div><div class="fw-bold text-primary fs-5">BDT ${formatMoney(netTotalCost)}</div></div></div>
              <div class="col-md-3"><div class="p-2 border rounded bg-light"><div class="small text-muted">Est. Per Semester</div><div class="fw-bold text-dark fs-5">BDT ${formatMoney(perSemester)}</div></div></div>
            </div>
            <div class="mt-3 text-end">
              <a href="/online-admission?department_id=${escapeHtml(did)}&program_id=${escapeHtml(pid)}" class="btn btn-primary btn-sm" style="background:#1D45B5;">Apply Online for This Program</a>
            </div>
          </div>`);
      }
    }

    res.type('html').send($.html());
  });

  // 4. ONLINE ADMISSION
  router.get('/online-admission', (req, res) => {
    const $ = loadAndPrepareRaw('online-admission');
    const form = $('#online_admission_frm');
    form.attr('action', '/store/online-admission').attr('method', 'POST');

    const did = String(req.query.department_id || '');
    const pid = String(req.query.program_id || '');
    if (did) {
      $('#department_option').val(did);
      const progs = listPrograms(Number(did));
      const $prog = $('#program_option');
      $prog.html('<option value="">-- Select --</option>');
      for (const p of progs) {
        $prog.append(`<option value="${p.id}"${String(p.id) === pid ? ' selected' : ''}>${escapeHtml(p.name)}</option>`);
      }
    }
    res.type('html').send($.html());
  });

  router.post('/store/online-admission', (req, res) => {
    const deptId = Number(req.body.department_id);
    const progId = Number(req.body.program_id);
    const name = String(req.body.name || '').trim();
    const phone = String(req.body.phone || '').trim();
    const email = String(req.body.email || '').trim();

    if (!name || !phone || !email || !getDepartmentById(deptId) || !getProgramById(progId)) {
      return res.status(400).send(
        renderStandaloneCardPage({
          title: 'Online Admission Validation Error',
          bodyHtml: `<div class="alert alert-danger">Please complete all required admission fields (Department, Program, Full Name, Phone, Email).</div><a href="/online-admission" class="btn btn-primary">Return to Admission Form</a>`,
        })
      );
    }

    const record = createAdmission({
      admissionYear: String(req.body.admission_year || '2027'),
      semesterId: String(req.body.semester_id || 'Spring'),
      departmentId: deptId,
      programId: progId,
      name,
      phone,
      email,
      sourceId: String(req.body.source_id || 'Website'),
      assistedBy: String(req.body.assisted_by || ''),
      ssc: String(req.body.ssc || ''),
      hsc: String(req.body.hsc || ''),
      honors: String(req.body.honors || ''),
    });

    if (req.headers.accept?.includes('application/json')) {
      return res.json({ status: 'success', trackingId: record.trackingId, record });
    }
    return res.redirect(`/admission-confirmation/${encodeURIComponent(record.trackingId)}`);
  });

  router.get('/admission-confirmation/:trackingId', (req, res) => {
    const adm = getAdmissionByTrackingId(req.params.trackingId);
    if (!adm) {
      return res.status(404).send(
        renderStandaloneCardPage({
          title: 'Admission Record Not Found',
          bodyHtml: `<div class="alert alert-warning">Tracking ID not found.</div><a href="/online-admission" class="btn btn-primary">Online Admission</a>`,
        })
      );
    }

    return res.send(
      renderStandaloneCardPage({
        title: 'Online Admission Application Slip',
        subtitle: `Tracking Number: ${adm.trackingId}`,
        bodyHtml: `
          <div class="alert alert-success">Your online admission application has been received and queued for Admissions Office review.</div>
          <table class="table table-bordered">
            <tr><th style="width:35%;">Tracking ID</th><td class="fw-bold text-primary">${escapeHtml(adm.trackingId)}</td></tr>
            <tr><th>Applicant Name</th><td>${escapeHtml(adm.name)}</td></tr>
            <tr><th>Department</th><td>${escapeHtml(adm.departmentName)}</td></tr>
            <tr><th>Program</th><td>${escapeHtml(adm.programName)}</td></tr>
            <tr><th>Intake</th><td>${escapeHtml(adm.semesterId)} ${escapeHtml(adm.admissionYear)}</td></tr>
            <tr><th>Phone / Email</th><td>${escapeHtml(adm.phone)} / ${escapeHtml(adm.email)}</td></tr>
            <tr><th>Academic Scores</th><td>SSC: ${escapeHtml(adm.ssc || 'N/A')} | HSC: ${escapeHtml(adm.hsc || 'N/A')}${adm.honors ? ` | Honors: ${escapeHtml(adm.honors)}` : ''}</td></tr>
            <tr><th>Application Status</th><td><span class="badge bg-warning text-dark text-uppercase">${escapeHtml(adm.status)}</span></td></tr>
          </table>
          <div class="d-flex justify-content-between no-print mt-3">
            <a href="/" class="btn btn-outline-secondary">ERP Login</a>
            <div>
              <button onclick="window.print()" class="btn btn-outline-primary me-2"><i class="bi bi-printer"></i> Print Slip</button>
              <a href="/tuition-fee-calculator?did=${adm.departmentId}&pid=${adm.programId}" class="btn btn-primary" style="background:#1D45B5;">Calculate Tuition Fee</a>
            </div>
          </div>`,
      })
    );
  });

  // 5. ONLINE RESULT & RESULT ARCHIVE
  router.get('/online-result', (req, res) => {
    const $ = loadAndPrepareRaw('online-result');
    const sid = String(req.query.sid || '').trim();
    const dob = String(req.query.dob || '').trim();
    const acyear = String(req.query.acyear || '').trim();
    const semid = String(req.query.semid || '').trim();

    if (sid) $('input[name="sid"]').val(sid);
    if (dob) $('input[name="dob"]').val(dob);
    if (acyear) $('select[name="acyear"]').val(acyear);
    if (semid) $('select[name="semid"]').val(semid);

    if (sid || dob || acyear || semid) {
      const student = findUserById(sid);
      if (!student || student.role !== 'student' || (dob && student.dob !== dob)) {
        $('form').first().after(`
          <div class="alert alert-warning mt-4">
            No student result matched ID <strong>${escapeHtml(sid)}</strong>${dob ? ` with DOB <strong>${escapeHtml(dob)}</strong>` : ''}.
          </div>
        `);
      } else {
        const semGrades = listGradesByStudent(student.id, { acyear, semid });
        const { gpa, totalCredits } = computeGpa(semGrades);
        const { gpa: cgpa } = computeGpa(listGradesByStudent(student.id));

        const rowsHtml = semGrades.length
          ? semGrades
              .map(
                (g) => `<tr>
                  <td>${escapeHtml(g.courseCode)}</td><td>${escapeHtml(g.courseTitle)}</td><td>${escapeHtml(g.semesterName)}</td>
                  <td class="text-center">${g.credit}</td><td class="text-center">${g.total}</td>
                  <td class="text-center fw-bold">${escapeHtml(g.letter)}</td><td class="text-center">${Number(g.gp).toFixed(2)}</td>
                </tr>`
              )
              .join('')
          : `<tr><td colspan="7" class="text-center text-muted">No published grades found for the selected semester.</td></tr>`;

        $('form').first().after(`
          <div class="mt-4 p-3 border rounded bg-white shadow-sm" id="online-result-sheet">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <div>
                <h5 class="fw-bold mb-0" style="color:#1D45B5;">${escapeHtml(student.name)} (${escapeHtml(student.id)})</h5>
                <div class="small text-muted">${escapeHtml(student.programName)} &middot; Batch ${escapeHtml(student.batch)}</div>
              </div>
              <button type="button" onclick="window.print()" class="btn btn-sm btn-outline-primary"><i class="bi bi-printer"></i> Print</button>
            </div>
            <div class="table-responsive">
              <table class="table table-bordered table-sm align-middle">
                <thead class="table-primary"><tr><th>Course Code</th><th>Course Title</th><th>Semester</th><th class="text-center">Credit</th><th class="text-center">Marks</th><th class="text-center">Grade</th><th class="text-center">GP</th></tr></thead>
                <tbody>${rowsHtml}</tbody>
              </table>
            </div>
            <div class="d-flex justify-content-between bg-light p-2 rounded border">
              <span><strong>Semester Credits:</strong> ${totalCredits}</span>
              <span><strong>Semester GPA:</strong> ${gpa.toFixed(2)}</span>
              <span><strong>Cumulative CGPA:</strong> ${cgpa.toFixed(2)}</span>
            </div>
          </div>
        `);
      }
    }

    res.type('html').send($.html());
  });

  router.get('/result-archive', (req, res) => {
    const $ = loadAndPrepareRaw('result-archive');
    const qsid = String(req.query.qsid || '').trim();
    if (qsid) $('input[name="qsid"]').val(qsid);

    if (qsid) {
      const student = findUserById(qsid);
      if (!student || student.role !== 'student') {
        $('form').first().after(`
          <div class="alert alert-warning mt-4">
            No archived transcript found for Student ID <strong>${escapeHtml(qsid)}</strong>.
          </div>
        `);
      } else {
        const allGrades = listGradesByStudent(student.id);
        const { gpa: cgpa, totalCredits } = computeGpa(allGrades);
        const rowsHtml = allGrades
          .map(
            (g) => `<tr>
              <td>${escapeHtml(g.semesterName)}</td><td>${escapeHtml(g.courseCode)}</td><td>${escapeHtml(g.courseTitle)}</td>
              <td class="text-center">${g.credit}</td><td class="text-center fw-bold">${escapeHtml(g.letter)}</td><td class="text-center">${Number(g.gp).toFixed(2)}</td>
            </tr>`
          )
          .join('');

        $('form').first().after(`
          <div class="mt-4 p-3 border rounded bg-white shadow-sm" id="result-archive-sheet">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <div>
                <h5 class="fw-bold mb-0" style="color:#1D45B5;">Academic Transcript Archive: ${escapeHtml(student.name)}</h5>
                <div class="small text-muted">ID: ${escapeHtml(student.id)} &middot; ${escapeHtml(student.programName)} &middot; Status: ${escapeHtml(student.status)}</div>
              </div>
              <button type="button" onclick="window.print()" class="btn btn-sm btn-outline-primary"><i class="bi bi-printer"></i> Print</button>
            </div>
            <table class="table table-bordered table-sm align-middle">
              <thead class="table-primary"><tr><th>Semester</th><th>Code</th><th>Course Title</th><th class="text-center">Credit</th><th class="text-center">Grade</th><th class="text-center">GP</th></tr></thead>
              <tbody>${rowsHtml}</tbody>
            </table>
            <div class="d-flex justify-content-between bg-light p-2 rounded border">
              <span><strong>Total Earned Credits:</strong> ${totalCredits}</span>
              <span><strong>Cumulative CGPA:</strong> ${cgpa.toFixed(2)}</span>
            </div>
          </div>
        `);
      }
    }

    res.type('html').send($.html());
  });

  // 6. CONVOCATION REGISTRATION & SLIP
  router.get('/convocation-registration', (_req, res) => {
    const $ = loadAndPrepareRaw('convocation-registration');
    res.type('html').send($.html());
  });

  router.post('/store/convocation-registration', (req, res) => {
    const studentId = String(req.body.student_id || '').trim();
    const dob = String(req.body.dob || '').trim();
    const convoid = String(req.body.convoid || '1').trim();
    const student = findUserById(studentId);
    if (!student || student.role !== 'student' || (dob && student.dob !== dob)) {
      return res.status(400).send(
        renderStandaloneCardPage({
          title: 'Convocation Verification Failed',
          bodyHtml: `<div class="alert alert-danger">Student ID and Date of Birth did not match our graduate records.</div><a href="/convocation-registration" class="btn btn-primary">Back</a>`,
        })
      );
    }

    if (!findConvocation({ studentId, convoid })) {
      const { gpa } = computeGpa(listGradesByStudent(studentId));
      createConvocation({
        studentId: student.id,
        studentName: student.name,
        dob: student.dob,
        departmentName: student.departmentName,
        programName: student.programName,
        convoid,
        convocationName: '9th Convocation',
        cgpa: gpa.toFixed(2),
        gownSize: String(req.body.gown_size || 'M'),
        guests: Number(req.body.guests || 2),
        paymentStatus: 'Registered',
        venue: 'Bangabandhu International Conference Center (BICC), Dhaka',
      });
    }

    return res.redirect(
      `/convocation-registration-slip?qsid=${encodeURIComponent(student.id)}&dob=${encodeURIComponent(student.dob)}&convoid=${encodeURIComponent(convoid)}`
    );
  });

  router.get('/convocation-registration-slip', (req, res) => {
    const $ = loadAndPrepareRaw('convocation-registration-slip');
    const qsid = String(req.query.qsid || '').trim();
    const dob = String(req.query.dob || '').trim();
    const convoid = String(req.query.convoid || '').trim();

    if (qsid) $('input[name="qsid"]').val(qsid);
    if (dob) $('input[name="dob"]').val(dob);
    if (convoid) $('select[name="convoid"]').val(convoid);

    if (qsid) {
      const reg = findConvocation({ studentId: qsid, dob, convoid });
      if (!reg) {
        $('form').first().after(`
          <div class="alert alert-warning mt-4">
            No convocation registration slip found for Student ID <strong>${escapeHtml(qsid)}</strong>.
          </div>
        `);
      } else {
        $('form').first().after(`
          <div class="mt-4 p-4 border rounded bg-white shadow-sm" id="convocation-slip-card">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <div>
                <h5 class="fw-bold mb-0" style="color:#1D45B5;">Official Convocation Registration Slip</h5>
                <div class="small text-muted">${escapeHtml(reg.convocationName)} &middot; Reg ID: <strong>${escapeHtml(reg.regId)}</strong></div>
              </div>
              <button type="button" onclick="window.print()" class="btn btn-sm btn-outline-primary"><i class="bi bi-printer"></i> Print Slip</button>
            </div>
            <table class="table table-bordered table-sm mb-0">
              <tr><th style="width:35%;">Student ID</th><td>${escapeHtml(reg.studentId)}</td></tr>
              <tr><th>Graduate Name</th><td class="fw-bold">${escapeHtml(reg.studentName)}</td></tr>
              <tr><th>Program</th><td>${escapeHtml(reg.programName)}</td></tr>
              <tr><th>Department</th><td>${escapeHtml(reg.departmentName)}</td></tr>
              <tr><th>Earned CGPA</th><td>${escapeHtml(reg.cgpa)}</td></tr>
              <tr><th>Gown Size / Guests</th><td>${escapeHtml(reg.gownSize)} / ${escapeHtml(String(reg.guests))} Guest(s)</td></tr>
              <tr><th>Fee Status</th><td><span class="badge bg-success">${escapeHtml(reg.paymentStatus)}</span></td></tr>
              <tr><th>Venue</th><td>${escapeHtml(reg.venue)}</td></tr>
            </table>
          </div>
        `);
      }
    }

    res.type('html').send($.html());
  });

  // 7. ONLINE PAYMENT (LANDING, BKASH, CARD/ROCKET, AJAX, RECEIPT)
  router.get('/online-payment', (_req, res) => {
    res.type('html').send(loadAndPrepareRaw('online-payment').html());
  });

  router.get('/online-bkash-payment', (_req, res) => {
    const $ = loadAndPrepareRaw('online-bkash-payment');
    $('form').first().attr('action', '/bkash/checkout').attr('method', 'POST');
    res.type('html').send($.html());
  });

  router.get('/online-card-payment', (_req, res) => {
    const $ = loadAndPrepareRaw('online-card-payment');
    $('form').first().attr('action', '/process/online-card-payment').attr('method', 'POST');
    res.type('html').send($.html());
  });

  router.get('/verify/student', (req, res) => {
    const studentId = String(req.query.student_id || '').trim();
    const student = findUserById(studentId);
    if (!student || student.role !== 'student') {
      return res.json({ output: 'error', msg: 'Student ID not found in university records.' });
    }
    const ledger = recomputeStudentLedger(student.id);
    return res.json({
      output: 'success',
      msg: 'data found',
      student_info: `${student.name} - ${student.programName} (Due: BDT ${ledger.totalDue.toLocaleString()})`,
    });
  });

  router.get('/load/processing-fee', (req, res) => {
    const cid = Number(req.query.cid);
    const pm = getPaymentMethod(cid);
    if (!pm) {
      return res.json({ output: 'error', msg: 'Invalid payment method selected.' });
    }
    return res.json({ output: 'success', msg: 'data found', charge: pm.processing_fee_label });
  });

  function processPayment({ studentId, method, cardId, payer, rawAmount }) {
    const student = findUserById(studentId);
    if (!student || student.role !== 'student') return { error: 'Student ID not found.' };
    const amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount <= 0) return { error: 'Amount must be greater than zero.' };

    let cardName = 'bKash Wallet';
    let fee = 0;

    if (method === 'Card/Rocket') {
      const pm = getPaymentMethod(Number(cardId));
      cardName = pm?.name || 'Debit/Credit Card';
      const chargeStr = pm?.processing_fee_label || '0';
      if (chargeStr.endsWith('%')) {
        fee = Math.round((amount * parseFloat(chargeStr)) / 100);
      } else if (chargeStr.toUpperCase().includes('TK')) {
        fee = parseFloat(chargeStr) || 0;
      }
    }

    const trxId = `TRX-${method === 'bKash' ? 'BK' : 'CD'}-${Date.now().toString().slice(-8)}`;
    const payment = createPayment({
      trxId,
      studentId: student.id,
      studentName: student.name,
      method,
      cardName,
      amount,
      fee,
      totalPaid: amount + fee,
      payer: payer || student.phone,
      status: 'COMPLETED',
    });
    return { payment, ledger: recomputeStudentLedger(student.id) };
  }

  router.post('/bkash/checkout', (req, res) => {
    const result = processPayment({
      studentId: String(req.body.student_id || '').trim(),
      method: 'bKash',
      payer: String(req.body.payer || '').trim(),
      rawAmount: req.body.amount,
    });
    if (result.error) {
      return res.status(400).send(
        renderStandaloneCardPage({
          title: 'Payment Error',
          bodyHtml: `<div class="alert alert-danger">${escapeHtml(result.error)}</div><a href="/online-bkash-payment" class="btn btn-primary">Back</a>`,
        })
      );
    }
    return res.redirect(`/payment-receipt/${encodeURIComponent(result.payment.trxId)}`);
  });

  router.post('/process/online-card-payment', (req, res) => {
    const result = processPayment({
      studentId: String(req.body.student_id || '').trim(),
      method: 'Card/Rocket',
      cardId: String(req.body.card_id || '15'),
      payer: String(req.body.payer || '').trim(),
      rawAmount: req.body.amount,
    });
    if (result.error) {
      return res.status(400).send(
        renderStandaloneCardPage({
          title: 'Card Payment Error',
          bodyHtml: `<div class="alert alert-danger">${escapeHtml(result.error)}</div><a href="/online-card-payment" class="btn btn-primary">Back</a>`,
        })
      );
    }
    return res.redirect(`/payment-receipt/${encodeURIComponent(result.payment.trxId)}`);
  });

  router.get('/payment-receipt/:trxId', (req, res) => {
    const p = getPaymentByTrxId(req.params.trxId);
    if (!p) {
      return res.status(404).send(
        renderStandaloneCardPage({
          title: 'Receipt Not Found',
          bodyHtml: `<div class="alert alert-warning">Transaction not found.</div><a href="/online-payment" class="btn btn-primary">Online Payment</a>`,
        })
      );
    }
    const ledger = recomputeStudentLedger(p.studentId);

    return res.send(
      renderStandaloneCardPage({
        title: 'Official Tuition Payment Receipt',
        subtitle: `Transaction ID: ${p.trxId}`,
        bodyHtml: `
          <div class="alert alert-success">Payment completed and posted to the student financial ledger.</div>
          <table class="table table-bordered">
            <tr><th style="width:35%;">Transaction ID</th><td class="fw-bold text-primary">${escapeHtml(p.trxId)}</td></tr>
            <tr><th>Student ID</th><td>${escapeHtml(p.studentId)}</td></tr>
            <tr><th>Student Name</th><td>${escapeHtml(p.studentName)}</td></tr>
            <tr><th>Payment Method</th><td>${escapeHtml(p.method)} (${escapeHtml(p.cardName)})</td></tr>
            <tr><th>Tuition Credited</th><td class="fw-bold">BDT ${formatMoney(p.amount)}</td></tr>
            <tr><th>Gateway Processing Fee</th><td>BDT ${formatMoney(p.fee)}</td></tr>
            <tr><th>Total Paid</th><td class="fw-bold text-success">BDT ${formatMoney(p.totalPaid)}</td></tr>
            <tr><th>Remaining Student Due</th><td>BDT ${formatMoney(ledger.totalDue)}</td></tr>
            <tr><th>Date &amp; Time</th><td>${escapeHtml(new Date(p.paidAt).toLocaleString())}</td></tr>
          </table>
          <div class="d-flex justify-content-between no-print mt-3">
            <a href="/portal/accounts" class="btn btn-outline-secondary">Open Student Accounts</a>
            <div>
              <button onclick="window.print()" class="btn btn-outline-primary me-2"><i class="bi bi-printer"></i> Print Receipt</button>
              <a href="/online-payment" class="btn btn-primary" style="background:#1D45B5;">Make Another Payment</a>
            </div>
          </div>`,
      })
    );
  });

  // 8. ALUMNI LOGIN, REGISTRATION & FORGET PASSWORD
  router.get(['/alumni-login', '/alumni-login/'], (req, res) => {
    const $ = loadAndPrepareRaw('alumni-login');
    const form = $('form').first();
    form.attr('action', '/alumni-authenticate').attr('method', 'POST');
    if (req.query.error) {
      form.prepend(`<div class="col-12"><div class="alert alert-danger py-2 small">${escapeHtml(String(req.query.error))}</div></div>`);
    }
    if (req.query.msg) {
      form.prepend(`<div class="col-12"><div class="alert alert-success py-2 small">${escapeHtml(String(req.query.msg))}</div></div>`);
    }
    form.after(`
      <div class="mt-3 pt-3 border-top text-center" id="demo-alumni-panel">
        <form method="POST" action="/auth/demo-login">
          <input type="hidden" name="role" value="alumni">
          <button type="submit" class="btn btn-sm btn-outline-primary">Visit Demo Alumni Portal (ALM-2024-001)</button>
        </form>
        <div class="text-muted mt-1" style="font-size:11px;">Demo ID: <code>ALM-2024-001</code> &middot; Password: <code>demo1234</code></div>
      </div>
    `);
    res.type('html').send($.html());
  });

  router.post('/alumni-authenticate', (req, res) => {
    const alumniId = String(req.body.alumni_id || '').trim();
    const password = String(req.body.password || '');
    const user = findUserByAlumniOrStudentId(alumniId);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.redirect('/alumni-login/?error=' + encodeURIComponent('Invalid Alumni ID or Password.'));
    }
    setSessionCookie(res, user);
    return res.redirect('/portal/dashboard');
  });

  router.get('/alumni-registration', (_req, res) => {
    const $ = loadAndPrepareRaw('alumni-registration');
    const form = $('form').first();
    form.attr('action', '/store/alumni-registration').attr('method', 'POST');
    res.type('html').send($.html());
  });

  router.post('/store/alumni-registration', (req, res) => {
    const name = String(req.body.full_name || '').trim();
    const email = String(req.body.email_address || '').trim();
    const phone = String(req.body.contact_no || '').trim();
    if (!name || !email || !phone) {
      return res.status(400).send(
        renderStandaloneCardPage({
          title: 'Alumni Registration Validation Error',
          bodyHtml: `<div class="alert alert-danger">Full Name, Contact No, and Email Address are required.</div><a href="/alumni-registration" class="btn btn-primary">Back</a>`,
        })
      );
    }

    const deptId = Number(req.body.department_id || 8);
    const progId = Number(req.body.program_id || 8);
    const dept = getDepartmentById(deptId);
    const prog = getProgramById(progId);
    const passYear = String(req.body.passing_year || '2025');
    const alumniCount = countUsers('alumni') + 1;
    const newId = `ALM-${passYear}-${String(alumniCount).padStart(3, '0')}`;
    const generatedPw = String(req.body.password || '').trim() || crypto.randomBytes(4).toString('hex');

    const newAlumni = createUser({
      id: newId,
      role: 'alumni',
      studentId: String(req.body.student_id || ''),
      name,
      email,
      phone,
      dob: String(req.body.dob || ''),
      departmentId: dept?.id || 0,
      programId: prog?.id || 0,
      batch: String(req.body.batch_id || ''),
      passingYear: passYear,
      district: String(req.body.district_id || ''),
      occupationType: String(req.body.occupation_type_id || ''),
      organization: String(req.body.organization || ''),
      designation: String(req.body.designation || ''),
      linkedin: String(req.body.linkedin_link || ''),
      awards: String(req.body.awards || ''),
      passwordHash: hashPassword(generatedPw),
    });

    setSessionCookie(res, newAlumni);

    return res.send(
      renderStandaloneCardPage({
        title: 'Alumni Registration Confirmed',
        subtitle: `Welcome to Uttara University Alumni Network, ${newAlumni.name}`,
        bodyHtml: `
          <div class="alert alert-success">Your Alumni account has been created and signed in!</div>
          <table class="table table-bordered">
            <tr><th>Assigned Alumni ID</th><td class="fw-bold text-primary">${escapeHtml(newId)}</td></tr>
            <tr><th>Generated Password</th><td><code>${escapeHtml(generatedPw)}</code></td></tr>
            <tr><th>Program</th><td>${escapeHtml(newAlumni.programName)}</td></tr>
            <tr><th>Passing Year</th><td>${escapeHtml(newAlumni.passingYear)}</td></tr>
          </table>
          <div class="text-end mt-3">
            <a href="/portal/dashboard" class="btn btn-primary" style="background:#1D45B5;">Enter Alumni Portal</a>
          </div>`,
      })
    );
  });

  router.get('/alumni-forget-password', (req, res) => {
    const $ = loadAndPrepareRaw('alumni-forget-password');
    const form = $('form').first();
    form.attr('action', '/alumni-verify-account').attr('method', 'POST');
    if (req.query.error) {
      form.prepend(`<div class="col-12"><div class="alert alert-danger py-2 small">${escapeHtml(String(req.query.error))}</div></div>`);
    }
    res.type('html').send($.html());
  });

  router.post('/alumni-verify-account', (req, res) => {
    const alumniId = String(req.body.alumni_id || '').trim();
    const phone = String(req.body.phone || '').trim();
    const user = findUserByAlumniOrStudentId(alumniId);
    if (!user || user.phone !== phone) {
      return res.redirect('/alumni-forget-password?error=' + encodeURIComponent('No alumni record matched the provided Alumni ID and Phone.'));
    }

    return res.send(
      renderStandaloneCardPage({
        title: 'Reset Alumni Password',
        subtitle: `${user.name} (${user.id})`,
        bodyHtml: `
          <form method="POST" action="/reset/password" class="row g-3">
            <input type="hidden" name="user_id" value="${escapeHtml(user.id)}">
            <div class="col-md-6"><label class="form-label fw-bold">New Password</label><input type="password" name="new_password" class="form-control" required minlength="6"></div>
            <div class="col-md-6"><label class="form-label fw-bold">Confirm Password</label><input type="password" name="confirm_password" class="form-control" required minlength="6"></div>
            <div class="col-12 text-end"><button type="submit" class="btn btn-primary" style="background:#1D45B5;">Update Password</button></div>
          </form>`,
      })
    );
  });

  // Expose dropdown catalog helper in case any client reads it
  router.get('/api/catalog-meta', (_req, res) => {
    res.json({ departments: listDepartments(), dropdowns: getDropdownCatalog() });
  });

  return router;
}
