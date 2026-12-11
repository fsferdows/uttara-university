import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closeDb, getConn, getDbStats, initDb } from '../src/db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.resolve(__dirname, '../data/erp.sqlite');

const rebuild = process.argv.includes('--rebuild');
if (rebuild) {
  for (const suffix of ['', '-wal', '-shm']) {
    const fp = `${DB_PATH}${suffix}`;
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  }
}

initDb(DB_PATH);
const conn = getConn();
const integrity = conn.prepare('PRAGMA integrity_check').get();
const fkCheck = conn.prepare('PRAGMA foreign_key_check').all();
const stats = getDbStats();
closeDb();

console.log('=== SQLite ERP Migration Complete ===');
console.log('Database path:', DB_PATH);
console.log('PRAGMA integrity_check:', integrity.integrity_check);
console.log('PRAGMA foreign_key_check violations:', fkCheck.length);
console.log('Table row counts:');
for (const [tbl, cnt] of Object.entries(stats)) {
  console.log(`  ${tbl.padEnd(20)} ${cnt}`);
}
