// PUT /api/tiktok/upload?url=<upload_url> -> relays one small chunk to TikTok.
// Only a fallback for when the browser cannot PUT to TikTok directly. Vercel
// limits request bodies to 4.5 MB, so this works for single-chunk videos < 4 MB.
import { requireSession, handler, HttpError } from '../_lib.js';

export const config = { api: { bodyParser: false } };

export default handler(['PUT'], async (req, res) => {
  await requireSession(req, res);
  let target;
  try { target = new URL(req.query.url); } catch { throw new HttpError(400, 'bad_url', 'Missing upload URL.'); }
  if (target.protocol !== 'https:' || !target.hostname.endsWith('.tiktokapis.com')) {
    throw new HttpError(400, 'bad_url', 'Upload URL must be a TikTok URL.');
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const r = await fetch(target, {
    method: 'PUT',
    headers: {
      'Content-Type': req.headers['content-type'] || 'video/mp4',
      'Content-Range': req.headers['x-content-range'] || `bytes 0-${body.length - 1}/${body.length}`,
    },
    body,
  });
  res.status(r.status).json({ status: r.status });
});
