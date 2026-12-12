// POST /api/auth/logout -> revokes the TikTok token and clears the session.
import { readCookies, unseal, revoke, clearSession, handler } from '../_lib.js';

export default handler(['POST'], async (req, res) => {
  const s = unseal(readCookies(req).sv_tt || '');
  if (s?.access_token) await revoke(s.access_token);
  clearSession(res);
  res.status(200).json({ ok: true });
});
