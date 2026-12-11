import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import { normalizeSlug, rewriteCss, rewriteFirstPartyUrl, rewriteHtml, rewriteJs } from '../src/rewriter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const PAGES_DIR = path.join(DATA_DIR, 'pages');
const FACULTY_DIR = path.join(DATA_DIR, 'faculty');
const PUBLIC_DIR = path.join(ROOT, 'public');

const ORIGIN = 'https://www.uttara.ac.bd';
const CONCURRENCY = 6;
const BINARY_EXT_RE = /\.(pdf|zip|rar|7z|tar|gz|mp4|webm|mov|avi|mp3|wav|doc|docx|xls|xlsx|ppt|pptx|jpg|jpeg|png|webp|gif|svg|ico|woff|woff2|ttf|eot|otf|css|js)$/i;
const SKIP_BULK_ASSET_EXT_RE = /\.(pdf|zip|rar|7z|tar|gz|mp4|webm|mov|avi|doc|docx|xls|xlsx|ppt|pptx)$/i;
const FIRST_PARTY_HOSTS = new Set(['www.uttara.ac.bd', 'uttara.ac.bd']);

const RESUME = process.argv.includes('--resume');

function slugToFileKey(slug) {
  if (!slug) return '__home__';
  return slug.replace(/[^a-zA-Z0-9_-]+/g, '__').replace(/^_+|_+$/g, '') || 'page';
}

function isFirstPartyUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('data:') || trimmed.startsWith('mailto:') || trimmed.startsWith('tel:') || trimmed.startsWith('#') || trimmed.startsWith('javascript:')) {
    return false;
  }
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  if (trimmed.startsWith('//')) {
    try {
      const u = new URL('https:' + trimmed);
      return FIRST_PARTY_HOSTS.has(u.hostname.toLowerCase());
    } catch {
      return false;
    }
  }
  try {
    const u = new URL(trimmed);
    return FIRST_PARTY_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function toPathname(rawUrl) {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/')) {
    return trimmed.split('#')[0].split('?')[0];
  }
  const full = trimmed.startsWith('//') ? 'https:' + trimmed : trimmed;
  try {
    const u = new URL(full);
    if (!FIRST_PARTY_HOSTS.has(u.hostname.toLowerCase())) return null;
    return u.pathname;
  } catch {
    return null;
  }
}

async function fetchWithRetry(url, opts = {}, retries = 3) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), opts.timeoutMs || 25000);
      const res = await fetch(url, {
        ...opts,
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          ...(opts.headers || {}),
        },
      });
      clearTimeout(timer);
      if (res.status >= 500 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }
  throw lastErr;
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

function collectAssetsFromHtml(html, assetSet, discoveredCodes) {
  const $ = cheerio.load(html);

  const addAsset = (raw) => {
    if (!raw || !isFirstPartyUrl(raw)) return;
    const p = toPathname(raw);
    if (!p) return;
    if (p.startsWith('/wp-content/') || p.startsWith('/wp-includes/') || p.startsWith('/api/image/')) {
      if (!SKIP_BULK_ASSET_EXT_RE.test(p)) {
        assetSet.add(p);
      }
    }
  };

  $('link[href]').each((_, el) => {
    const rel = ($(el).attr('rel') || '').toLowerCase();
    const href = $(el).attr('href');
    if (rel.includes('stylesheet') || rel.includes('icon') || rel.includes('preload') || rel.includes('apple-touch-icon')) {
      addAsset(href);
    }
  });
  $('script[src]').each((_, el) => addAsset($(el).attr('src')));
  $('img').each((_, el) => {
    addAsset($(el).attr('src'));
    addAsset($(el).attr('data-src'));
    addAsset($(el).attr('data-lazy'));
    const ss = $(el).attr('srcset');
    if (ss) {
      for (const part of ss.split(',')) {
        const u = part.trim().split(/\s+/)[0];
        addAsset(u);
      }
    }
  });
  $('source[srcset], source[src]').each((_, el) => {
    addAsset($(el).attr('src'));
    const ss = $(el).attr('srcset');
    if (ss) {
      for (const part of ss.split(',')) {
        const u = part.trim().split(/\s+/)[0];
        addAsset(u);
      }
    }
  });
  $('[style]').each((_, el) => {
    const st = $(el).attr('style') || '';
    for (const m of st.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) {
      addAsset(m[1]);
    }
  });
  $('style').each((_, el) => {
    const css = $(el).html() || '';
    for (const m of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) {
      addAsset(m[1]);
    }
  });
  $('[data-code]').each((_, el) => {
    const code = $(el).attr('data-code');
    const type = $(el).attr('data-type') || 'department';
    if (code) discoveredCodes.push({ code: String(code).trim(), type });
  });
}

function collectCssUrls(cssText, cssUrlPath, assetSet) {
  const dir = path.posix.dirname(cssUrlPath);
  for (const m of cssText.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) {
    const ref = m[1].trim();
    if (!ref || ref.startsWith('data:')) continue;
    let resolved = null;
    if (ref.startsWith('/')) {
      if (!ref.startsWith('//')) resolved = ref;
    } else if (/^(?:https?:)?\/\//i.test(ref)) {
      resolved = toPathname(ref);
    } else {
      resolved = path.posix.normalize(path.posix.join(dir, ref));
    }
    if (resolved) {
      const clean = resolved.split('#')[0].split('?')[0];
      if ((clean.startsWith('/wp-content/') || clean.startsWith('/wp-includes/')) && !SKIP_BULK_ASSET_EXT_RE.test(clean)) {
        assetSet.add(clean);
      }
    }
  }
}

function extractShellFromHome(rewrittenHomeHtml) {
  const $ = cheerio.load(rewrittenHomeHtml);
  const bodyClass = $('body').attr('class') || '';
  const headHtml = $('head').html() || '';
  const headerHtml = $('header').first().prop('outerHTML') || '';
  const footerHtml = $('footer').first().prop('outerHTML') || '';

  // Extract trailing scripts/modals outside <header>, <main>, <footer>
  const tailParts = [];
  $('body')
    .children()
    .each((_, el) => {
      const tag = el.tagName?.toLowerCase();
      if (tag === 'header' || tag === 'main' || tag === 'footer') return;
      if ($(el).hasClass('fancybox-hidden')) return;
      tailParts.push($.html(el));
    });

  return {
    bodyClass,
    headHtml,
    headerHtml,
    footerHtml,
    tailHtml: tailParts.join('\n'),
  };
}

function parseStaticExecutivesFromJs(jsText) {
  const entries = [];
  // Match objects in staticFacultyList inside search-name.js
  const blockMatch = jsText.match(/var\s+staticFacultyList\s*=\s*\[([\s\S]*?)\];/);
  if (!blockMatch) return entries;
  const itemMatches = blockMatch[1].matchAll(/\{\s*departmentCode:\s*(\d+)[\s\S]*?name:\s*'([^']+)'[\s\S]*?designation:\s*'([^']+)'[\s\S]*?encryptedId:\s*'([^']+)'[\s\S]*?image:\s*'([^']+)'[\s\S]*?html:\s*`([\s\S]*?)`\s*\}/g);
  for (const m of itemMatches) {
    const [, deptCode, name, designation, empId, image, rawHtml] = m;
    const $h = cheerio.load(rawHtml);
    const lines = [];
    $h('h4.key-person-position').each((_, el) => {
      const t = $h(el).text().replace(/\s+/g, ' ').trim();
      if (t && !t.includes('@')) lines.push(t);
    });
    const email = $h('a[href^="mailto:"]').first().text().trim() || '';
    const extMatch = rawHtml.match(/Ext:\s*([0-9]+)/i);
    entries.push({
      EmpID: empId,
      EncryptedID: empId,
      EmpName: name,
      Designation: designation,
      Education: lines.join(' / '),
      Institute1: lines[0] || '',
      Institute2: lines[1] || '',
      email,
      office_ext: extMatch ? extMatch[1] : '',
      EmpIMG: rewriteFirstPartyUrl(image),
      deptCode: Number(deptCode),
      source: 'static-executive',
    });
  }
  return entries;
}

async function ensureDirs() {
  await fs.mkdir(PAGES_DIR, { recursive: true });
  await fs.mkdir(FACULTY_DIR, { recursive: true });
  await fs.mkdir(path.join(DATA_DIR, 'employees'), { recursive: true });
  await fs.mkdir(PUBLIC_DIR, { recursive: true });
}

async function main() {
  await ensureDirs();
  console.log('=== Step 1: Discovering all URLs ===');

  const pageMap = new Map(); // slug -> sourceUrl
  const assetSet = new Set();
  const discoveredCodes = [];

  const registerUrl = (rawUrl) => {
    if (!isFirstPartyUrl(rawUrl)) return;
    const p = toPathname(rawUrl);
    if (!p) return;
    if (BINARY_EXT_RE.test(p)) {
      if (!SKIP_BULK_ASSET_EXT_RE.test(p)) assetSet.add(p);
      return;
    }
    if (p.startsWith('/wp-content/') || p.startsWith('/wp-includes/') || p.startsWith('/wp-json/') || p.startsWith('/wp-admin/') || p.startsWith('/api/')) {
      return;
    }
    const slug = normalizeSlug(p);
    if (!pageMap.has(slug)) {
      pageMap.set(slug, `${ORIGIN}/${slug ? slug + '/' : ''}`);
    }
  };

  // 1a. Homepage
  const homeRes = await fetchWithRetry(`${ORIGIN}/`);
  const homeRawHtml = await homeRes.text();
  registerUrl(`${ORIGIN}/`);
  {
    const $ = cheerio.load(homeRawHtml);
    $('a[href]').each((_, el) => registerUrl($(el).attr('href')));
  }

  // 1b. page-sitemap.xml
  const smRes = await fetchWithRetry(`${ORIGIN}/page-sitemap.xml`);
  const smXml = await smRes.text();
  for (const m of smXml.matchAll(/<loc>(.*?)<\/loc>/g)) {
    registerUrl(m[1].trim());
  }

  // 1c. WP REST pages metadata
  const pagesMeta = [];
  let pageNum = 1;
  let totalPagesApi = 1;
  while (pageNum <= totalPagesApi) {
    const r = await fetchWithRetry(`${ORIGIN}/wp-json/wp/v2/pages?per_page=100&page=${pageNum}&_fields=id,slug,title,link,parent,menu_order`);
    if (!r.ok) break;
    const tp = Number(r.headers.get('x-wp-totalpages') || '1');
    totalPagesApi = Number.isFinite(tp) && tp > 0 ? tp : 1;
    const batch = await r.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    for (const pg of batch) {
      pagesMeta.push(pg);
      if (pg.link) registerUrl(pg.link);
    }
    pageNum++;
  }
  await fs.writeFile(path.join(DATA_DIR, 'pages-meta.json'), JSON.stringify(pagesMeta, null, 2));

  // 1d. Explicit pagination routes for Notice and News & Events
  for (const base of ['notice', 'news-events']) {
    for (const p of [2, 3]) {
      registerUrl(`${ORIGIN}/${base}/page/${p}/`);
    }
  }

  console.log(`Discovered ${pageMap.size} unique page/featured-post routes (from homepage, sitemap, and ${pagesMeta.length} WP pages).`);

  // === Step 2: Fetch & rewrite all discovered HTML pages ===
  console.log('=== Step 2: Fetching & rewriting HTML pages ===');
  const pageIndex = {};
  const slugEntries = [...pageMap.entries()];
  let pagesOk = 0;
  let pagesFail = 0;
  let rewrittenHomeHtml = null;

  await mapLimit(slugEntries, CONCURRENCY, async ([slug, sourceUrl], idx) => {
    const fileKey = slugToFileKey(slug);
    const outFile = `${fileKey}.html`;
    const outPath = path.join(PAGES_DIR, outFile);

    try {
      let html;
      if (slug === '') {
        html = homeRawHtml;
      } else if (RESUME) {
        try {
          html = await fs.readFile(outPath, 'utf8');
          const $ = cheerio.load(html);
          collectAssetsFromHtml(html, assetSet, discoveredCodes);
          pageIndex[slug] = { file: outFile, title: $('title').text().trim(), sourceUrl };
          pagesOk++;
          return;
        } catch {
          // Not cached yet; fetch live
        }
      }

      if (!html) {
        const res = await fetchWithRetry(sourceUrl);
        if (!res.ok) {
          pagesFail++;
          console.warn(`  [WARN] ${res.status} for ${sourceUrl}`);
          return;
        }
        html = await res.text();
      }

      collectAssetsFromHtml(html, assetSet, discoveredCodes);
      const rewritten = rewriteHtml(html);
      await fs.writeFile(outPath, rewritten, 'utf8');

      if (slug === '') {
        rewrittenHomeHtml = rewritten;
      }

      const $ = cheerio.load(rewritten);
      pageIndex[slug] = {
        file: outFile,
        title: $('title').text().trim(),
        sourceUrl,
      };
      pagesOk++;
      if ((idx + 1) % 40 === 0 || idx + 1 === slugEntries.length) {
        console.log(`  Pages progress: ${idx + 1}/${slugEntries.length} (ok=${pagesOk}, fail=${pagesFail})`);
      }
    } catch (err) {
      pagesFail++;
      console.warn(`  [ERR] ${sourceUrl}: ${err.message}`);
    }
  });

  await fs.writeFile(path.join(DATA_DIR, 'page-index.json'), JSON.stringify(pageIndex, null, 2));
  if (rewrittenHomeHtml) {
    const shell = extractShellFromHome(rewrittenHomeHtml);
    await fs.writeFile(path.join(DATA_DIR, 'shell.json'), JSON.stringify(shell, null, 2));
  }

  // === Step 3: Fetch all WP Categories, Posts, and CPTs ===
  console.log('=== Step 3: Fetching WP Categories, Posts & CPTs ===');
  const catRes = await fetchWithRetry(`${ORIGIN}/wp-json/wp/v2/categories?per_page=100`);
  const categories = catRes.ok ? await catRes.json() : [];
  await fs.writeFile(path.join(DATA_DIR, 'categories.json'), JSON.stringify(categories, null, 2));
  console.log(`Fetched ${categories.length} categories.`);

  const posts = [];
  let postPage = 1;
  let postTotalPages = 1;
  while (postPage <= postTotalPages) {
    const r = await fetchWithRetry(
      `${ORIGIN}/wp-json/wp/v2/posts?per_page=100&page=${postPage}&_embed=wp:featuredmedia,wp:term`
    );
    if (!r.ok) {
      console.warn(`  [WARN] posts page ${postPage} returned ${r.status}`);
      break;
    }
    const tp = Number(r.headers.get('x-wp-totalpages') || '1');
    postTotalPages = Number.isFinite(tp) && tp > 0 ? tp : 1;
    const batch = await r.json();
    if (!Array.isArray(batch) || batch.length === 0) break;

    for (const p of batch) {
      const contentHtml = rewriteHtml(p.content?.rendered || '', { fragment: true });
      const excerptHtml = rewriteHtml(p.excerpt?.rendered || '', { fragment: true });
      const mediaUrl = p._embedded?.['wp:featuredmedia']?.[0]?.source_url || '';
      const featuredImage = mediaUrl ? rewriteFirstPartyUrl(mediaUrl) : '';
      if (mediaUrl && isFirstPartyUrl(mediaUrl)) {
        const mp = toPathname(mediaUrl);
        if (mp && !SKIP_BULK_ASSET_EXT_RE.test(mp)) assetSet.add(mp);
      }
      // Queue inline images from recent posts (first 100 posts) to keep sync crisp
      if (postPage === 1) {
        const $c = cheerio.load(contentHtml);
        $c('img[src]').each((_, el) => {
          const s = $c(el).attr('src');
          if (s && s.startsWith('/wp-content/') && !SKIP_BULK_ASSET_EXT_RE.test(s)) {
            assetSet.add(s);
          }
        });
      }
      const terms = (p._embedded?.['wp:term']?.[0] || []).map((t) => ({
        id: t.id,
        name: t.name,
        slug: t.slug,
      }));
      posts.push({
        id: p.id,
        slug: p.slug,
        date: p.date,
        modified: p.modified,
        title: p.title?.rendered || '',
        excerpt: excerptHtml,
        content: contentHtml,
        categories: p.categories || [],
        terms,
        featuredImage,
        linkPath: p.link ? toPathname(p.link) : `/${p.slug}/`,
      });
    }
    console.log(`  Fetched posts page ${postPage}/${postTotalPages} (total=${posts.length})`);
    postPage++;
  }
  await fs.writeFile(path.join(DATA_DIR, 'posts.json'), JSON.stringify(posts, null, 2));

  // Fetch CPTs
  const cptData = {};
  for (const cpt of ['newsevents', 'class_routines', 'exam_schedule', 'iqac_post']) {
    const items = [];
    let cp = 1;
    let ctp = 1;
    while (cp <= ctp) {
      try {
        const r = await fetchWithRetry(`${ORIGIN}/wp-json/wp/v2/${cpt}?per_page=100&page=${cp}`);
        if (!r.ok) break;
        const tp = Number(r.headers.get('x-wp-totalpages') || '1');
        ctp = Number.isFinite(tp) && tp > 0 ? tp : 1;
        const batch = await r.json();
        if (!Array.isArray(batch) || batch.length === 0) break;
        for (const item of batch) {
          items.push({
            id: item.id,
            type: cpt,
            slug: item.slug,
            date: item.date,
            title: item.title?.rendered || '',
            excerpt: rewriteHtml(item.excerpt?.rendered || '', { fragment: true }),
            content: rewriteHtml(item.content?.rendered || '', { fragment: true }),
            linkPath: item.link ? toPathname(item.link) : `/${cpt}/${item.slug}/`,
          });
        }
        cp++;
      } catch {
        break;
      }
    }
    cptData[cpt] = items;
    console.log(`  CPT ${cpt}: ${items.length} items`);
  }
  await fs.writeFile(path.join(DATA_DIR, 'cpt.json'), JSON.stringify(cptData, null, 2));

  // === Step 4: Fetch all Faculty & Staff Directory Data ===
  console.log('=== Step 4: Fetching Faculty & Staff Directory ===');
  const schoolCodes = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const deptCodes = new Set(Array.from({ length: 80 }, (_, i) => i + 1));
  for (const { code, type } of discoveredCodes) {
    const n = Number(code);
    if (!Number.isFinite(n)) continue;
    if (type === 'school') schoolCodes.add(n);
    else deptCodes.add(n);
  }

  const schoolsMap = {};
  await mapLimit([...schoolCodes], CONCURRENCY, async (sc) => {
    try {
      const r = await fetchWithRetry(`${ORIGIN}/api/upload-school.php?action=schoolEmpList&schoolCode=${sc}`);
      if (!r.ok) return;
      const json = await r.json();
      const rows = (json.data || []).map((row) => {
        if (row.EmpIMG && isFirstPartyUrl(row.EmpIMG)) {
          const p = toPathname(row.EmpIMG);
          if (p) assetSet.add(p);
        }
        return {
          ...row,
          EmpIMG: row.EmpIMG ? rewriteFirstPartyUrl(row.EmpIMG) : '',
        };
      });
      if (rows.length > 0) schoolsMap[String(sc)] = rows;
    } catch {
      // Ignore empty/unreachable school code
    }
  });
  await fs.writeFile(path.join(FACULTY_DIR, 'schools.json'), JSON.stringify(schoolsMap, null, 2));

  const deptsMap = {};
  await mapLimit([...deptCodes], CONCURRENCY, async (dc) => {
    try {
      const r = await fetchWithRetry(`${ORIGIN}/api/upload.php?action=departmentEmpList&deptCode=${dc}`);
      if (!r.ok) return;
      const json = await r.json();
      const rows = (json.data || []).map((row) => {
        if (row.EmpIMG && isFirstPartyUrl(row.EmpIMG)) {
          const p = toPathname(row.EmpIMG);
          if (p) assetSet.add(p);
        }
        return {
          ...row,
          EmpIMG: row.EmpIMG ? rewriteFirstPartyUrl(row.EmpIMG) : '',
        };
      });
      if (rows.length > 0) deptsMap[String(dc)] = rows;
    } catch {
      // Ignore empty/unreachable dept code
    }
  });
  await fs.writeFile(path.join(FACULTY_DIR, 'departments.json'), JSON.stringify(deptsMap, null, 2));

  // Fetch search-name.js & scripts.js to capture hardcoded executives + image assets
  const execEntries = [];
  for (const jsPath of ['/wp-content/themes/utheme/js/search-name.js', '/wp-content/themes/utheme/js/scripts.js']) {
    assetSet.add(jsPath);
    try {
      const jsText = await (await fetchWithRetry(`${ORIGIN}${jsPath}`)).text();
      for (const m of jsText.matchAll(/(?:https?:\/\/www\.uttara\.ac\.bd)?(\/wp-content\/uploads\/[^\s'"`<>]+)/g)) {
        assetSet.add(m[1]);
      }
      if (jsPath.endsWith('search-name.js')) {
        execEntries.push(...parseStaticExecutivesFromJs(jsText));
      }
    } catch {
      // Ignore
    }
  }

  // Deduplicated directory
  const dirByKey = new Map();
  const addEmp = (row, meta) => {
    const key = row.EncryptedID || row.EmpID || `${row.EmpName}::${row.Designation}`;
    if (!key) return;
    if (!dirByKey.has(key)) {
      dirByKey.set(key, { ...row, ...meta });
    } else {
      const prev = dirByKey.get(key);
      dirByKey.set(key, { ...prev, ...row, ...meta });
    }
  };
  for (const [sc, list] of Object.entries(schoolsMap)) {
    for (const row of list) addEmp(row, { schoolCode: Number(sc) });
  }
  for (const [dc, list] of Object.entries(deptsMap)) {
    for (const row of list) addEmp(row, { deptCode: Number(dc) });
  }
  for (const row of execEntries) {
    addEmp(row, { deptCode: row.deptCode });
  }
  const directory = [...dirByKey.values()];
  await fs.writeFile(path.join(FACULTY_DIR, 'directory.json'), JSON.stringify(directory, null, 2));
  console.log(`Faculty data saved: schools=${Object.keys(schoolsMap).length}, depts=${Object.keys(deptsMap).length}, directory=${directory.length} unique records.`);

  // Queue /api/image/loading.gif
  assetSet.add('/api/image/loading.gif');

  // === Step 5: Mirror First-Party Static Assets into public/ ===
  console.log(`=== Step 5: Mirroring ${assetSet.size} first-party static assets ===`);
  const downloaded = new Set();
  let queue = [...assetSet];
  let assetOk = 0;
  let assetFail = 0;

  // Two passes: pass 1 downloads collected assets (including CSS), pass 2 downloads CSS url(...) assets
  while (queue.length > 0) {
    const nextAssets = new Set();
    await mapLimit(queue, CONCURRENCY, async (assetPath) => {
      let decoded = assetPath;
      try {
        decoded = decodeURIComponent(assetPath);
      } catch {
        // Keep raw
      }
      if (downloaded.has(decoded)) return;
      downloaded.add(decoded);

      const safeRel = decoded.replace(/^\/+/, '');
      if (safeRel.includes('..')) return;
      const destPath = path.join(PUBLIC_DIR, safeRel);

      if (RESUME) {
        try {
          await fs.access(destPath);
          if (decoded.endsWith('.css')) {
            const cssText = await fs.readFile(destPath, 'utf8');
            collectCssUrls(cssText, decoded, nextAssets);
          }
          assetOk++;
          return;
        } catch {
          // Download
        }
      }

      try {
        const res = await fetchWithRetry(`${ORIGIN}${assetPath}`);
        if (!res.ok) {
          assetFail++;
          return;
        }
        await fs.mkdir(path.dirname(destPath), { recursive: true });
        if (decoded.endsWith('.css')) {
          const rawCss = await res.text();
          collectCssUrls(rawCss, decoded, nextAssets);
          await fs.writeFile(destPath, rewriteCss(rawCss, decoded), 'utf8');
        } else if (decoded.endsWith('.js')) {
          const rawJs = await res.text();
          await fs.writeFile(destPath, rewriteJs(rawJs), 'utf8');
        } else {
          const buf = Buffer.from(await res.arrayBuffer());
          await fs.writeFile(destPath, buf);
        }
        assetOk++;
      } catch {
        assetFail++;
      }
    });

    queue = [...nextAssets].filter((p) => {
      try {
        return !downloaded.has(decodeURIComponent(p));
      } catch {
        return !downloaded.has(p);
      }
    });
  }

  console.log('\n=== Sync Complete ===');
  console.log(`Pages saved: ${pagesOk} (failed: ${pagesFail})`);
  console.log(`Posts indexed: ${posts.length}`);
  console.log(`Categories indexed: ${categories.length}`);
  console.log(`Faculty directory: ${directory.length}`);
  console.log(`Static assets mirrored: ${assetOk} (failed: ${assetFail})`);
}

main().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
