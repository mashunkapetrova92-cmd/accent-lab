import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { ApiError, errorText, fmtDate, refresh, register, signIn, signOut, type Device, type Me } from '../lib/account';

// The closed entrance: create an account with a school access code, or sign in.

type Mode = 'in' | 'up';

export default function Auth() {
  const [mode, setMode] = useState<Mode>(() => {
    try {
      // the welcome screen's "Registration" opens the sign-up form, "Start" the sign-in form
      const m = sessionStorage.getItem('accentlab.authmode');
      if (m === 'up' || m === 'in') return m;
      return localStorage.getItem('fw.known') ? 'in' : 'up';
    } catch { return 'up'; }
  });
  // the welcome screen sits above this form; its buttons pick the form
  useEffect(() => {
    const h = (e: Event) => { const m = (e as CustomEvent).detail; if (m === 'up' || m === 'in') { setMode(m); setErr(''); } };
    window.addEventListener('accentlab-authmode', h);
    return () => window.removeEventListener('accentlab-authmode', h);
  }, []);
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [devices, setDevices] = useState<Device[] | null>(null);

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const ready = mode === 'in' ? emailOk && pw.length > 0 : code.trim().length >= 4 && emailOk && pw.length >= 8 && agree;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true); setErr(''); setDevices(null);
    try {
      if (mode === 'in') await signIn(email, pw); else await register(code, email, pw);
      try { localStorage.setItem('fw.known', '1'); } catch { /* ignore */ }
    } catch (x) {
      const a = x as ApiError;
      setErr(errorText(a));
      if (a.code === 'too_many_devices') setDevices((a.data.devices as Device[]) || []);
      if (a.code === 'email_taken') setMode('in');
    } finally { setBusy(false); }
  };

  const switchMode = (m: Mode) => { setMode(m); setErr(''); setDevices(null); };

  return (
    <div className="auth">
      <div className="auth-card">
        <div className="auth-brand"><span className="home-dot" aria-hidden="true">æ</span>Accent Lab</div>
        <h1 className="auth-title">{mode === 'up' ? 'Create your account' : 'Welcome back'}</h1>
        <p className="lead auth-lead">{mode === 'up' ? 'Use the access code from your school. The first 7 days are free.' : 'Sign in to continue practicing.'}</p>

        <div className="seg auth-seg" role="tablist" aria-label="Account">
          <button role="tab" aria-selected={mode === 'up'} aria-pressed={mode === 'up'} onClick={() => switchMode('up')}>Create account</button>
          <button role="tab" aria-selected={mode === 'in'} aria-pressed={mode === 'in'} onClick={() => switchMode('in')}>Sign in</button>
        </div>

        <form className="stack" onSubmit={submit} noValidate>
          {mode === 'up' && (
            <div className="field">
              <label htmlFor="a-code">Access code</label>
              <input id="a-code" className="input auth-code" autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off"
                placeholder="SCHOOL-XXXX" value={code} onChange={e => setCode(e.target.value.toUpperCase())} />
            </div>
          )}
          <div className="field">
            <label htmlFor="a-email">{mode === 'up' ? 'School e-mail' : 'E-mail'}</label>
            <input id="a-email" className="input" type="email" inputMode="email" autoCapitalize="off" autoCorrect="off" spellCheck={false}
              autoComplete={mode === 'up' ? 'email' : 'username'} value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="a-pw">Password</label>
            <div className="auth-pw">
              <input id="a-pw" className="input" type={show ? 'text' : 'password'} autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
                value={pw} onChange={e => setPw(e.target.value)} />
              <button type="button" className="auth-show" onClick={() => setShow(!show)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
            </div>
            {mode === 'up' && <span className="small muted">At least 8 characters.{pw.length > 0 && pw.length < 8 ? ` ${8 - pw.length} more.` : ''}</span>}
          </div>
          {mode === 'up' && (
            <label className="auth-agree">
              <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} />
              <span className="small">I agree to the <a href={`${import.meta.env.BASE_URL}privacy.html`} target="_blank" rel="noopener">privacy policy</a>: the app keeps my e-mail to run my account.</span>
            </label>
          )}

          {err && <div className="notice bad" role="alert">{err}</div>}
          {devices && (
            <div className="notice">
              <b>Signed in on:</b>
              <ul className="auth-devices">{devices.map((d, i) => <li key={i}>{d.device} <span className="muted">· last used {fmtDate(d.lastSeen)}</span></li>)}</ul>
              Sign out on one of them (Settings → Account), or ask your school to reset your devices.
            </div>
          )}

          <button className="btn primary block" type="submit" disabled={!ready || busy}>
            {busy ? 'Please wait…' : mode === 'up' ? 'Start free week' : 'Sign in'}
          </button>
        </form>

        <p className="small muted auth-foot">
          {mode === 'in' ? 'Forgot your password? Ask your school: they can set a new one for you.' : 'One account works on up to 2 devices.'}
        </p>
      </div>
    </div>
  );
}

/** Shown when the account is signed in but the free week or the paid month has ended. */
export function Expired({ me }: { me: Me }) {
  const [busy, setBusy] = useState(false);
  const off = me.access.until > Date.now();
  return (
    <div className="auth">
      <div className="auth-card">
        <div className="auth-brand"><span className="home-dot" aria-hidden="true">æ</span>Accent Lab</div>
        <h1 className="auth-title">{off ? 'Access is paused' : me.access.trial ? 'Your free week has ended' : 'Your access has ended'}</h1>
        <p className="lead auth-lead">
          {off ? 'Your school has paused access for now.' : `Access ended on ${fmtDate(me.access.until)}.`} Your school renews access every month.
          Please ask your teacher, then tap “Check again”.
        </p>
        <p className="small muted">Your progress is saved on this device and will be here when access opens.</p>
        <div className="stack" style={{ marginTop: 18 }}>
          <button className="btn primary block" disabled={busy} onClick={async () => { setBusy(true); await refresh(); setBusy(false); }}>
            <Icon name="replay" /> {busy ? 'Checking…' : 'Check again'}
          </button>
          <button className="btn block" onClick={() => signOut()}>Sign out ({me.email})</button>
        </div>
      </div>
    </div>
  );
}
