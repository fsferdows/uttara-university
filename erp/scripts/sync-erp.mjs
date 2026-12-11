import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ERP_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ERP_ROOT, 'data');
const RAW_DIR = path.join(DATA_DIR, 'raw-pages');
const PUBLIC_DIR = path.join(ERP_ROOT, 'public');

const ERP_ORIGIN = 'https://erp.uttara.ac.bd';

const PUBLIC_ROUTES = [
  ['login', '/'],
  ['forget-password', '/forget/password'],
  ['tuition-fee-calculator', '/tuition-fee-calculator'],
  ['online-admission', '/online-admission'],
  ['online-result', '/online-result'],
  ['result-archive', '/result-archive'],
  ['convocation-registration', '/convocation-registration'],
  ['convocation-registration-slip', '/convocation-registration-slip'],
  ['alumni-login', '/alumni-login/'],
  ['alumni-registration', '/alumni-registration'],
  ['alumni-forget-password', '/alumni-forget-password'],
  ['online-payment', '/online-payment'],
  ['online-bkash-payment', '/online-bkash-payment'],
  ['online-card-payment', '/online-card-payment'],
];

async function fetchWithRetry(url, opts = {}, retries = 3) {
  let lastErr;
  for (let i = 1; i <= retries; i++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const res = await fetch(url, {
        ...opts,
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
          ...(opts.headers || {}),
        },
      });
      clearTimeout(timer);
      if (res.status >= 500 && i < retries) {
        await new Promise((r) => setTimeout(r, 350 * i));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (i < retries) await new Promise((r) => setTimeout(r, 350 * i));
    }
  }
  throw lastErr;
}

function extractSelectOptions($, selector) {
  const opts = [];
  $(selector)
    .find('option')
    .each((_, el) => {
      const value = ($(el).attr('value') || '').trim();
      const label = $(el).text().replace(/\s+/g, ' ').trim();
      if (value) opts.push({ value, label });
    });
  return opts;
}

function parseNumber(txt) {
  const cleaned = String(txt || '').replace(/,/g, '').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseFeeTable(html) {
  const $ = cheerio.load(html);
  const table = $('table').first();
  if (!table.length) return null;

  const headers = [];
  table.find('thead th, thead td, tr:first-child th').each((_, el) => {
    headers.push($(el).text().replace(/\s+/g, ' ').trim());
  });
  const rows = [];
  table.find('tbody tr').each((_, tr) => {
    const cells = [];
    $(tr)
      .find('td, th')
      .each((__, td) => {
        cells.push($(td).text().replace(/\s+/g, ' ').trim());
      });
    if (cells.length) rows.push(cells);
  });

  if (!rows.length) return null;
  // Support both horizontal header->value table and vertical label->value rows
  const row = rows[0];
  const map = {};
  if (headers.length && headers.length === row.length) {
    headers.forEach((h, i) => {
      map[h.toLowerCase()] = row[i];
    });
  } else {
    for (const r of rows) {
      if (r.length >= 2) map[r[0].toLowerCase()] = r[1];
    }
  }

  return {
    durationText: map['duration'] || '',
    totalCredit: parseNumber(map['total credit']),
    perCreditFee: parseNumber(map['per credit fee']),
    totalCost: parseNumber(map['total cost']),
    tuitionFees: parseNumber(map['tuition fees']),
    otherFees: parseNumber(map['other fees']),
  };
}

function collectAssetsFromHtml(html, assetSet) {
  const $ = cheerio.load(html);
  const add = (raw) => {
    if (!raw || typeof raw !== 'string') return;
    let p = raw.trim();
    if (p.startsWith(ERP_ORIGIN)) p = p.slice(ERP_ORIGIN.length);
    if (!p.startsWith('/temp/assets/')) return;
    p = p.split('#')[0].split('?')[0];
    assetSet.add(p);
  };
  $('link[href]').each((_, el) => add($(el).attr('href')));
  $('script[src]').each((_, el) => add($(el).attr('src')));
  $('img[src]').each((_, el) => add($(el).attr('src')));
}

function collectCssAssets(cssText, cssUrlPath, assetSet) {
  const dir = path.posix.dirname(cssUrlPath);
  for (const m of cssText.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) {
    const ref = m[1].trim();
    if (!ref || ref.startsWith('data:')) continue;
    let resolved = null;
    if (ref.startsWith('/')) {
      resolved = ref;
    } else if (ref.startsWith(ERP_ORIGIN)) {
      resolved = ref.slice(ERP_ORIGIN.length);
    } else if (!/^https?:/i.test(ref)) {
      resolved = path.posix.normalize(path.posix.join(dir, ref));
    }
    if (resolved) {
      const clean = resolved.split('#')[0].split('?')[0];
      if (clean.startsWith('/temp/assets/')) assetSet.add(clean);
    }
  }
}

async function main() {
  await fs.mkdir(RAW_DIR, { recursive: true });
  await fs.mkdir(PUBLIC_DIR, { recursive: true });

  console.log('=== Step 1: Fetching all 14 public ERP HTML pages ===');
  const rawPages = {};
  const assetSet = new Set([
    '/temp/assets/img/favicon.png',
    '/temp/assets/img/apple-touch-icon.svg',
    '/temp/assets/img/header_logo.png',
    '/temp/assets/img/uu_brand_logo.png',
  ]);

  for (const [key, route] of PUBLIC_ROUTES) {
    const res = await fetchWithRetry(`${ERP_ORIGIN}${route}`);
    if (!res.ok) throw new Error(`Failed ${route}: HTTP ${res.status}`);
    const rawHtml = await res.text();
    const $clean = cheerio.load(rawHtml);
    $clean('script').each((_, el) => {
      const src = $clean(el).attr('src') || '';
      const body = $clean(el).html() || '';
      if (
        src.includes('googletagmanager.com') ||
        body.includes('dataLayer') ||
        body.includes('contextmenu') ||
        body.includes('$num1 + $num2') ||
        body.includes('drawCaptchaCanvas')
      ) {
        $clean(el).remove();
      }
    });
    const html = $clean.html();
    rawPages[key] = html;
    await fs.writeFile(path.join(RAW_DIR, `${key}.html`), html, 'utf8');
    collectAssetsFromHtml(html, assetSet);
    console.log(`  Saved ${key}.html (${html.length} bytes)`);
  }

  console.log('=== Step 2: Mirroring /temp/assets/* files ===');
  const downloaded = new Set();
  let queue = [...assetSet];
  let assetCount = 0;

  while (queue.length > 0) {
    const nextQueue = new Set();
    for (const assetPath of queue) {
      if (downloaded.has(assetPath)) continue;
      downloaded.add(assetPath);
      const res = await fetchWithRetry(`${ERP_ORIGIN}${assetPath}`);
      if (!res.ok) {
        console.warn(`  [WARN] asset ${assetPath} returned ${res.status}`);
        continue;
      }
      const rel = assetPath.replace(/^\/+/, '');
      const dest = path.join(PUBLIC_DIR, rel);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      if (assetPath.endsWith('.css')) {
        const css = await res.text();
        collectCssAssets(css, assetPath, nextQueue);
        await fs.writeFile(dest, css, 'utf8');
      } else {
        const buf = Buffer.from(await res.arrayBuffer());
        await fs.writeFile(dest, buf);
      }
      assetCount++;
    }
    queue = [...nextQueue].filter((p) => !downloaded.has(p));
  }
  console.log(`Mirrored ${assetCount} ERP static assets into public/.`);

  console.log('=== Step 3: Extracting Departments, Programs, Fee Tables & Waiver Policies ===');
  const $tfc = cheerio.load(rawPages['tuition-fee-calculator']);
  const departments = extractSelectOptions($tfc, '#department_option').map((d) => ({
    id: Number(d.value),
    name: d.label,
  }));

  const programs = [];
  const feeStructures = {};
  const resultPoliciesByProgram = {};
  const additionalPoliciesByProgram = {};

  for (const dept of departments) {
    const progRes = await fetchWithRetry(`${ERP_ORIGIN}/load/admission-program?did=${dept.id}`, {
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    const progJson = await progRes.json();
    const list = progJson.program_list || [];
    console.log(`  Dept ${dept.id} (${dept.name}): ${list.length} programs`);

    for (const prog of list) {
      programs.push(prog);
      const [rpRes, apRes, calcRes] = await Promise.all([
        fetchWithRetry(`${ERP_ORIGIN}/load/result-policy?program_id=${prog.id}`, {
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        }),
        fetchWithRetry(`${ERP_ORIGIN}/load/additional-policy?program_id=${prog.id}`, {
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        }),
        fetchWithRetry(`${ERP_ORIGIN}/tuition-fee-calculator?did=${dept.id}&pid=${prog.id}`),
      ]);

      const rpJson = await rpRes.json().catch(() => ({}));
      const apJson = await apRes.json().catch(() => ({}));
      const calcHtml = await calcRes.text();
      const parsedFee = parseFeeTable(calcHtml);

      resultPoliciesByProgram[String(prog.id)] = rpJson.result_list || [];
      additionalPoliciesByProgram[String(prog.id)] = apJson.policy_list || [];
      if (parsedFee) {
        feeStructures[String(prog.id)] = {
          programId: prog.id,
          departmentId: dept.id,
          programName: prog.name,
          ...parsedFee,
        };
      }
    }
  }

  console.log('=== Step 4: Extracting Form Dropdown Catalogs ===');
  const $adm = cheerio.load(rawPages['online-admission']);
  const $alReg = cheerio.load(rawPages['alumni-registration']);
  const $convSlip = cheerio.load(rawPages['convocation-registration-slip']);
  const $res = cheerio.load(rawPages['online-result']);
  const $card = cheerio.load(rawPages['online-card-payment']);

  const catalog = {
    syncedAt: new Date().toISOString(),
    departments,
    programs,
    feeStructures,
    resultPoliciesByProgram,
    additionalPoliciesByProgram,
    dropdowns: {
      admissionYears: extractSelectOptions($adm, '#admission_year'),
      semesters: extractSelectOptions($adm, '#semester_id'),
      admissionSources: extractSelectOptions($adm, '#source_id'),
      academicYears: extractSelectOptions($res, 'select[name="acyear"]'),
      resultSemesters: extractSelectOptions($res, 'select[name="semid"]'),
      convocations: extractSelectOptions($convSlip, 'select[name="convoid"]'),
      batches: extractSelectOptions($alReg, 'select[name="batch_id"]'),
      passingYears: extractSelectOptions($alReg, 'select[name="passing_year"]'),
      districts: extractSelectOptions($alReg, 'select[name="district_id"]'),
      occupationTypes: extractSelectOptions($alReg, 'select[name="occupation_type_id"]'),
      cards: extractSelectOptions($card, '#card_id'),
    },
    processingFees: {
      '15': '10.00TK',
      '16': '1.50%',
      '17': '1.50%',
      '18': '1.50%',
      '19': '1.50%',
      '20': '1.00%',
    },
  };

  await fs.writeFile(path.join(DATA_DIR, 'catalog.json'), JSON.stringify(catalog, null, 2), 'utf8');
  console.log('\n=== ERP Sync Complete ===');
  console.log(`Departments: ${departments.length}`);
  console.log(`Programs: ${programs.length}`);
  console.log(`Fee structures parsed: ${Object.keys(feeStructures).length}`);
  console.log(`Static assets mirrored: ${assetCount}`);
}

main().catch((err) => {
  console.error('ERP sync failed:', err);
  process.exit(1);
});
