import crypto from 'node:crypto';
import { findUserById } from './db.mjs';

const SESSION_COOKIE = 'myuu_session';
const SESSION_SECRET = process.env.ERP_SESSION_SECRET || 'uttara-university-myuu-erp-local-secret-2026';

export function createCaptcha() {
  const num1 = Math.floor(Math.random() * 15) + 3;
  const num2 = Math.floor(Math.random() * 15) + 2;
  const equation = `${num1}+${num2}=?`;
  const answer = num1 + num2;
  const b64 = Buffer.from(JSON.stringify({ answer, exp: Date.now() + 30 * 60 * 1000 }), 'utf8').toString('base64url');
  const id = `${b64}.${signPayload(b64)}`;
  return { id, num1, num2, equation, answer };
}

export function verifyCaptcha(id, userInput) {
  if (!id || typeof id !== 'string' || !id.includes('.')) return false;
  const [b64, sig] = id.split('.');
  const expected = signPayload(b64);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const payload = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    if (!payload || typeof payload.exp !== 'number' || Date.now() > payload.exp) return false;
    const parsed = parseInt(String(userInput || '').trim(), 10);
    return !Number.isNaN(parsed) && parsed === Number(payload.answer);
  } catch {
    return false;
  }
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}



export function parseCookies(req) {
  const header = req.headers?.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function signPayload(b64) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(b64).digest('base64url');
}

export function createSessionToken(payload) {
  const data = {
    userId: payload.userId,
    role: payload.role,
    issuedAt: Date.now(),
  };
  const b64 = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = signPayload(b64);
  return `${b64}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || !token.includes('.')) return null;
  const [b64, sig] = token.split('.');
  const expected = signPayload(b64);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export function setSessionCookie(res, user) {
  const token = createSessionToken({ userId: user.id, role: user.role });
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: Boolean(process.env.VERCEL),
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, {
    path: '/',
    sameSite: 'lax',
    secure: Boolean(process.env.VERCEL),
  });
}

export function attachUser(req, _res, next) {
  const cookies = parseCookies(req);
  const session = verifySessionToken(cookies[SESSION_COOKIE]);
  if (session?.userId) {
    const user = findUserById(session.userId);
    if (user) {
      req.user = user;
    }
  }
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.redirect('/');
    }
    if (roles.length && !roles.includes(req.user.role)) {
      return res.status(403).send(`<!DOCTYPE html><html><head><title>Access Denied</title><link rel="stylesheet" href="/temp/assets/css/bootstrap.min.css"></head><body class="bg-light p-5"><div class="container"><div class="alert alert-danger shadow-sm"><h4>Access Denied</h4><p>Your current role (<strong>${req.user.role}</strong>) does not have permission to view this page.</p><a href="/portal/dashboard" class="btn btn-primary btn-sm">Return to Dashboard</a></div></div></body></html>`);
    }
    return next();
  };
}
