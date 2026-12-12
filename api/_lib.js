// Shared helpers for the Squad Voice TikTok functions.
// Files starting with "_" are not exposed as routes by Vercel.
import crypto from 'node:crypto';

export const REDIRECT_URI = process.env.TIKTOK_REDIRECT_URI || 'https://squad-voice-site.vercel.app/callback';
export const SCOPES = 'user.info.basic,video.upload,video.publish';
const API = 'https://open.tiktokapis.com';
const SESSION_COOKIE = 'sv_tt';
const STATE_COOKIE = 'sv_tt_state';

export function clientKey() {
  const k = process.env.TIKTOK_CLIENT_KEY;
  if (!k) throw new HttpError(500, 'server_not_configured', 'TIKTOK_CLIENT_KEY is not set in Vercel.');
  return k;
}

export function clientSecret() {
  const s = process.env.TIKTOK_CLIENT_SECRET;
  if (!s) throw new HttpError(500, 'server_not_configured', 'TIKTOK_CLIENT_SECRET is not set in Vercel.');
  return s;
}

export class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

// ---------- encrypted cookies (AES-256-GCM) ----------
function key() {
  const base = process.env.SESSION_SECRET || clientSecret();
  return crypto.createHash('sha256').update('squad-voice-session:' + base).digest();
}
export function seal(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}
export function unseal(str) {
  try {
    const buf = Buffer.from(str, 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8'));
  } catch { return null; }
}

export function readCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
function addCookie(res, c) {
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', prev ? [].concat(prev, c) : c);
}
export function setState(res, state) { addCookie(res, cookie(STATE_COOKIE, state, 600)); }
export function getState(req) { return readCookies(req)[STATE_COOKIE]; }
export function clearState(res) { addCookie(res, cookie(STATE_COOKIE, '', 0)); }
export function setSession(res, s) {
  // Lifetime of the cookie follows the refresh token (TikTok: 365 days).
  const maxAge = Math.max(60, Math.floor((s.refresh_expires_at - Date.now()) / 1000));
  addCookie(res, cookie(SESSION_COOKIE, seal(s), maxAge));
}
export function clearSession(res) { addCookie(res, cookie(SESSION_COOKIE, '', 0)); }

function toSession(t) {
  const now = Date.now();
  return {
    open_id: t.open_id,
    scope: t.scope,
    access_token: t.access_token,
    expires_at: now + (t.expires_in - 60) * 1000,
    refresh_token: t.refresh_token,
    refresh_expires_at: now + t.refresh_expires_in * 1000,
  };
}

// ---------- OAuth ----------
async function tokenRequest(params) {
  const r = await fetch(`${API}/v2/oauth/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Cache-Control': 'no-cache' },
    body: new URLSearchParams({ client_key: clientKey(), client_secret: clientSecret(), ...params }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error || !j.access_token) {
    throw new HttpError(400, j.error || 'token_error', j.error_description || 'TikTok did not return a token.');
  }
  return toSession(j);
}
export function exchangeCode(code) {
  return tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: REDIRECT_URI });
}
export async function revoke(token) {
  await fetch(`${API}/v2/oauth/revoke/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_key: clientKey(), client_secret: clientSecret(), token }),
  }).catch(() => {});
}

// Returns a valid session, refreshing the access token when it has expired.
export async function requireSession(req, res) {
  const raw = readCookies(req)[SESSION_COOKIE];
  let s = raw && unseal(raw);
  if (!s) throw new HttpError(401, 'not_connected', 'Connect your TikTok account first.');
  if (Date.now() >= s.expires_at) {
    if (Date.now() >= s.refresh_expires_at) { clearSession(res); throw new HttpError(401, 'not_connected', 'Your TikTok login expired. Connect again.'); }
    try {
      s = await tokenRequest({ grant_type: 'refresh_token', refresh_token: s.refresh_token });
    } catch (e) {
      clearSession(res);
      throw new HttpError(401, 'not_connected', 'Your TikTok login expired. Connect again.');
    }
    setSession(res, s);
  }
  return s;
}

// ---------- Content Posting API ----------
export async function tiktok(path, token, body) {
  const r = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify(body || {}),
  });
  const j = await r.json().catch(() => ({}));
  const err = j.error || {};
  if (!r.ok || (err.code && err.code !== 'ok')) {
    throw new HttpError(r.status >= 400 ? r.status : 400, err.code || 'tiktok_error', err.message || `TikTok returned HTTP ${r.status}.`);
  }
  return j.data || {};
}

// ---------- request helpers ----------
export async function readJson(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

export function handler(methods, fn) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (!methods.includes(req.method)) throw new HttpError(405, 'method_not_allowed', 'Method not allowed.');
      await fn(req, res);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (!(e instanceof HttpError)) console.error(e);
      res.status(status).json({ error: e.code || 'server_error', message: e.message || 'Something went wrong.' });
    }
  };
}
