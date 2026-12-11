import express from 'express';
import compression from 'compression';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeSlug, rewriteCss, rewriteJs } from './src/rewriter.mjs';
import { createApiRouter } from './src/api.mjs';
import {
  decodeEntities,
  renderArchivePage,
  renderMetaFallbackPage,
  renderNewsEventsPage,
  renderNotFoundPage,
  renderSearchPage,
  renderSinglePost,
} from './src/templates.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const PAGES_DIR = path.join(DATA_DIR, 'pages');
const PUBLIC_DIR = path.join(__dirname, 'public');
const ORIGIN = 'https://www.uttara.ac.bd';
const ERP_PUBLIC_URL = (
  process.env.ERP_PUBLIC_URL || (process.env.VERCEL ? 'https://uttara-university-erp.vercel.app' : 'http://127.0.0.1:3001')
).replace(/\/+$/, '');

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

const MIME_MAP = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.otf': 'font/otf',
  '.pdf': 'application/pdf',
};

export function createApp() {
  const app = express();
  app.use(compression());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  if (ERP_PUBLIC_URL !== 'http://127.0.0.1:3001') {
    app.use((_req, res, next) => {
      const origSend = res.send.bind(res);
      res.send = (body) => {
        if (typeof body === 'string' && body.includes('http://127.0.0.1:3001')) {
          return origSend(body.replaceAll('http://127.0.0.1:3001', ERP_PUBLIC_URL));
        }
        return origSend(body);
      };
      next();
    });
  }

  const pageIndex = loadJsonSync(path.join(DATA_DIR, 'page-index.json'), {});
  const pagesMeta = loadJsonSync(path.join(DATA_DIR, 'pages-meta.json'), []);
  const posts = loadJsonSync(path.join(DATA_DIR, 'posts.json'), []);
  const newsEventsIndex = loadJsonSync(path.join(DATA_DIR, 'news-events-index.json'), []);
  const categories = loadJsonSync(path.join(DATA_DIR, 'categories.json'), []);
  const cptData = loadJsonSync(path.join(DATA_DIR, 'cpt.json'), {});

  const metaBySlug = new Map();
  for (const pm of pagesMeta) {
    const s = normalizeSlug(pm.link ? new URL(pm.link).pathname : pm.slug);
    if (s) metaBySlug.set(s, pm);
    if (pm.slug) metaBySlug.set(pm.slug, pm);
  }

  // Build fast lookup indexes
  const postBySlug = new Map();
  for (const p of posts) {
    const slug = normalizeSlug(p.linkPath || p.slug);
    if (slug && !postBySlug.has(slug)) postBySlug.set(slug, p);
    if (p.slug && !postBySlug.has(p.slug)) postBySlug.set(p.slug, p);
  }

  const cptBySlug = new Map();
  for (const [cptName, list] of Object.entries(cptData)) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const pathSlug = normalizeSlug(item.linkPath || `${cptName}/${item.slug}`);
      if (pathSlug) cptBySlug.set(pathSlug, item);
      if (item.slug && !cptBySlug.has(item.slug)) cptBySlug.set(item.slug, item);
    }
  }

  const categoryBySlug = new Map();
  for (const c of categories) {
    if (c.slug) categoryBySlug.set(c.slug, c);
  }

  const recentNotices = posts.filter((p) => {
    const cats = (p.terms || []).map((t) => t.slug);
    return cats.includes('notice') || cats.includes('notices') || cats.includes('announcement');
  });

  // 1. Static assets from public/ (served via Edge CDN on Vercel)
  if (!process.env.VERCEL) {
    app.use(express.static(PUBLIC_DIR, { maxAge: '1d' }));
  }

  const tryPersistCache = async (diskPath, content, encoding) => {
    if (process.env.VERCEL) return;
    try {
      await fs.mkdir(path.dirname(diskPath), { recursive: true });
      await fs.writeFile(diskPath, content, encoding);
    } catch {
      // Ignore read-only filesystem errors
    }
  };

  // 2. Transparent asset cache-through middleware for /wp-content/*, /wp-includes/*, /api/image/*
  app.use(async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const p = req.path;
    if (!p.startsWith('/wp-content/') && !p.startsWith('/wp-includes/') && !p.startsWith('/api/image/')) {
      return next();
    }

    let decoded = p;
    try {
      decoded = decodeURIComponent(p);
    } catch {
      return res.status(400).end();
    }

    const rel = decoded.replace(/^\/+/, '');
    if (!rel || rel.includes('..')) return res.status(400).end();
    const diskPath = path.resolve(PUBLIC_DIR, rel);
    if (!diskPath.startsWith(PUBLIC_DIR)) return res.status(403).end();

    if (!process.env.VERCEL) {
      try {
        const data = await fs.readFile(diskPath);
        const ext = path.extname(diskPath).toLowerCase();
        if (MIME_MAP[ext]) res.type(MIME_MAP[ext]);
        return res.send(data);
      } catch {
        // Cache-through fetch from origin once
      }
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(`${ORIGIN}${encodeURI(decoded)}`, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      clearTimeout(timer);
      if (!upstream.ok) {
        return res.status(upstream.status).end();
      }
      const ext = path.extname(diskPath).toLowerCase();
      if (ext === '.css') {
        const css = rewriteCss(await upstream.text(), decoded);
        await tryPersistCache(diskPath, css, 'utf8');
        res.type(MIME_MAP['.css']);
        return res.send(css);
      }
      if (ext === '.js') {
        const js = rewriteJs(await upstream.text());
        await tryPersistCache(diskPath, js, 'utf8');
        res.type(MIME_MAP['.js']);
        return res.send(js);
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      await tryPersistCache(diskPath, buf);
      if (MIME_MAP[ext]) res.type(MIME_MAP[ext]);
      else if (upstream.headers.get('content-type')) res.type(upstream.headers.get('content-type'));
      return res.send(buf);
    } catch {
      return res.status(404).end();
    }
  });

  // 3. Dynamic API routes
  app.use(createApiRouter());

  // 4. Root & site search (?s=...)
  app.get('/', async (req, res) => {
    if (req.query.s !== undefined) {
      const q = String(req.query.s || '').trim();
      const ql = q.toLowerCase();
      const pageResults = Object.entries(pageIndex)
        .filter(([slug, meta]) => !ql || slug.toLowerCase().includes(ql) || (meta.title || '').toLowerCase().includes(ql))
        .map(([slug, meta]) => ({ slug, title: meta.title }));
      const postResults = posts.filter((p) => {
        if (!ql) return true;
        return decodeEntities(p.title).toLowerCase().includes(ql) || (p.content || '').toLowerCase().includes(ql);
      });
      const directory = loadJsonSync(path.join(DATA_DIR, 'faculty/directory.json'), []);
      const facultyResults = directory.filter((f) => {
        if (!ql) return false;
        return [f.EmpName, f.Designation, f.Education, f.email].filter(Boolean).join(' ').toLowerCase().includes(ql);
      });
      return res.type('html').send(renderSearchPage({ query: q, pageResults, postResults, facultyResults }));
    }

    const homeMeta = pageIndex[''];
    if (homeMeta) {
      try {
        const html = await fs.readFile(path.join(PAGES_DIR, homeMeta.file), 'utf8');
        return res.type('html').send(html);
      } catch {
        // Fallback below
      }
    }
    return res.status(503).send('Site data not synced yet. Run: npm run sync');
  });

  // 5. Archive pagination routes (/notice/page/:page, /news-events/page/:page, /category/:slug[/page/:page])
  const serveArchive = (title, filterFn, basePath, pageNum, res) => {
    const perPage = 15;
    const filtered = posts.filter(filterFn);
    const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
    const page = Math.min(Math.max(1, Number(pageNum) || 1), totalPages);
    const slice = filtered.slice((page - 1) * perPage, page * perPage);
    return res.type('html').send(
      renderArchivePage({
        title,
        posts: slice,
        page,
        totalPages,
        basePath,
      })
    );
  };

  const serveNewsEvents = (title, itemsList, basePath, pageNum, res) => {
    const perPage = 12;
    const totalPages = Math.max(1, Math.ceil(itemsList.length / perPage));
    const page = Math.min(Math.max(1, Number(pageNum) || 1), totalPages);
    const slice = itemsList.slice((page - 1) * perPage, page * perPage);
    return res.type('html').send(
      renderNewsEventsPage({
        title,
        items: slice,
        page,
        totalPages,
        basePath,
      })
    );
  };

  app.get(['/notice/page/:page', '/notice/page/:page/'], (req, res) => {
    return serveArchive(
      'Notice & Announcements',
      (p) => (p.terms || []).some((t) => /notice|announcement/i.test(t.slug || t.name)),
      '/notice',
      req.params.page,
      res
    );
  });

  app.get(['/news-events/page/:page', '/news-events/page/:page/'], (req, res) => {
    const reqPage = Number(req.params.page) || 1;
    if (reqPage <= 1) {
      return res.redirect(301, '/news-events/');
    }
    const items = newsEventsIndex.length
      ? newsEventsIndex
      : posts.filter((p) => (p.terms || []).some((t) => /news|event/i.test(t.slug || t.name)) || p.terms?.length === 0);
    return serveNewsEvents('News & Events', items, '/news-events', reqPage, res);
  });

  const CARD_CATEGORY_SLUGS = new Set(['news', 'events', 'upcoming_events']);
  app.get(['/category/:slug', '/category/:slug/', '/category/:slug/page/:page', '/category/:slug/page/:page/'], (req, res) => {
    const catSlug = req.params.slug;
    const cat = categoryBySlug.get(catSlug);
    const title = cat ? decodeEntities(cat.name) : catSlug.replace(/-/g, ' ');
    const filterFn = (p) =>
      (cat ? (p.categories || []).includes(cat.id) : false) || (p.terms || []).some((t) => t.slug === catSlug);
    if (CARD_CATEGORY_SLUGS.has(catSlug)) {
      return serveNewsEvents(title, posts.filter(filterFn), `/category/${catSlug}`, req.params.page || 1, res);
    }
    return serveArchive(title, filterFn, `/category/${catSlug}`, req.params.page || 1, res);
  });

  // ERP shortcut & proxy redirect
  app.get(['/erp', '/erp/*'], (req, res) => {
    const tail = req.path.replace(/^\/erp\/?/, '/');
    const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
    return res.redirect(302, `${ERP_PUBLIC_URL}${tail}${qs}`);
  });

  // 6. All captured WordPress pages + posts + CPTs + category slug fallback + 404
  app.get('*', async (req, res) => {
    const slug = normalizeSlug(req.path);

    // 6a. Exact captured HTML page
    const pageMeta = pageIndex[slug];
    if (pageMeta) {
      try {
        const html = await fs.readFile(path.join(PAGES_DIR, pageMeta.file), 'utf8');
        return res.type('html').send(html);
      } catch {
        // Fall through if file missing
      }
    }

    // 6b. Post or CPT lookup
    const post = postBySlug.get(slug) || cptBySlug.get(slug);
    if (post) {
      return res.type('html').send(renderSinglePost(post, categories, recentNotices));
    }

    // 6c. Category slug fallback
    if (categoryBySlug.has(slug)) {
      const cat = categoryBySlug.get(slug);
      return serveArchive(
        decodeEntities(cat.name),
        (p) => (p.categories || []).includes(cat.id),
        `/${slug}`,
        1,
        res
      );
    }

    // 6d. WP page metadata fallback (e.g. if live upstream returned 504 during sync)
    if (metaBySlug.has(slug)) {
      return res.type('html').send(renderMetaFallbackPage(metaBySlug.get(slug)));
    }

    // 6e. 404
    return res.status(404).type('html').send(renderNotFoundPage(req.path));
  });

  return app;
}

const defaultApp = createApp();
export default defaultApp;

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const PORT = Number(process.env.PORT) || 3000;
  defaultApp.listen(PORT, '127.0.0.1', () => {
    console.log(`Uttara University local server running at http://127.0.0.1:${PORT}/`);
  });
}
