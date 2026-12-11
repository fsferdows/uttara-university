import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ERP_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ERP_ROOT, 'data');
const SCHEMA_PATH = path.join(DATA_DIR, 'schema.sql');
const DEFAULT_DB_PATH = path.join(DATA_DIR, 'erp.sqlite');
const CATALOG_PATH = path.join(DATA_DIR, 'catalog.json');
const MAIN_PAGES_DIR = path.resolve(ERP_ROOT, '../data/pages');
const MAIN_POSTS_PATH = path.resolve(ERP_ROOT, '../data/posts.json');
const MAIN_FACULTY_PATH = path.resolve(ERP_ROOT, '../data/faculty/directory.json');

const DEPT_SLUG_TO_ID = {
  'department-of-business-administration': 4,
  'department-of-bengali': 5,
  'department-of-civil-engineering': 6,
  'department-of-cse': 8,
  'department-of-education': 9,
  'department-of-eee': 10,
  'department-of-english': 11,
  'department-of-fashion-design-technology': 13,
  'department-of-islamic-studies': 14,
  'department-of-law': 16,
  'department-of-mathematics': 18,
  'department-of-physical-education': 19,
  'department-of-physics': 20,
  'department-of-textile-engineering': 23,
};

let dbConn = null;
let cachedDropdownCatalog = null;

function hashPwLocal(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function getDropdownCatalog() {
  if (cachedDropdownCatalog) return cachedDropdownCatalog;
  if (fs.existsSync(CATALOG_PATH)) {
    const cat = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
    cachedDropdownCatalog = cat.dropdowns || {};
    return cachedDropdownCatalog;
  }
  return {};
}

export function scoreToGrade(totalScore) {
  const s = Number(totalScore) || 0;
  if (s >= 80) return { letter: 'A+', gp: 4.0 };
  if (s >= 75) return { letter: 'A', gp: 3.75 };
  if (s >= 70) return { letter: 'A-', gp: 3.5 };
  if (s >= 65) return { letter: 'B+', gp: 3.25 };
  if (s >= 60) return { letter: 'B', gp: 3.0 };
  if (s >= 55) return { letter: 'B-', gp: 2.75 };
  if (s >= 50) return { letter: 'C+', gp: 2.5 };
  if (s >= 45) return { letter: 'C', gp: 2.25 };
  if (s >= 40) return { letter: 'D', gp: 2.0 };
  return { letter: 'F', gp: 0.0 };
}

export function computeGpa(grades) {
  let totalQuality = 0;
  let totalCredits = 0;
  for (const g of grades) {
    if (g.published === 0 || g.published === false) continue;
    const cr = Number(g.credit) || 0;
    const gp = Number(g.gp);
    if (cr > 0 && Number.isFinite(gp)) {
      totalQuality += cr * gp;
      totalCredits += cr;
    }
  }
  const gpa = totalCredits > 0 ? Number((totalQuality / totalCredits).toFixed(2)) : 0;
  return { gpa, totalCredits };
}

function loadRealDepartmentCourses(validDeptIds) {
  const courses = [];
  const seen = new Set();
  const codeRe = /^[A-Z]{2,5}[\s-]?\d{3,8}[A-Z]?$/;
  if (!fs.existsSync(MAIN_PAGES_DIR)) return courses;

  for (const [slug, deptId] of Object.entries(DEPT_SLUG_TO_ID)) {
    if (!validDeptIds.has(deptId)) continue;
    const fp = path.join(MAIN_PAGES_DIR, `${slug}.html`);
    if (!fs.existsSync(fp)) continue;
    try {
      const html = fs.readFileSync(fp, 'utf8');
      const $ = cheerio.load(html);
      $('table tr').each((_, tr) => {
        const cells = [];
        $(tr)
          .find('td')
          .each((__, td) => cells.push($(td).text().replace(/\s+/g, ' ').trim()));
        if (cells.length < 3) return;
        for (let i = 0; i < Math.min(2, cells.length - 2); i++) {
          const rawCode = cells[i];
          if (!codeRe.test(rawCode)) continue;
          const code = rawCode.replace(/\s+/g, ' ').trim();
          const title = cells[i + 1];
          const creditRaw = parseFloat(cells[i + 2]) || parseFloat(cells[cells.length - 1]);
          const credit = Number.isFinite(creditRaw) && creditRaw > 0 && creditRaw <= 12 ? creditRaw : 3;
          if (!title || title.length < 2 || seen.has(`${deptId}:${code}`)) break;
          seen.add(`${deptId}:${code}`);
          courses.push({ code, title, credit, departmentId: deptId, departmentSlug: slug });
          break;
        }
      });
    } catch {
      // Skip unreadable page cleanly
    }
  }
  return courses;
}

function runTx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const res = fn();
    db.exec('COMMIT');
    return res;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function syncReferenceData(db) {
  if (!fs.existsSync(CATALOG_PATH)) return;
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));

  const insDept = db.prepare(
    `INSERT INTO departments (id, name) VALUES (?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name`
  );
  const insProg = db.prepare(
    `INSERT INTO programs
     (id, department_id, school_id, program_type_id, name, short_name, degree_name, program_code, ugc_code, duration, tri_duration, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       department_id = excluded.department_id,
       school_id = excluded.school_id,
       program_type_id = excluded.program_type_id,
       name = excluded.name,
       short_name = excluded.short_name,
       degree_name = excluded.degree_name,
       program_code = excluded.program_code,
       ugc_code = excluded.ugc_code,
       duration = excluded.duration,
       tri_duration = excluded.tri_duration,
       status = excluded.status`
  );
  const insFee = db.prepare(
    `INSERT INTO fee_structures
     (program_id, department_id, duration_text, total_credit, per_credit_fee, total_cost, tuition_fees, other_fees)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(program_id) DO UPDATE SET
       department_id = excluded.department_id,
       duration_text = excluded.duration_text,
       total_credit = excluded.total_credit,
       per_credit_fee = excluded.per_credit_fee,
       total_cost = excluded.total_cost,
       tuition_fees = excluded.tuition_fees,
       other_fees = excluded.other_fees`
  );
  const insWaiver = db.prepare(
    `INSERT INTO waiver_policies (id, program_id, policy_type, title, waiver_percentage)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id, program_id, policy_type) DO UPDATE SET
       title = excluded.title,
       waiver_percentage = excluded.waiver_percentage`
  );
  const insMethod = db.prepare(
    `INSERT INTO payment_methods (card_id, name, processing_fee_label)
     VALUES (?, ?, ?)
     ON CONFLICT(card_id) DO UPDATE SET
       name = excluded.name,
       processing_fee_label = excluded.processing_fee_label`
  );
  const insCourse = db.prepare(
    `INSERT INTO courses (code, title, credit, department_id, department_slug)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(department_id, code) DO UPDATE SET
       title = excluded.title,
       credit = excluded.credit,
       department_slug = excluded.department_slug`
  );
  const insFaculty = db.prepare(
    `INSERT INTO faculty_directory
     (emp_id, encrypted_id, emp_name, designation, education, institute1, institute2, email, office_ext, emp_img, dept_code, school_code)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(emp_id) DO UPDATE SET
       encrypted_id = excluded.encrypted_id,
       emp_name = excluded.emp_name,
       designation = excluded.designation,
       education = excluded.education,
       institute1 = excluded.institute1,
       institute2 = excluded.institute2,
       email = excluded.email,
       office_ext = excluded.office_ext,
       emp_img = excluded.emp_img,
       dept_code = excluded.dept_code,
       school_code = excluded.school_code`
  );
  const insNotice = db.prepare(
    `INSERT INTO notices (id, title, published_at, slug, link_path)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title,
       published_at = excluded.published_at,
       slug = excluded.slug,
       link_path = excluded.link_path`
  );

  runTx(db, () => {
    const validDeptIds = new Set();
    for (const d of catalog.departments || []) {
      insDept.run(Number(d.id), String(d.name));
      validDeptIds.add(Number(d.id));
    }

    const validProgIds = new Set();
    for (const p of catalog.programs || []) {
      if (!validDeptIds.has(Number(p.department_id))) continue;
      insProg.run(
        Number(p.id),
        Number(p.department_id),
        p.school_id ?? null,
        p.program_type_id ?? null,
        String(p.name || ''),
        p.short_name || '',
        p.degree_name || '',
        p.program_code || '',
        p.ugc_code || '',
        p.duration ?? null,
        p.tri_duration ?? null,
        p.status ?? 1
      );
      validProgIds.add(Number(p.id));
    }

    for (const [pid, f] of Object.entries(catalog.feeStructures || {})) {
      const progId = Number(pid);
      const deptId = Number(f.departmentId);
      if (!validProgIds.has(progId) || !validDeptIds.has(deptId)) continue;
      insFee.run(
        progId,
        deptId,
        String(f.durationText || ''),
        Number(f.totalCredit || 0),
        Number(f.perCreditFee || 0),
        Number(f.totalCost || 0),
        Number(f.tuitionFees || 0),
        Number(f.otherFees || 0)
      );
    }

    for (const [pid, list] of Object.entries(catalog.resultPoliciesByProgram || {})) {
      const progId = Number(pid);
      if (!validProgIds.has(progId)) continue;
      for (const r of list || []) {
        insWaiver.run(Number(r.id), progId, 'result', String(r.title || ''), Number(r.waiver_percentage || 0));
      }
    }

    for (const [pid, list] of Object.entries(catalog.additionalPoliciesByProgram || {})) {
      const progId = Number(pid);
      if (!validProgIds.has(progId)) continue;
      for (const a of list || []) {
        insWaiver.run(Number(a.id), progId, 'additional', String(a.title || ''), Number(a.waiver_percentage || 0));
      }
    }

    const cardNames = new Map((catalog.dropdowns?.cards || []).map((c) => [String(c.value), c.label]));
    for (const [cid, label] of Object.entries(catalog.processingFees || {})) {
      insMethod.run(Number(cid), cardNames.get(cid) || `Method ${cid}`, String(label));
    }

    for (const c of loadRealDepartmentCourses(validDeptIds)) {
      insCourse.run(c.code, c.title, c.credit, c.departmentId, c.departmentSlug);
    }

    if (fs.existsSync(MAIN_FACULTY_PATH)) {
      const facList = JSON.parse(fs.readFileSync(MAIN_FACULTY_PATH, 'utf8'));
      for (const f of facList || []) {
        const empId = String(f.EncryptedID || f.EmpID || f.EmpName || '').trim();
        if (!empId) continue;
        insFaculty.run(
          empId,
          f.EncryptedID || '',
          String(f.EmpName || ''),
          f.Designation || '',
          f.Education || '',
          f.Institute1 || '',
          f.Institute2 || '',
          f.email || '',
          f.office_ext || '',
          f.EmpIMG || '',
          f.deptCode ?? null,
          f.schoolCode ?? null
        );
      }
    }

    if (fs.existsSync(MAIN_POSTS_PATH)) {
      const posts = JSON.parse(fs.readFileSync(MAIN_POSTS_PATH, 'utf8'));
      for (const p of (posts || []).slice(0, 15)) {
        const title = String(p.title || '').replace(/&#8220;|&#8221;/g, '"').replace(/&amp;/g, '&');
        insNotice.run(Number(p.id), title, p.date || '', p.slug || '', p.linkPath || `/${p.slug}/`);
      }
    }

    bootstrapEnvAdmin(db);
  });
}

function bootstrapEnvAdmin(db) {
  if (!process.env.ERP_ADMIN_ID || !process.env.ERP_ADMIN_PASSWORD) return;
  const adminId = String(process.env.ERP_ADMIN_ID).trim();
  const exists = db.prepare('SELECT id FROM users WHERE id = ?').get(adminId);
  if (!exists) {
    db.prepare(
      `INSERT INTO users (id, role, name, designation, email, department_id, program_id, status, password_hash, created_at)
       VALUES (?, 'admin', ?, 'System Administrator', ?, NULL, NULL, 'active', ?, ?)`
    ).run(
      adminId,
      String(process.env.ERP_ADMIN_NAME || 'ERP Administrator').trim(),
      String(process.env.ERP_ADMIN_EMAIL || 'admin@uttarauniversity.edu.bd').trim(),
      hashPwLocal(process.env.ERP_ADMIN_PASSWORD),
      new Date().toISOString()
    );
  }
}

function seedDemoAccounts(db) {
  if (process.env.ERP_SKIP_DEMO_SEED === '1') return;
  const demoPwHash = hashPwLocal('demo1234');
  const now = new Date().toISOString();

  runTx(db, () => {
    const insUser = db.prepare(
      `INSERT OR IGNORE INTO users
       (id, role, name, designation, email, phone, dob, department_id, program_id, student_id, batch, semester_label, passing_year, organization, waiver_percent, status, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
    );

    insUser.run('admin', 'admin', 'Demo ERP Administrator', 'System Administrator', 'admin.demo@uttarauniversity.edu.bd', '01700001000', '', null, null, '', '', '', '', 'Uttara University', 0, demoPwHash, now);
    insUser.run('FAC-CSE-01', 'faculty', 'Dr. Demo Faculty (CSE)', 'Associate Professor', 'faculty.demo@uttarauniversity.edu.bd', '01700001003', '', 8, null, '', '', '', '', 'Uttara University', 0, demoPwHash, now);
    insUser.run('2241081001', 'student', 'Demo Student (CSE)', '', 'student.demo@uttarauniversity.edu.bd', '01700001001', '2003-05-15', 8, 8, '', '64', 'Spring 2027', '', '', 25, demoPwHash, now);
    insUser.run('ALM-2024-001', 'alumni', 'Demo Alumni Graduate', 'Software Engineer', 'alumni.demo@uttarauniversity.edu.bd', '01700001002', '1999-08-20', 8, 8, '2201081001', '52', '', '2024', 'Tech Solutions BD', 0, demoPwHash, now);

    const cseCourses = db
      .prepare('SELECT code, title, credit FROM courses WHERE department_id = 8 ORDER BY id LIMIT 3')
      .all();
    const schedules = [
      ['Sun & Tue 10:00 AM - 11:30 AM', 'Room 402 (Academic Bldg)', '2027-04-20 10:00 AM'],
      ['Mon & Wed 11:45 AM - 01:15 PM', 'Lab 305 (CSE Lab)', '2027-04-22 10:00 AM'],
      ['Sun & Tue 02:00 PM - 03:30 PM', 'Room 508 (Academic Bldg)', '2027-04-24 02:00 PM'],
    ];

    const updCourse = db.prepare(
      `UPDATE courses
       SET faculty_id = ?,
           schedule = CASE WHEN schedule = '' THEN ? ELSE schedule END,
           room = CASE WHEN room = '' THEN ? ELSE room END,
           exam_date = CASE WHEN exam_date = '' THEN ? ELSE exam_date END
       WHERE department_id = 8 AND code = ?`
    );
    const insEnroll = db.prepare(
      `INSERT OR IGNORE INTO enrollments (id, student_id, course_code, semester, status, advisor_id, created_at)
       VALUES (?, '2241081001', ?, 'Spring 2027', 'approved', 'FAC-CSE-01', ?)`
    );
    const insAtt = db.prepare(
      `INSERT OR IGNORE INTO attendance (id, student_id, course_code, session_date, status)
       VALUES (?, '2241081001', ?, ?, ?)`
    );
    const insGrade = db.prepare(
      `INSERT OR IGNORE INTO grades
       (id, student_id, acyear, semid, semester_name, course_code, course_title, credit, quiz, midterm, final, total, letter, gp, published)
       VALUES (?, '2241081001', '2027', '1', 'Fall 2026', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );

    cseCourses.forEach((c, idx) => {
      const [sched, room, exam] = schedules[idx % schedules.length];
      updCourse.run('FAC-CSE-01', sched, room, exam, c.code);
      insEnroll.run(`ENR-DEMO-${idx + 1}`, c.code, now);
      insAtt.run(`ATT-DEMO-${idx + 1}-1`, c.code, '2027-02-01', 'present');
      insAtt.run(`ATT-DEMO-${idx + 1}-2`, c.code, '2027-02-04', 'present');
      const total = 84 - idx * 5;
      const { letter, gp } = scoreToGrade(total);
      insGrade.run(`GRD-DEMO-${idx + 1}`, c.code, c.title, Number(c.credit || 3), 17, 25, total - 42, total, letter, gp);
    });

    db.prepare(
      `INSERT OR IGNORE INTO ledger_items (id, student_id, semester, description, amount, type, item_date)
       VALUES ('LDG-DEMO-1', '2241081001', 'Spring 2027', 'Tuition & Semester Registration Fee (25% Waiver Applied)', 36000, 'charge', '2027-01-15')`
    ).run();
    db.prepare(
      `INSERT OR IGNORE INTO payments (trx_id, student_id, student_name, method, card_name, amount, fee, total_paid, payer, status, paid_at)
       VALUES ('TRX-DEMO-0001', '2241081001', 'Demo Student (CSE)', 'bKash', 'bKash Wallet', 15000, 0, 15000, '01700001001', 'COMPLETED', '2027-01-20T10:00:00.000Z')`
    ).run();
  });
}

export function initDb(customPath = null) {
  if (dbConn) return dbConn;
  const isVercel = Boolean(process.env.VERCEL);
  const resolvedCustom = customPath || process.env.ERP_DB_PATH || '';
  const targetPath = resolvedCustom || (isVercel ? '/tmp/erp.sqlite' : DEFAULT_DB_PATH);

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  if (isVercel && !resolvedCustom && !fs.existsSync(targetPath) && fs.existsSync(DEFAULT_DB_PATH)) {
    fs.copyFileSync(DEFAULT_DB_PATH, targetPath);
  }

  dbConn = new DatabaseSync(targetPath);
  dbConn.exec('PRAGMA journal_mode = WAL;');
  dbConn.exec('PRAGMA foreign_keys = ON;');
  const ddl = fs.readFileSync(SCHEMA_PATH, 'utf8');
  dbConn.exec(ddl);

  const deptCount = Number(dbConn.prepare('SELECT COUNT(*) AS c FROM departments').get().c);
  if (isVercel && deptCount > 0) {
    bootstrapEnvAdmin(dbConn);
  } else {
    syncReferenceData(dbConn);
  }
  seedDemoAccounts(dbConn);
  return dbConn;
}

export function getConn() {
  return dbConn || initDb();
}

export function closeDb() {
  if (dbConn) {
    dbConn.close();
    dbConn = null;
  }
}

export function getDbStats() {
  const db = getConn();
  const tables = [
    'departments',
    'programs',
    'fee_structures',
    'waiver_policies',
    'payment_methods',
    'courses',
    'faculty_directory',
    'notices',
    'users',
    'enrollments',
    'attendance',
    'grades',
    'ledger_items',
    'payments',
    'admissions',
    'convocations',
    'applications',
    'leave_requests',
    'alumni_requests',
  ];
  const counts = {};
  for (const t of tables) {
    counts[t] = db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get().c;
  }
  return counts;
}

// ============================================================================
// REFERENCE QUERIES
// ============================================================================

export function listDepartments() {
  return getConn().prepare('SELECT id, name FROM departments ORDER BY id').all();
}

export function getDepartmentById(id) {
  return getConn().prepare('SELECT id, name FROM departments WHERE id = ?').get(Number(id)) || null;
}

export function listPrograms(departmentId = null) {
  const db = getConn();
  if (departmentId !== null && departmentId !== undefined) {
    return db.prepare('SELECT * FROM programs WHERE department_id = ? ORDER BY id').all(Number(departmentId));
  }
  return db.prepare('SELECT * FROM programs ORDER BY id').all();
}

export function getProgramById(id) {
  return getConn().prepare('SELECT * FROM programs WHERE id = ?').get(Number(id)) || null;
}

export function getFeeStructure(programId) {
  const row = getConn()
    .prepare(
      `SELECT f.*, p.name AS programName
       FROM fee_structures f
       JOIN programs p ON p.id = f.program_id
       WHERE f.program_id = ?`
    )
    .get(Number(programId));
  if (!row) return null;
  return {
    programId: row.program_id,
    departmentId: row.department_id,
    programName: row.programName,
    durationText: row.duration_text,
    totalCredit: row.total_credit,
    perCreditFee: row.per_credit_fee,
    totalCost: row.total_cost,
    tuitionFees: row.tuition_fees,
    otherFees: row.other_fees,
  };
}

export function listWaiverPolicies(programId, policyType) {
  return getConn()
    .prepare('SELECT id, program_id, title, waiver_percentage FROM waiver_policies WHERE program_id = ? AND policy_type = ? ORDER BY waiver_percentage ASC, id ASC')
    .all(Number(programId), policyType)
    .map((r) => ({
      id: r.id,
      program_id: r.program_id,
      title: r.title,
      waiver_percentage: String(r.waiver_percentage),
    }));
}

export function getPaymentMethod(cardId) {
  return getConn().prepare('SELECT * FROM payment_methods WHERE card_id = ?').get(Number(cardId)) || null;
}

export function listPaymentMethods() {
  return getConn().prepare('SELECT * FROM payment_methods ORDER BY card_id').all();
}

export function listCourses({ departmentId = null, search = '', limit = 100 } = {}) {
  const db = getConn();
  const q = `%${String(search || '').trim().toLowerCase()}%`;
  if (departmentId && !search) {
    return db
      .prepare(
        `SELECT c.*, d.name AS departmentName
         FROM courses c
         JOIN departments d ON d.id = c.department_id
         WHERE c.department_id = ?
         ORDER BY c.code LIMIT ?`
      )
      .all(Number(departmentId), Number(limit));
  }
  return db
    .prepare(
      `SELECT c.*, d.name AS departmentName
       FROM courses c
       JOIN departments d ON d.id = c.department_id
       WHERE (LOWER(c.code) LIKE ? OR LOWER(c.title) LIKE ? OR LOWER(d.name) LIKE ?)
       ORDER BY c.department_id, c.code LIMIT ?`
    )
    .all(q, q, q, Number(limit));
}

export function getCourseByCode(code) {
  return (
    getConn()
      .prepare(
        `SELECT c.*, d.name AS departmentName
         FROM courses c
         JOIN departments d ON d.id = c.department_id
         WHERE c.code = ? LIMIT 1`
      )
      .get(String(code).trim()) || null
  );
}

export function listFacultyCourses(facultyId) {
  return getConn()
    .prepare(
      `SELECT c.*, d.name AS departmentName
       FROM courses c
       JOIN departments d ON d.id = c.department_id
       WHERE c.faculty_id = ?
       ORDER BY c.code`
    )
    .all(String(facultyId));
}

export function listFacultyDirectory({ search = '', limit = 60 } = {}) {
  const db = getConn();
  const q = `%${String(search || '').trim().toLowerCase()}%`;
  if (!search) {
    return db.prepare('SELECT * FROM faculty_directory ORDER BY emp_name LIMIT ?').all(Number(limit));
  }
  return db
    .prepare(
      `SELECT * FROM faculty_directory
       WHERE LOWER(emp_name) LIKE ? OR LOWER(designation) LIKE ? OR LOWER(email) LIKE ? OR LOWER(education) LIKE ?
       ORDER BY emp_name LIMIT ?`
    )
    .all(q, q, q, q, Number(limit));
}

export function listNotices(limit = 15) {
  return getConn().prepare('SELECT * FROM notices ORDER BY published_at DESC LIMIT ?').all(Number(limit));
}

// ============================================================================
// USER QUERIES & MUTATIONS
// ============================================================================

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    name: row.name,
    designation: row.designation,
    email: row.email,
    phone: row.phone,
    dob: row.dob,
    departmentId: row.department_id || 0,
    departmentName: row.departmentName || (row.role === 'admin' ? 'Administration' : ''),
    programId: row.program_id || 0,
    programName: row.programName || '',
    studentId: row.student_id,
    batch: row.batch,
    semesterLabel: row.semester_label,
    passingYear: row.passing_year,
    district: row.district,
    occupationType: row.occupation_type,
    organization: row.organization,
    linkedin: row.linkedin,
    awards: row.awards,
    bloodGroup: row.blood_group,
    address: row.address,
    guardianName: row.guardian_name,
    guardianPhone: row.guardian_phone,
    waiverPercent: row.waiver_percent,
    status: row.status,
    passwordHash: row.password_hash,
    createdAt: row.created_at,
  };
}

const USER_SELECT = `
  SELECT u.*, d.name AS departmentName, p.name AS programName
  FROM users u
  LEFT JOIN departments d ON d.id = u.department_id
  LEFT JOIN programs p ON p.id = u.program_id
`;

export function findUserById(id) {
  const row = getConn().prepare(`${USER_SELECT} WHERE LOWER(u.id) = LOWER(?)`).get(String(id || '').trim());
  return mapUser(row);
}

export function findUserByAlumniOrStudentId(id) {
  const row = getConn()
    .prepare(`${USER_SELECT} WHERE u.role = 'alumni' AND (LOWER(u.id) = LOWER(?) OR u.student_id = ?)`)
    .get(String(id || '').trim(), String(id || '').trim());
  return mapUser(row);
}

export function listUsersByRole(role, search = '') {
  const q = `%${String(search || '').trim().toLowerCase()}%`;
  const rows = getConn()
    .prepare(
      `${USER_SELECT}
       WHERE u.role = ?
       AND (LOWER(u.id) LIKE ? OR LOWER(u.name) LIKE ? OR LOWER(COALESCE(p.name,'')) LIKE ?)
       ORDER BY u.created_at DESC`
    )
    .all(role, q, q, q);
  return rows.map(mapUser);
}

export function countUsers(role = null) {
  if (role) return getConn().prepare('SELECT COUNT(*) AS c FROM users WHERE role = ?').get(role).c;
  return getConn().prepare('SELECT COUNT(*) AS c FROM users').get().c;
}

export function hasAnyAdmin() {
  return countUsers('admin') > 0;
}

export function createUser(u) {
  const db = getConn();
  const deptId = u.departmentId && Number(u.departmentId) > 0 ? Number(u.departmentId) : null;
  const progId = u.programId && Number(u.programId) > 0 ? Number(u.programId) : null;
  db.prepare(
    `INSERT INTO users
     (id, role, name, designation, email, phone, dob, department_id, program_id, student_id, batch, semester_label,
      passing_year, district, occupation_type, organization, linkedin, awards, blood_group, address, guardian_name, guardian_phone, waiver_percent, status, password_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    u.id,
    u.role,
    u.name,
    u.designation || '',
    u.email,
    u.phone || '',
    u.dob || '',
    deptId,
    progId,
    u.studentId || '',
    u.batch || '',
    u.semesterLabel || '',
    u.passingYear || '',
    u.district || '',
    u.occupationType || '',
    u.organization || '',
    u.linkedin || '',
    u.awards || '',
    u.bloodGroup || '',
    u.address || '',
    u.guardianName || '',
    u.guardianPhone || '',
    Number(u.waiverPercent || 0),
    u.status || 'active',
    u.passwordHash,
    u.createdAt || new Date().toISOString()
  );
  return findUserById(u.id);
}

export function updateUserPassword(id, passwordHash) {
  getConn().prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, id);
}

export function updateStudentProfile(id, fields) {
  getConn()
    .prepare(
      `UPDATE users SET phone = ?, email = ?, address = ?, guardian_name = ?, guardian_phone = ? WHERE id = ?`
    )
    .run(fields.phone, fields.email, fields.address, fields.guardianName, fields.guardianPhone, id);
}

export function updateAlumniProfile(id, fields) {
  getConn()
    .prepare(`UPDATE users SET organization = ?, designation = ?, phone = ?, linkedin = ? WHERE id = ?`)
    .run(fields.organization, fields.designation, fields.phone, fields.linkedin, id);
}

// ============================================================================
// OPERATIONAL QUERIES & TRANSACTIONS
// ============================================================================

export function listAdmissions() {
  return getConn()
    .prepare(
      `SELECT a.*, d.name AS departmentName, p.name AS programName
       FROM admissions a
       JOIN departments d ON d.id = a.department_id
       JOIN programs p ON p.id = a.program_id
       ORDER BY a.submitted_at DESC`
    )
    .all()
    .map((r) => ({
      trackingId: r.tracking_id,
      admissionYear: r.admission_year,
      semesterId: r.semester_id,
      departmentId: r.department_id,
      departmentName: r.departmentName,
      programId: r.program_id,
      programName: r.programName,
      name: r.name,
      phone: r.phone,
      email: r.email,
      sourceId: r.source_id,
      assistedBy: r.assisted_by,
      ssc: r.ssc,
      hsc: r.hsc,
      honors: r.honors,
      status: r.status,
      provisionedStudentId: r.provisioned_student_id,
      submittedAt: r.submitted_at,
    }));
}

export function getAdmissionByTrackingId(trackingId) {
  const r = getConn()
    .prepare(
      `SELECT a.*, d.name AS departmentName, p.name AS programName
       FROM admissions a
       JOIN departments d ON d.id = a.department_id
       JOIN programs p ON p.id = a.program_id
       WHERE a.tracking_id = ?`
    )
    .get(trackingId);
  if (!r) return null;
  return {
    trackingId: r.tracking_id,
    admissionYear: r.admission_year,
    semesterId: r.semester_id,
    departmentId: r.department_id,
    departmentName: r.departmentName,
    programId: r.program_id,
    programName: r.programName,
    name: r.name,
    phone: r.phone,
    email: r.email,
    sourceId: r.source_id,
    assistedBy: r.assisted_by,
    ssc: r.ssc,
    hsc: r.hsc,
    honors: r.honors,
    status: r.status,
    provisionedStudentId: r.provisioned_student_id,
    submittedAt: r.submitted_at,
  };
}

export function createAdmission(rec) {
  const db = getConn();
  const count = db.prepare('SELECT COUNT(*) AS c FROM admissions').get().c;
  const trackingId = `ADM-2027-${String(1001 + count)}`;
  db.prepare(
    `INSERT INTO admissions
     (tracking_id, admission_year, semester_id, department_id, program_id, name, phone, email, source_id, assisted_by, ssc, hsc, honors, status, submitted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  ).run(
    trackingId,
    rec.admissionYear,
    rec.semesterId,
    Number(rec.departmentId),
    Number(rec.programId),
    rec.name,
    rec.phone,
    rec.email,
    rec.sourceId || 'Website',
    rec.assistedBy || '',
    rec.ssc || '',
    rec.hsc || '',
    rec.honors || '',
    new Date().toISOString()
  );
  return getAdmissionByTrackingId(trackingId);
}

export function decideAdmissionAndProvisionStudent(trackingId, decision) {
  const db = getConn();
  return runTx(db, () => {
    const adm = getAdmissionByTrackingId(trackingId);
    if (!adm) return null;
    if (decision !== 'approved') {
      db.prepare(`UPDATE admissions SET status = 'rejected' WHERE tracking_id = ?`).run(trackingId);
      return { decision: 'rejected', trackingId };
    }
    if (adm.provisionedStudentId) {
      return { decision: 'approved', trackingId, studentId: adm.provisionedStudentId };
    }
    const studentCount = countUsers('student') + 1;
    const newId = `271${String(adm.departmentId).padStart(2, '0')}1${String(studentCount).padStart(3, '0')}`;
    const initialPassword = crypto.randomBytes(4).toString('hex');

    createUser({
      id: newId,
      role: 'student',
      name: adm.name,
      email: adm.email,
      phone: adm.phone,
      dob: '',
      departmentId: adm.departmentId,
      programId: adm.programId,
      batch: String(adm.admissionYear || '2027'),
      semesterLabel: `${adm.semesterId || 'Spring'} ${adm.admissionYear || '2027'}`,
      waiverPercent: 0,
      status: 'active',
      passwordHash: hashPwLocal(initialPassword),
    });

    db.prepare(`UPDATE admissions SET status = 'approved', provisioned_student_id = ? WHERE tracking_id = ?`).run(newId, trackingId);

    const fee = getFeeStructure(adm.programId);
    const initialCharge = fee ? Math.round(fee.totalCost / (parseInt(fee.durationText, 10) || 12)) : 0;
    if (initialCharge > 0) {
      createLedgerItem({
        studentId: newId,
        semester: `${adm.semesterId || 'Spring'} ${adm.admissionYear || '2027'}`,
        description: `${adm.programName} Estimated Semester Fee`,
        amount: initialCharge,
        type: 'charge',
      });
    }
    return { decision: 'approved', trackingId, studentId: newId, initialPassword };
  });
}

export function listEnrollmentsByStudent(studentId) {
  return getConn()
    .prepare(
      `SELECT e.*, c.title AS courseTitle, c.credit AS courseCredit, c.schedule, c.room, c.exam_date AS examDate
       FROM enrollments e
       LEFT JOIN courses c ON c.code = e.course_code
       WHERE e.student_id = ?
       GROUP BY e.id
       ORDER BY e.created_at DESC`
    )
    .all(studentId)
    .map((r) => ({
      id: r.id,
      studentId: r.student_id,
      courseCode: r.course_code,
      semester: r.semester,
      status: r.status,
      advisorId: r.advisor_id,
      course: {
        code: r.course_code,
        title: r.courseTitle || r.course_code,
        credit: r.courseCredit || 3,
        schedule: r.schedule || '',
        room: r.room || '',
        examDate: r.examDate || '',
      },
    }));
}

export function listEnrollmentsByCourse(courseCode, onlyApproved = false) {
  const sql = `
    SELECT e.*, u.name AS studentName, u.batch
    FROM enrollments e
    JOIN users u ON u.id = e.student_id
    WHERE e.course_code = ? ${onlyApproved ? "AND e.status = 'approved'" : ''}
    ORDER BY e.student_id`;
  return getConn().prepare(sql).all(courseCode).map((r) => ({
    id: r.id,
    studentId: r.student_id,
    studentName: r.studentName,
    batch: r.batch,
    courseCode: r.course_code,
    semester: r.semester,
    status: r.status,
  }));
}

export function listEnrollmentsForFaculty(facultyId) {
  const courses = listFacultyCourses(facultyId);
  if (!courses.length) return [];
  const codes = new Set(courses.map((c) => c.code));
  const rows = getConn()
    .prepare(
      `SELECT e.*, u.name AS studentName
       FROM enrollments e
       JOIN users u ON u.id = e.student_id
       ORDER BY e.created_at DESC`
    )
    .all();
  return rows
    .filter((r) => codes.has(r.course_code))
    .map((r) => ({
      id: r.id,
      studentId: r.student_id,
      studentName: r.studentName,
      courseCode: r.course_code,
      status: r.status,
    }));
}

export function createEnrollment({ studentId, courseCode, semester = 'Spring 2027', advisorId = null }) {
  const id = `ENR-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  getConn()
    .prepare(
      `INSERT INTO enrollments (id, student_id, course_code, semester, status, advisor_id, created_at)
       VALUES (?, ?, ?, ?, 'pending', ?, ?)`
    )
    .run(id, studentId, courseCode, semester, advisorId || null, new Date().toISOString());
}

export function dropEnrollment(studentId, courseCode) {
  getConn().prepare('DELETE FROM enrollments WHERE student_id = ? AND course_code = ?').run(studentId, courseCode);
}

export function updateEnrollmentStatus(enrollmentId, status) {
  getConn().prepare('UPDATE enrollments SET status = ? WHERE id = ?').run(status, enrollmentId);
}

export function listAttendanceByCourseDate(courseCode, date) {
  return getConn()
    .prepare('SELECT * FROM attendance WHERE course_code = ? AND session_date = ?')
    .all(courseCode, date);
}

export function upsertAttendance({ studentId, courseCode, date, status }) {
  const db = getConn();
  const cleanStatus = status === 'absent' ? 'absent' : 'present';
  db.prepare(
    `INSERT INTO attendance (id, student_id, course_code, session_date, status)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(student_id, course_code, session_date) DO UPDATE SET status = excluded.status`
  ).run(`ATT-${Date.now()}-${studentId}`, studentId, courseCode, date, cleanStatus);
}

export function listGradesByStudent(studentId, { acyear = '', semid = '', includeDraft = false } = {}) {
  const db = getConn();
  let sql = 'SELECT * FROM grades WHERE student_id = ?';
  const params = [studentId];
  if (!includeDraft) sql += ' AND published = 1';
  if (acyear) {
    sql += ' AND acyear = ?';
    params.push(acyear);
  }
  if (semid) {
    sql += ' AND semid = ?';
    params.push(semid);
  }
  sql += ' ORDER BY acyear, semid, course_code';
  return db.prepare(sql).all(...params).map(mapGradeRow);
}

export function listAllGrades(limit = 50) {
  return getConn().prepare('SELECT * FROM grades ORDER BY acyear DESC, semid DESC, course_code LIMIT ?').all(limit).map(mapGradeRow);
}

function mapGradeRow(r) {
  return {
    id: r.id,
    studentId: r.student_id,
    acyear: r.acyear,
    semid: r.semid,
    semesterName: r.semester_name,
    courseCode: r.course_code,
    courseTitle: r.course_title,
    credit: r.credit,
    quiz: r.quiz,
    midterm: r.midterm,
    final: r.final,
    total: r.total,
    letter: r.letter,
    gp: r.gp,
    published: r.published === 1,
  };
}

export function upsertGrade(g) {
  getConn()
    .prepare(
      `INSERT INTO grades
       (id, student_id, acyear, semid, semester_name, course_code, course_title, credit, quiz, midterm, final, total, letter, gp, published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(student_id, course_code, acyear, semid)
       DO UPDATE SET quiz=excluded.quiz, midterm=excluded.midterm, final=excluded.final, total=excluded.total, letter=excluded.letter, gp=excluded.gp, published=excluded.published`
    )
    .run(
      g.id || `GRD-${Date.now()}-${g.studentId}`,
      g.studentId,
      g.acyear,
      g.semid,
      g.semesterName,
      g.courseCode,
      g.courseTitle,
      g.credit,
      g.quiz,
      g.midterm,
      g.final,
      g.total,
      g.letter,
      g.gp,
      g.published === false ? 0 : 1
    );
}

export function publishAllGrades() {
  getConn().prepare('UPDATE grades SET published = 1').run();
}

export function listLedgerItemsByStudent(studentId) {
  return getConn()
    .prepare('SELECT * FROM ledger_items WHERE student_id = ? ORDER BY item_date DESC')
    .all(studentId)
    .map((r) => ({
      id: r.id,
      studentId: r.student_id,
      semester: r.semester,
      description: r.description,
      amount: r.amount,
      type: r.type,
      date: r.item_date,
    }));
}

export function createLedgerItem({ studentId, semester, description, amount, type = 'charge', date = null }) {
  getConn()
    .prepare(
      `INSERT INTO ledger_items (id, student_id, semester, description, amount, type, item_date)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      `LDG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      studentId,
      semester,
      description,
      Number(amount),
      type,
      date || new Date().toISOString().slice(0, 10)
    );
}

export function recomputeStudentLedger(studentId) {
  const db = getConn();
  const charges = db.prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM ledger_items WHERE student_id = ? AND type = 'charge'").get(studentId).s;
  const credits = db.prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM ledger_items WHERE student_id = ? AND type = 'credit'").get(studentId).s;
  const paid = db.prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM payments WHERE student_id = ? AND status = 'COMPLETED'").get(studentId).s;
  const totalCharged = Math.max(0, charges - credits);
  const totalDue = Math.max(0, totalCharged - paid);
  return { totalCharged, totalPaid: paid, totalDue };
}

export function listPayments(studentId = null) {
  const db = getConn();
  const rows = studentId
    ? db.prepare('SELECT * FROM payments WHERE student_id = ? ORDER BY paid_at DESC').all(studentId)
    : db.prepare('SELECT * FROM payments ORDER BY paid_at DESC').all();
  return rows.map((r) => ({
    trxId: r.trx_id,
    studentId: r.student_id,
    studentName: r.student_name,
    method: r.method,
    cardName: r.card_name,
    amount: r.amount,
    fee: r.fee,
    totalPaid: r.total_paid,
    payer: r.payer,
    status: r.status,
    paidAt: r.paid_at,
  }));
}

export function getPaymentByTrxId(trxId) {
  const r = getConn().prepare('SELECT * FROM payments WHERE trx_id = ?').get(trxId);
  if (!r) return null;
  return {
    trxId: r.trx_id,
    studentId: r.student_id,
    studentName: r.student_name,
    method: r.method,
    cardName: r.card_name,
    amount: r.amount,
    fee: r.fee,
    totalPaid: r.total_paid,
    payer: r.payer,
    status: r.status,
    paidAt: r.paid_at,
  };
}

export function createPayment(p) {
  getConn()
    .prepare(
      `INSERT INTO payments (trx_id, student_id, student_name, method, card_name, amount, fee, total_paid, payer, status, paid_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      p.trxId,
      p.studentId,
      p.studentName,
      p.method,
      p.cardName,
      p.amount,
      p.fee,
      p.totalPaid,
      p.payer || '',
      p.status || 'COMPLETED',
      p.paidAt || new Date().toISOString()
    );
  return getPaymentByTrxId(p.trxId);
}

export function listConvocations() {
  return getConn()
    .prepare('SELECT * FROM convocations ORDER BY registered_at DESC')
    .all()
    .map(mapConvocationRow);
}

export function findConvocation({ studentId, dob = '', convoid = '' }) {
  const db = getConn();
  let sql = 'SELECT * FROM convocations WHERE student_id = ?';
  const params = [studentId];
  if (dob) {
    sql += ' AND dob = ?';
    params.push(dob);
  }
  if (convoid) {
    sql += ' AND convoid = ?';
    params.push(convoid);
  }
  const r = db.prepare(sql).get(...params);
  return r ? mapConvocationRow(r) : null;
}

function mapConvocationRow(r) {
  return {
    regId: r.reg_id,
    studentId: r.student_id,
    studentName: r.student_name,
    dob: r.dob,
    departmentName: r.department_name,
    programName: r.program_name,
    convoid: r.convoid,
    convocationName: r.convocation_name,
    cgpa: r.cgpa,
    gownSize: r.gown_size,
    guests: r.guests,
    paymentStatus: r.payment_status,
    venue: r.venue,
    registeredAt: r.registered_at,
  };
}

export function createConvocation(c) {
  const db = getConn();
  const count = db.prepare('SELECT COUNT(*) AS c FROM convocations').get().c;
  const regId = `CONVO-${c.convoid}-${1001 + count}`;
  db.prepare(
    `INSERT INTO convocations
     (reg_id, student_id, student_name, dob, department_name, program_name, convoid, convocation_name, cgpa, gown_size, guests, payment_status, venue, registered_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    regId,
    c.studentId,
    c.studentName,
    c.dob || '',
    c.departmentName || '',
    c.programName || '',
    c.convoid,
    c.convocationName || '9th Convocation',
    c.cgpa || '0.00',
    c.gownSize || 'M',
    Number(c.guests || 0),
    c.paymentStatus || 'Registered',
    c.venue || 'Dhaka',
    new Date().toISOString()
  );
  return findConvocation({ studentId: c.studentId, convoid: c.convoid });
}

export function listApplications(studentId = null) {
  const rows = studentId
    ? getConn().prepare('SELECT * FROM applications WHERE student_id = ? ORDER BY created_at DESC').all(studentId)
    : getConn().prepare('SELECT * FROM applications ORDER BY created_at DESC').all();
  return rows.map((r) => ({
    id: r.id,
    studentId: r.student_id,
    studentName: r.student_name,
    type: r.type,
    subject: r.subject,
    details: r.details,
    status: r.status,
    remarks: r.remarks,
    createdAt: r.created_at,
  }));
}

export function createApplication({ studentId, studentName, type, subject, details }) {
  const db = getConn();
  const count = db.prepare('SELECT COUNT(*) AS c FROM applications').get().c;
  const id = `APP-2027-${101 + count}`;
  db.prepare(
    `INSERT INTO applications (id, student_id, student_name, type, subject, details, status, remarks, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', '', ?)`
  ).run(id, studentId, studentName, type, subject, details, new Date().toISOString());
}

export function decideApplication(id, decision) {
  const status = decision === 'approved' ? 'approved' : 'rejected';
  const remarks = status === 'approved' ? 'Processed by Registrar Office.' : 'Denied after review.';
  getConn().prepare('UPDATE applications SET status = ?, remarks = ? WHERE id = ?').run(status, remarks, id);
}

export function listLeaveRequests(facultyId = null) {
  const rows = facultyId
    ? getConn().prepare('SELECT * FROM leave_requests WHERE faculty_id = ? ORDER BY created_at DESC').all(facultyId)
    : getConn().prepare('SELECT * FROM leave_requests ORDER BY created_at DESC').all();
  return rows.map((r) => ({
    id: r.id,
    facultyId: r.faculty_id,
    facultyName: r.faculty_name,
    leaveType: r.leave_type,
    fromDate: r.from_date,
    toDate: r.to_date,
    reason: r.reason,
    status: r.status,
    createdAt: r.created_at,
  }));
}

export function createLeaveRequest({ facultyId, facultyName, leaveType, fromDate, toDate, reason }) {
  const db = getConn();
  const count = db.prepare('SELECT COUNT(*) AS c FROM leave_requests').get().c;
  db.prepare(
    `INSERT INTO leave_requests (id, faculty_id, faculty_name, leave_type, from_date, to_date, reason, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  ).run(`LV-2027-${count + 1}`, facultyId, facultyName, leaveType, fromDate, toDate, reason, new Date().toISOString());
}

export function listAlumniRequests(alumniId = null) {
  const rows = alumniId
    ? getConn().prepare('SELECT * FROM alumni_requests WHERE alumni_id = ? ORDER BY created_at DESC').all(alumniId)
    : getConn().prepare('SELECT * FROM alumni_requests ORDER BY created_at DESC').all();
  return rows.map((r) => ({
    id: r.id,
    alumniId: r.alumni_id,
    alumniName: r.alumni_name,
    requestType: r.request_type,
    notes: r.notes,
    status: r.status,
    createdAt: r.created_at,
  }));
}

export function createAlumniRequest({ alumniId, alumniName, requestType, notes }) {
  const db = getConn();
  const count = db.prepare('SELECT COUNT(*) AS c FROM alumni_requests').get().c;
  db.prepare(
    `INSERT INTO alumni_requests (id, alumni_id, alumni_name, request_type, notes, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?)`
  ).run(`ALR-2027-${count + 1}`, alumniId, alumniName, requestType, notes, new Date().toISOString());
}

export function getStudentSummary(studentId) {
  const student = findUserById(studentId);
  if (!student || student.role !== 'student') return null;

  const studentGrades = listGradesByStudent(studentId, { includeDraft: false });
  const { gpa: cgpa, totalCredits: earnedCredits } = computeGpa(studentGrades);

  const db = getConn();
  const enrollments = listEnrollmentsByStudent(studentId);
  const attStmt = db.prepare('SELECT status FROM attendance WHERE student_id = ? AND course_code = ?');
  const enrolledCourses = enrollments.map((e) => {
    const attRows = attStmt.all(studentId, e.courseCode);
    const presentCount = attRows.filter((a) => a.status === 'present').length;
    const totalSessions = attRows.length;
    const attendancePct = totalSessions > 0 ? Math.round((presentCount / totalSessions) * 100) : 100;
    return { ...e, presentCount, totalSessions, attendancePct };
  });

  const allAtt = db.prepare('SELECT status FROM attendance WHERE student_id = ?').all(studentId);
  const overallAttendancePct = allAtt.length
    ? Math.round((allAtt.filter((a) => a.status === 'present').length / allAtt.length) * 100)
    : 100;

  const ledger = recomputeStudentLedger(studentId);
  return {
    student,
    cgpa,
    earnedCredits,
    enrolledCourses,
    overallAttendancePct,
    ledger,
    grades: studentGrades,
  };
}
