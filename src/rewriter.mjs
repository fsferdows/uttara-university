import * as cheerio from 'cheerio';

const LOCAL_ERP_URL = (process.env.LOCAL_ERP_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '');
const ORIGIN_SLASH_RE = /(?:https?:)?\/\/(?:www\.)?uttara\.ac\.bd\//gi;
const ORIGIN_BARE_RE = /^(?:https?:)?\/\/(?:www\.)?uttara\.ac\.bd\/?$/i;
const ERP_ORIGIN_RE = /^(?:https?:)?\/\/(?:erp\.uttara\.ac\.bd|erp\.uttarauniversity\.edu\.bd)(\/.*)?$/i;
const ORIGIN_ESCAPED_SLASH_RE = /(?:https?:)?\\\/\\\/(?:www\.)?uttara\.ac\.bd\\\//gi;
const ORIGIN_ESCAPED_BARE_RE = /(?:https?:)?\\\/\\\/(?:www\.)?uttara\.ac\.bd(?=["'])/gi;
const EXTERNAL_PORTAL_HOSTS = new Set([
  'erp.uttara.ac.bd',
  'library.uttara.ac.bd',
  'erp.uttarauniversity.edu.bd',
]);

/**
 * Normalize a URL pathname to a canonical slug ("" for root, no leading/trailing slashes).
 * @param {string} pathname
 * @returns {string}
 */
export function normalizeSlug(pathname) {
  if (!pathname || typeof pathname !== 'string') return '';
  let clean = pathname.split('#')[0].split('?')[0];
  try {
    clean = decodeURIComponent(clean);
  } catch {
    // Keep raw string if malformed percent-encoding.
  }
  clean = clean.replace(/\/+/g, '/').replace(/^\/+|\/+$/g, '');
  return clean;
}

/**
 * Rewrite a single URL string if it targets the primary uttara.ac.bd origin.
 * Leaves external subdomains (erp., library., etc.) and third-party URLs untouched.
 * @param {string} val
 * @returns {string}
 */
export function rewriteFirstPartyUrl(val) {
  if (!val || typeof val !== 'string') return val;
  const trimmed = val.trim();
  const erpMatch = trimmed.match(ERP_ORIGIN_RE);
  if (erpMatch) {
    return `${LOCAL_ERP_URL}${erpMatch[1] || '/'}`;
  }
  if (ORIGIN_BARE_RE.test(trimmed)) {
    return '/';
  }
  if (ORIGIN_SLASH_RE.test(trimmed)) {
    ORIGIN_SLASH_RE.lastIndex = 0;
    return trimmed.replace(ORIGIN_SLASH_RE, '/');
  }
  return val;
}

/**
 * Rewrite srcset attribute values containing one or more comma-separated URL descriptors.
 * @param {string} srcset
 * @returns {string}
 */
function rewriteSrcset(srcset) {
  if (!srcset || typeof srcset !== 'string') return srcset;
  return srcset
    .split(',')
    .map((part) => {
      const m = part.match(/^(\s*)(\S+)([\s\S]*)$/);
      if (!m) return part;
      return `${m[1]}${rewriteFirstPartyUrl(m[2])}${m[3]}`;
    })
    .join(',');
}

/**
 * Rewrite inline CSS text or CSS stylesheet text.
 * Keeps relative url(...) references intact because mirrored stylesheets keep their directory paths.
 * @param {string} css
 * @param {string} [_sourceUrlPath]
 * @returns {string}
 */
export function rewriteCss(css, _sourceUrlPath = '') {
  if (!css || typeof css !== 'string') return css;
  return css
    .replace(/\[sizes=auto\s+i\]/gi, '[sizes="auto" i]')
    .replace(ORIGIN_SLASH_RE, '/')
    .replace(/url\(\s*(['"]?)(?:https?:)?\/\/(?:www\.)?uttara\.ac\.bd\1\s*\)/gi, 'url($1/$1)');
}

/**
 * Rewrite JavaScript source so first-party APIs and URLs resolve locally.
 * @param {string} js
 * @returns {string}
 */
export function rewriteJs(js) {
  if (!js || typeof js !== 'string') return js;
  return js
    .replace(/(?:https?:)?\/\/(?:www\.)?uttara\.ac\.bd\/api\//gi, '/api/')
    .replace(/(?:https?:)?\/\/(?:www\.)?uttara\.ac\.bd\/employee-details/gi, '/employee-details')
    .replace(ORIGIN_SLASH_RE, '/')
    .replace(ORIGIN_ESCAPED_SLASH_RE, '\\/')
    .replace(/"baseUrl"\s*:\s*"(?:https?:)?\/\/(?:www\.)?uttara\.ac\.bd\/?"/gi, '"baseUrl":""')
    .replace(/"baseUrl"\s*:\s*"(?:https?:)?\\\/\\\/(?:www\.)?uttara\.ac\.bd(?:\\\/)?"/gi, '"baseUrl":""')
    .replace(/"root"\s*:\s*"(?:https?:)?\\\/\\\/(?:www\.)?uttara\.ac\.bd\\\/wp-json\\\/"/gi, '"root":"\\/wp-json\\/"')
    .replace(/"ajaxurl"\s*:\s*"(?:https?:)?\/\/(?:www\.)?uttara\.ac\.bd\/wp-admin\/admin-ajax\.php"/gi, '"ajaxurl":"/wp-admin/admin-ajax.php"')
    .replace(ORIGIN_ESCAPED_BARE_RE, '')
    .replace(/(["'])(?:https?:)?\/\/(?:www\.)?uttara\.ac\.bd\1/gi, '$1/$1');
}

function isTrackerScript(src, body, id = '') {
  const s = (src || '').toLowerCase();
  const scriptId = (id || '').toLowerCase();
  if (
    s.includes('googletagmanager.com') ||
    s.includes('google-analytics.com') ||
    s.includes('clarity.ms') ||
    s.includes('google.com/recaptcha') ||
    s.includes('gstatic.com/recaptcha') ||
    s.includes('contact-form-7/modules/recaptcha') ||
    scriptId === 'wpcf7-recaptcha-js' ||
    scriptId === 'wpcf7-recaptcha-js-before' ||
    scriptId === 'google-recaptcha-js'
  ) {
    return true;
  }
  const b = body || '';
  if (
    b.includes('googletagmanager.com') ||
    b.includes('google-analytics.com') ||
    b.includes('clarity.ms') ||
    b.includes('wpcf7_recaptcha') ||
    /\bgtag\s*\(/.test(b) ||
    /\bclarity\s*\(/.test(b)
  ) {
    return true;
  }
  return false;
}

function isExternalPortalHref(href) {
  if (!href || !/^https?:\/\//i.test(href)) return false;
  try {
    const u = new URL(href);
    return EXTERNAL_PORTAL_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Rewrite an HTML document (or fragment) for local serving.
 * @param {string} html
 * @param {{ fragment?: boolean }} [options]
 * @returns {string}
 */
export function rewriteHtml(html, options = {}) {
  if (!html || typeof html !== 'string') return html;

  const isDoc = !options.fragment && /<!doctype|<html\b/i.test(html);
  const $ = cheerio.load(html, null, isDoc);

  // 1. Strip tracking scripts and speculationrules
  $('script').each((_, el) => {
    const $el = $(el);
    const type = ($el.attr('type') || '').trim().toLowerCase();
    const src = $el.attr('src') || '';
    const id = $el.attr('id') || '';
    const body = $el.html() || '';
    if (type === 'speculationrules' || isTrackerScript(src, body, id)) {
      $el.remove();
      return;
    }
    if (src) {
      $el.attr('src', rewriteFirstPartyUrl(src));
    }
    if (body) {
      $el.text(rewriteJs(body));
    }
  });

  // 2. Rewrite URL attributes across elements
  const urlAttrs = ['href', 'src', 'data-src', 'data-lazy', 'poster', 'action'];
  for (const attr of urlAttrs) {
    $(`[${attr}]`).each((_, el) => {
      const $el = $(el);
      const val = $el.attr(attr);
      if (!val) return;
      const rewritten = rewriteFirstPartyUrl(val);
      if (rewritten !== val) {
        $el.attr(attr, rewritten);
      }
    });
  }

  // 3. Rewrite srcset attributes
  $('[srcset]').each((_, el) => {
    const $el = $(el);
    const val = $el.attr('srcset');
    if (val) {
      $el.attr('srcset', rewriteSrcset(val));
    }
  });

  // 4. Rewrite inline style attributes and <style> blocks
  $('[style]').each((_, el) => {
    const $el = $(el);
    const val = $el.attr('style');
    if (val) {
      $el.attr('style', rewriteCss(val));
    }
  });

  $('style').each((_, el) => {
    const $el = $(el);
    const css = $el.html();
    if (css) {
      $el.text(rewriteCss(css));
    }
  });

  // 5. Ensure external portal links open safely in a new tab
  $('a[href]').each((_, el) => {
    const $el = $(el);
    const href = $el.attr('href') || '';
    if (isExternalPortalHref(href)) {
      if (!$el.attr('target')) {
        $el.attr('target', '_blank');
      }
      const rel = ($el.attr('rel') || '').split(/\s+/).filter(Boolean);
      if (!rel.includes('noopener')) rel.push('noopener');
      if (!rel.includes('noreferrer')) rel.push('noreferrer');
      $el.attr('rel', rel.join(' '));
    }
  });

  // 6. Rewrite manifest placeholder JSON if present (and remove invalid trailing commas)
  $('script#manifest-placeholder').each((_, el) => {
    const $el = $(el);
    const body = $el.html();
    if (body) {
      const cleaned = rewriteJs(body).replace(/,(\s*[\]}])/g, '$1');
      $el.text(cleaned);
    }
  });

  return isDoc ? $.html() : $('body').length ? $('body').html() : $.html();
}
