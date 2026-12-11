PRAGMA foreign_keys = ON;

-- ============================================================================
-- 1. REFERENCE / REAL SYNCED CATALOG TABLES (8 tables)
-- ============================================================================

CREATE TABLE IF NOT EXISTS departments (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS programs (
  id INTEGER PRIMARY KEY,
  department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  school_id INTEGER,
  program_type_id INTEGER,
  name TEXT NOT NULL,
  short_name TEXT,
  degree_name TEXT,
  program_code TEXT,
  ugc_code TEXT,
  duration INTEGER,
  tri_duration INTEGER,
  status INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS fee_structures (
  program_id INTEGER PRIMARY KEY REFERENCES programs(id) ON DELETE CASCADE,
  department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  duration_text TEXT NOT NULL,
  total_credit REAL NOT NULL,
  per_credit_fee REAL NOT NULL,
  total_cost REAL NOT NULL,
  tuition_fees REAL NOT NULL,
  other_fees REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS waiver_policies (
  id INTEGER NOT NULL,
  program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  policy_type TEXT NOT NULL CHECK (policy_type IN ('result', 'additional')),
  title TEXT NOT NULL,
  waiver_percentage REAL NOT NULL,
  PRIMARY KEY (id, program_id, policy_type)
);

CREATE TABLE IF NOT EXISTS payment_methods (
  card_id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  processing_fee_label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  credit REAL NOT NULL DEFAULT 3,
  department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  department_slug TEXT,
  faculty_id TEXT DEFAULT '',
  section TEXT DEFAULT 'A',
  schedule TEXT DEFAULT '',
  room TEXT DEFAULT '',
  exam_date TEXT DEFAULT '',
  UNIQUE (department_id, code)
);

CREATE TABLE IF NOT EXISTS faculty_directory (
  emp_id TEXT PRIMARY KEY,
  encrypted_id TEXT,
  emp_name TEXT NOT NULL,
  designation TEXT,
  education TEXT,
  institute1 TEXT,
  institute2 TEXT,
  email TEXT,
  office_ext TEXT,
  emp_img TEXT,
  dept_code INTEGER,
  school_code INTEGER
);

CREATE TABLE IF NOT EXISTS notices (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  published_at TEXT,
  slug TEXT,
  link_path TEXT
);

-- ============================================================================
-- 2. OPERATIONAL TABLES (11 tables, initialized completely empty)
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('admin', 'student', 'faculty', 'alumni')),
  name TEXT NOT NULL,
  designation TEXT DEFAULT '',
  email TEXT NOT NULL,
  phone TEXT DEFAULT '',
  dob TEXT DEFAULT '',
  department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
  program_id INTEGER REFERENCES programs(id) ON DELETE SET NULL,
  student_id TEXT DEFAULT '',
  batch TEXT DEFAULT '',
  semester_label TEXT DEFAULT '',
  passing_year TEXT DEFAULT '',
  district TEXT DEFAULT '',
  occupation_type TEXT DEFAULT '',
  organization TEXT DEFAULT '',
  linkedin TEXT DEFAULT '',
  awards TEXT DEFAULT '',
  blood_group TEXT DEFAULT '',
  address TEXT DEFAULT '',
  guardian_name TEXT DEFAULT '',
  guardian_phone TEXT DEFAULT '',
  waiver_percent REAL DEFAULT 0,
  status TEXT DEFAULT 'active',
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS enrollments (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_code TEXT NOT NULL,
  semester TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  advisor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  UNIQUE (student_id, course_code, semester)
);

CREATE TABLE IF NOT EXISTS attendance (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_code TEXT NOT NULL,
  session_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent')),
  UNIQUE (student_id, course_code, session_date)
);

CREATE TABLE IF NOT EXISTS grades (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  acyear TEXT NOT NULL,
  semid TEXT NOT NULL,
  semester_name TEXT NOT NULL,
  course_code TEXT NOT NULL,
  course_title TEXT NOT NULL,
  credit REAL NOT NULL,
  quiz REAL NOT NULL DEFAULT 0,
  midterm REAL NOT NULL DEFAULT 0,
  final REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  letter TEXT NOT NULL,
  gp REAL NOT NULL,
  published INTEGER NOT NULL DEFAULT 1 CHECK (published IN (0, 1)),
  UNIQUE (student_id, course_code, acyear, semid)
);

CREATE TABLE IF NOT EXISTS ledger_items (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  semester TEXT NOT NULL,
  description TEXT NOT NULL,
  amount REAL NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('charge', 'credit')),
  item_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  trx_id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  method TEXT NOT NULL,
  card_name TEXT NOT NULL,
  amount REAL NOT NULL,
  fee REAL NOT NULL DEFAULT 0,
  total_paid REAL NOT NULL,
  payer TEXT DEFAULT '',
  status TEXT NOT NULL,
  paid_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admissions (
  tracking_id TEXT PRIMARY KEY,
  admission_year TEXT NOT NULL,
  semester_id TEXT NOT NULL,
  department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  source_id TEXT DEFAULT '',
  assisted_by TEXT DEFAULT '',
  ssc TEXT DEFAULT '',
  hsc TEXT DEFAULT '',
  honors TEXT DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  provisioned_student_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  submitted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS convocations (
  reg_id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  dob TEXT DEFAULT '',
  department_name TEXT DEFAULT '',
  program_name TEXT DEFAULT '',
  convoid TEXT NOT NULL,
  convocation_name TEXT NOT NULL,
  cgpa TEXT DEFAULT '',
  gown_size TEXT DEFAULT 'M',
  guests INTEGER DEFAULT 0,
  payment_status TEXT DEFAULT '',
  venue TEXT DEFAULT '',
  registered_at TEXT NOT NULL,
  UNIQUE (student_id, convoid)
);

CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  type TEXT NOT NULL,
  subject TEXT NOT NULL,
  details TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  remarks TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id TEXT PRIMARY KEY,
  faculty_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  faculty_name TEXT NOT NULL,
  leave_type TEXT NOT NULL,
  from_date TEXT NOT NULL,
  to_date TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alumni_requests (
  id TEXT PRIMARY KEY,
  alumni_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alumni_name TEXT NOT NULL,
  request_type TEXT NOT NULL,
  notes TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL
);

-- ============================================================================
-- 3. INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_programs_dept ON programs(department_id);
CREATE INDEX IF NOT EXISTS idx_courses_dept ON courses(department_id);
CREATE INDEX IF NOT EXISTS idx_courses_code ON courses(code);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_enrollments_student ON enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_course ON enrollments(course_code);
CREATE INDEX IF NOT EXISTS idx_grades_student_sem ON grades(student_id, acyear, semid);
CREATE INDEX IF NOT EXISTS idx_ledger_student ON ledger_items(student_id);
CREATE INDEX IF NOT EXISTS idx_payments_student ON payments(student_id);
