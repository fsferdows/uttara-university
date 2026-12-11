import express from 'express';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rewriteHtml } from './rewriter.mjs';
import { renderEmployeeDetailsPage, renderNotFoundPage } from './templates.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const FACULTY_DIR = path.join(DATA_DIR, 'faculty');
const EMPLOYEES_CACHE_DIR = path.join(DATA_DIR, 'employees');
const SUBMISSIONS_PATH = process.env.VERCEL ? '/tmp/uu-submissions.json' : path.join(DATA_DIR, 'submissions.json');
const ORIGIN = 'https://www.uttara.ac.bd';

function loadJsonSync(filePath, fallback) {
  try {
    if (fsSync.existsSync(filePath)) {
      return JSON.parse(fsSync.readFileSync(filePath, 'utf8'));
    }
  } catch {
    // Fallback cleanly
  }
  return fallback;
}

/**
 * Parse multipart/form-data fields without external dependencies.
 * Extracts text field names and values cleanly for Contact Form 7 submissions.
 * @param {Buffer} buf
 * @param {string} contentType
 * @returns {Record<string, string>}
 */
function parseMultipartFields(buf, contentType) {
  const fields = {};
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!boundaryMatch) return fields;
  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const raw = buf.toString('utf8');
  const parts = raw.split(`--${boundary}`);
  for (const part of parts) {
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd === -1) continue;
    const headers = part.slice(0, headerEnd);
    let body = part.slice(headerEnd + 4);
    if (body.endsWith('\r\n')) body = body.slice(0, -2);
    const nameMatch = headers.match(/name="([^"]+)"/i);
    if (!nameMatch) continue;
    const isFile = /filename="/i.test(headers);
    const filenameMatch = headers.match(/filename="([^"]*)"/i);
    fields[nameMatch[1]] = isFile ? `[file:${filenameMatch?.[1] || 'upload'}]` : body;
  }
  return fields;
}

export function createApiRouter() {
  const router = express.Router();

  let schoolsCache = null;
  let deptsCache = null;
  let directoryCache = null;

  const getSchools = () => {
    if (!schoolsCache) schoolsCache = loadJsonSync(path.join(FACULTY_DIR, 'schools.json'), {});
    return schoolsCache;
  };
  const getDepts = () => {
    if (!deptsCache) deptsCache = loadJsonSync(path.join(FACULTY_DIR, 'departments.json'), {});
    return deptsCache;
  };
  const getDirectory = () => {
    if (!directoryCache) directoryCache = loadJsonSync(path.join(FACULTY_DIR, 'directory.json'), []);
    return directoryCache;
  };

  // Department faculty API
  router.get('/api/upload.php', (req, res) => {
    const action = String(req.query.action || '');
    if (action === 'departmentEmpList') {
      const deptCode = String(req.query.deptCode || '').trim();
      const depts = getDepts();
      return res.json({ data: depts[deptCode] || [] });
    }
    return res.json({ data: [] });
  });

  // School faculty API
  router.get('/api/upload-school.php', (req, res) => {
    const action = String(req.query.action || '');
    if (action === 'schoolEmpList') {
      const schoolCode = String(req.query.schoolCode || '').trim();
      const schools = getSchools();
      return res.json({ data: schools[schoolCode] || [] });
    }
    return res.json({ data: [] });
  });

  // Faculty search API
  router.get('/api/upload-search.php', (req, res) => {
    const action = String(req.query.action || '');
    if (action !== 'searchEmpList') {
      return res.json({ data: [] });
    }
    const q = String(req.query.empNameCode || '').trim().toLowerCase();
    const kw = String(req.query.designationKeyword || '').trim().toLowerCase();
    const directory = getDirectory();

    const matches = directory.filter((emp) => {
      const haystack = [
        emp.EmpName,
        emp.Designation,
        emp.Department,
        emp.Education,
        emp.Institute1,
        emp.Institute2,
        emp.email,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const qOk = !q || haystack.includes(q);
      const kwOk = !kw || haystack.includes(kw);
      return qOk && kwOk;
    });

    return res.json({ data: matches });
  });

  // Employee details profile page
  router.get('/employee-details', async (req, res, next) => {
    const rawId = String(req.query.empid || '').trim();
    const empid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!empid) {
      return next();
    }

    const cacheFile = path.join(EMPLOYEES_CACHE_DIR, `${empid}.html`);
    try {
      const cached = await fs.readFile(cacheFile, 'utf8');
      return res.type('html').send(cached);
    } catch {
      // Not cached yet; try one live fetch then fallback to directory.json
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const upstream = await fetch(`${ORIGIN}/employee-details?empid=${encodeURIComponent(empid)}`, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      clearTimeout(timer);
      if (upstream.ok) {
        const html = await upstream.text();
        if (html.length > 5000 && !html.includes('Employee not found')) {
          const rewritten = rewriteHtml(html);
          try {
            await fs.mkdir(EMPLOYEES_CACHE_DIR, { recursive: true });
            await fs.writeFile(cacheFile, rewritten, 'utf8');
          } catch {
            // Ignore read-only filesystem errors in serverless environments
          }
          return res.type('html').send(rewritten);
        }
      }
    } catch {
      // Offline or upstream unavailable: fall through to local directory template
    }

    const emp = getDirectory().find((e) => e.EncryptedID === empid || e.EmpID === empid);
    if (emp) {
      return res.type('html').send(renderEmployeeDetailsPage(emp));
    }
    return res.status(404).type('html').send(renderNotFoundPage(req.originalUrl));
  });

  // Contact Form 7 schema & refill endpoints
  router.get('/wp-json/contact-form-7/v1/contact-forms/:id/feedback/schema', (req, res) => {
    res.json({
      version: 'SWV Core 2026-09-20',
      locale: 'en_US',
      rules: [
        { rule: 'required', field: 'full-name', error: 'The field is required.' },
        { rule: 'required', field: 'phone-number', error: 'The field is required.' },
        { rule: 'tel', field: 'phone-number', error: 'The telephone number is invalid.' },
        { rule: 'required', field: 'email-address', error: 'The field is required.' },
        { rule: 'email', field: 'email-address', error: 'The e-mail address entered is invalid.' },
        { rule: 'required', field: 'subject', error: 'The field is required.' },
        { rule: 'required', field: 'message', error: 'The field is required.' },
      ],
    });
  });

  router.get('/wp-json/contact-form-7/v1/contact-forms/:id/refill', (req, res) => {
    res.json([]);
  });

  // Contact Form 7 submission handler (supports multipart/form-data, urlencoded, json)
  router.post(
    '/wp-json/contact-form-7/v1/contact-forms/:id/feedback',
    express.raw({ type: 'multipart/form-data', limit: '5mb' }),
    async (req, res) => {
      const formId = Number(req.params.id) || 1;
      const contentType = req.headers['content-type'] || '';
      let fields = {};

      if (Buffer.isBuffer(req.body)) {
        fields = parseMultipartFields(req.body, contentType);
      } else if (req.body && typeof req.body === 'object') {
        fields = { ...req.body };
      }

      const cleanFields = {};
      for (const [k, v] of Object.entries(fields)) {
        if (!k.startsWith('_wpcf7')) {
          cleanFields[k] = typeof v === 'string' ? v.trim() : v;
        }
      }

      // Check basic invalid fields if email field is provided and malformed
      const invalidFields = [];
      for (const [k, v] of Object.entries(cleanFields)) {
        if (/email/i.test(k) && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v))) {
          invalidFields.push({
            field: k,
            message: 'The e-mail address entered is invalid.',
            idref: null,
            error_id: `-ve-${k}`,
          });
        }
      }

      if (invalidFields.length > 0) {
        return res.json({
          contact_form_id: formId,
          status: 'validation_failed',
          message: 'One or more fields have an error. Please check and try again.',
          invalid_fields: invalidFields,
        });
      }

      try {
        await fs.mkdir(DATA_DIR, { recursive: true });
        let existing = [];
        try {
          existing = JSON.parse(await fs.readFile(SUBMISSIONS_PATH, 'utf8'));
          if (!Array.isArray(existing)) existing = [];
        } catch {
          existing = [];
        }
        existing.push({
          id: existing.length + 1,
          formId,
          submittedAt: new Date().toISOString(),
          fields: cleanFields,
        });
        await fs.writeFile(SUBMISSIONS_PATH, JSON.stringify(existing, null, 2), 'utf8');
      } catch (err) {
        console.error('Failed to persist CF7 submission:', err.message);
      }

      return res.json({
        contact_form_id: formId,
        status: 'mail_sent',
        message: 'Thank you for your message. It has been sent.',
        posted_data_hash: 'local-submission',
        into: `#wpcf7-f${formId}-o1`,
        invalid_fields: [],
      });
    }
  );

  // WordPress admin-ajax fallback
  router.all('/wp-admin/admin-ajax.php', (req, res) => {
    res.json({ success: true, data: {} });
  });

  return router;
}
