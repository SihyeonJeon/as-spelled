// Shared by the functions in /api. The Sign-Speak key and every client secret stay on this side.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const API = 'https://api.sign-speak.com/v1';
const num = (name, fallback) => { const v = Number(process.env[name]); return process.env[name] !== undefined && process.env[name] !== '' && Number.isFinite(v) ? v : fallback; };

/** Every limit is an environment value, so it can change without touching the code. */
export const limits = () => ({
  open: process.env.APP_OPEN !== 'no',
  sessionSeconds: Math.min(num('SESSION_SECONDS', 360), 720),
  sessionsPerVisitor: num('SESSIONS_PER_VISITOR_PER_DAY', 12),
  sessionsPerAddress: num('SESSIONS_PER_ADDRESS_PER_DAY', 40),
  dailyMinutes: num('DAILY_SIGN_MINUTES', 40),
  dailyCredits: num('DAILY_CREDITS', 45),
});

export const reply = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });
export const refuse = (status, code) => reply(status, { error: code });

export function sameSite(request) {
  const origin = request.headers.get('origin');
  try { return !!origin && new URL(origin).host === (request.headers.get('x-forwarded-host') ?? request.headers.get('host')); } catch { return false; }
}

export async function upstream(method, path, { body, json, auth, type, beta, timeout = 20000 } = {}) {
  const headers = { Authorization: 'Bearer ' + (auth ?? process.env.SIGN_SPEAK_API_KEY) };
  if (json) headers['Content-Type'] = 'application/json';
  if (type) headers['Content-Type'] = type;
  if (beta) headers['Sign-Speak-Beta'] = beta;
  return fetch(API + path, { method, headers, body: json ? JSON.stringify(json) : body, signal: AbortSignal.timeout(timeout) });
}

// The only upstream codes that may be written to the log. Anything else in an answer could repeat what was sent.
const KNOWN = new Set(['quota_exceeded', 'rate_limited', 'overloaded', 'insufficient_credits', 'account_suspended', 'realtime_disabled', 'invalid_parameter', 'invalid_api_key', 'waiting_timeout']);
/** The error code of a failed Sign-Speak answer, reduced to what the page has a message for. */
export async function upstreamCode(response) {
  let code = '';
  try { code = (await response.json()).error?.code ?? ''; } catch { /* not JSON */ }
  console.error('sign-speak', response.status, KNOWN.has(code) ? code : 'other');
  // `quota_exceeded` covers the account's input quota and this key's own credit budget (`param: key_credits`).
  if (response.status === 402 || code === 'quota_exceeded') return 'account_limit';
  if (response.status === 429 || response.status === 503) return 'busy';
  return 'service_error';
}

const key = () => createHash('sha256').update('seal:' + process.env.TOKEN_SECRET).digest();
/** Encrypts what the page has to carry between calls but may not read. */
export function seal(data, seconds) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify({ ...data, exp: Date.now() + seconds * 1000 })), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}
export function unseal(token, kind) {
  try {
    const b = Buffer.from(token, 'base64url'), d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    const data = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString());
    return data.kind === kind && data.exp > Date.now() ? data : null;
  } catch { return null; }
}

// Sessions per visitor: a signed cookie that holds a date and a count, and nothing about the visitor.
const today = () => new Date().toISOString().slice(0, 10);
const sign = (s) => createHmac('sha256', 'count:' + process.env.TOKEN_SECRET).update(s).digest('base64url').slice(0, 32);
export function visits(request) {
  const m = /(?:^|;\s*)visits=(\d{4}-\d\d-\d\d)\.(\d+)\.([\w-]+)/.exec(request.headers.get('cookie') ?? '');
  if (!m || m[1] !== today()) return 0;
  const want = Buffer.from(sign(`${m[1]}.${m[2]}`)), got = Buffer.from(m[3]);
  return want.length === got.length && timingSafeEqual(want, got) ? Number(m[2]) : 0;
}
export const visitCookie = (n) => `visits=${today()}.${n}.${sign(`${today()}.${n}`)}; Path=/api; Max-Age=86400; HttpOnly; Secure; SameSite=Strict`;

// A second count by network address, for visitors without cookies. Kept in this instance's memory as a salted hash for one day.
let addresses = new Map(), addressDay = '';
export function addressCount(request, add) {
  if (addressDay !== today()) { addresses = new Map(); addressDay = today(); }
  const ip = (request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0] ?? '').trim();
  const h = sign('address:' + addressDay + ip), n = (addresses.get(h) ?? 0) + add;
  if (add) addresses.set(h, n);
  return n;
}

let cached = { at: 0, value: null };
/** Sign-recognition minutes and credits this account used in about the last 24 hours (the start is rounded down to the hour), and what is left of its 30-day input. */
export async function spent() {
  if (Date.now() - cached.at < 5000) return cached.value;
  const from = Math.floor((Date.now() / 1000 - 86400) / 3600) * 3600;
  const r = await upstream('GET', `/usage?start_time=${from}&bucket=hour&group_by=model`);
  if (!r.ok) { console.error('usage', r.status); throw new Error('usage'); }
  const d = await r.json();
  const signing = d.data.filter((x) => x.model?.startsWith('iris') && x.line !== 'sign_activity_detection');
  const q = d.quota?.input_seconds;
  cached = { at: Date.now(), value: { minutes: signing.reduce((s, x) => s + x.input_seconds, 0) / 60, credits: d.data.reduce((s, x) => s + (x.credits ?? 0), 0), accountSeconds: q?.limit_seconds != null ? q.limit_seconds - q.used_seconds : Infinity } };
  return cached.value;
}

/** Why a new session can't start now, or null. */
export async function blocked(request) {
  const l = limits();
  if (!l.open) return 'closed';
  if (visits(request) >= l.sessionsPerVisitor || addressCount(request, 0) >= l.sessionsPerAddress) return 'visitor_limit';
  const s = await spent();
  // A running session is only counted after it ends, so one full session is held back.
  if (s.minutes + l.sessionSeconds / 60 > l.dailyMinutes || s.credits + l.sessionSeconds / 60 > l.dailyCredits) return 'daily_limit';
  if (s.accountSeconds < l.sessionSeconds) return 'account_limit';
  return null;
}

/** This site's pages forbid referrers, so Firefox puts `Origin: null` on a beacon. Its Sec-Fetch-Site header, which a page can't set, still says where it came from. */
export const sameSiteBeacon = (request) => request.headers.get('origin') === 'null' && request.headers.get('sec-fetch-site') === 'same-origin';

export const guarded = (handler, { beacon = false } = {}) => async (request) => {
  if (!sameSite(request) && !(beacon && sameSiteBeacon(request))) return refuse(403, 'wrong_site');
  let body;
  try { body = JSON.parse((await request.text()) || '{}'); } catch { return refuse(400, 'bad_request'); }
  if (!body || typeof body !== 'object') return refuse(400, 'bad_request');
  // Only the kind of error: its message can repeat what was sent.
  try { return await handler(request, body); }
  catch (e) { console.error(e instanceof Error ? e.name : 'error'); return refuse(502, 'service_error'); }
};
