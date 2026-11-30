// End-to-end check of the accounts server against `wrangler dev`.
const B = process.env.API || 'http://localhost:8787';
const ADMIN = 'test-admin-pass';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
async function call(method, path, body, token) {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
}
const crypto = globalThis.crypto;
async function stretch(email, pw) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('fluentwren:' + email.trim().toLowerCase()), iterations: 200000 }, k, 256);
  return Buffer.from(bits).toString('hex');
}
const email = `s${Date.now()}@school.ua`;
const key = await stretch(email, 'secret123');

let r = await call('GET', '/admin/codes', null, 'wrong');
ok(r.status === 401, 'admin: wrong password refused');
r = await call('POST', '/admin/codes', { school: 'Test School', domain: 'school.ua' }, ADMIN);
ok(r.status === 200 && r.body.codes.length > 0, 'admin: code created');
const code = r.body.codes.find(c => c.school === 'Test School' && c.paidUntil === 0).code;
console.log('     code', code);

r = await call('POST', '/auth/register', { code: 'NOPE-0000', email, key, device: 'iPhone' });
ok(r.status === 403 && r.body.error === 'bad_code', 'register: unknown code refused');
r = await call('POST', '/auth/register', { code, email: 'x@gmail.com', key, device: 'iPhone' });
ok(r.status === 403 && r.body.error === 'wrong_domain', 'register: e-mail outside the school domain refused');
r = await call('POST', '/auth/register', { code: code.toLowerCase(), email, key, device: 'iPhone' });
ok(r.status === 200 && r.body.token && r.body.access.active && r.body.access.trial, 'register: account created, trial active');
const days = (r.body.access.until - Date.now()) / 86400000;
ok(days > 6.9 && days < 7.1, `register: trial is 7 days (${days.toFixed(2)})`);
const t1 = r.body.token;
r = await call('POST', '/auth/register', { code, email, key, device: 'iPhone' });
ok(r.status === 409 && r.body.error === 'email_taken', 'register: same e-mail twice refused');

r = await call('POST', '/auth/login', { email, key: await stretch(email, 'wrong'), device: 'Laptop' });
ok(r.status === 401, 'login: wrong password refused');
r = await call('POST', '/auth/login', { email, key, device: 'Laptop' });
ok(r.status === 200 && r.body.devices.length === 2, 'login: second device allowed');
const t2 = r.body.token;
r = await call('POST', '/auth/login', { email, key, device: 'Tablet' });
ok(r.status === 409 && r.body.error === 'too_many_devices' && r.body.devices.length === 2, 'login: third device blocked');

r = await call('GET', '/me', null, t1);
const other = r.body.devices.find(d => !d.current);
ok(r.status === 200 && other, 'me: devices listed');
r = await call('DELETE', '/me/devices/' + other.id, null, t1);
ok(r.status === 200 && r.body.devices.length === 1, 'me: signed out the other device');
r = await call('GET', '/me', null, t2);
ok(r.status === 401, 'that device is now signed out');
r = await call('POST', '/auth/login', { email, key, device: 'Tablet' });
ok(r.status === 200, 'login: a freed slot can be used');
const t3 = r.body.token;

r = await call('POST', `/admin/codes/${code}/paid`, { months: 1 }, ADMIN);
const c = r.body.codes.find(x => x.code === code);
const pd = (c.paidUntil - Date.now()) / 86400000;
ok(pd > 27 && pd < 32, `admin: paid for a month (${pd.toFixed(1)} days)`);
r = await call('GET', '/me', null, t1);
ok(r.body.access.active && !r.body.access.trial && r.body.access.until === c.paidUntil, 'me: access follows the paid month');
r = await call('POST', `/admin/codes/${code}/paid`, { months: 1 }, ADMIN);
const c2 = r.body.codes.find(x => x.code === code);
ok(c2.paidUntil > c.paidUntil + 27 * 86400000, 'admin: second press adds the next month');
r = await call('POST', `/admin/codes/${code}/unpaid`, { months: 1 }, ADMIN);
ok(r.body.codes.find(x => x.code === code).paidUntil === c.paidUntil, 'admin: undo a press');

r = await call('GET', `/admin/codes/${code}/users`, null, ADMIN);
ok(r.status === 200 && r.body.users.length === 1 && r.body.users[0].devices === 2, 'admin: students listed with devices');
const uid = r.body.users[0].id;
r = await call('POST', `/admin/users/${uid}/devices`, null, ADMIN);
r = await call('GET', '/me', null, t3);
ok(r.status === 401, 'admin: reset devices signs everyone out');

r = await call('POST', `/admin/codes/${code}/active`, { active: false }, ADMIN);
r = await call('POST', '/auth/login', { email, key, device: 'iPhone' });
ok(r.status === 200 && !r.body.access.active, 'switched-off code: signed in but no access');
const t4 = r.body.token;
await call('POST', `/admin/codes/${code}/active`, { active: true }, ADMIN);

r = await call('POST', `/admin/users/${uid}/block`, null, ADMIN);
r = await call('POST', '/auth/login', { email, key, device: 'iPhone' });
ok(r.status === 403 && r.body.error === 'blocked', 'blocked student cannot sign in');
await call('POST', `/admin/users/${uid}/unblock`, null, ADMIN);

const tmp = await stretch(email, 'temp-pass-1');
r = await call('POST', `/admin/users/${uid}/password`, { key: tmp }, ADMIN);
r = await call('POST', '/auth/login', { email, key: tmp, device: 'iPhone' });
ok(r.status === 200, 'admin: temporary password works');
const t5 = r.body.token;

r = await call('POST', '/auth/logout', null, t5);
r = await call('GET', '/me', null, t5);
ok(r.status === 401, 'logout works');

r = await call('POST', '/auth/login', { email, key: tmp, device: 'iPhone' });
const t6 = r.body.token;
r = await call('DELETE', '/me', { key: await stretch(email, 'nope') }, t6);
ok(r.status === 403, 'delete account: wrong password refused');
r = await call('DELETE', '/me', { key: tmp }, t6);
ok(r.status === 200, 'delete account works');
r = await call('POST', '/auth/login', { email, key: tmp, device: 'iPhone' });
ok(r.status === 401, 'deleted account cannot sign in');

// brute force
const e2 = 'nobody@school.ua';
let last;
for (let i = 0; i < 11; i++) last = await call('POST', '/auth/login', { email: e2, key: tmp, device: 'x' });
ok(last.status === 429, 'login: too many attempts are slowed down');

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
