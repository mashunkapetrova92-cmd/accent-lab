/**
 * Fluentwren — accounts server (Cloudflare Worker + D1 database).
 *
 * Students sign up with their school's access code, an e-mail and a password.
 * Each new account gets a free trial week; after that the account works while
 * its school's code is paid (the owner presses "Paid for a month" in the admin page).
 * One account can be signed in on at most MAX_DEVICES devices at a time.
 * Every day the server checks the codes and e-mails the owner 3 days before a
 * school's paid month ends.
 *
 * Bindings and variables (Cloudflare dashboard → Worker → Settings):
 *   DB               D1 database binding (run schema.sql in it once)
 *   ADMIN_PASSWORD   (secret) password for the admin page
 *   ALLOWED_ORIGINS  the app's address, e.g. https://name.github.io (comma-separated)
 *   OWNER_EMAIL      where reminders go (the e-mail of your Resend account)
 *   RESEND_API_KEY   (secret, optional) key from resend.com; without it no e-mails are sent
 *   TRIAL_DAYS       optional, default 7
 *   MAX_DEVICES      optional, default 2
 * Cron trigger: once a day, e.g. "0 2 * * *".
 */

const DAY = 86400000;

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const originOk = allowed.length === 0 || allowed.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': originOk ? (origin || '*') : 'null',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (!originOk) return reply({ error: 'origin' }, 403, cors);
    try {
      const res = await route(request, env);
      return reply(res.body, res.status || 200, cors);
    } catch (e) {
      if (e instanceof Fail) return reply({ error: e.code, ...e.extra }, e.status, cors);
      console.error(e);
      return reply({ error: 'server' }, 500, cors);
    }
  },

  // daily: remind the owner 3 days before a school's paid month ends
  async scheduled(_event, env) {
    await remindOwner(env, Date.now());
  },
};

class Fail extends Error {
  constructor(status, code, extra = {}) { super(code); this.status = status; this.code = code; this.extra = extra; }
}
const ok = body => ({ body });
function reply(body, status, headers) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
}

async function route(request, env) {
  const url = new URL(request.url);
  const p = url.pathname.replace(/\/+$/, '');
  const m = request.method;
  const now = Date.now();

  // ---- students ----
  if (m === 'POST' && p === '/auth/register') return register(env, await body(request), now);
  if (m === 'POST' && p === '/auth/login') return login(env, await body(request), now);
  if (m === 'POST' && p === '/auth/logout') {
    const s = await session(request, env, now);
    await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(s.id).run();
    return ok({ done: true });
  }
  if (m === 'GET' && p === '/me') return me(env, await session(request, env, now), now);
  const dev = p.match(/^\/me\/devices\/([\w-]+)$/);
  if (m === 'DELETE' && dev) {
    const s = await session(request, env, now);
    await env.DB.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').bind(dev[1], s.user_id).run();
    return me(env, s, now);
  }
  if (m === 'DELETE' && p === '/me') {
    const s = await session(request, env, now);
    const b = await body(request);
    const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(s.user_id).first();
    if (!u || !(await checkPassword(u.pw, str(b.key)))) throw new Fail(403, 'wrong_password');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id),
      env.DB.prepare('DELETE FROM users WHERE id = ?').bind(u.id),
    ]);
    return ok({ done: true });
  }

  // ---- owner ----
  if (p.startsWith('/admin/')) {
    await admin(request, env, now);
    if (m === 'GET' && p === '/admin/codes') return listCodes(env, now);
    if (m === 'POST' && p === '/admin/codes') return createCode(env, await body(request), now);
    let x = p.match(/^\/admin\/codes\/([\w-]+)(?:\/(paid|unpaid|active|users))?$/);
    if (x) {
      const code = x[1].toUpperCase();
      const c = await env.DB.prepare('SELECT * FROM codes WHERE code = ?').bind(code).first();
      if (!c) throw new Fail(404, 'no_code');
      if (m === 'POST' && x[2] === 'paid') {
        const b = await body(request);
        const months = Math.min(12, Math.max(1, Math.round(Number(b.months) || 1)));
        const until = addMonths(Math.max(now, c.paid_until), months);
        await env.DB.prepare('UPDATE codes SET paid_until = ? WHERE code = ?').bind(until, code).run();
        return listCodes(env, now);
      }
      if (m === 'POST' && x[2] === 'unpaid') { // undo a mistaken "paid" press
        const b = await body(request);
        const months = Math.min(12, Math.max(1, Math.round(Number(b.months) || 1)));
        const until = Math.max(0, addMonths(c.paid_until, -months));
        await env.DB.prepare('UPDATE codes SET paid_until = ? WHERE code = ?').bind(until, code).run();
        return listCodes(env, now);
      }
      if (m === 'POST' && x[2] === 'active') {
        const b = await body(request);
        await env.DB.prepare('UPDATE codes SET active = ? WHERE code = ?').bind(b.active ? 1 : 0, code).run();
        return listCodes(env, now);
      }
      if (m === 'GET' && x[2] === 'users') return listUsers(env, code, now);
      if (m === 'DELETE' && !x[2]) {
        const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE code = ?').bind(code).first('n');
        if (n) throw new Fail(409, 'code_has_users');
        await env.DB.prepare('DELETE FROM codes WHERE code = ?').bind(code).run();
        return listCodes(env, now);
      }
    }
    x = p.match(/^\/admin\/users\/(\d+)\/(devices|block|unblock|password|delete)$/);
    if (x && m === 'POST') {
      const id = Number(x[1]);
      const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
      if (!u) throw new Fail(404, 'no_user');
      if (x[2] === 'devices') await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
      if (x[2] === 'block') await env.DB.batch([
        env.DB.prepare('UPDATE users SET blocked = 1 WHERE id = ?').bind(id),
        env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
      ]);
      if (x[2] === 'unblock') await env.DB.prepare('UPDATE users SET blocked = 0 WHERE id = ?').bind(id).run();
      if (x[2] === 'delete') await env.DB.batch([
        env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
        env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id),
      ]);
      if (x[2] === 'password') {
        // the admin page stretches the new temporary password the same way the app does
        const b = await body(request);
        const key = str(b.key);
        if (!/^[0-9a-f]{64}$/.test(key)) throw new Fail(400, 'bad_request');
        await env.DB.batch([
          env.DB.prepare('UPDATE users SET pw = ? WHERE id = ?').bind(await hashPassword(key), id),
          env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
        ]);
      }
      return listUsers(env, u.code, now);
    }
    if (m === 'POST' && p === '/admin/test-email') {
      const sent = await sendOwnerEmail(env, 'Fluentwren: test e-mail', 'The reminders are set up. You will get a letter 3 days before a school\'s paid month ends.');
      return ok({ sent });
    }
    throw new Fail(404, 'not_found');
  }

  if (m === 'GET' && (p === '' || p === '/health')) return ok({ ok: true });
  throw new Fail(404, 'not_found');
}

// ---------- students ----------

async function register(env, b, now) {
  const code = str(b.code).trim().toUpperCase();
  const email = normEmail(b.email);
  const key = str(b.key);
  if (!code || !email || !/^[0-9a-f]{64}$/.test(key)) throw new Fail(400, 'bad_request');
  await limit(env, 'register:' + code, 30, DAY, now);
  const c = await env.DB.prepare('SELECT * FROM codes WHERE code = ?').bind(code).first();
  if (!c || !c.active) throw new Fail(403, 'bad_code');
  if (c.domain && !email.endsWith('@' + String(c.domain).toLowerCase())) throw new Fail(403, 'wrong_domain', { domain: c.domain });
  const exists = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (exists) throw new Fail(409, 'email_taken');
  const trialDays = Number(env.TRIAL_DAYS || 7);
  const r = await env.DB.prepare('INSERT INTO users (email, pw, code, created, trial_until) VALUES (?, ?, ?, ?, ?)')
    .bind(email, await hashPassword(key), code, now, now + trialDays * DAY).run();
  const userId = r.meta.last_row_id;
  return newSession(env, userId, str(b.device), now);
}

async function login(env, b, now) {
  const email = normEmail(b.email);
  const key = str(b.key);
  if (!email || !/^[0-9a-f]{64}$/.test(key)) throw new Fail(400, 'bad_request');
  await limit(env, 'login:' + email, 10, 15 * 60000, now);
  const u = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
  if (!u || !(await checkPassword(u.pw, key))) throw new Fail(401, 'wrong_login');
  if (u.blocked) throw new Fail(403, 'blocked');
  await env.DB.prepare('DELETE FROM attempts WHERE key = ?').bind('login:' + email).run();
  return newSession(env, u.id, str(b.device), now);
}

async function newSession(env, userId, device, now) {
  const max = Number(env.MAX_DEVICES || 2);
  const { results } = await env.DB.prepare('SELECT id, device, last_seen FROM sessions WHERE user_id = ? ORDER BY last_seen DESC').bind(userId).all();
  if (results.length >= max) {
    throw new Fail(409, 'too_many_devices', { max, devices: results.map(d => ({ device: d.device || 'Device', lastSeen: d.last_seen })) });
  }
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const id = hex(crypto.getRandomValues(new Uint8Array(6)));
  await env.DB.prepare('INSERT INTO sessions (id, token_hash, user_id, device, created, last_seen) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, await sha256(token), userId, device.slice(0, 60) || 'Device', now, now).run();
  const s = { id, user_id: userId };
  const res = await me(env, s, now);
  res.body.token = token;
  return res;
}

async function session(request, env, now) {
  const h = request.headers.get('Authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!/^[0-9a-f]{64}$/.test(token)) throw new Fail(401, 'signed_out');
  const s = await env.DB.prepare('SELECT * FROM sessions WHERE token_hash = ?').bind(await sha256(token)).first();
  if (!s) throw new Fail(401, 'signed_out');
  if (now - s.last_seen > 3600000) await env.DB.prepare('UPDATE sessions SET last_seen = ? WHERE id = ?').bind(now, s.id).run();
  return s;
}

async function me(env, s, now) {
  const u = await env.DB.prepare('SELECT u.*, c.school, c.paid_until, c.active AS code_active FROM users u LEFT JOIN codes c ON c.code = u.code WHERE u.id = ?').bind(s.user_id).first();
  if (!u) throw new Fail(401, 'signed_out');
  if (u.blocked) throw new Fail(403, 'blocked');
  const { results } = await env.DB.prepare('SELECT id, device, last_seen FROM sessions WHERE user_id = ? ORDER BY last_seen DESC').bind(u.id).all();
  return ok({
    email: u.email,
    school: u.school || '',
    access: accessOf(u, now),
    devices: results.map(d => ({ id: d.id, device: d.device || 'Device', lastSeen: d.last_seen, current: d.id === s.id })),
    maxDevices: Number(env.MAX_DEVICES || 2),
  });
}

function accessOf(u, now) {
  const paid = u.code_active ? (u.paid_until || 0) : 0;
  const until = Math.max(u.trial_until, paid);
  return { active: !u.blocked && !!u.code_active && now < until, until, trial: u.trial_until >= paid };
}

// ---------- owner ----------

async function admin(request, env, now) {
  if (!env.ADMIN_PASSWORD) throw new Fail(503, 'no_admin_password');
  await limit(env, 'admin', 30, 15 * 60000, now, true);
  const h = request.headers.get('Authorization') || '';
  const given = h.startsWith('Bearer ') ? h.slice(7) : '';
  const a = await sha256(given), b = await sha256(env.ADMIN_PASSWORD);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  if (diff) {
    await limit(env, 'admin', 30, 15 * 60000, now);
    throw new Fail(401, 'wrong_admin_password');
  }
}

async function listCodes(env, now) {
  const { results } = await env.DB.prepare(`
    SELECT c.*, COUNT(u.id) AS students,
      SUM(CASE WHEN u.blocked = 0 AND u.trial_until > ? THEN 1 ELSE 0 END) AS on_trial
    FROM codes c LEFT JOIN users u ON u.code = c.code GROUP BY c.code ORDER BY c.created DESC`).bind(now).all();
  return ok({ now, codes: results.map(c => ({ code: c.code, school: c.school, domain: c.domain || '', paidUntil: c.paid_until, active: !!c.active, students: c.students || 0, onTrial: c.on_trial || 0 })) });
}

async function createCode(env, b, now) {
  const school = str(b.school).trim().slice(0, 80);
  if (!school) throw new Fail(400, 'bad_request');
  const domain = str(b.domain).trim().toLowerCase().replace(/^@/, '').slice(0, 80) || null;
  if (domain && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) throw new Fail(400, 'bad_domain');
  let code = str(b.code).trim().toUpperCase();
  if (code && !/^[A-Z0-9-]{4,24}$/.test(code)) throw new Fail(400, 'bad_code_format');
  if (!code) {
    const base = school.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'SCHOOL';
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const r = crypto.getRandomValues(new Uint8Array(4));
    code = base + '-' + Array.from(r, x => abc[x % abc.length]).join('');
  }
  const exists = await env.DB.prepare('SELECT code FROM codes WHERE code = ?').bind(code).first();
  if (exists) throw new Fail(409, 'code_taken');
  await env.DB.prepare('INSERT INTO codes (code, school, domain, paid_until, active, created) VALUES (?, ?, ?, 0, 1, ?)').bind(code, school, domain, now).run();
  return listCodes(env, now);
}

async function listUsers(env, code, now) {
  const { results } = await env.DB.prepare(`
    SELECT u.id, u.email, u.created, u.trial_until, u.blocked, c.paid_until, c.active AS code_active,
      (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id) AS devices,
      (SELECT MAX(last_seen) FROM sessions s WHERE s.user_id = u.id) AS last_seen
    FROM users u LEFT JOIN codes c ON c.code = u.code WHERE u.code = ? ORDER BY u.created DESC`).bind(code).all();
  return ok({ now, code, users: results.map(u => ({ id: u.id, email: u.email, created: u.created, trialUntil: u.trial_until, blocked: !!u.blocked, devices: u.devices || 0, lastSeen: u.last_seen || null, access: accessOf(u, now) })) });
}

async function remindOwner(env, now) {
  const { results } = await env.DB.prepare(`
    SELECT c.*, (SELECT COUNT(*) FROM users u WHERE u.code = c.code AND u.blocked = 0) AS students
    FROM codes c WHERE c.active = 1 AND c.paid_until > ? AND c.paid_until <= ? AND c.reminded_for != c.paid_until`)
    .bind(now, now + 3 * DAY).all();
  for (const c of results) {
    const day = new Date(c.paid_until).toISOString().slice(0, 10);
    const sent = await sendOwnerEmail(env,
      `Fluentwren: ${c.school} — paid access ends ${day}`,
      `The paid month for ${c.school} (code ${c.code}) ends on ${day} (UTC).\n` +
      `Students with this code: ${c.students}.\n\n` +
      `When the school pays, open the admin page and press "Paid for a month" next to ${c.code}.`);
    if (sent) await env.DB.prepare('UPDATE codes SET reminded_for = ? WHERE code = ?').bind(c.paid_until, c.code).run();
  }
  // old rate-limit records
  await env.DB.prepare('DELETE FROM attempts WHERE since < ?').bind(now - 2 * DAY).run();
}

async function sendOwnerEmail(env, subject, text) {
  if (!env.RESEND_API_KEY || !env.OWNER_EMAIL) return false;
  const r = await fetch(env.RESEND_URL || 'https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM || 'Fluentwren <onboarding@resend.dev>', to: [env.OWNER_EMAIL], subject, text }),
  });
  if (!r.ok) console.error('resend', r.status, await r.text());
  return r.ok;
}

// ---------- helpers ----------

async function body(request) {
  try { const b = await request.json(); return b && typeof b === 'object' ? b : {}; } catch { return {}; }
}
const str = v => (typeof v === 'string' ? v : '');
function normEmail(v) {
  const e = str(v).trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : '';
}

/** Count attempts per key in a time window; refuse when there were too many. */
async function limit(env, key, max, windowMs, now, peek = false) {
  const row = await env.DB.prepare('SELECT n, since FROM attempts WHERE key = ?').bind(key).first();
  const fresh = !row || now - row.since > windowMs;
  const n = fresh ? 0 : row.n;
  if (n >= max) throw new Fail(429, 'too_many_attempts', { retryAfter: Math.ceil((row.since + windowMs - now) / 1000) });
  if (peek) return;
  if (fresh) await env.DB.prepare('INSERT OR REPLACE INTO attempts (key, n, since) VALUES (?, 1, ?)').bind(key, now).run();
  else await env.DB.prepare('UPDATE attempts SET n = n + 1 WHERE key = ?').bind(key).run();
}

/** Calendar months in UTC: Jan 31 + 1 month = Feb 28/29. */
function addMonths(t, months) {
  const d = new Date(t);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.getTime();
}

const hex = a => Array.from(a, x => x.toString(16).padStart(2, '0')).join('');
async function sha256(s) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
}
// The app stretches the password (PBKDF2, 200 000 rounds) before sending it, so the server
// only needs one salted hash: that keeps it inside the free plan's 10 ms of CPU per request.
async function hashPassword(key) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return salt + '$' + await sha256(salt + key);
}
async function checkPassword(stored, key) {
  const [salt, h] = String(stored).split('$');
  if (!salt || !h) return false;
  const x = await sha256(salt + key);
  let diff = 0;
  for (let i = 0; i < h.length; i++) diff |= h.charCodeAt(i) ^ x.charCodeAt(i);
  return diff === 0 && x.length === h.length;
}
