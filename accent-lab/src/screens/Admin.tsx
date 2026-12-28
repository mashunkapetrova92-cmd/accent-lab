import { useCallback, useEffect, useState } from 'react';
import { ACCOUNTS_ON, adminCall, errorText, fmtDate, stretch, type Access } from '../lib/account';
import { tr, trx } from '../i18n';

// The owner's page (#/admin): school codes, "Paid for a month", students and their devices.

interface Code { code: string; school: string; domain: string; paidUntil: number; active: boolean; students: number; onTrial: number }
interface Student { id: number; email: string; created: number; trialUntil: number; blocked: boolean; devices: number; lastSeen: number | null; access: Access }
const DAY = 86400000;
const K = 'fw.admin';

export default function Admin() {
  const [pw, setPw] = useState(() => { try { return sessionStorage.getItem(K) || ''; } catch { return ''; } });
  const [typed, setTyped] = useState('');
  const [codes, setCodes] = useState<Code[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [students, setStudents] = useState<Student[] | null>(null);
  const [temp, setTemp] = useState<{ email: string; pw: string } | null>(null);
  const [confirm, setConfirm] = useState('');
  const [form, setForm] = useState({ school: '', domain: '', code: '' });
  const [note, setNote] = useState('');

  const run = useCallback(async <T,>(key: string, f: () => Promise<T>): Promise<T | null> => {
    setBusy(key); setErr(''); setNote('');
    try { return await f(); }
    catch (e) {
      const m = errorText(e);
      setErr(m);
      if ((e as { code?: string }).code === 'wrong_admin_password') { setPw(''); try { sessionStorage.removeItem(K); } catch { /* ignore */ } }
      return null;
    } finally { setBusy(''); }
  }, []);

  const load = useCallback(async (p = pw) => {
    const r = await run('load', () => adminCall<{ codes: Code[] }>(p, 'GET', '/codes'));
    if (r) setCodes(r.codes);
    return !!r;
  }, [pw, run]);

  useEffect(() => { if (pw) load(pw); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadStudents = async (code: string) => {
    const r = await run('users', () => adminCall<{ users: Student[] }>(pw, 'GET', `/codes/${code}/users`));
    if (r) setStudents(r.users);
  };
  const codeAction = async (code: string, path: string, body?: unknown, key = path) => {
    const r = await run(code + key, () => adminCall<{ codes: Code[] }>(pw, 'POST', `/codes/${code}/${path}`, body));
    if (r) { setCodes(r.codes); if (open === code) loadStudents(code); }
  };
  const userAction = async (u: Student, path: string, body?: unknown) => {
    const r = await run(u.id + path, () => adminCall<{ users: Student[] }>(pw, 'POST', `/users/${u.id}/${path}`, body));
    if (r) { setStudents(r.users); load(); }
    return !!r;
  };
  const twice = (key: string, f: () => void) => {
    if (confirm !== key) { setConfirm(key); setTimeout(() => setConfirm(c => (c === key ? '' : c)), 4000); return; }
    setConfirm(''); f();
  };

  if (!ACCOUNTS_ON) return <div className="screen"><h1>{tr('Admin')}</h1><div className="notice">{tr('This build has no accounts server address yet (VITE_API_URL).')}</div></div>;

  if (!pw) return (
    <div className="auth">
      <form className="auth-card stack" onSubmit={async e => {
        e.preventDefault();
        if (!typed) return;
        if (await load(typed)) { setPw(typed); try { sessionStorage.setItem(K, typed); } catch { /* ignore */ } }
      }}>
        <div className="auth-brand">{trx('{0}Admin', <span className="home-dot" aria-hidden="true">æ</span>)}</div>
        <div className="field">
          <label htmlFor="adm-pw">{tr('Admin password')}</label>
          <input id="adm-pw" className="input" type="password" autoComplete="current-password" value={typed} onChange={e => setTyped(e.target.value)} />
        </div>
        {err && <div className="notice bad">{err}</div>}
        <button className="btn primary block" type="submit" disabled={!typed || busy === 'load'}>{busy === 'load' ? tr('Checking…') : tr('Open')}</button>
      </form>
    </div>
  );

  const now = Date.now();
  const status = (c: Code) => {
    if (!c.active) return { cls: 'off', text: tr('Switched off') };
    if (c.paidUntil <= now) return { cls: 'unpaid', text: c.paidUntil ? tr('Not paid since {0}', fmtDate(c.paidUntil)) : tr('Not paid yet') };
    if (c.paidUntil - now < 3 * DAY) return { cls: 'soon', text: tr('Paid until {0}', fmtDate(c.paidUntil)) };
    return { cls: 'paid', text: tr('Paid until {0}', fmtDate(c.paidUntil)) };
  };

  return (
    <div className="screen">
      <div className="topbar">
        <h1>{tr('Admin')}</h1>
        <button className="btn small" onClick={() => { setPw(''); setCodes(null); try { sessionStorage.removeItem(K); } catch { /* ignore */ } }}>{tr('Lock')}</button>
      </div>
      <p className="lead" style={{ marginBottom: 12 }}>{trx('When a school pays, press {0}. New students get 7 free days, then use the school\'s paid month.', <b>{tr('Paid for a month')}</b>)}</p>
      {err && <div className="notice bad" role="alert" style={{ marginBottom: 12 }}>{err}</div>}
      {note && <div className="notice info" style={{ marginBottom: 12 }}>{note}</div>}

      <div className="stack">
        {codes?.length === 0 && <p className="muted">{tr('No school codes yet. Create the first one below.')}</p>}
        {codes?.map(c => {
          const st = status(c);
          return (
            <div key={c.code} className="card stack">
              <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                <b className="grow" style={{ fontSize: 18 }}>{c.school}</b>
                <span className={`adm-status ${st.cls}`}>{st.text}</span>
              </div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                <span className="adm-code">{c.code}</span>
                <button className="btn ghost small" onClick={() => { navigator.clipboard?.writeText(c.code).then(() => setNote(tr('Code {0} copied.', c.code))).catch(() => {}); }}>{tr('Copy')}</button>
                <span className="small muted">{trx(c.students === 1 ? '{0} student{1}{2}' : '{0} students{1}{2}', c.students, c.onTrial ? ' ' + tr('· {0} on the free week', c.onTrial) : '', c.domain ? ' ' + tr('· only @{0}', c.domain) : '')}</span>
              </div>
              <div className="adm-actions">
                <button className="btn primary small" disabled={!!busy || !c.active} onClick={() => codeAction(c.code, 'paid', { months: 1 })}>{busy === c.code + 'paid' ? tr('Saving…') : tr('Paid for a month')}</button>
                {c.paidUntil > now && <button className="btn small" disabled={!!busy} onClick={() => twice(c.code + 'undo', () => codeAction(c.code, 'unpaid', { months: 1 }))}>{confirm === c.code + 'undo' ? tr('Tap again: remove a month') : tr('Undo a month')}</button>}
                <button className="btn small" disabled={!!busy} onClick={() => { if (open === c.code) { setOpen(null); setStudents(null); } else { setOpen(c.code); setStudents(null); setTemp(null); loadStudents(c.code); } }}>{open === c.code ? tr('Hide students') : tr('Students')}</button>
                <button className="btn small" disabled={!!busy} onClick={() => twice(c.code + 'act', () => codeAction(c.code, 'active', { active: !c.active }, 'act'))}>
                  {confirm === c.code + 'act' ? tr('Tap again to confirm') : c.active ? tr('Switch off') : tr('Switch on')}
                </button>
              </div>

              {open === c.code && (
                <div>
                  {!students && <p className="small muted">{tr('Loading…')}</p>}
                  {students?.length === 0 && <p className="small muted">{tr('No students have used this code yet.')}</p>}
                  {students?.map(u => (
                    <div key={u.id} className="adm-user stack" style={{ gap: 8 }}>
                      <div className="adm-user-mail">{u.email}</div>
                      <div className="small muted">
                        {trx('{0}{1}{2} of 2 devices{3} · joined {4}', u.blocked ? tr('Blocked') : u.access.active ? tr('Access until {0}{1}', fmtDate(u.access.until), u.access.trial ? (' ' + tr('(free week)')) : '') : tr('No access'), ' · ', u.devices, u.lastSeen ? ' ' + tr('· last seen {0}', fmtDate(u.lastSeen)) : '', fmtDate(u.created))}
                      </div>
                      {temp?.email === u.email && <div className="notice info">{trx('New password for {0}: {1}{2}{3}', u.email, <span className="adm-temp">{temp.pw}</span>, <br />, <span className="small">{tr('Send it to the student. They can sign in with it now.')}</span>)}</div>}
                      <div className="adm-actions">
                        <button className="btn small" disabled={!!busy || !u.devices} onClick={() => userAction(u, 'devices')}>{tr('Sign out all devices')}</button>
                        <button className="btn small" disabled={!!busy} onClick={async () => {
                          const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
                          const p = Array.from(crypto.getRandomValues(new Uint8Array(10)), x => abc[x % abc.length]).join('');
                          if (await userAction(u, 'password', { key: await stretch(u.email, p) })) setTemp({ email: u.email, pw: p });
                        }}>{tr('New password')}</button>
                        <button className="btn small" disabled={!!busy} onClick={() => twice(u.id + 'blk', () => userAction(u, u.blocked ? 'unblock' : 'block'))}>
                          {confirm === u.id + 'blk' ? tr('Tap again to confirm') : u.blocked ? tr('Unblock') : tr('Block')}
                        </button>
                        <button className="btn small" disabled={!!busy} style={confirm === u.id + 'del' ? { background: 'var(--bad)', color: '#fff', boxShadow: 'none' } : undefined}
                          onClick={() => twice(u.id + 'del', () => userAction(u, 'delete'))}>{confirm === u.id + 'del' ? tr('Tap again to delete') : tr('Delete')}</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <h2 className="section-title">{tr('New school code')}</h2>
      <form className="card stack" onSubmit={async e => {
        e.preventDefault();
        const r = await run('create', () => adminCall<{ codes: Code[] }>(pw, 'POST', '/codes', form));
        if (r) { setCodes(r.codes); setForm({ school: '', domain: '', code: '' }); setNote(tr('Code created. Give it to the school.')); }
      }}>
        <div className="field">
          <label htmlFor="n-school">{tr('School name')}</label>
          <input id="n-school" className="input" value={form.school} onChange={e => setForm({ ...form, school: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="n-domain">{trx('Only e-mails ending with {0}', <span className="muted">{tr('(optional)')}</span>)}</label>
          <input id="n-domain" className="input" placeholder={tr('school.ua')} autoCapitalize="off" autoCorrect="off" spellCheck={false} value={form.domain} onChange={e => setForm({ ...form, domain: e.target.value })} />
          <span className="small muted">{tr('Fill this in if every student has a school e-mail, for example @school.ua. Leave empty to allow any e-mail.')}</span>
        </div>
        <div className="field">
          <label htmlFor="n-code">{trx('Code {0}', <span className="muted">{tr('(optional)')}</span>)}</label>
          <input id="n-code" className="input auth-code" placeholder={tr('Made automatically')} autoCapitalize="characters" autoCorrect="off" spellCheck={false} value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} />
        </div>
        <button className="btn primary" type="submit" disabled={!form.school.trim() || !!busy}>{busy === 'create' ? tr('Creating…') : tr('Create code')}</button>
      </form>

      <h2 className="section-title">{tr('Reminders')}</h2>
      <div className="card stack">
        <p className="small muted">{tr('The server e-mails you 3 days before a school\'s paid month ends.')}</p>
        <button className="btn" disabled={!!busy} onClick={async () => {
          const r = await run('mail', () => adminCall<{ sent: boolean }>(pw, 'POST', '/test-email'));
          if (r) setNote(r.sent ? tr('Test e-mail sent. Check your inbox (and the spam folder).') : tr('E-mail is not set up on the server yet (RESEND_API_KEY and OWNER_EMAIL).'));
        }}>{tr('Send a test e-mail')}</button>
      </div>
    </div>
  );
}
