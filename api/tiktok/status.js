// POST /api/tiktok/status {publish_id} -> publish status fetch.
import { requireSession, tiktok, readJson, handler, HttpError } from '../_lib.js';

export default handler(['POST'], async (req, res) => {
  const { publish_id } = await readJson(req);
  if (!publish_id) throw new HttpError(400, 'missing_publish_id', 'Missing publish_id.');
  const s = await requireSession(req, res);
  const d = await tiktok('/v2/post/publish/status/fetch/', s.access_token, { publish_id });
  res.status(200).json(d);
});
