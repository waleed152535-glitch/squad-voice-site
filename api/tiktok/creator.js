// GET /api/tiktok/creator -> creator_info/query for the connected account.
import { requireSession, tiktok, handler } from '../_lib.js';

export default handler(['GET'], async (req, res) => {
  const s = await requireSession(req, res);
  const d = await tiktok('/v2/post/publish/creator_info/query/', s.access_token);
  res.status(200).json(d);
});
