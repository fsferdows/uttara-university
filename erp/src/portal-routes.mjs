import crypto from 'node:crypto';
import express from 'express';
import { hashPassword, requireRole } from './auth.mjs';
import {
  computeGpa,
  countUsers,
  createAlumniRequest,
  createApplication,
  createConvocation,
  createEnrollment,
  createLeaveRequest,
  createPayment,
  createUser,
  decideAdmissionAndProvisionStudent,
  decideApplication,
  dropEnrollment,
  findUserById,
  getCourseByCode,
  getDepartmentById,
  getProgramById,
  getStudentSummary,
  listAdmissions,
  listAllGrades,
  listAlumniRequests,
  listApplications,
  listAttendanceByCourseDate,
  listConvocations,
  listCourses,
  listEnrollmentsByCourse,
  listEnrollmentsByStudent,
  listEnrollmentsForFaculty,
  listFacultyCourses,
  listFacultyDirectory,
  listGradesByStudent,
  listLeaveRequests,
  listLedgerItemsByStudent,
  listNotices,
  listPayments,
  listPrograms,
  listDepartments,
  listUsersByRole,
  publishAllGrades,
  recomputeStudentLedger,
  scoreToGrade,
  updateAlumniProfile,
  updateEnrollmentStatus,
  updateStudentProfile,
  upsertAttendance,
  upsertGrade,
} from './db.mjs';
import { escapeHtml, formatMoney, renderPortalLayout } from './portal-views.mjs';

function popFlash(req) {
  const msg = req.query.msg ? String(req.query.msg) : '';
  const err = req.query.err ? String(req.query.err) : '';
  if (err) return { type: 'danger', message: err };
  if (msg) return { type: 'success', message: msg };
  return null;
}

export function createPortalRouter() {
  const router = express.Router();

  router.use('/portal', requireRole('student', 'faculty', 'admin', 'alumni'));

  // ---------------------------------------------------------------------------
  // SHARED DASHBOARD (/portal/dashboard)
  // ---------------------------------------------------------------------------
  router.get('/portal/dashboard', (req, res) => {
    const u = req.user;
    const flash = popFlash(req);

    if (u.role === 'student') {
      const sum = getStudentSummary(u.id);
      const notices = listNotices(5);
      const courseRows = sum.enrolledCourses
        .map(
          (e) => `<tr>
            <td class="fw-bold">${escapeHtml(e.courseCode)}</td>
            <td>${escapeHtml(e.course.title)}</td>
            <td>${e.course.credit || 3}</td>
            <td>${escapeHtml(e.course.schedule)}</td>
            <td><span class="badge ${e.status === 'approved' ? 'bg-success' : 'bg-warning text-dark'}">${escapeHtml(e.status)}</span></td>
          </tr>`
        )
        .join('');

      const noticeRows = notices
        .map(
          (n) => `<li class="list-group-item d-flex justify-content-between align-items-center">
            <span>${escapeHtml(n.title)}</span>
            <span class="badge bg-light text-dark">${escapeHtml(String(n.published_at || '').slice(0, 10))}</span>
          </li>`
        )
        .join('');

      return res.send(
        renderPortalLayout({
          user: u,
          title: 'Student Dashboard',
          activePath: '/portal/dashboard',
          flash,
          bodyHtml: `
            <div class="row g-3 mb-4">
              <div class="col-md-3"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Cumulative CGPA</div><div class="fs-3 fw-bold text-primary">${sum.cgpa.toFixed(2)}</div><div class="small text-muted">${sum.earnedCredits} Credits Earned</div></div></div></div>
              <div class="col-md-3"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Current Semester</div><div class="fs-4 fw-bold text-dark">${escapeHtml(u.semesterLabel || 'Spring 2027')}</div><div class="small text-muted">${sum.enrolledCourses.length} Enrolled Courses</div></div></div></div>
              <div class="col-md-3"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Attendance Rate</div><div class="fs-3 fw-bold text-success">${sum.overallAttendancePct}%</div><div class="small text-muted">Min 75% required</div></div></div></div>
              <div class="col-md-3"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Outstanding Due</div><div class="fs-3 fw-bold ${sum.ledger.totalDue > 0 ? 'text-danger' : 'text-success'}">BDT ${formatMoney(sum.ledger.totalDue)}</div><div class="small"><a href="/online-payment">Pay Online</a></div></div></div></div>
            </div>
            <div class="row g-3">
              <div class="col-lg-8">
                <div class="card">
                  <div class="card-body pt-3">
                    <div class="d-flex justify-content-between align-items-center mb-3">
                      <h5 class="card-title mb-0 p-0">Spring 2027 Registered Courses</h5>
                      <a href="/portal/registration" class="btn btn-sm btn-outline-primary">Manage Advising</a>
                    </div>
                    <div class="table-responsive">
                      <table class="table table-sm table-hover align-middle">
                        <thead class="table-light"><tr><th>Code</th><th>Title</th><th>Cr</th><th>Schedule</th><th>Status</th></tr></thead>
                        <tbody>${courseRows || '<tr><td colspan="5" class="text-muted text-center">No courses enrolled yet.</td></tr>'}</tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
              <div class="col-lg-4">
                <div class="card">
                  <div class="card-body pt-3">
                    <h5 class="card-title mb-2 p-0">University Notices</h5>
                    <ul class="list-group list-group-flush">${noticeRows}</ul>
                  </div>
                </div>
              </div>
            </div>`,
        })
      );
    }

    if (u.role === 'faculty') {
      const myCourses = listFacultyCourses(u.id);
      const myEnrollments = listEnrollmentsForFaculty(u.id);
      const pendingAdvising = myEnrollments.filter((e) => e.status === 'pending');
      const totalStudents = new Set(myEnrollments.map((e) => e.studentId)).size;

      return res.send(
        renderPortalLayout({
          user: u,
          title: 'Faculty Dashboard',
          activePath: '/portal/dashboard',
          flash,
          bodyHtml: `
            <div class="row g-3 mb-4">
              <div class="col-md-4"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Assigned Courses (Spring 2027)</div><div class="fs-3 fw-bold text-primary">${myCourses.length}</div></div></div></div>
              <div class="col-md-4"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Enrolled Students</div><div class="fs-3 fw-bold text-success">${totalStudents}</div></div></div></div>
              <div class="col-md-4"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Pending Advising Approvals</div><div class="fs-3 fw-bold text-warning">${pendingAdvising.length}</div></div></div></div>
            </div>
            <div class="card">
              <div class="card-body pt-3">
                <h5 class="card-title">My Assigned Sections</h5>
                <table class="table table-sm align-middle">
                  <thead class="table-light"><tr><th>Code</th><th>Title</th><th>Schedule</th><th>Room</th><th>Actions</th></tr></thead>
                  <tbody>
                    ${myCourses
                      .map(
                        (c) => `<tr>
                          <td class="fw-bold">${escapeHtml(c.code)}</td>
                          <td>${escapeHtml(c.title)}</td>
                          <td>${escapeHtml(c.schedule)}</td>
                          <td>${escapeHtml(c.room)}</td>
                          <td>
                            <a href="/portal/faculty/attendance?course=${encodeURIComponent(c.code)}" class="btn btn-sm btn-outline-primary me-1">Attendance</a>
                            <a href="/portal/faculty/marks?course=${encodeURIComponent(c.code)}" class="btn btn-sm btn-outline-success">Marks</a>
                          </td>
                        </tr>`
                      )
                      .join('') || '<tr><td colspan="5" class="text-muted text-center">No assigned courses yet.</td></tr>'}
                  </tbody>
                </table>
              </div>
            </div>`,
        })
      );
    }

    if (u.role === 'admin') {
      const studentsCount = countUsers('student');
      const facultyCount = countUsers('faculty');
      const alumniCount = countUsers('alumni');
      const admissions = listAdmissions();
      const pendingAdmissions = admissions.filter((a) => a.status === 'pending');
      const payments = listPayments();
      const totalRevenue = payments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
      const pendingApps = listApplications().filter((a) => a.status === 'pending').length + listLeaveRequests().filter((l) => l.status === 'pending').length;

      return res.send(
        renderPortalLayout({
          user: u,
          title: 'ERP Administrator Overview',
          activePath: '/portal/dashboard',
          flash,
          bodyHtml: `
            <div class="row g-3 mb-4">
              <div class="col-md-3"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Students / Faculty / Alumni</div><div class="fs-4 fw-bold text-primary">${studentsCount} / ${facultyCount} / ${alumniCount}</div></div></div></div>
              <div class="col-md-3"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Pending Admissions</div><div class="fs-3 fw-bold text-warning">${pendingAdmissions.length}</div><a href="/portal/admin/admissions" class="small">Review Applications</a></div></div></div>
              <div class="col-md-3"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Collected Tuition Revenue</div><div class="fs-4 fw-bold text-success">BDT ${formatMoney(totalRevenue)}</div><a href="/portal/admin/finance" class="small">View Ledger</a></div></div></div>
              <div class="col-md-3"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Pending Requests</div><div class="fs-3 fw-bold text-danger">${pendingApps}</div><a href="/portal/admin/applications" class="small">Process Queue</a></div></div></div>
            </div>
            <div class="row g-3">
              <div class="col-lg-6">
                <div class="card">
                  <div class="card-body pt-3">
                    <h5 class="card-title">Latest Online Admissions</h5>
                    <table class="table table-sm">
                      <thead><tr><th>Tracking</th><th>Applicant</th><th>Program</th><th>Status</th></tr></thead>
                      <tbody>
                        ${admissions
                          .slice(0, 5)
                          .map((a) => `<tr><td>${escapeHtml(a.trackingId)}</td><td>${escapeHtml(a.name)}</td><td>${escapeHtml(a.programName)}</td><td><span class="badge ${a.status === 'approved' ? 'bg-success' : a.status === 'rejected' ? 'bg-danger' : 'bg-warning text-dark'}">${escapeHtml(a.status)}</span></td></tr>`)
                          .join('') || '<tr><td colspan="4" class="text-muted text-center">No admission submissions yet.</td></tr>'}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
              <div class="col-lg-6">
                <div class="card">
                  <div class="card-body pt-3">
                    <h5 class="card-title">Recent Tuition Payments</h5>
                    <table class="table table-sm">
                      <thead><tr><th>Trx ID</th><th>Student</th><th>Method</th><th>Amount</th></tr></thead>
                      <tbody>
                        ${payments
                          .slice(0, 5)
                          .map((p) => `<tr><td><a href="/payment-receipt/${escapeHtml(p.trxId)}">${escapeHtml(p.trxId)}</a></td><td>${escapeHtml(p.studentName)}</td><td>${escapeHtml(p.method)}</td><td>BDT ${formatMoney(p.amount)}</td></tr>`)
                          .join('') || '<tr><td colspan="4" class="text-muted text-center">No payments recorded yet.</td></tr>'}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>`,
        })
      );
    }

    // Alumni dashboard
    const myRequests = listAlumniRequests(u.id);
    return res.send(
      renderPortalLayout({
        user: u,
        title: 'Alumni Portal Dashboard',
        activePath: '/portal/dashboard',
        flash,
        bodyHtml: `
          <div class="row g-3 mb-4">
            <div class="col-md-4"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Alumni ID</div><div class="fs-4 fw-bold text-primary">${escapeHtml(u.id)}</div><div class="small text-muted">Passing Year: ${escapeHtml(u.passingYear || 'N/A')}</div></div></div></div>
            <div class="col-md-4"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Current Organization</div><div class="fs-5 fw-bold text-dark">${escapeHtml(u.organization || 'Not specified')}</div><div class="small text-muted">${escapeHtml(u.designation || '')}</div></div></div></div>
            <div class="col-md-4"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Verification Requests</div><div class="fs-3 fw-bold text-success">${myRequests.length}</div><a href="/portal/alumni/requests" class="small">Submit Request</a></div></div></div>
          </div>
          <div class="card">
            <div class="card-body pt-3">
              <h5 class="card-title">Digital Alumni Membership Card</h5>
              <div class="p-4 border rounded bg-light">
                <div class="d-flex justify-content-between align-items-center">
                  <div>
                    <h4 class="fw-bold text-primary mb-1">${escapeHtml(u.name)}</h4>
                    <div>${escapeHtml(u.programName)} (Batch ${escapeHtml(u.batch || 'N/A')})</div>
                    <div class="small text-muted">Alumni ID: ${escapeHtml(u.id)} &middot; Email: ${escapeHtml(u.email)}</div>
                  </div>
                  <img src="/temp/assets/img/header_logo.png" alt="UU" style="height:64px;">
                </div>
              </div>
            </div>
          </div>`,
      })
    );
  });

  // ---------------------------------------------------------------------------
  // STUDENT PORTAL ROUTES
  // ---------------------------------------------------------------------------
  router.get('/portal/profile', requireRole('student'), (req, res) => {
    const u = req.user;
    res.send(
      renderPortalLayout({
        user: u,
        title: 'Student Profile & ID Card',
        activePath: '/portal/profile',
        flash: popFlash(req),
        bodyHtml: `
          <div class="row g-3">
            <div class="col-lg-5">
              <div class="card">
                <div class="card-body pt-4 text-center">
                  <img src="/temp/assets/img/header_logo.png" alt="UU" style="height:60px;" class="mb-2">
                  <h5 class="fw-bold text-primary mb-0">${escapeHtml(u.name)}</h5>
                  <div class="small text-muted mb-2">Student ID: <strong>${escapeHtml(u.id)}</strong></div>
                  <div class="badge bg-primary mb-3">${escapeHtml(u.programName)}</div>
                  <table class="table table-sm text-start">
                    <tr><th>Department</th><td>${escapeHtml(u.departmentName)}</td></tr>
                    <tr><th>Batch</th><td>${escapeHtml(u.batch)}</td></tr>
                    <tr><th>DOB</th><td>${escapeHtml(u.dob)}</td></tr>
                    <tr><th>Blood Group</th><td>${escapeHtml(u.bloodGroup || '-')}</td></tr>
                    <tr><th>Waiver</th><td>${escapeHtml(String(u.waiverPercent || 0))}%</td></tr>
                  </table>
                  <button onclick="window.print()" class="btn btn-sm btn-outline-primary no-print"><i class="bi bi-printer"></i> Print Digital ID</button>
                </div>
              </div>
            </div>
            <div class="col-lg-7 no-print">
              <div class="card">
                <div class="card-body pt-3">
                  <h5 class="card-title">Update Contact Information</h5>
                  <form method="POST" action="/portal/profile" class="row g-3">
                    <div class="col-md-6"><label class="form-label">Phone</label><input type="text" name="phone" class="form-control" value="${escapeHtml(u.phone)}" required></div>
                    <div class="col-md-6"><label class="form-label">Email</label><input type="email" name="email" class="form-control" value="${escapeHtml(u.email)}" required></div>
                    <div class="col-12"><label class="form-label">Present Address</label><input type="text" name="address" class="form-control" value="${escapeHtml(u.address || '')}"></div>
                    <div class="col-md-6"><label class="form-label">Guardian Name</label><input type="text" name="guardianName" class="form-control" value="${escapeHtml(u.guardianName || '')}"></div>
                    <div class="col-md-6"><label class="form-label">Guardian Phone</label><input type="text" name="guardianPhone" class="form-control" value="${escapeHtml(u.guardianPhone || '')}"></div>
                    <div class="col-12 text-end"><button type="submit" class="btn btn-primary" style="background:#1D45B5;">Save Profile</button></div>
                  </form>
                </div>
              </div>
            </div>
          </div>`,
      })
    );
  });

  router.post('/portal/profile', requireRole('student'), (req, res) => {
    updateStudentProfile(req.user.id, {
      phone: String(req.body.phone || req.user.phone).trim(),
      email: String(req.body.email || req.user.email).trim(),
      address: String(req.body.address || req.user.address || '').trim(),
      guardianName: String(req.body.guardianName || req.user.guardianName || '').trim(),
      guardianPhone: String(req.body.guardianPhone || req.user.guardianPhone || '').trim(),
    });
    res.redirect('/portal/profile?msg=' + encodeURIComponent('Profile updated successfully.'));
  });

  router.get('/portal/registration', requireRole('student'), (req, res) => {
    const u = req.user;
    const myEnrollments = listEnrollmentsByStudent(u.id);
    const enrolledSet = new Set(myEnrollments.map((e) => e.courseCode));
    const currentCredits = myEnrollments.reduce((acc, e) => acc + (e.course?.credit || 3), 0);
    const qCourse = String(req.query.q || '').trim();
    const availableCourses = listCourses({
      departmentId: qCourse ? null : u.departmentId || null,
      search: qCourse,
      limit: 60,
    }).filter((c) => !enrolledSet.has(c.code));

    res.send(
      renderPortalLayout({
        user: u,
        title: 'Course Advising & Registration',
        activePath: '/portal/registration',
        flash: popFlash(req),
        bodyHtml: `
          <div class="alert alert-info">Current Spring 2027 Load: <strong>${currentCredits} / 18 Credits</strong></div>
          <div class="card mb-4">
            <div class="card-body pt-3">
              <h5 class="card-title">Registered Courses</h5>
              <table class="table table-sm align-middle">
                <thead class="table-light"><tr><th>Code</th><th>Title</th><th>Credit</th><th>Schedule</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  ${myEnrollments
                    .map(
                      (e) => `<tr>
                        <td class="fw-bold">${escapeHtml(e.courseCode)}</td>
                        <td>${escapeHtml(e.course.title)}</td>
                        <td>${e.course.credit || 3}</td>
                        <td>${escapeHtml(e.course.schedule)}</td>
                        <td><span class="badge ${e.status === 'approved' ? 'bg-success' : 'bg-warning text-dark'}">${escapeHtml(e.status)}</span></td>
                        <td>
                          <form method="POST" action="/portal/registration/drop" class="d-inline">
                            <input type="hidden" name="courseCode" value="${escapeHtml(e.courseCode)}">
                            <button type="submit" class="btn btn-sm btn-outline-danger">Drop</button>
                          </form>
                        </td>
                      </tr>`
                    )
                    .join('') || '<tr><td colspan="6" class="text-muted text-center">No courses registered yet.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
          <div class="card">
            <div class="card-body pt-3">
              <div class="d-flex justify-content-between align-items-center mb-2">
                <h5 class="card-title m-0 p-0">Available University Courses</h5>
                <form method="GET" action="/portal/registration" class="d-flex gap-2">
                  <input type="text" name="q" value="${escapeHtml(qCourse)}" class="form-control form-control-sm" placeholder="Filter by code or title...">
                  <button class="btn btn-sm btn-outline-primary">Filter</button>
                </form>
              </div>
              <table class="table table-sm align-middle">
                <thead class="table-light"><tr><th>Code</th><th>Title</th><th>Credit</th><th>Department</th><th>Action</th></tr></thead>
                <tbody>
                  ${availableCourses
                    .map(
                      (c) => `<tr>
                        <td class="fw-bold">${escapeHtml(c.code)}</td>
                        <td>${escapeHtml(c.title)}</td>
                        <td>${c.credit}</td>
                        <td>${escapeHtml(c.departmentName)}</td>
                        <td>
                          <form method="POST" action="/portal/registration/add" class="d-inline">
                            <input type="hidden" name="courseCode" value="${escapeHtml(c.code)}">
                            <button type="submit" class="btn btn-sm btn-primary" style="background:#1D45B5;">Add Course</button>
                          </form>
                        </td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>`,
      })
    );
  });

  router.post('/portal/registration/add', requireRole('student'), (req, res) => {
    const u = req.user;
    const courseCode = String(req.body.courseCode || '').trim();
    const course = getCourseByCode(courseCode);
    if (!course) return res.redirect('/portal/registration?err=' + encodeURIComponent('Course not found.'));

    const existing = listEnrollmentsByStudent(u.id);
    if (existing.some((e) => e.courseCode === courseCode)) {
      return res.redirect('/portal/registration?err=' + encodeURIComponent('Already enrolled in this course.'));
    }
    const totalCr = existing.reduce((acc, e) => acc + (e.course?.credit || 3), 0);
    if (totalCr + course.credit > 18) {
      return res.redirect('/portal/registration?err=' + encodeURIComponent('Maximum credit limit (18 credits) exceeded.'));
    }

    createEnrollment({
      studentId: u.id,
      courseCode,
      semester: 'Spring 2027',
      advisorId: course.faculty_id || null,
    });
    return res.redirect('/portal/registration?msg=' + encodeURIComponent(`${courseCode} added (pending advisor approval).`));
  });

  router.post('/portal/registration/drop', requireRole('student'), (req, res) => {
    const courseCode = String(req.body.courseCode || '').trim();
    dropEnrollment(req.user.id, courseCode);
    return res.redirect('/portal/registration?msg=' + encodeURIComponent(`${courseCode} dropped.`));
  });

  router.get('/portal/routine', requireRole('student'), (req, res) => {
    const sum = getStudentSummary(req.user.id);
    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Class & Exam Routine',
        activePath: '/portal/routine',
        bodyHtml: `
          <div class="card">
            <div class="card-body pt-3">
              <h5 class="card-title">Spring 2027 Weekly Class &amp; Exam Schedule</h5>
              <table class="table table-bordered table-sm align-middle">
                <thead class="table-primary"><tr><th>Code</th><th>Course Title</th><th>Class Schedule</th><th>Room</th><th>Final Exam Slot</th></tr></thead>
                <tbody>
                  ${sum.enrolledCourses
                    .map(
                      (e) => `<tr>
                        <td class="fw-bold">${escapeHtml(e.courseCode)}</td>
                        <td>${escapeHtml(e.course.title)}</td>
                        <td>${escapeHtml(e.course.schedule)}</td>
                        <td>${escapeHtml(e.course.room)}</td>
                        <td>${escapeHtml(e.course.examDate)}</td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>`,
      })
    );
  });

  router.get('/portal/attendance', requireRole('student'), (req, res) => {
    const sum = getStudentSummary(req.user.id);
    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Course Attendance',
        activePath: '/portal/attendance',
        bodyHtml: `
          <div class="card">
            <div class="card-body pt-3">
              <h5 class="card-title">Spring 2027 Attendance Summary</h5>
              <table class="table table-bordered table-sm align-middle">
                <thead class="table-primary"><tr><th>Course</th><th>Title</th><th>Present / Sessions</th><th>Percentage</th><th>Exam Eligibility</th></tr></thead>
                <tbody>
                  ${sum.enrolledCourses
                    .map((e) => {
                      const eligible = e.attendancePct >= 75;
                      return `<tr>
                        <td class="fw-bold">${escapeHtml(e.courseCode)}</td>
                        <td>${escapeHtml(e.course.title)}</td>
                        <td>${e.presentCount} / ${e.totalSessions}</td>
                        <td><strong>${e.attendancePct}%</strong></td>
                        <td><span class="badge ${eligible ? 'bg-success' : 'bg-danger'}">${eligible ? 'Eligible (>=75%)' : 'Short Attendance'}</span></td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>`,
      })
    );
  });

  router.get('/portal/results', requireRole('student'), (req, res) => {
    const sum = getStudentSummary(req.user.id);
    const bySem = new Map();
    for (const g of sum.grades) {
      if (!bySem.has(g.semesterName)) bySem.set(g.semesterName, []);
      bySem.get(g.semesterName).push(g);
    }

    const semBlocks = [...bySem.entries()]
      .map(([semName, list]) => {
        const { gpa, totalCredits } = computeGpa(list);
        return `<div class="card mb-3">
          <div class="card-body pt-3">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <h5 class="card-title p-0 m-0">${escapeHtml(semName)}</h5>
              <span class="badge bg-primary">GPA: ${gpa.toFixed(2)} (${totalCredits} Credits)</span>
            </div>
            <table class="table table-sm table-bordered mb-0">
              <thead class="table-light"><tr><th>Code</th><th>Course Title</th><th>Cr</th><th>Quiz</th><th>Mid</th><th>Final</th><th>Total</th><th>Grade</th><th>GP</th></tr></thead>
              <tbody>
                ${list
                  .map(
                    (g) => `<tr>
                      <td>${escapeHtml(g.courseCode)}</td><td>${escapeHtml(g.courseTitle)}</td><td>${g.credit}</td>
                      <td>${g.quiz}</td><td>${g.midterm}</td><td>${g.final}</td><td>${g.total}</td>
                      <td class="fw-bold">${escapeHtml(g.letter)}</td><td>${Number(g.gp).toFixed(2)}</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>`;
      })
      .join('');

    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Academic Results & Transcript',
        activePath: '/portal/results',
        bodyHtml: `
          <div class="d-flex justify-content-between align-items-center mb-3">
            <div class="alert alert-primary mb-0 py-2">Cumulative CGPA: <strong>${sum.cgpa.toFixed(2)}</strong> &middot; Total Earned Credits: <strong>${sum.earnedCredits}</strong></div>
            <button onclick="window.print()" class="btn btn-outline-primary btn-sm no-print"><i class="bi bi-printer"></i> Print Transcript</button>
          </div>
          ${semBlocks || '<div class="alert alert-info">No published grades yet.</div>'}`,
      })
    );
  });

  router.get('/portal/accounts', requireRole('student'), (req, res) => {
    const u = req.user;
    const ledger = recomputeStudentLedger(u.id);
    const items = listLedgerItemsByStudent(u.id);
    const payments = listPayments(u.id);

    res.send(
      renderPortalLayout({
        user: u,
        title: 'Accounts & Financial Ledger',
        activePath: '/portal/accounts',
        bodyHtml: `
          <div class="row g-3 mb-4">
            <div class="col-md-4"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Total Assessed Charges</div><div class="fs-4 fw-bold">BDT ${formatMoney(ledger.totalCharged)}</div></div></div></div>
            <div class="col-md-4"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Total Paid</div><div class="fs-4 fw-bold text-success">BDT ${formatMoney(ledger.totalPaid)}</div></div></div></div>
            <div class="col-md-4"><div class="card uu-stat-card"><div class="card-body pt-3"><div class="text-muted small">Current Balance Due</div><div class="fs-4 fw-bold ${ledger.totalDue > 0 ? 'text-danger' : 'text-success'}">BDT ${formatMoney(ledger.totalDue)}</div><a href="/online-payment" class="btn btn-sm btn-primary mt-1" style="background:#1D45B5;">Pay Online Now</a></div></div></div>
          </div>
          <div class="card mb-4">
            <div class="card-body pt-3">
              <h5 class="card-title">Assessed Tuition &amp; Fee Charges</h5>
              <table class="table table-sm">
                <thead><tr><th>Date</th><th>Semester</th><th>Description</th><th class="text-end">Amount</th></tr></thead>
                <tbody>${items.map((i) => `<tr><td>${escapeHtml(i.date)}</td><td>${escapeHtml(i.semester)}</td><td>${escapeHtml(i.description)}</td><td class="text-end">BDT ${formatMoney(i.amount)}</td></tr>`).join('')}</tbody>
              </table>
            </div>
          </div>
          <div class="card">
            <div class="card-body pt-3">
              <h5 class="card-title">Payment History</h5>
              <table class="table table-sm">
                <thead><tr><th>Trx ID</th><th>Method</th><th>Date</th><th class="text-end">Credited</th><th>Receipt</th></tr></thead>
                <tbody>${payments.map((p) => `<tr><td class="fw-bold">${escapeHtml(p.trxId)}</td><td>${escapeHtml(p.method)} (${escapeHtml(p.cardName)})</td><td>${escapeHtml(p.paidAt.slice(0, 10))}</td><td class="text-end">BDT ${formatMoney(p.amount)}</td><td><a href="/payment-receipt/${escapeHtml(p.trxId)}" class="btn btn-sm btn-outline-primary">Receipt</a></td></tr>`).join('')}</tbody>
              </table>
            </div>
          </div>`,
      })
    );
  });

  router.get('/portal/admit-card', requireRole('student'), (req, res) => {
    const sum = getStudentSummary(req.user.id);
    const u = req.user;
    const approvedCourses = sum.enrolledCourses.filter((e) => e.status === 'approved');
    const cleared = sum.ledger.totalDue <= 35000;

    res.send(
      renderPortalLayout({
        user: u,
        title: 'Official Exam Admit Card',
        activePath: '/portal/admit-card',
        bodyHtml: `
          <div class="card">
            <div class="card-body p-4">
              <div class="d-flex justify-content-between align-items-center border-bottom pb-3 mb-3">
                <div class="d-flex align-items-center">
                  <img src="/temp/assets/img/header_logo.png" alt="UU" style="height:60px;" class="me-3">
                  <div>
                    <h4 class="fw-bold text-primary mb-0">UTTARA UNIVERSITY</h4>
                    <div class="small text-muted">Final Examination Admit Card &middot; Spring 2027</div>
                  </div>
                </div>
                <button onclick="window.print()" class="btn btn-primary btn-sm no-print" style="background:#1D45B5;"><i class="bi bi-printer"></i> Print Admit Card</button>
              </div>
              <div class="row mb-3">
                <div class="col-md-6"><strong>Student Name:</strong> ${escapeHtml(u.name)}</div>
                <div class="col-md-6"><strong>Student ID:</strong> ${escapeHtml(u.id)}</div>
                <div class="col-md-6"><strong>Program:</strong> ${escapeHtml(u.programName)}</div>
                <div class="col-md-6"><strong>Clearance Status:</strong> <span class="badge ${cleared ? 'bg-success' : 'bg-warning text-dark'}">${cleared ? 'Financially Cleared' : 'Provisional (Partial Due)'}</span></div>
              </div>
              <table class="table table-bordered table-sm">
                <thead class="table-primary"><tr><th>Course Code</th><th>Course Title</th><th>Exam Date &amp; Time</th><th>Room</th><th>Invigilator Sign</th></tr></thead>
                <tbody>
                  ${approvedCourses.map((e) => `<tr><td class="fw-bold">${escapeHtml(e.courseCode)}</td><td>${escapeHtml(e.course.title)}</td><td>${escapeHtml(e.course.examDate)}</td><td>${escapeHtml(e.course.room)}</td><td></td></tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>`,
      })
    );
  });

  router.get('/portal/applications', requireRole('student'), (req, res) => {
    const mine = listApplications(req.user.id);
    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Student Applications',
        activePath: '/portal/applications',
        flash: popFlash(req),
        bodyHtml: `
          <div class="row g-3">
            <div class="col-lg-5">
              <div class="card">
                <div class="card-body pt-3">
                  <h5 class="card-title">Submit New Application</h5>
                  <form method="POST" action="/portal/applications" class="row g-3">
                    <div class="col-12">
                      <label class="form-label">Application Type</label>
                      <select name="type" class="form-select" required>
                        <option value="Official Transcript (Provisional)">Official Transcript (Provisional)</option>
                        <option value="Medium of Instruction Certificate">Medium of Instruction Certificate</option>
                        <option value="Course Drop / Retake Request">Course Drop / Retake Request</option>
                        <option value="Semester Break / Readmission">Semester Break / Readmission</option>
                      </select>
                    </div>
                    <div class="col-12"><label class="form-label">Subject</label><input type="text" name="subject" class="form-control" required></div>
                    <div class="col-12"><label class="form-label">Details</label><textarea name="details" class="form-control" rows="3" required></textarea></div>
                    <div class="col-12 text-end"><button type="submit" class="btn btn-primary" style="background:#1D45B5;">Submit Application</button></div>
                  </form>
                </div>
              </div>
            </div>
            <div class="col-lg-7">
              <div class="card">
                <div class="card-body pt-3">
                  <h5 class="card-title">My Application History</h5>
                  <table class="table table-sm">
                    <thead><tr><th>ID</th><th>Type</th><th>Subject</th><th>Status</th><th>Remarks</th></tr></thead>
                    <tbody>
                      ${mine.map((a) => `<tr><td>${escapeHtml(a.id)}</td><td>${escapeHtml(a.type)}</td><td>${escapeHtml(a.subject)}</td><td><span class="badge ${a.status === 'approved' ? 'bg-success' : a.status === 'rejected' ? 'bg-danger' : 'bg-warning text-dark'}">${escapeHtml(a.status)}</span></td><td>${escapeHtml(a.remarks || '-')}</td></tr>`).join('')}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>`,
      })
    );
  });

  router.post('/portal/applications', requireRole('student'), (req, res) => {
    createApplication({
      studentId: req.user.id,
      studentName: req.user.name,
      type: String(req.body.type || 'General Application').trim(),
      subject: String(req.body.subject || '').trim(),
      details: String(req.body.details || '').trim(),
    });
    res.redirect('/portal/applications?msg=' + encodeURIComponent('Application submitted successfully.'));
  });

  // ---------------------------------------------------------------------------
  // FACULTY PORTAL ROUTES
  // ---------------------------------------------------------------------------
  router.get('/portal/faculty/courses', requireRole('faculty'), (req, res) => {
    const myCourses = listFacultyCourses(req.user.id);
    const cards = myCourses
      .map((c) => {
        const roster = listEnrollmentsByCourse(c.code)
          .map((e) => `<tr><td>${escapeHtml(e.studentId)}</td><td>${escapeHtml(e.studentName)}</td><td>${escapeHtml(e.batch)}</td><td><span class="badge ${e.status === 'approved' ? 'bg-success' : 'bg-warning text-dark'}">${escapeHtml(e.status)}</span></td></tr>`)
          .join('');
        return `<div class="card mb-3"><div class="card-body pt-3"><h5 class="card-title">${escapeHtml(c.code)} - ${escapeHtml(c.title)}</h5><p class="small text-muted">${escapeHtml(c.schedule)} &middot; ${escapeHtml(c.room)}</p><table class="table table-sm"><thead><tr><th>Student ID</th><th>Name</th><th>Batch</th><th>Status</th></tr></thead><tbody>${roster || '<tr><td colspan="4" class="text-muted">No students enrolled.</td></tr>'}</tbody></table></div></div>`;
      })
      .join('');

    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Assigned Courses & Rosters',
        activePath: '/portal/faculty/courses',
        bodyHtml: cards || '<div class="alert alert-info">No courses assigned yet.</div>',
      })
    );
  });

  router.get('/portal/faculty/attendance', requireRole('faculty'), (req, res) => {
    const myCourses = listFacultyCourses(req.user.id);
    const selectedCode = String(req.query.course || myCourses[0]?.code || '');
    const selectedDate = String(req.query.date || new Date().toISOString().slice(0, 10));
    const roster = selectedCode ? listEnrollmentsByCourse(selectedCode, true) : [];
    const existingAtt = selectedCode ? listAttendanceByCourseDate(selectedCode, selectedDate) : [];
    const attByStudent = new Map(existingAtt.map((a) => [a.student_id, a.status]));

    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Take Class Attendance',
        activePath: '/portal/faculty/attendance',
        flash: popFlash(req),
        bodyHtml: `
          <div class="card">
            <div class="card-body pt-3">
              <form method="GET" action="/portal/faculty/attendance" class="row g-2 mb-3">
                <div class="col-md-5"><select name="course" class="form-select">${myCourses.map((c) => `<option value="${escapeHtml(c.code)}"${c.code === selectedCode ? ' selected' : ''}>${escapeHtml(c.code)} - ${escapeHtml(c.title)}</option>`).join('')}</select></div>
                <div class="col-md-4"><input type="date" name="date" class="form-control" value="${escapeHtml(selectedDate)}"></div>
                <div class="col-md-3"><button type="submit" class="btn btn-outline-primary w-100">Load Roster</button></div>
              </form>
              <form method="POST" action="/portal/faculty/attendance">
                <input type="hidden" name="courseCode" value="${escapeHtml(selectedCode)}">
                <input type="hidden" name="date" value="${escapeHtml(selectedDate)}">
                <table class="table table-sm align-middle">
                  <thead><tr><th>Student ID</th><th>Student Name</th><th>Attendance Status</th></tr></thead>
                  <tbody>
                    ${roster
                      .map((e) => {
                        const val = attByStudent.get(e.studentId) || 'present';
                        return `<tr>
                          <td>${escapeHtml(e.studentId)}</td><td>${escapeHtml(e.studentName)}</td>
                          <td>
                            <select name="status_${escapeHtml(e.studentId)}" class="form-select form-select-sm" style="max-width:160px;">
                              <option value="present"${val === 'present' ? ' selected' : ''}>Present</option>
                              <option value="absent"${val === 'absent' ? ' selected' : ''}>Absent</option>
                            </select>
                          </td>
                        </tr>`;
                      })
                      .join('')}
                  </tbody>
                </table>
                <div class="text-end"><button type="submit" class="btn btn-primary" style="background:#1D45B5;">Save Attendance</button></div>
              </form>
            </div>
          </div>`,
      })
    );
  });

  router.post('/portal/faculty/attendance', requireRole('faculty'), (req, res) => {
    const courseCode = String(req.body.courseCode || '');
    const date = String(req.body.date || new Date().toISOString().slice(0, 10));
    for (const [key, val] of Object.entries(req.body)) {
      if (!key.startsWith('status_')) continue;
      upsertAttendance({ studentId: key.slice(7), courseCode, date, status: val });
    }
    res.redirect(`/portal/faculty/attendance?course=${encodeURIComponent(courseCode)}&date=${encodeURIComponent(date)}&msg=${encodeURIComponent('Attendance recorded successfully.')}`);
  });

  router.get('/portal/faculty/marks', requireRole('faculty'), (req, res) => {
    const myCourses = listFacultyCourses(req.user.id);
    const selectedCode = String(req.query.course || myCourses[0]?.code || '');
    const roster = selectedCode ? listEnrollmentsByCourse(selectedCode, true) : [];

    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Marks & Grading',
        activePath: '/portal/faculty/marks',
        flash: popFlash(req),
        bodyHtml: `
          <div class="card">
            <div class="card-body pt-3">
              <form method="GET" action="/portal/faculty/marks" class="row g-2 mb-3">
                <div class="col-md-8"><select name="course" class="form-select">${myCourses.map((c) => `<option value="${escapeHtml(c.code)}"${c.code === selectedCode ? ' selected' : ''}>${escapeHtml(c.code)} - ${escapeHtml(c.title)}</option>`).join('')}</select></div>
                <div class="col-md-4"><button type="submit" class="btn btn-outline-primary w-100">Load Students</button></div>
              </form>
              <form method="POST" action="/portal/faculty/marks">
                <input type="hidden" name="courseCode" value="${escapeHtml(selectedCode)}">
                <table class="table table-sm align-middle">
                  <thead><tr><th>ID</th><th>Name</th><th>Quiz (20)</th><th>Midterm (30)</th><th>Final (50)</th><th>Current Grade</th></tr></thead>
                  <tbody>
                    ${roster
                      .map((e) => {
                        const existing = listGradesByStudent(e.studentId, { acyear: '2027', includeDraft: true }).find((g) => g.courseCode === selectedCode);
                        return `<tr>
                          <td>${escapeHtml(e.studentId)}</td><td>${escapeHtml(e.studentName)}</td>
                          <td><input type="number" min="0" max="20" name="quiz_${escapeHtml(e.studentId)}" class="form-control form-control-sm" value="${existing ? existing.quiz : 0}"></td>
                          <td><input type="number" min="0" max="30" name="mid_${escapeHtml(e.studentId)}" class="form-control form-control-sm" value="${existing ? existing.midterm : 0}"></td>
                          <td><input type="number" min="0" max="50" name="final_${escapeHtml(e.studentId)}" class="form-control form-control-sm" value="${existing ? existing.final : 0}"></td>
                          <td>${existing ? `<strong>${escapeHtml(existing.letter)}</strong> (${existing.total})` : '<span class="text-muted">Not graded</span>'}</td>
                        </tr>`;
                      })
                      .join('')}
                  </tbody>
                </table>
                <div class="text-end"><button type="submit" class="btn btn-primary" style="background:#1D45B5;">Compute &amp; Publish Marks</button></div>
              </form>
            </div>
          </div>`,
      })
    );
  });

  router.post('/portal/faculty/marks', requireRole('faculty'), (req, res) => {
    const courseCode = String(req.body.courseCode || '');
    const course = getCourseByCode(courseCode) || { title: courseCode, credit: 3 };

    for (const key of Object.keys(req.body)) {
      if (!key.startsWith('quiz_')) continue;
      const studentId = key.slice(5);
      const quiz = Math.min(20, Math.max(0, Number(req.body[`quiz_${studentId}`]) || 0));
      const midterm = Math.min(30, Math.max(0, Number(req.body[`mid_${studentId}`]) || 0));
      const finalScore = Math.min(50, Math.max(0, Number(req.body[`final_${studentId}`]) || 0));
      const total = quiz + midterm + finalScore;
      const { letter, gp } = scoreToGrade(total);
      upsertGrade({
        studentId,
        acyear: '2027',
        semid: '1',
        semesterName: 'Spring 2027',
        courseCode,
        courseTitle: course.title,
        credit: course.credit || 3,
        quiz,
        midterm,
        final: finalScore,
        total,
        letter,
        gp,
        published: true,
      });
    }
    res.redirect(`/portal/faculty/marks?course=${encodeURIComponent(courseCode)}&msg=${encodeURIComponent('Marks computed and published to student transcripts.')}`);
  });

  router.get('/portal/faculty/advising', requireRole('faculty'), (req, res) => {
    const list = listEnrollmentsForFaculty(req.user.id);
    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Course Advising Approvals',
        activePath: '/portal/faculty/advising',
        flash: popFlash(req),
        bodyHtml: `
          <div class="card">
            <div class="card-body pt-3">
              <table class="table table-sm align-middle">
                <thead><tr><th>Student ID</th><th>Name</th><th>Course</th><th>Status</th><th>Decision</th></tr></thead>
                <tbody>
                  ${list
                    .map(
                      (e) => `<tr>
                        <td>${escapeHtml(e.studentId)}</td><td>${escapeHtml(e.studentName)}</td><td>${escapeHtml(e.courseCode)}</td>
                        <td><span class="badge ${e.status === 'approved' ? 'bg-success' : 'bg-warning text-dark'}">${escapeHtml(e.status)}</span></td>
                        <td>
                          <form method="POST" action="/portal/faculty/advising" class="d-inline">
                            <input type="hidden" name="enrollmentId" value="${escapeHtml(e.id)}">
                            <button name="decision" value="approved" class="btn btn-sm btn-success">Approve</button>
                            <button name="decision" value="rejected" class="btn btn-sm btn-outline-danger">Reject</button>
                          </form>
                        </td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>`,
      })
    );
  });

  router.post('/portal/faculty/advising', requireRole('faculty'), (req, res) => {
    updateEnrollmentStatus(req.body.enrollmentId, req.body.decision === 'approved' ? 'approved' : 'rejected');
    res.redirect('/portal/faculty/advising?msg=' + encodeURIComponent('Advising decision saved.'));
  });

  router.get('/portal/faculty/leave', requireRole('faculty'), (req, res) => {
    const mine = listLeaveRequests(req.user.id);
    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Faculty Leave Requests',
        activePath: '/portal/faculty/leave',
        flash: popFlash(req),
        bodyHtml: `
          <div class="row g-3">
            <div class="col-lg-5">
              <div class="card"><div class="card-body pt-3">
                <h5 class="card-title">Request Leave</h5>
                <form method="POST" action="/portal/faculty/leave" class="row g-3">
                  <div class="col-12"><label class="form-label">Leave Type</label><select name="leaveType" class="form-select"><option>Academic Conference Leave</option><option>Casual Leave</option><option>Medical Leave</option></select></div>
                  <div class="col-6"><label class="form-label">From</label><input type="date" name="fromDate" class="form-control" required></div>
                  <div class="col-6"><label class="form-label">To</label><input type="date" name="toDate" class="form-control" required></div>
                  <div class="col-12"><label class="form-label">Reason</label><textarea name="reason" class="form-control" rows="2" required></textarea></div>
                  <div class="col-12 text-end"><button type="submit" class="btn btn-primary" style="background:#1D45B5;">Submit Request</button></div>
                </form>
              </div></div>
            </div>
            <div class="col-lg-7">
              <div class="card"><div class="card-body pt-3">
                <h5 class="card-title">My Leave History</h5>
                <table class="table table-sm"><thead><tr><th>Type</th><th>Dates</th><th>Status</th></tr></thead>
                  <tbody>${mine.map((l) => `<tr><td>${escapeHtml(l.leaveType)}</td><td>${escapeHtml(l.fromDate)} to ${escapeHtml(l.toDate)}</td><td><span class="badge ${l.status === 'approved' ? 'bg-success' : l.status === 'rejected' ? 'bg-danger' : 'bg-warning text-dark'}">${escapeHtml(l.status)}</span></td></tr>`).join('')}</tbody>
                </table>
              </div></div>
            </div>
          </div>`,
      })
    );
  });

  router.post('/portal/faculty/leave', requireRole('faculty'), (req, res) => {
    createLeaveRequest({
      facultyId: req.user.id,
      facultyName: req.user.name,
      leaveType: String(req.body.leaveType || 'Casual Leave'),
      fromDate: String(req.body.fromDate || ''),
      toDate: String(req.body.toDate || ''),
      reason: String(req.body.reason || ''),
    });
    res.redirect('/portal/faculty/leave?msg=' + encodeURIComponent('Leave request submitted.'));
  });

  // ---------------------------------------------------------------------------
  // ADMIN PORTAL ROUTES
  // ---------------------------------------------------------------------------
  router.get('/portal/admin/admissions', requireRole('admin'), (req, res) => {
    const admissions = listAdmissions();
    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Online Admissions Management',
        activePath: '/portal/admin/admissions',
        flash: popFlash(req),
        bodyHtml: `
          <div class="card"><div class="card-body pt-3">
            <h5 class="card-title">Submitted Admission Applications</h5>
            <table class="table table-sm align-middle">
              <thead><tr><th>Tracking ID</th><th>Applicant</th><th>Program</th><th>SSC / HSC</th><th>Status</th><th>Student ID</th><th>Action</th></tr></thead>
              <tbody>
                ${admissions
                  .map(
                    (a) => `<tr>
                      <td><a href="/admission-confirmation/${escapeHtml(a.trackingId)}">${escapeHtml(a.trackingId)}</a></td>
                      <td>${escapeHtml(a.name)}<div class="small text-muted">${escapeHtml(a.phone)}</div></td>
                      <td>${escapeHtml(a.programName)}</td>
                      <td>${escapeHtml(a.ssc)} / ${escapeHtml(a.hsc)}</td>
                      <td><span class="badge ${a.status === 'approved' ? 'bg-success' : a.status === 'rejected' ? 'bg-danger' : 'bg-warning text-dark'}">${escapeHtml(a.status)}</span></td>
                      <td>${escapeHtml(a.provisionedStudentId || '-')}</td>
                      <td>
                        ${a.status === 'pending' ? `<form method="POST" action="/portal/admin/admissions/${escapeHtml(a.trackingId)}/decide" class="d-inline">
                          <button name="decision" value="approved" class="btn btn-sm btn-success">Approve &amp; Enroll</button>
                          <button name="decision" value="rejected" class="btn btn-sm btn-outline-danger">Reject</button>
                        </form>` : '<span class="text-muted small">Processed</span>'}
                      </td>
                    </tr>`
                  )
                  .join('') || '<tr><td colspan="7" class="text-muted text-center">No admission applications submitted yet.</td></tr>'}
              </tbody>
            </table>
          </div></div>`,
      })
    );
  });

  router.post('/portal/admin/admissions/:id/decide', requireRole('admin'), (req, res) => {
    const decision = req.body.decision === 'approved' ? 'approved' : 'rejected';
    const result = decideAdmissionAndProvisionStudent(req.params.id, decision);
    if (!result) return res.redirect('/portal/admin/admissions?err=Application+not+found');

    const msg =
      result.decision === 'approved' && result.initialPassword
        ? `Approved! Provisioned Student ID ${result.studentId} (password: ${result.initialPassword}).`
        : `Application ${result.trackingId} marked ${result.decision}.`;
    res.redirect('/portal/admin/admissions?msg=' + encodeURIComponent(msg));
  });

  router.get('/portal/admin/students', requireRole('admin'), (req, res) => {
    const q = String(req.query.q || '').trim();
    const students = listUsersByRole('student', q);
    const progs = listPrograms();

    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Student Directory',
        activePath: '/portal/admin/students',
        flash: popFlash(req),
        bodyHtml: `
          <div class="row g-3">
            <div class="col-lg-8">
              <div class="card"><div class="card-body pt-3">
                <form method="GET" action="/portal/admin/students" class="input-group mb-3">
                  <input type="text" name="q" value="${escapeHtml(q)}" class="form-control" placeholder="Search by ID, Name, Program...">
                  <button class="btn btn-primary" style="background:#1D45B5;">Search</button>
                </form>
                <table class="table table-sm">
                  <thead><tr><th>ID</th><th>Name</th><th>Program</th><th>Batch</th><th>Due</th><th>Status</th></tr></thead>
                  <tbody>
                    ${students
                      .map((s) => {
                        const l = recomputeStudentLedger(s.id);
                        return `<tr><td class="fw-bold">${escapeHtml(s.id)}</td><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.programName)}</td><td>${escapeHtml(s.batch)}</td><td>BDT ${formatMoney(l.totalDue)}</td><td><span class="badge bg-primary">${escapeHtml(s.status)}</span></td></tr>`;
                      })
                      .join('') || '<tr><td colspan="6" class="text-muted text-center">No students found.</td></tr>'}
                  </tbody>
                </table>
              </div></div>
            </div>
            <div class="col-lg-4">
              <div class="card"><div class="card-body pt-3">
                <h5 class="card-title">Add New Student</h5>
                <form method="POST" action="/portal/admin/students" class="row g-2">
                  <div class="col-12"><input name="name" class="form-control form-control-sm" placeholder="Full Name" required></div>
                  <div class="col-12"><input name="email" type="email" class="form-control form-control-sm" placeholder="Email" required></div>
                  <div class="col-12"><input name="phone" class="form-control form-control-sm" placeholder="Phone" required></div>
                  <div class="col-12"><select name="programId" class="form-select form-select-sm">${progs.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('')}</select></div>
                  <div class="col-12"><button class="btn btn-sm btn-primary w-100" style="background:#1D45B5;">Create Student</button></div>
                </form>
              </div></div>
            </div>
          </div>`,
      })
    );
  });

  router.post('/portal/admin/students', requireRole('admin'), (req, res) => {
    const prog = getProgramById(Number(req.body.programId)) || listPrograms()[0];
    const dept = prog ? getDepartmentById(prog.department_id) : null;
    const count = countUsers('student') + 1;
    const id = `271${String(dept?.id || 8).padStart(2, '0')}1${String(count).padStart(3, '0')}`;
    const generatedPw = String(req.body.password || '').trim() || crypto.randomBytes(4).toString('hex');

    createUser({
      id,
      role: 'student',
      name: String(req.body.name || '').trim(),
      email: String(req.body.email || '').trim(),
      phone: String(req.body.phone || '').trim(),
      dob: String(req.body.dob || '').trim(),
      departmentId: dept?.id || 8,
      programId: prog?.id || 8,
      batch: '2027',
      semesterLabel: 'Spring 2027',
      passwordHash: hashPassword(generatedPw),
    });
    res.redirect('/portal/admin/students?msg=' + encodeURIComponent(`Created Student ${id} (password: ${generatedPw}).`));
  });

  router.get('/portal/admin/faculty', requireRole('admin'), (req, res) => {
    const depts = listDepartments();
    const progs = listPrograms();
    const erpFaculty = listUsersByRole('faculty');
    const q = String(req.query.q || '').trim();
    const syncedFaculty = listFacultyDirectory({ search: q, limit: 60 });

    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Academic Catalog & Faculty Directory',
        activePath: '/portal/admin/faculty',
        flash: popFlash(req),
        bodyHtml: `
          <div class="row g-3 mb-3">
            <div class="col-lg-8">
              <div class="card"><div class="card-body pt-3">
                <h5 class="card-title">University Departments (${depts.length}) &amp; Programs (${progs.length})</h5>
                <table class="table table-sm"><thead><tr><th>Dept ID</th><th>Department Name</th><th>Programs Count</th></tr></thead>
                  <tbody>${depts.map((d) => `<tr><td>${d.id}</td><td>${escapeHtml(d.name)}</td><td>${progs.filter((p) => p.department_id === d.id).length}</td></tr>`).join('')}</tbody>
                </table>
              </div></div>
            </div>
            <div class="col-lg-4">
              <div class="card mb-3"><div class="card-body pt-3">
                <h5 class="card-title">Create Local Faculty ERP Account</h5>
                <form method="POST" action="/portal/admin/faculty" class="row g-2">
                  <div class="col-12"><input name="id" class="form-control form-control-sm" placeholder="Faculty ID" required></div>
                  <div class="col-12"><input name="name" class="form-control form-control-sm" placeholder="Full Name" required></div>
                  <div class="col-12"><input name="email" type="email" class="form-control form-control-sm" placeholder="Email" required></div>
                  <div class="col-12"><select name="departmentId" class="form-select form-select-sm">${depts.map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('')}</select></div>
                  <div class="col-12"><input name="password" type="password" class="form-control form-control-sm" placeholder="Local Password (min 6 chars)" minlength="6" required></div>
                  <div class="col-12"><button class="btn btn-sm btn-primary w-100" style="background:#1D45B5;">Create Faculty Account</button></div>
                </form>
              </div></div>
              <div class="card"><div class="card-body pt-3">
                <h5 class="card-title">Active ERP Faculty (${erpFaculty.length})</h5>
                <ul class="list-group list-group-flush small">
                  ${erpFaculty.map((f) => `<li class="list-group-item px-0">${escapeHtml(f.id)} &mdash; ${escapeHtml(f.name)}</li>`).join('') || '<li class="list-group-item px-0 text-muted">None created yet.</li>'}
                </ul>
              </div></div>
            </div>
          </div>
          <div class="card"><div class="card-body pt-3">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h5 class="card-title m-0 p-0">Synced University Faculty &amp; Staff Directory (${syncedFaculty.length} shown of 471)</h5>
              <form method="GET" action="/portal/admin/faculty" class="d-flex gap-2">
                <input type="text" name="q" value="${escapeHtml(q)}" class="form-control form-control-sm" placeholder="Search name, title, email...">
                <button class="btn btn-sm btn-primary" style="background:#1D45B5;">Search</button>
              </form>
            </div>
            <table class="table table-sm"><thead><tr><th>Name</th><th>Designation</th><th>Email</th><th>Ext</th></tr></thead>
              <tbody>${syncedFaculty.map((f) => `<tr><td class="fw-bold">${escapeHtml(f.emp_name)}</td><td>${escapeHtml(f.designation)}</td><td>${escapeHtml(f.email || '-')}</td><td>${escapeHtml(f.office_ext || '-')}</td></tr>`).join('')}</tbody>
            </table>
          </div></div>`,
      })
    );
  });

  router.post('/portal/admin/faculty', requireRole('admin'), (req, res) => {
    const id = String(req.body.id || '').trim();
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim();
    const password = String(req.body.password || '');
    if (!id || !name || !email || password.length < 6) {
      return res.redirect('/portal/admin/faculty?err=' + encodeURIComponent('All fields are required (min 6 char password).'));
    }
    if (findUserById(id)) {
      return res.redirect('/portal/admin/faculty?err=' + encodeURIComponent(`ID ${id} already exists.`));
    }
    const deptId = Number(req.body.departmentId) || 8;
    createUser({
      id,
      role: 'faculty',
      name,
      designation: 'Faculty Member',
      email,
      departmentId: deptId,
      passwordHash: hashPassword(password),
    });
    return res.redirect('/portal/admin/faculty?msg=' + encodeURIComponent(`Created Faculty account ${id}.`));
  });

  router.get('/portal/admin/finance', requireRole('admin'), (req, res) => {
    const payments = listPayments();
    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Finance & Tuition Ledger',
        activePath: '/portal/admin/finance',
        flash: popFlash(req),
        bodyHtml: `
          <div class="row g-3">
            <div class="col-lg-8">
              <div class="card"><div class="card-body pt-3">
                <h5 class="card-title">Payment Transactions (${payments.length})</h5>
                <table class="table table-sm"><thead><tr><th>Trx ID</th><th>Student</th><th>Method</th><th>Amount</th><th>Date</th><th>Receipt</th></tr></thead>
                  <tbody>${payments.map((p) => `<tr><td>${escapeHtml(p.trxId)}</td><td>${escapeHtml(p.studentName)} (${escapeHtml(p.studentId)})</td><td>${escapeHtml(p.method)}</td><td>BDT ${formatMoney(p.amount)}</td><td>${escapeHtml(p.paidAt.slice(0, 10))}</td><td><a href="/payment-receipt/${escapeHtml(p.trxId)}" class="btn btn-sm btn-outline-primary">View</a></td></tr>`).join('') || '<tr><td colspan="6" class="text-muted text-center">No payments yet.</td></tr>'}</tbody>
                </table>
              </div></div>
            </div>
            <div class="col-lg-4">
              <div class="card"><div class="card-body pt-3">
                <h5 class="card-title">Record Manual Payment</h5>
                <form method="POST" action="/portal/admin/finance/payment" class="row g-2">
                  <div class="col-12"><input name="studentId" class="form-control form-control-sm" placeholder="Student ID" required></div>
                  <div class="col-12"><input name="amount" type="number" min="1" class="form-control form-control-sm" placeholder="Amount (BDT)" required></div>
                  <div class="col-12"><select name="method" class="form-select form-select-sm"><option value="Bank Deposit">Bank Deposit</option><option value="Cash Counter">Accounts Cash Counter</option></select></div>
                  <div class="col-12"><button class="btn btn-sm btn-primary w-100" style="background:#1D45B5;">Post Payment</button></div>
                </form>
              </div></div>
            </div>
          </div>`,
      })
    );
  });

  router.post('/portal/admin/finance/payment', requireRole('admin'), (req, res) => {
    const studentId = String(req.body.studentId || '').trim();
    const student = findUserById(studentId);
    const amount = Number(req.body.amount);
    if (!student || student.role !== 'student' || !Number.isFinite(amount) || amount <= 0) {
      return res.redirect('/portal/admin/finance?err=' + encodeURIComponent('Valid Student ID and positive amount required.'));
    }
    const trxId = `TRX-ADM-${Date.now().toString().slice(-8)}`;
    createPayment({
      trxId,
      studentId: student.id,
      studentName: student.name,
      method: String(req.body.method || 'Bank Deposit'),
      cardName: 'Accounts Office',
      amount,
      fee: 0,
      totalPaid: amount,
      payer: req.user.name,
      status: 'COMPLETED',
    });
    res.redirect('/portal/admin/finance?msg=' + encodeURIComponent(`Posted payment ${trxId} for ${student.name}.`));
  });

  router.get('/portal/admin/results', requireRole('admin'), (req, res) => {
    const grades = listAllGrades(30);
    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Results Publishing Control',
        activePath: '/portal/admin/results',
        flash: popFlash(req),
        bodyHtml: `
          <div class="card"><div class="card-body pt-3">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h5 class="card-title m-0 p-0">All Recorded Grades (${grades.length})</h5>
              <form method="POST" action="/portal/admin/results/publish"><button class="btn btn-sm btn-success">Publish All Pending Grades</button></form>
            </div>
            <table class="table table-sm"><thead><tr><th>Student ID</th><th>Semester</th><th>Course</th><th>Total</th><th>Grade</th><th>Status</th></tr></thead>
              <tbody>${grades.map((g) => `<tr><td>${escapeHtml(g.studentId)}</td><td>${escapeHtml(g.semesterName)}</td><td>${escapeHtml(g.courseCode)}</td><td>${g.total}</td><td class="fw-bold">${escapeHtml(g.letter)}</td><td><span class="badge ${g.published ? 'bg-success' : 'bg-warning text-dark'}">${g.published ? 'Published' : 'Draft'}</span></td></tr>`).join('') || '<tr><td colspan="6" class="text-muted text-center">No grades recorded yet.</td></tr>'}</tbody>
            </table>
          </div></div>`,
      })
    );
  });

  router.post('/portal/admin/results/publish', requireRole('admin'), (_req, res) => {
    publishAllGrades();
    res.redirect('/portal/admin/results?msg=' + encodeURIComponent('All grades published.'));
  });

  router.get('/portal/admin/convocation', requireRole('admin'), (req, res) => {
    const convocations = listConvocations();
    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Convocation Registrations',
        activePath: '/portal/admin/convocation',
        bodyHtml: `
          <div class="card"><div class="card-body pt-3">
            <h5 class="card-title">Registered Graduates (${convocations.length})</h5>
            <table class="table table-sm"><thead><tr><th>Reg ID</th><th>Student ID</th><th>Name</th><th>Program</th><th>CGPA</th><th>Slip</th></tr></thead>
              <tbody>${convocations.map((c) => `<tr><td>${escapeHtml(c.regId)}</td><td>${escapeHtml(c.studentId)}</td><td>${escapeHtml(c.studentName)}</td><td>${escapeHtml(c.programName)}</td><td>${escapeHtml(c.cgpa)}</td><td><a href="/convocation-registration-slip?qsid=${encodeURIComponent(c.studentId)}&dob=${encodeURIComponent(c.dob)}&convoid=${encodeURIComponent(c.convoid)}" class="btn btn-sm btn-outline-primary">Print Slip</a></td></tr>`).join('') || '<tr><td colspan="6" class="text-muted text-center">No convocation registrations yet.</td></tr>'}</tbody>
            </table>
          </div></div>`,
      })
    );
  });

  router.get('/portal/admin/applications', requireRole('admin'), (req, res) => {
    const apps = listApplications();
    const leaves = listLeaveRequests();
    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Applications & Leave Queue',
        activePath: '/portal/admin/applications',
        flash: popFlash(req),
        bodyHtml: `
          <div class="card mb-3"><div class="card-body pt-3">
            <h5 class="card-title">Student Applications</h5>
            <table class="table table-sm"><thead><tr><th>ID</th><th>Student</th><th>Type</th><th>Subject</th><th>Status</th><th>Decision</th></tr></thead>
              <tbody>${apps.map((a) => `<tr><td>${escapeHtml(a.id)}</td><td>${escapeHtml(a.studentName)}</td><td>${escapeHtml(a.type)}</td><td>${escapeHtml(a.subject)}</td><td><span class="badge ${a.status === 'approved' ? 'bg-success' : a.status === 'rejected' ? 'bg-danger' : 'bg-warning text-dark'}">${escapeHtml(a.status)}</span></td><td><form method="POST" action="/portal/admin/applications/${escapeHtml(a.id)}/decide" class="d-inline"><button name="decision" value="approved" class="btn btn-sm btn-success">Approve</button> <button name="decision" value="rejected" class="btn btn-sm btn-outline-danger">Reject</button></form></td></tr>`).join('') || '<tr><td colspan="6" class="text-muted text-center">No applications yet.</td></tr>'}</tbody>
            </table>
          </div></div>
          <div class="card"><div class="card-body pt-3">
            <h5 class="card-title">Faculty Leave Requests</h5>
            <table class="table table-sm"><thead><tr><th>ID</th><th>Faculty</th><th>Type</th><th>Dates</th><th>Status</th></tr></thead>
              <tbody>${leaves.map((l) => `<tr><td>${escapeHtml(l.id)}</td><td>${escapeHtml(l.facultyName)}</td><td>${escapeHtml(l.leaveType)}</td><td>${escapeHtml(l.fromDate)} - ${escapeHtml(l.toDate)}</td><td><span class="badge ${l.status === 'approved' ? 'bg-success' : 'bg-warning text-dark'}">${escapeHtml(l.status)}</span></td></tr>`).join('') || '<tr><td colspan="5" class="text-muted text-center">No leave requests yet.</td></tr>'}</tbody>
            </table>
          </div></div>`,
      })
    );
  });

  router.post('/portal/admin/applications/:id/decide', requireRole('admin'), (req, res) => {
    decideApplication(req.params.id, req.body.decision);
    res.redirect('/portal/admin/applications?msg=' + encodeURIComponent('Application updated.'));
  });

  // ---------------------------------------------------------------------------
  // ALUMNI PORTAL ROUTES
  // ---------------------------------------------------------------------------
  router.get('/portal/alumni/profile', requireRole('alumni'), (req, res) => {
    const u = req.user;
    res.send(
      renderPortalLayout({
        user: u,
        title: 'Alumni Career Profile',
        activePath: '/portal/alumni/profile',
        flash: popFlash(req),
        bodyHtml: `
          <div class="card"><div class="card-body pt-3">
            <h5 class="card-title">Career &amp; Employment Details</h5>
            <form method="POST" action="/portal/alumni/profile" class="row g-3">
              <div class="col-md-6"><label class="form-label">Organization</label><input name="organization" class="form-control" value="${escapeHtml(u.organization || '')}"></div>
              <div class="col-md-6"><label class="form-label">Designation</label><input name="designation" class="form-control" value="${escapeHtml(u.designation || '')}"></div>
              <div class="col-md-6"><label class="form-label">Phone</label><input name="phone" class="form-control" value="${escapeHtml(u.phone || '')}"></div>
              <div class="col-md-6"><label class="form-label">LinkedIn</label><input name="linkedin" class="form-control" value="${escapeHtml(u.linkedin || '')}"></div>
              <div class="col-12 text-end"><button class="btn btn-primary" style="background:#1D45B5;">Update Career Profile</button></div>
            </form>
          </div></div>`,
      })
    );
  });

  router.post('/portal/alumni/profile', requireRole('alumni'), (req, res) => {
    updateAlumniProfile(req.user.id, {
      organization: String(req.body.organization || req.user.organization || '').trim(),
      designation: String(req.body.designation || req.user.designation || '').trim(),
      phone: String(req.body.phone || req.user.phone || '').trim(),
      linkedin: String(req.body.linkedin || req.user.linkedin || '').trim(),
    });
    res.redirect('/portal/alumni/profile?msg=' + encodeURIComponent('Alumni profile updated.'));
  });

  router.get('/portal/alumni/directory', requireRole('alumni'), (req, res) => {
    const alumni = listUsersByRole('alumni');
    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Alumni Network Directory',
        activePath: '/portal/alumni/directory',
        bodyHtml: `
          <div class="card"><div class="card-body pt-3">
            <table class="table table-sm"><thead><tr><th>Alumni ID</th><th>Name</th><th>Program</th><th>Passing Year</th><th>Organization &amp; Role</th></tr></thead>
              <tbody>${alumni.map((a) => `<tr><td>${escapeHtml(a.id)}</td><td class="fw-bold">${escapeHtml(a.name)}</td><td>${escapeHtml(a.programName)}</td><td>${escapeHtml(a.passingYear)}</td><td>${escapeHtml(a.organization || '-')} (${escapeHtml(a.designation || '-')})</td></tr>`).join('')}</tbody>
            </table>
          </div></div>`,
      })
    );
  });

  router.get('/portal/alumni/requests', requireRole('alumni'), (req, res) => {
    const mine = listAlumniRequests(req.user.id);
    res.send(
      renderPortalLayout({
        user: req.user,
        title: 'Document Verification & Apostille',
        activePath: '/portal/alumni/requests',
        flash: popFlash(req),
        bodyHtml: `
          <div class="row g-3">
            <div class="col-lg-5">
              <div class="card"><div class="card-body pt-3">
                <h5 class="card-title">New Verification Request</h5>
                <form method="POST" action="/portal/alumni/request" class="row g-3">
                  <div class="col-12"><select name="requestType" class="form-select"><option>Apostille Certificate Attestation</option><option>Official Transcript Verification</option><option>WES / Foreign Credential Evaluation</option></select></div>
                  <div class="col-12"><textarea name="notes" class="form-control" rows="3" placeholder="Destination / Reference notes" required></textarea></div>
                  <div class="col-12 text-end"><button class="btn btn-primary" style="background:#1D45B5;">Submit Request</button></div>
                </form>
              </div></div>
            </div>
            <div class="col-lg-7">
              <div class="card"><div class="card-body pt-3">
                <h5 class="card-title">My Requests</h5>
                <table class="table table-sm"><thead><tr><th>ID</th><th>Type</th><th>Notes</th><th>Status</th></tr></thead>
                  <tbody>${mine.map((r) => `<tr><td>${escapeHtml(r.id)}</td><td>${escapeHtml(r.requestType)}</td><td>${escapeHtml(r.notes)}</td><td><span class="badge ${r.status === 'approved' ? 'bg-success' : 'bg-warning text-dark'}">${escapeHtml(r.status)}</span></td></tr>`).join('')}</tbody>
                </table>
              </div></div>
            </div>
          </div>`,
      })
    );
  });

  router.post('/portal/alumni/request', requireRole('alumni'), (req, res) => {
    createAlumniRequest({
      alumniId: req.user.id,
      alumniName: req.user.name,
      requestType: String(req.body.requestType || 'Apostille Certificate Attestation'),
      notes: String(req.body.notes || ''),
    });
    res.redirect('/portal/alumni/requests?msg=' + encodeURIComponent('Verification request submitted.'));
  });

  return router;
}
