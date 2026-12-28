// Sign-in and access: talks to the accounts server (Cloudflare Worker).
// When no server address is built in (VITE_API_URL empty), the app stays open to everyone.
import { useSyncExternalStore } from 'react';
import { LOCALE, tr } from '../i18n';

export const API = (import.meta.env.VITE_API_URL as string | undefined || '').replace(/\/+$/, '');
export const ACCOUNTS_ON = !!API;

export interface Device { id: string; device: string; lastSeen: number; current?: boolean }
export interface Access { active: boolean; until: number; trial: boolean }
export interface Me { email: string; school: string; access: Access; devices: Device[]; maxDevices: number }

export class ApiError extends Error {
  constructor(public status: number, public code: string, public data: Record<string, unknown> = {}) { super(code); }
}

const K_TOKEN = 'fw.token', K_ME = 'fw.me';
const read = <T>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };

let token: string | null = read<string>(K_TOKEN);
let me: Me | null = token ? read<Me>(K_ME) : null;
let checked = false; // the server confirmed the account during this visit
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());
let snap = { token, me, checked };
function set(t: string | null, m: Me | null) {
  token = t; me = m;
  write(K_TOKEN, t); write(K_ME, m);
  snap = { token, me, checked };
  emit();
}

export function useAccount() {
  return useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => snap);
}
export function getToken() { return token; }

/** Access is open: a fresh answer from the server, or a saved one that has not run out (works offline). */
export function hasAccess(m: Me | null) {
  return !!m && m.access.active && Date.now() < m.access.until;
}

async function call<T>(method: string, path: string, body?: unknown, auth = true): Promise<T> {
  let r: Response;
  try {
    r = await fetch(API + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(auth && token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'offline');
  }
  const data = await r.json().catch(() => ({})) as Record<string, unknown>;
  if (!r.ok) throw new ApiError(r.status, String(data.error || 'server'), data);
  return data as T;
}

/** The password is stretched on this device (PBKDF2, 200 000 rounds) and only the result is sent. */
export async function stretch(email: string, password: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('fluentwren:' + email.trim().toLowerCase()), iterations: 200000 }, k, 256);
  return Array.from(new Uint8Array(bits), x => x.toString(16).padStart(2, '0')).join('');
}

/** A readable name for this device, shown in the devices list. */
export function deviceName() {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad'
    : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android phone' : 'Android tablet') : /Windows/.test(ua) ? 'Windows computer'
    : /Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux computer' : 'Device';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return br ? `${os} · ${br}` : os;
}

type WithToken = Me & { token: string };

export async function register(code: string, email: string, password: string) {
  const r = await call<WithToken>('POST', '/auth/register', { code: code.trim(), email: email.trim(), key: await stretch(email, password), device: deviceName() }, false);
  const { token: t, ...m } = r;
  checked = true; set(t, m);
}

export async function signIn(email: string, password: string) {
  const r = await call<WithToken>('POST', '/auth/login', { email: email.trim(), key: await stretch(email, password), device: deviceName() }, false);
  const { token: t, ...m } = r;
  checked = true; set(t, m);
}

/** Ask the server for the account's current state. Offline, the saved state is kept. */
export async function refresh() {
  if (!token) return;
  try {
    const m = await call<Me>('GET', '/me');
    checked = true; set(token, m);
  } catch (e) {
    const err = e as ApiError;
    if (err.status === 401 || err.status === 403) { checked = true; set(null, null); }
  }
}

export async function signOut() {
  try { await call('POST', '/auth/logout'); } catch { /* signed out here anyway */ }
  set(null, null);
}

export async function removeDevice(id: string) {
  const m = await call<Me>('DELETE', '/me/devices/' + id);
  set(token, m);
}

export async function deleteAccount(password: string) {
  if (!me) return;
  await call('DELETE', '/me', { key: await stretch(me.email, password) });
  set(null, null);
}

// ---------- owner (admin page) ----------
export async function adminCall<T>(password: string, method: string, path: string, body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(API + '/admin' + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + password },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'offline');
  }
  const data = await r.json().catch(() => ({})) as Record<string, unknown>;
  if (!r.ok) throw new ApiError(r.status, String(data.error || 'server'), data);
  return data as T;
}

/** A clear message for each server answer. */
export function errorText(e: unknown): string {
  const err = e as ApiError;
  switch (err?.code) {
    case 'offline': return tr('No connection to the server. Check the internet and try again.');
    case 'bad_code': return tr('This access code is not valid. Check it with your school.');
    case 'wrong_domain': return tr('Use your school e-mail (…@{0}).', String(err.data.domain || ''));
    case 'email_taken': return tr('An account with this e-mail already exists. Sign in instead.');
    case 'wrong_login': return tr('Wrong e-mail or password.');
    case 'blocked': return tr('This account is switched off. Please contact your school.');
    case 'too_many_attempts': return tr('Too many attempts. Please wait a few minutes and try again.');
    case 'too_many_devices': return tr('This account is already signed in on {0} devices.', String(err.data.max || 2));
    case 'wrong_password': return tr('Wrong password.');
    case 'wrong_admin_password': return tr('Wrong admin password.');
    case 'no_admin_password': return tr('The server has no ADMIN_PASSWORD yet (see the setup guide).');
    case 'code_taken': return tr('This code already exists.');
    case 'code_has_users': return tr('Students are using this code. Switch it off instead of deleting it.');
    case 'bad_domain': return tr('The e-mail domain looks wrong (example: school.ua).');
    case 'bad_code_format': return tr('A code may use letters, digits and dashes, 4–24 characters.');
    case 'bad_request': return tr('Please fill in every field correctly.');
    default: return tr('Something went wrong on the server. Please try again.');
  }
}

export const fmtDate = (t: number) => new Date(t).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric', year: 'numeric' });
