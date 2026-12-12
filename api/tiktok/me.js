// GET /api/tiktok/me -> whether a TikTok account is connected (no TikTok call).
import { readCookies, unseal, handler } from '../_lib.js';

export default handler(['GET'], async (req, res) => {
  const s = unseal(readCookies(req).sv_tt || '');
  res.status(200).json({ connected: !!s && Date.now() < s.refresh_expires_at });
});
