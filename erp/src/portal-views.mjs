const MAIN_SITE_URL = process.env.MAIN_SITE_URL || 'http://127.0.0.1:3000/';

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatMoney(n) {
  return Number(n || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getNavItems(role) {
  if (role === 'student') {
    return [
      { href: '/portal/dashboard', icon: 'bi-grid', label: 'Dashboard' },
      { href: '/portal/profile', icon: 'bi-person-badge', label: 'Profile & ID Card' },
      { href: '/portal/registration', icon: 'bi-journal-plus', label: 'Course Advising' },
      { href: '/portal/routine', icon: 'bi-calendar3', label: 'Class & Exam Routine' },
      { href: '/portal/attendance', icon: 'bi-check2-square', label: 'Attendance' },
      { href: '/portal/results', icon: 'bi-award', label: 'Academic Results' },
      { href: '/portal/accounts', icon: 'bi-wallet2', label: 'Accounts & Ledger' },
      { href: '/portal/admit-card', icon: 'bi-card-checklist', label: 'Exam Admit Card' },
      { href: '/portal/applications', icon: 'bi-file-earmark-text', label: 'Applications' },
    ];
  }
  if (role === 'faculty') {
    return [
      { href: '/portal/dashboard', icon: 'bi-grid', label: 'Faculty Dashboard' },
      { href: '/portal/faculty/courses', icon: 'bi-book', label: 'Assigned Courses' },
      { href: '/portal/faculty/attendance', icon: 'bi-check2-square', label: 'Take Attendance' },
      { href: '/portal/faculty/marks', icon: 'bi-pencil-square', label: 'Marks & Grading' },
      { href: '/portal/faculty/advising', icon: 'bi-person-check', label: 'Advising Approvals' },
      { href: '/portal/faculty/leave', icon: 'bi-calendar-minus', label: 'Leave Requests' },
    ];
  }
  if (role === 'admin') {
    return [
      { href: '/portal/dashboard', icon: 'bi-grid', label: 'Admin Overview' },
      { href: '/portal/admin/admissions', icon: 'bi-person-plus', label: 'Online Admissions' },
      { href: '/portal/admin/students', icon: 'bi-people', label: 'Student Directory' },
      { href: '/portal/admin/faculty', icon: 'bi-mortarboard', label: 'Academic & Faculty' },
      { href: '/portal/admin/finance', icon: 'bi-cash-stack', label: 'Finance & Payments' },
      { href: '/portal/admin/results', icon: 'bi-clipboard-data', label: 'Results Publishing' },
      { href: '/portal/admin/convocation', icon: 'bi-award', label: 'Convocations' },
      { href: '/portal/admin/applications', icon: 'bi-inbox', label: 'Applications & Leave' },
    ];
  }
  return [
    { href: '/portal/dashboard', icon: 'bi-grid', label: 'Alumni Dashboard' },
    { href: '/portal/alumni/profile', icon: 'bi-person-vcard', label: 'Profile & Career' },
    { href: '/portal/alumni/directory', icon: 'bi-people', label: 'Alumni Directory' },
    { href: '/portal/alumni/requests', icon: 'bi-patch-check', label: 'Verification & Apostille' },
  ];
}

const ROLE_BADGE = {
  student: { label: 'Student', cls: 'bg-primary' },
  faculty: { label: 'Faculty', cls: 'bg-success' },
  admin: { label: 'Administrator', cls: 'bg-danger' },
  alumni: { label: 'Alumni', cls: 'bg-dark' },
};

export function renderPortalLayout({ user, title, activePath, flash, bodyHtml }) {
  const nav = getNavItems(user.role);
  const badge = ROLE_BADGE[user.role] || { label: user.role, cls: 'bg-secondary' };

  const navHtml = nav
    .map((item) => {
      const active = activePath === item.href;
      return `<li class="nav-item">
        <a class="nav-link ${active ? '' : 'collapsed'}" href="${escapeHtml(item.href)}">
          <i class="bi ${escapeHtml(item.icon)}"></i>
          <span>${escapeHtml(item.label)}</span>
        </a>
      </li>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta content="width=device-width, initial-scale=1.0" name="viewport">
  <title>${escapeHtml(title)} - MYUU ERP | Uttara University</title>
  <link href="/temp/assets/img/favicon.png" rel="icon">
  <link href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700&display=swap" rel="stylesheet">
  <link href="/temp/assets/css/bootstrap.min.css" rel="stylesheet">
  <link href="/temp/assets/css/bootstrap-icons.css" rel="stylesheet">
  <link href="/temp/assets/css/style.css" rel="stylesheet">
  <link href="/temp/assets/css/custom.css" rel="stylesheet">
  <style>
    body { font-family: 'Nunito', sans-serif; background: #f6f9ff; }
    .uu-stat-card { border-left: 4px solid #1D45B5; }
    @media print {
      #header, #sidebar, .no-print { display: none !important; }
      #main { margin: 0 !important; padding: 0 !important; }
      .card { box-shadow: none !important; border: 1px solid #ccc !important; }
    }
  </style>
</head>
<body>
  <header id="header" class="header fixed-top d-flex align-items-center no-print">
    <div class="d-flex align-items-center justify-content-between">
      <a href="/portal/dashboard" class="logo d-flex align-items-center">
        <img src="/temp/assets/img/header_logo.png" alt="Uttara University">
        <span class="d-none d-lg-block" style="color:#1D45B5;font-size:18px;">MYUU ERP</span>
      </a>
      <i class="bi bi-list toggle-sidebar-btn"></i>
    </div>
    <nav class="header-nav ms-auto">
      <ul class="d-flex align-items-center">
        <li class="nav-item me-3 d-none d-md-block">
          <a href="${escapeHtml(MAIN_SITE_URL)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-primary">
            <i class="bi bi-globe"></i> University Website
          </a>
        </li>
        <li class="nav-item me-2">
          <span class="badge ${badge.cls}">${escapeHtml(badge.label)}</span>
        </li>
        <li class="nav-item dropdown pe-3">
          <a class="nav-link nav-profile d-flex align-items-center pe-0" href="#" data-bs-toggle="dropdown">
            <i class="bi bi-person-circle fs-4 text-primary"></i>
            <span class="d-none d-md-block dropdown-toggle ps-2">${escapeHtml(user.name)} (${escapeHtml(user.id)})</span>
          </a>
          <ul class="dropdown-menu dropdown-menu-end dropdown-menu-arrow profile">
            <li class="dropdown-header">
              <h6>${escapeHtml(user.name)}</h6>
              <span>${escapeHtml(user.departmentName || user.designation || badge.label)}</span>
            </li>
            <li><hr class="dropdown-divider"></li>
            <li><a class="dropdown-item d-flex align-items-center" href="/portal/dashboard"><i class="bi bi-grid"></i><span>Dashboard</span></a></li>
            <li><a class="dropdown-item d-flex align-items-center" href="/tuition-fee-calculator"><i class="bi bi-calculator"></i><span>Fee Calculator</span></a></li>
            <li><hr class="dropdown-divider"></li>
            <li><a class="dropdown-item d-flex align-items-center text-danger" href="/logout"><i class="bi bi-box-arrow-right"></i><span>Sign Out</span></a></li>
          </ul>
        </li>
      </ul>
    </nav>
  </header>

  <aside id="sidebar" class="sidebar no-print">
    <ul class="sidebar-nav" id="sidebar-nav">
      ${navHtml}
      <li class="nav-heading">Public Portals</li>
      <li class="nav-item"><a class="nav-link collapsed" href="/online-payment"><i class="bi bi-credit-card"></i><span>Online Payment</span></a></li>
      <li class="nav-item"><a class="nav-link collapsed" href="/tuition-fee-calculator"><i class="bi bi-calculator"></i><span>Tuition Calculator</span></a></li>
      <li class="nav-item"><a class="nav-link collapsed" href="/online-result"><i class="bi bi-file-spreadsheet"></i><span>Public Result Check</span></a></li>
      <li class="nav-item"><a class="nav-link collapsed text-danger" href="/logout"><i class="bi bi-box-arrow-right"></i><span>Sign Out</span></a></li>
    </ul>
  </aside>

  <main id="main" class="main">
    <div class="pagetitle no-print d-flex justify-content-between align-items-center mb-3">
      <div>
        <h1>${escapeHtml(title)}</h1>
        <nav>
          <ol class="breadcrumb mb-0">
            <li class="breadcrumb-item"><a href="/portal/dashboard">MYUU ERP</a></li>
            <li class="breadcrumb-item active">${escapeHtml(title)}</li>
          </ol>
        </nav>
      </div>
    </div>
    ${flash ? `<div class="alert alert-${escapeHtml(flash.type || 'success')} alert-dismissible fade show no-print" role="alert">${escapeHtml(flash.message)}<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>` : ''}
    ${bodyHtml}
  </main>

  <script src="/temp/assets/js/jquery.min.js"></script>
  <script src="/temp/assets/js/bootstrap.bundle.min.js"></script>
  <script src="/temp/assets/js/main.js"></script>
</body>
</html>`;
}
