import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const POSTS_PATH = path.join(DATA_DIR, 'posts.json');
const INDEX_PATH = path.join(DATA_DIR, 'news-events-index.json');
const ORIGIN = 'https://www.uttara.ac.bd';

function toLocalPath(rawUrl) {
  if (!rawUrl) return '';
  let str = String(rawUrl).trim();
  if (!str) return '';
  try {
    if (str.startsWith('http://') || str.startsWith('https://')) {
      const u = new URL(str);
      if (!/uttara\.ac\.bd$/i.test(u.hostname)) return str;
      str = u.pathname + (u.search || '');
    }
  } catch {
    // keep str as-is
  }
  if (!str.startsWith('/')) str = '/' + str;
  return str;
}

function normalizeSlug(p) {
  return toLocalPath(p).replace(/^\/+|\/+$/g, '');
}

async function fetchText(url, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (UttaraUniversitySync/1.0)' },
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.text();
    } catch (err) {
      clearTimeout(timer);
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  return '';
}

function parsePageCards(html) {
  const $ = cheerio.load(html);
  const cards = [];
  $('ul.news-events-list > li').each((_, el) => {
    const li = $(el);
    const linkEl = li.find('.news-list-details-box a').first();
    const href = toLocalPath(linkEl.attr('href') || '');
    const title = linkEl.text().trim();
    const dateText = li.find('.news-date').text().trim();
    const imgSrc = toLocalPath(li.find('.news-img-box img').attr('src') || '');
    if (!href || !title) return;
    cards.push({
      title,
      linkPath: href.endsWith('/') ? href : `${href}/`,
      slug: normalizeSlug(href),
      dateText,
      image: imgSrc,
    });
  });

  let maxPage = 1;
  $('.pagination a.page-link').each((_, el) => {
    const num = Number($(el).text().trim());
    if (Number.isFinite(num) && num > maxPage) maxPage = num;
  });

  return { cards, maxPage };
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}

async function downloadLocalImage(localPath) {
  if (!localPath || !localPath.startsWith('/wp-content/')) return false;
  const rel = decodeURIComponent(localPath).replace(/^\/+/, '');
  const dest = path.resolve(PUBLIC_DIR, rel);
  if (!dest.startsWith(PUBLIC_DIR)) return false;
  if (fsSync.existsSync(dest)) return true;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(`${ORIGIN}${encodeURI(localPath)}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, buf);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  console.log('Syncing Page 1 from https://www.uttara.ac.bd/news-events/ ...');
  const page1Html = await fetchText(`${ORIGIN}/news-events/`);
  const { cards: page1Cards, maxPage } = parsePageCards(page1Html);
  console.log(`Found ${page1Cards.length} cards on Page 1; detected ${maxPage} total pages.`);

  const pageNumbers = [];
  for (let p = 2; p <= maxPage; p++) pageNumbers.push(p);

  const restPages = await runPool(pageNumbers, 6, async (p) => {
    const html = await fetchText(`${ORIGIN}/news-events/page/${p}/`);
    const { cards } = parsePageCards(html);
    if (p % 6 === 0 || p === maxPage) {
      console.log(`  Fetched page ${p}/${maxPage} (${cards.length} cards)`);
    }
    return cards;
  });

  const allCards = [...page1Cards, ...restPages.flat()];
  const seen = new Set();
  const deduped = [];
  for (const c of allCards) {
    if (seen.has(c.slug)) continue;
    seen.add(c.slug);
    deduped.push(c);
  }

  await fs.writeFile(INDEX_PATH, JSON.stringify(deduped, null, 2), 'utf8');
  console.log(`Saved ${deduped.length} News & Events cards to ${INDEX_PATH}`);

  // Pre-download thumbnails for pages 1-3 (36 items)
  const first36Images = deduped.slice(0, 36).map((c) => c.image).filter(Boolean);
  let dlCount = 0;
  await runPool(first36Images, 6, async (img) => {
    if (await downloadLocalImage(img)) dlCount++;
  });
  console.log(`Ensured ${dlCount}/${first36Images.length} thumbnails cached in public/ for pages 1-3.`);

  // Backfill featuredImage in posts.json where empty
  if (fsSync.existsSync(POSTS_PATH)) {
    const posts = JSON.parse(await fs.readFile(POSTS_PATH, 'utf8'));
    const imgBySlug = new Map(deduped.filter((c) => c.image).map((c) => [c.slug, c.image]));
    let updated = 0;
    for (const p of posts) {
      if (!p.featuredImage) {
        const s = normalizeSlug(p.linkPath || p.slug);
        const matchImg = imgBySlug.get(s) || imgBySlug.get(normalizeSlug(p.slug));
        if (matchImg) {
          p.featuredImage = matchImg;
          updated++;
        }
      }
    }
    if (updated > 0) {
      await fs.writeFile(POSTS_PATH, JSON.stringify(posts, null, 2), 'utf8');
      console.log(`Backfilled featuredImage on ${updated} matching posts in posts.json`);
    }
  }
}

main().catch((err) => {
  console.error('Failed to sync News & Events:', err);
  process.exit(1);
});
