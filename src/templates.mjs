import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');

let cachedShell = null;

export function getShell() {
  if (cachedShell) return cachedShell;
  const shellPath = path.join(DATA_DIR, 'shell.json');
  if (fs.existsSync(shellPath)) {
    cachedShell = JSON.parse(fs.readFileSync(shellPath, 'utf8'));
    return cachedShell;
  }
  return {
    bodyClass: '',
    headHtml: '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Uttara University</title><link rel="stylesheet" href="https://stackpath.bootstrapcdn.com/bootstrap/4.1.3/css/bootstrap.min.css">',
    headerHtml: '<header><nav class="navbar navbar-light bg-light"><a class="navbar-brand" href="/">Uttara University</a></nav></header>',
    footerHtml: '<footer class="footer-bg py-4 text-center"><p>&copy; 2026 Uttara University | Dhaka, Bangladesh. All Rights Reserved.</p></footer>',
    tailHtml: '',
  };
}

export function clearShellCache() {
  cachedShell = null;
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function decodeEntities(str) {
  if (!str) return '';
  return String(str)
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

export function formatLongDate(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return String(isoStr);
  const day = d.getDate();
  const month = d.toLocaleString('en-US', { month: 'long' });
  const year = d.getFullYear();
  return `${day} ${month}, ${year}`;
}

export function formatDayMonthYear(isoStr) {
  if (!isoStr) return { day: '', monthYear: '' };
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return { day: '', monthYear: String(isoStr) };
  const day = d.getDate();
  const month = d.toLocaleString('en-US', { month: 'long' });
  const year = d.getFullYear();
  return { day: String(day), monthYear: `${month}, ${year}` };
}

function stripTags(html) {
  return decodeEntities(String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

export function extractFirstImage(html) {
  const m = String(html || '').match(/<img[^>]+src=["']([^"']+)["']/i);
  if (!m) return '';
  let src = m[1].trim();
  if (/^https?:\/\/(?:www\.)?uttara\.ac\.bd\//i.test(src)) {
    try {
      const u = new URL(src);
      src = u.pathname + (u.search || '');
    } catch {
      // keep raw
    }
  }
  return src;
}

export function truncateWords(text, maxWords = 10) {
  const clean = decodeEntities(String(text || '')).replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const words = clean.split(' ');
  if (words.length <= maxWords) return clean;
  const sliced = words.slice(0, maxWords).join(' ');
  return sliced.endsWith('...') ? sliced : `${sliced}...`;
}

export function wrapInShell({ title, mainHtml, extraStyle = '' }) {
  const shell = getShell();
  const safeTitle = escapeHtml(decodeEntities(title || 'Uttara University, Bangladesh'));
  let head = shell.headHtml || '';
  if (/<title>[\s\S]*?<\/title>/i.test(head)) {
    head = head.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  } else {
    head = `<title>${safeTitle}</title>\n${head}`;
  }

  return `<!DOCTYPE html>
<html lang="en-US">
<head>
${head}
${extraStyle ? `<style>${extraStyle}</style>` : ''}
</head>
<body class="${escapeHtml(shell.bodyClass || '')}">
${shell.headerHtml || ''}
<main id="main">
${mainHtml}
</main>
${shell.footerHtml || ''}
${shell.tailHtml || ''}
</body>
</html>`;
}

const SINGLE_POST_CSS = `
p { font-size: 16px; font-weight: 400; line-height: 30px; text-align: left; color: #000; margin-bottom: 12px; }
h5 { margin-bottom: 10px !important; }
.notice-date-box { margin-bottom: 10px; }
.notice-date-box h3, .notice-date-box h3 span { color: #0b499d !important; font-weight: 700; }
.dept-name-common { margin-top: 30px; margin-bottom: 10px; }
.uu-cat-badge { display: inline-block; background: #e8f0fe; color: #0b499d; border: 1px solid #c5d7f2; border-radius: 999px; padding: 3px 12px; font-size: 13px; font-weight: 600; margin-right: 6px; margin-bottom: 6px; text-decoration: none; }
.uu-cat-badge:hover { background: #0b499d; color: #fff; text-decoration: none; }
.uu-sidebar-card { background: #f8f9fc; border: 1px solid #e3e8f0; border-radius: 8px; padding: 20px; margin-bottom: 20px; }
.uu-sidebar-card h4 { color: #0b499d; font-size: 18px; font-weight: 700; margin-bottom: 14px; border-bottom: 2px solid #0b499d; padding-bottom: 8px; }
.uu-sidebar-list { list-style: none; padding: 0; margin: 0; }
.uu-sidebar-list li { padding: 8px 0; border-bottom: 1px solid #e9edf4; font-size: 14px; }
.uu-sidebar-list li:last-child { border-bottom: none; }
.uu-sidebar-list a { color: #1b2a4a; font-weight: 500; text-decoration: none; display: block; }
.uu-sidebar-list a:hover { color: #0b499d; text-decoration: underline; }
.uu-sidebar-date { display: block; font-size: 12px; color: #6c757d; margin-top: 2px; }
`;

export function renderSinglePost(post, categories = [], recentNotices = []) {
  const titleText = decodeEntities(post.title || 'Uttara University');
  const dateText = formatLongDate(post.date);
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const postCats = (post.terms && post.terms.length
    ? post.terms
    : (post.categories || []).map((id) => catMap.get(id)).filter(Boolean));

  const catHtml = postCats
    .map((c) => `<a class="uu-cat-badge" href="/category/${escapeHtml(c.slug)}/">${escapeHtml(decodeEntities(c.name))}</a>`)
    .join('');

  const featuredHtml = post.featuredImage
    ? `<div class="mb-4 text-center"><img src="${escapeHtml(post.featuredImage)}" alt="${escapeHtml(titleText)}" class="img-fluid rounded shadow-sm" style="max-height:480px;object-fit:cover;"></div>`
    : '';

  const sidebarNoticesHtml = recentNotices
    .slice(0, 6)
    .map((n) => {
      const href = n.linkPath || `/${n.slug}/`;
      return `<li><a href="${escapeHtml(href)}">${escapeHtml(decodeEntities(n.title))}</a><span class="uu-sidebar-date">${escapeHtml(formatLongDate(n.date))}</span></li>`;
    })
    .join('');

  const mainHtml = `
<div class="single-page-banner">
  <div class="container">
    <div class="row">
      <div class="col-lg-12 col-md-12 col-sm-12 col-12">
        <h3 class="dept-name-common">${escapeHtml(titleText)}</h3>
        <div class="notice-date-box">
          <h3 class="notice-date"><i class="far fa-calendar-alt"></i> ${escapeHtml(dateText)}</h3>
        </div>
        ${catHtml ? `<div class="mt-2">${catHtml}</div>` : ''}
      </div>
    </div>
  </div>
</div>
<div class="container">
  <div class="row my-5">
    <div class="col-lg-8 col-md-12 col-sm-12 col-12 mb-4">
      <div class="description">
        ${featuredHtml}
        <div class="text-dark text-left chancellor-para mb-3">
          ${post.content || '<p>No additional content available.</p>'}
        </div>
      </div>
    </div>
    <div class="col-lg-4 col-md-12 col-sm-12 col-12">
      <div class="uu-sidebar-card">
        <h4>Recent Notices</h4>
        <ul class="uu-sidebar-list">
          ${sidebarNoticesHtml || '<li><a href="/notice/">View all university notices</a></li>'}
        </ul>
      </div>
      <div class="uu-sidebar-card">
        <h4>Quick Links</h4>
        <ul class="uu-sidebar-list">
          <li><a href="/notice/">Notice &amp; Announcements</a></li>
          <li><a href="/news-events/">News &amp; Events</a></li>
          <li><a href="/admission/">Admission Information</a></li>
          <li><a href="/schools/">Academic Schools</a></li>
          <li><a href="/faculty-search/">Faculty Search</a></li>
          <li><a href="/contact-us/">Contact Us</a></li>
        </ul>
      </div>
    </div>
  </div>
</div>`;

  return wrapInShell({
    title: `${titleText} | Uttara University, Bangladesh`,
    mainHtml,
    extraStyle: SINGLE_POST_CSS,
  });
}

const PAGINATION_CSS = `
.pagination {
    margin: 10px 0 5px;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    padding-left: 0;
    list-style: none;
}
.pagination li { margin: 2px; }
.pagination li a {
    border: none;
    min-width: 30px;
    min-height: 30px;
    color: #000;
    margin: 0 2px;
    line-height: 30px;
    border-radius: 4px !important;
    text-align: center;
    padding: 0;
    font-size: 16px;
    background-color: #eee;
    font-weight: 500;
}
.pagination li:hover { color: #666; }
.pagination li.active a,
.pagination li.active a.page-link {
    background: #0b499d;
    color: #fff;
    border-radius: 4px;
}
.pagination li.active:hover { background: #0b499d; }
.pagination li:first-child a,
.pagination li:last-child a { padding: 0 10px; }
.pagination li.disabled a { color: #ccc; pointer-events: none; }
.pagination li i { font-size: 17px; position: relative; top: 1px; margin: 0 2px; }
.page-link {
    position: relative;
    display: block;
    padding: .5rem .75rem;
    margin-left: -1px;
    line-height: 1.25;
    color: #0b499d;
    background-color: #eee;
    border: 1px solid #dee2e6;
    border-radius: 10px;
}
@media (max-width: 768px) {
    .pagination li a { font-size: 16px; min-width: 24px; min-height: 24px; line-height: 26px; }
    .page-link { padding: 0.4rem 0.6rem; font-size: 14px; }
}
@media (max-width: 480px) {
    .pagination li a { font-size: 16px; min-width: 28px; min-height: 28px; line-height: 28px; margin: 4px; }
    .page-link { padding: 0.3rem 0.5rem; font-size: 12px; }
}
`;

const NEWS_EVENTS_CSS = `
@media (max-width: 768px) {
    ul.news-events-list { display: block; }
    ul.news-events-list > li { margin-right: 0px; }
}
@media (min-width: 768px) and (max-width: 768px) {
    ul.news-events-list > li { margin-right: 80px; margin-left: 80px; }
}
${PAGINATION_CSS}`;

const ARCHIVE_CSS = `
${PAGINATION_CSS}
.notice-date-box {
    --border-color: #0b499d;
    color: #0b499d;
    position: relative;
    display: inline-block;
    text-align: left;
    margin-bottom: 0;
    margin-right: 20px;
    font-style: italic;
    padding: 2px 10px;
    border-radius: 20px;
    background: transparent;
    border: none;
    box-sizing: border-box;
}
.notice-date-box h3, .notice-date-box h3 span { color: #0b499d !important; opacity: 1 !important; }
.notice-date-box::before {
    content: "";
    position: absolute;
    inset: 0;
    padding: 1px;
    border-radius: 20px;
    background: conic-gradient(from 270deg, var(--border-color), #0b499d, var(--border-color), #4d7dc0, var(--border-color));
    -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    -webkit-mask-composite: xor;
    mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    mask-composite: exclude;
    pointer-events: none;
    animation: borderColorChange 8s ease-in-out infinite;
}
@keyframes borderColorChange {
    0% { --border-color: #0b499d; }
    25% { --border-color: #4d7dc0; }
    50% { --border-color: #0b499d; }
    75% { --border-color: #4d7dc0; }
    100% { --border-color: #0b499d; }
}
`;

function buildPaginationHtml(basePath, page, totalPages) {
  if (totalPages <= 1) return '';
  const cleanBase = basePath.replace(/\/+$/, '');
  const pageUrl = (n) => (n <= 1 ? `${cleanBase}/` : `${cleanBase}/page/${n}/`);
  const links = [];

  if (page <= 1) {
    links.push(`<li class="page-item disabled"><a href="#" class="page-link"><i class="fa fa-angle-double-left px-2"></i> Previous</a></li>`);
  } else {
    links.push(`<li class="page-item"><a href="${escapeHtml(pageUrl(page - 1))}" class="page-link"><i class="fa fa-angle-double-left px-2"></i> Previous</a></li>`);
  }

  let start = Math.max(1, page - 2);
  let end = Math.min(totalPages, start + 4);
  if (end - start < 4) start = Math.max(1, end - 4);

  if (start > 1) {
    links.push(`<li class="page-item"><a href="${escapeHtml(pageUrl(1))}" class="page-link">1</a></li>`);
    if (start > 2) links.push(`<li class="page-item disabled"><a href="#" class="page-link">...</a></li>`);
  }
  for (let i = start; i <= end; i++) {
    if (i === page) {
      links.push(`<li class="page-item active"><a href="#" class="page-link">${i}</a></li>`);
    } else {
      links.push(`<li class="page-item"><a href="${escapeHtml(pageUrl(i))}" class="page-link">${i}</a></li>`);
    }
  }
  if (end < totalPages) {
    if (end < totalPages - 1) links.push(`<li class="page-item disabled"><a href="#" class="page-link">...</a></li>`);
    links.push(`<li class="page-item"><a href="${escapeHtml(pageUrl(totalPages))}" class="page-link">${totalPages}</a></li>`);
  }

  if (page >= totalPages) {
    links.push(`<li class="page-item disabled"><a href="#" class="page-link">Next <i class="fa fa-angle-double-right px-2"></i></a></li>`);
  } else {
    links.push(`<li class="page-item"><a href="${escapeHtml(pageUrl(page + 1))}" class="page-link">Next <i class="fa fa-angle-double-right px-2"></i></a></li>`);
  }

  return `<div class="container"><ul class="pagination justify-content-center">${links.join('')}</ul></div>`;
}

export function renderNewsEventsPage({ title = 'News & Events', subtitle = '', items = [], page = 1, totalPages = 1, basePath = '/news-events' }) {
  const safeTitle = decodeEntities(title);
  const cardsHtml = items.length
    ? `<ul class="news-events-list">${items
        .map((item) => {
          const href = item.linkPath || `/${item.slug}/`;
          const rawTitle = decodeEntities(item.title || '');
          const displayTitle = truncateWords(rawTitle, 10);
          const dateText = item.dateText || formatLongDate(item.date);
          const imgSrc = item.image || item.featuredImage || extractFirstImage(item.content) || '/wp-content/themes/utheme/images/UULogo.webp';
          return `<li><div class="news-img-box"><img src="${escapeHtml(imgSrc)}" alt="News&amp;Events" class="img-fluid"></div><div class="news-list-details-box"><a href="${escapeHtml(href)}">${escapeHtml(displayTitle)}</a><h5 class="news-date news-list-date">${escapeHtml(dateText)}</h5><a href="${escapeHtml(href)}" class="social-learn-more-btn">Read More</a></div></li>`;
        })
        .join('')}</ul>`
    : `<div class="alert alert-info">No items found in this archive.</div>`;

  const paginationHtml = buildPaginationHtml(basePath, page, totalPages);

  const mainHtml = `
<div class="news-events-banner">
  <div class="container">
    <div class="row">
      <div class="col-lg-12 col-md-12 col-sm-12 col-12">
        <h3 class="dept-name-common">${escapeHtml(safeTitle)}</h3>
        ${subtitle ? `<p class="text-white mb-2">${escapeHtml(subtitle)}</p>` : ''}
        <nav aria-label="breadcrumb">
          <ol class="breadcrumb">
            <li class="breadcrumb-item"><a href="/">Home</a></li>
            <li class="breadcrumb-item active" aria-current="page">${escapeHtml(safeTitle)}</li>
          </ol>
        </nav>
      </div>
    </div>
  </div>
</div>
<div class="container">
  <div class="row my-5">
    <div class="col-md-12">
      ${cardsHtml}
      ${paginationHtml}
    </div>
  </div>
</div>`;

  return wrapInShell({
    title: `${safeTitle} - Uttara University`,
    mainHtml,
    extraStyle: NEWS_EVENTS_CSS,
  });
}

export function renderArchivePage({ title, subtitle = '', posts = [], page = 1, totalPages = 1, basePath = '/notice' }) {
  const safeTitle = decodeEntities(title);

  const itemsHtml = posts.length
    ? `<ul class="notice-list">${posts
        .map((p) => {
          const { day, monthYear } = formatDayMonthYear(p.date);
          const href = p.linkPath || `/${p.slug}/`;
          const pTitle = decodeEntities(p.title);
          return `<li>
            <div class="notice-date-box"><h3>${escapeHtml(day)} <span>${escapeHtml(monthYear)}</span></h3></div>
            <div class="notice-details-box">
              <a href="${escapeHtml(href)}">${escapeHtml(pTitle)}</a>
              <a href="${escapeHtml(href)}" class="notice-learn-more-btn">Learn More</a>
            </div>
          </li>`;
        })
        .join('')}</ul>`
    : `<div class="alert alert-info">No items found in this archive.</div>`;

  const paginationHtml = buildPaginationHtml(basePath, page, totalPages);

  const mainHtml = `
<div class="news-events-banner">
  <div class="container">
    <div class="row">
      <div class="col-lg-12 col-md-12 col-sm-12 col-12">
        <h3 class="dept-name-common">${escapeHtml(safeTitle)}</h3>
        ${subtitle ? `<p class="text-white mb-2">${escapeHtml(subtitle)}</p>` : ''}
        <nav aria-label="breadcrumb">
          <ol class="breadcrumb">
            <li class="breadcrumb-item"><a href="/">Home</a></li>
            <li class="breadcrumb-item active" aria-current="page">${escapeHtml(safeTitle)}</li>
          </ol>
        </nav>
      </div>
    </div>
  </div>
</div>
<div class="container">
  <div class="row my-5">
    <div class="col-md-12 col-sm-12 col-12">
      ${itemsHtml}
      ${paginationHtml}
    </div>
  </div>
</div>`;

  return wrapInShell({
    title: `${safeTitle} - Uttara University`,
    mainHtml,
    extraStyle: ARCHIVE_CSS,
  });
}

export function renderSearchPage({ query, pageResults = [], postResults = [], facultyResults = [] }) {
  const safeQ = escapeHtml(query);
  const total = pageResults.length + postResults.length + facultyResults.length;

  const pageCards = pageResults
    .slice(0, 20)
    .map(
      (pg) => `<div class="list-group-item">
        <a href="/${escapeHtml(pg.slug ? pg.slug + '/' : '')}" style="font-weight:600;color:#0b499d;">${escapeHtml(decodeEntities(pg.title || pg.slug))}</a>
        <div class="small text-muted">/${escapeHtml(pg.slug)}</div>
      </div>`
    )
    .join('');

  const postCards = postResults
    .slice(0, 30)
    .map((p) => {
      const href = p.linkPath || `/${p.slug}/`;
      const snippet = stripTags(p.excerpt || p.content).slice(0, 180);
      return `<div class="list-group-item">
        <a href="${escapeHtml(href)}" style="font-weight:600;color:#0b499d;">${escapeHtml(decodeEntities(p.title))}</a>
        <div class="small text-muted mb-1">${escapeHtml(formatLongDate(p.date))}</div>
        ${snippet ? `<p class="mb-0 small text-dark">${escapeHtml(snippet)}...</p>` : ''}
      </div>`;
    })
    .join('');

  const facultyCards = facultyResults
    .slice(0, 20)
    .map(
      (f) => `<div class="list-group-item d-flex align-items-center">
        ${f.EmpIMG ? `<img src="${escapeHtml(f.EmpIMG)}" alt="${escapeHtml(f.EmpName)}" style="width:52px;height:52px;object-fit:cover;border-radius:6px;margin-right:14px;">` : ''}
        <div>
          <a href="/employee-details?empid=${escapeHtml(f.EncryptedID || f.EmpID)}" style="font-weight:600;color:#0b499d;">${escapeHtml(f.EmpName)}</a>
          <div class="small text-dark">${escapeHtml(f.Designation || '')}</div>
          ${f.email ? `<div class="small text-muted">${escapeHtml(f.email)}</div>` : ''}
        </div>
      </div>`
    )
    .join('');

  const mainHtml = `
<div class="news-events-banner">
  <div class="container">
    <div class="row">
      <div class="col-12">
        <h3 class="dept-name-common">Search Results${query ? `: "${safeQ}"` : ''}</h3>
        <nav aria-label="breadcrumb">
          <ol class="breadcrumb">
            <li class="breadcrumb-item"><a href="/">Home</a></li>
            <li class="breadcrumb-item active" aria-current="page">Search</li>
          </ol>
        </nav>
      </div>
    </div>
  </div>
</div>
<div class="container my-5">
  <form action="/" method="get" class="form-inline mb-4">
    <input type="text" name="s" value="${safeQ}" class="form-control mr-2" style="min-width:280px;flex:1;" placeholder="Search pages, notices, news, programs, faculty...">
    <button type="submit" class="btn btn-primary" style="background:#0b499d;border-color:#0b499d;">Search</button>
  </form>
  <p class="text-muted mb-4">Found <strong>${total}</strong> matching results.</p>
  ${facultyResults.length ? `<h4 class="mb-3" style="color:#0b499d;">Faculty &amp; Staff (${facultyResults.length})</h4><div class="list-group mb-4">${facultyCards}</div>` : ''}
  ${pageResults.length ? `<h4 class="mb-3" style="color:#0b499d;">Pages &amp; Departments (${pageResults.length})</h4><div class="list-group mb-4">${pageCards}</div>` : ''}
  ${postResults.length ? `<h4 class="mb-3" style="color:#0b499d;">Notices, News &amp; Events (${postResults.length})</h4><div class="list-group mb-4">${postCards}</div>` : ''}
  ${total === 0 ? `<div class="alert alert-warning">No results matched "${safeQ}". Try searching for "CSE", "BBA", "Scholarship", or "Admission".</div>` : ''}
</div>`;

  return wrapInShell({
    title: `Search: ${query || 'Uttara University'}`,
    mainHtml,
  });
}

export function renderEmployeeDetailsPage(emp) {
  const name = emp.EmpName || 'Faculty / Staff Member';
  const lines = [emp.Institute1, emp.Institute2, emp.Education]
    .filter((v, idx, arr) => v && String(v).trim() && arr.indexOf(v) === idx);

  const mainHtml = `
<div class="single-page-banner">
  <div class="container">
    <div class="row">
      <div class="col-12">
        <h3 class="dept-name-common">${escapeHtml(name)}</h3>
        <p class="mb-0" style="color:#0b499d;font-weight:600;">${escapeHtml(emp.Designation || '')}</p>
      </div>
    </div>
  </div>
</div>
<div class="container my-5">
  <div class="card shadow-sm border-0 p-4">
    <div class="row align-items-center">
      <div class="col-md-3 text-center mb-3 mb-md-0">
        <img src="${escapeHtml(emp.EmpIMG || '/wp-content/uploads/2023/07/uufev.png')}" alt="${escapeHtml(name)}" class="photo img-thumbnail" style="width:200px;height:200px;object-fit:cover;border-radius:10px;">
      </div>
      <div class="col-md-9">
        <h2 style="color:#061d70;font-weight:700;">${escapeHtml(name)}</h2>
        <h5 class="text-secondary mb-3">${escapeHtml(emp.Designation || '')}</h5>
        ${lines.length ? `<div class="mb-3">${lines.map((l) => `<p class="mb-1">${escapeHtml(l)}</p>`).join('')}</div>` : ''}
        ${emp.email ? `<p class="mb-1"><i class="fa fa-envelope"></i> <a href="mailto:${escapeHtml(emp.email)}">${escapeHtml(emp.email)}</a></p>` : ''}
        ${emp.office_ext ? `<p class="mb-1"><i class="fa fa-phone-square"></i> Ext: ${escapeHtml(emp.office_ext)}</p>` : ''}
        <div class="mt-4">
          <a href="/faculty-search/" class="btn btn-outline-primary btn-sm">Back to Faculty Search</a>
          <a href="/faculty/" class="btn btn-outline-secondary btn-sm ml-2">Faculty Members</a>
        </div>
      </div>
    </div>
  </div>
</div>`;

  return wrapInShell({
    title: `${name} | Uttara University`,
    mainHtml,
  });
}

export function renderMetaFallbackPage(pageMeta) {
  const titleText = decodeEntities(pageMeta?.title?.rendered || pageMeta?.slug || 'Uttara University');
  const mainHtml = `
<div class="news-events-banner">
  <div class="container">
    <div class="row">
      <div class="col-12">
        <h3 class="dept-name-common">${escapeHtml(titleText)}</h3>
        <nav aria-label="breadcrumb">
          <ol class="breadcrumb">
            <li class="breadcrumb-item"><a href="/">Home</a></li>
            <li class="breadcrumb-item"><a href="/administration/">Administration</a></li>
            <li class="breadcrumb-item active" aria-current="page">${escapeHtml(titleText)}</li>
          </ol>
        </nav>
      </div>
    </div>
  </div>
</div>
<div class="container my-5">
  <div class="card shadow-sm border-0 p-4">
    <h4 class="mb-3" style="color:#0b499d;font-weight:700;">${escapeHtml(titleText)}</h4>
    <p>Uttara University is an independent private institution governed by its Board of Trustees under the Private University Act of Bangladesh.</p>
    <div class="mt-3 d-flex flex-wrap" style="gap:10px;">
      <a href="/administration/" class="btn btn-primary btn-sm" style="background:#0b499d;border-color:#0b499d;">Administration Directory</a>
      <a href="/office-of-the-founder/" class="btn btn-outline-primary btn-sm">Office of the Founder</a>
      <a href="/office-of-the-vice-chancellor/" class="btn btn-outline-primary btn-sm">Office of the Vice-Chancellor</a>
      <a href="/about-us/" class="btn btn-outline-secondary btn-sm">About Uttara University</a>
    </div>
  </div>
</div>`;

  return wrapInShell({
    title: `${titleText} | Uttara University`,
    mainHtml,
  });
}

export function renderNotFoundPage(reqPath) {
  const mainHtml = `
<div class="news-events-banner">
  <div class="container">
    <div class="row">
      <div class="col-12">
        <h3 class="dept-name-common">Page Not Found (404)</h3>
        <nav aria-label="breadcrumb">
          <ol class="breadcrumb">
            <li class="breadcrumb-item"><a href="/">Home</a></li>
            <li class="breadcrumb-item active" aria-current="page">404</li>
          </ol>
        </nav>
      </div>
    </div>
  </div>
</div>
<div class="container my-5 text-center">
  <h2 class="mb-3" style="color:#0b499d;">The requested page could not be found</h2>
  <p class="text-muted mb-4">Path: <code>${escapeHtml(reqPath)}</code></p>
  <form action="/" method="get" class="form-inline justify-content-center mb-4">
    <input type="text" name="s" class="form-control mr-2" style="min-width:260px;" placeholder="Search Uttara University...">
    <button type="submit" class="btn btn-primary" style="background:#0b499d;border-color:#0b499d;">Search</button>
  </form>
  <div class="d-flex justify-content-center flex-wrap" style="gap:10px;">
    <a href="/" class="btn btn-outline-primary">Home</a>
    <a href="/notice/" class="btn btn-outline-primary">Notice &amp; Announcements</a>
    <a href="/undergraduate-programs/" class="btn btn-outline-primary">Academic Programs</a>
    <a href="/contact-us/" class="btn btn-outline-primary">Contact Us</a>
  </div>
</div>`;

  return wrapInShell({
    title: 'Page Not Found | Uttara University',
    mainHtml,
  });
}
