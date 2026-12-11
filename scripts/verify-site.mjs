import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import { createApp } from '../server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');

async function main() {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`Verification server listening at ${baseUrl}`);

  const failures = [];
  const check = async (label, fn) => {
    try {
      await fn();
    } catch (err) {
      failures.push(`${label}: ${err.message}`);
      console.error(`  [FAIL] ${label}: ${err.message}`);
    }
  };

  try {
    // 1. Check homepage & extract all internal links
    const homeRes = await fetch(`${baseUrl}/`);
    if (homeRes.status !== 200) throw new Error(`GET / returned ${homeRes.status}`);
    const homeHtml = await homeRes.text();
    const $home = cheerio.load(homeHtml);

    const navAndBodyLinks = new Set(['/']);
    $home('a[href]').each((_, el) => {
      const href = ($home(el).attr('href') || '').trim();
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return;
      if (href.startsWith('/')) {
        // Ignore raw upload assets here or test them too
        navAndBodyLinks.add(href.split('#')[0]);
      }
    });

    console.log(`Checking ${navAndBodyLinks.size} internal links extracted from homepage/header/footer...`);
    let navOk = 0;
    for (const p of navAndBodyLinks) {
      await check(`Homepage link ${p}`, async () => {
        const r = await fetch(`${baseUrl}${p}`);
        if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
        navOk++;
      });
    }
    console.log(`  Homepage/nav/footer links HTTP 200: ${navOk}/${navAndBodyLinks.size}`);

    // 2. Check ALL captured pages in data/page-index.json
    const pageIndex = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'page-index.json'), 'utf8'));
    const allSlugs = Object.keys(pageIndex);
    console.log(`Checking all ${allSlugs.length} captured pages in page-index.json...`);
    let pageOk = 0;
    for (const slug of allSlugs) {
      const target = slug ? `/${slug}/` : '/';
      await check(`Page ${target}`, async () => {
        const r = await fetch(`${baseUrl}${target}`);
        if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
        pageOk++;
      });
    }
    console.log(`  Captured pages HTTP 200: ${pageOk}/${allSlugs.length}`);

    // 3. Check deep posts, archives, categories, and site search
    const posts = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'posts.json'), 'utf8'));
    const deepPosts = [posts[0], posts[Math.floor(posts.length / 2)], posts[posts.length - 1]].filter(Boolean);
    const dynamicRoutes = [
      '/notice/page/2/',
      '/news-events/page/2/',
      '/?s=Computer',
      '/category/notice/',
      ...deepPosts.map((p) => p.linkPath || `/${p.slug}/`),
    ];
    for (const route of dynamicRoutes) {
      await check(`Dynamic route ${route}`, async () => {
        const r = await fetch(`${baseUrl}${route}`);
        if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
        const txt = await r.text();
        if (txt.length < 1000) throw new Error('Suspiciously short HTML');
      });
    }
    console.log(`  Dynamic archive/post/search routes passed: ${dynamicRoutes.length}`);

    // 4. Check local APIs
    await check('API schoolEmpList', async () => {
      const r = await fetch(`${baseUrl}/api/upload-school.php?action=schoolEmpList&schoolCode=1`);
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      if (!Array.isArray(j.data) || j.data.length === 0) throw new Error('Empty data array');
    });

    await check('API departmentEmpList', async () => {
      const r = await fetch(`${baseUrl}/api/upload.php?action=departmentEmpList&deptCode=8`);
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      if (!Array.isArray(j.data) || j.data.length === 0) throw new Error('Empty data array');
    });

    await check('API searchEmpList', async () => {
      const r = await fetch(`${baseUrl}/api/upload-search.php?action=searchEmpList&empNameCode=Rabbani`);
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      if (!Array.isArray(j.data) || j.data.length === 0) throw new Error('Empty data array');
    });

    await check('Employee details page', async () => {
      const r = await fetch(`${baseUrl}/employee-details?empid=681927efc3ab6163c0f6ac1c05c05fd2`);
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      const html = await r.text();
      if (!html.includes('Rabbani')) throw new Error('Missing expected faculty profile name');
    });

    await check('CF7 form submission', async () => {
      const form = new FormData();
      form.append('_wpcf7', '1');
      form.append('your-name', 'Verify Script');
      form.append('your-email', 'verify@example.com');
      form.append('your-message', 'Automated verification test');
      const r = await fetch(`${baseUrl}/wp-json/contact-form-7/v1/contact-forms/1/feedback`, {
        method: 'POST',
        body: form,
      });
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      if (j.status !== 'mail_sent') throw new Error(`Unexpected CF7 status: ${j.status}`);
    });
    console.log('  Local faculty, employee-details, and CF7 APIs passed.');

    // 5. Scan key pages for leftover primary-origin href/src/action attributes
    const leakScanPages = ['/', '/about-us/', '/department-of-cse/', '/faculty-search/', '/notice/', '/contact-us/'];
    for (const p of leakScanPages) {
      await check(`Origin rewrite audit on ${p}`, async () => {
        const html = await (await fetch(`${baseUrl}${p}`)).text();
        const $ = cheerio.load(html);
        const leaks = [];
        $('[href], [src], [action]').each((_, el) => {
          for (const attr of ['href', 'src', 'action']) {
            const val = $(el).attr(attr);
            if (val && /^https?:\/\/(?:www\.)?uttara\.ac\.bd(?:\/|$)/i.test(val)) {
              leaks.push(`${attr}=${val}`);
            }
          }
        });
        if (leaks.length > 0) {
          throw new Error(`Found ${leaks.length} unrewritten URLs, e.g. ${leaks[0]}`);
        }
      });
    }
    console.log('  Origin rewrite audit passed across all key pages.');

    if (failures.length > 0) {
      console.error(`\nVerification FAILED with ${failures.length} error(s).`);
      process.exitCode = 1;
    } else {
      console.log('\nALL VERIFICATION CHECKS PASSED (100%).');
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((err) => {
  console.error('Verification crashed:', err);
  process.exit(1);
});
