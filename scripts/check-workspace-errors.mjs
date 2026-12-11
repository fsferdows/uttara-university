import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import * as cheerio from 'cheerio';

const ROOT = '/Users/user/Desktop/UU';
const errors = [];

function checkJsFile(filePath) {
  try {
    execSync(`node --check "${filePath}"`, { stdio: 'pipe' });
  } catch (err) {
    errors.push(`JS syntax error in ${filePath}: ${err.stderr.toString().trim()}`);
  }
}

function walkFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'public') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, exts, out);
    else if (exts.some((e) => ent.name.endsWith(e))) out.push(full);
  }
  return out;
}

// 1. Check all .js/.mjs files
const jsFiles = walkFiles(ROOT, ['.js', '.mjs']);
for (const f of jsFiles) checkJsFile(f);

// 2. Check all .json files
const jsonFiles = walkFiles(ROOT, ['.json']);
for (const f of jsonFiles) {
  try {
    JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch (err) {
    errors.push(`Invalid JSON in ${f}: ${err.message}`);
  }
}

// 3. Check all HTML files in data/pages and erp/data/raw-pages
const htmlDirs = [
  path.join(ROOT, 'data/pages'),
  path.join(ROOT, 'erp/data/raw-pages'),
];
let htmlCount = 0;
for (const dir of htmlDirs) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.html'))) {
    htmlCount++;
    const full = path.join(dir, f);
    const html = fs.readFileSync(full, 'utf8');
    const $ = cheerio.load(html);

    $('script').each((i, el) => {
      if ($(el).attr('src')) return;
      const type = ($(el).attr('type') || '').toLowerCase().trim();
      const body = $(el).html() || '';
      if (!body.trim()) return;
      if (type.includes('json')) {
        try {
          JSON.parse(body);
        } catch (err) {
          errors.push(`Invalid inline JSON in ${full} script[${i}]: ${err.message}`);
        }
      } else if (!type || type.includes('javascript') || type === 'module') {
        try {
          new Function(body);
        } catch (err) {
          errors.push(`Invalid inline JS in ${full} script[${i}]: ${err.message}`);
        }
      }
    });

    $('style').each((i, el) => {
      const css = $(el).html() || '';
      if (/\[sizes=auto\s+i\]/i.test(css)) {
        errors.push(`Unquoted [sizes=auto i] CSS in ${full} style[${i}]`);
      }
      const opens = (css.match(/\{/g) || []).length;
      const closes = (css.match(/\}/g) || []).length;
      if (opens !== closes) {
        errors.push(`CSS brace mismatch in ${full} style[${i}]: ${opens} vs ${closes}`);
      }
    });
  }
}

// 4. Check all ERP CSS files
const erpCssDir = path.join(ROOT, 'erp/public/temp/assets/css');
if (fs.existsSync(erpCssDir)) {
  for (const f of fs.readdirSync(erpCssDir).filter((x) => x.endsWith('.css'))) {
    const css = fs.readFileSync(path.join(erpCssDir, f), 'utf8');
    const opens = (css.match(/\{/g) || []).length;
    const closes = (css.match(/\}/g) || []).length;
    if (opens !== closes) {
      errors.push(`CSS brace mismatch in ${f}: ${opens} vs ${closes}`);
    }
  }
}

console.log(`Checked ${jsFiles.length} JS/MJS, ${jsonFiles.length} JSON, ${htmlCount} HTML files.`);
if (errors.length > 0) {
  console.error(`Found ${errors.length} error(s):`);
  for (const e of errors.slice(0, 20)) console.error(' -', e);
  process.exit(1);
} else {
  console.log('ALL WORKSPACE CHECKS PASSED (0 ERRORS).');
}
