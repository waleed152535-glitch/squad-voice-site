// POST /api/tiktok/init -> Direct Post init with source FILE_UPLOAD.
// Body: { title, privacy_level, disable_comment, disable_duet, disable_stitch,
//         brand_organic_toggle, brand_content_toggle, is_aigc, video_size }
import { requireSession, tiktok, readJson, handler, HttpError } from '../_lib.js';

const MB = 1024 * 1024;
const PRIVACY = ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY'];

// TikTok's rules: chunks 5-64 MB, last chunk may hold the remainder (up to 128 MB),
// files under 5 MB go in one chunk, total_chunk_count = floor(size / chunk_size).
export function chunkPlan(size) {
  if (size < 5 * MB) return { chunk_size: size, total_chunk_count: 1 };
  const chunk_size = Math.min(size, 10 * MB);
  return { chunk_size, total_chunk_count: Math.floor(size / chunk_size) };
}

export default handler(['POST'], async (req, res) => {
  const b = await readJson(req);
  const size = Number(b.video_size);
  if (!Number.isSafeInteger(size) || size <= 0) throw new HttpError(400, 'bad_size', 'Choose a video first.');
  if (size > 4 * 1024 * MB) throw new HttpError(400, 'too_large', 'Videos must be under 4 GB.');
  if (!PRIVACY.includes(b.privacy_level)) throw new HttpError(400, 'privacy_required', 'Choose who can view this video.');
  if (b.brand_content_toggle && b.privacy_level === 'SELF_ONLY') {
    throw new HttpError(400, 'branded_private', 'Branded content visibility cannot be set to private.');
  }
  const s = await requireSession(req, res);
  // Re-check against the creator's current options before sending anything.
  const creator = await tiktok('/v2/post/publish/creator_info/query/', s.access_token);
  if (!(creator.privacy_level_options || []).includes(b.privacy_level)) {
    throw new HttpError(400, 'privacy_not_allowed', 'That privacy option is not available for this account.');
  }
  const plan = chunkPlan(size);
  const data = await tiktok('/v2/post/publish/video/init/', s.access_token, {
    post_info: {
      title: String(b.title || '').slice(0, 2200),
      privacy_level: b.privacy_level,
      disable_comment: !!b.disable_comment || !!creator.comment_disabled,
      disable_duet: !!b.disable_duet || !!creator.duet_disabled,
      disable_stitch: !!b.disable_stitch || !!creator.stitch_disabled,
      brand_organic_toggle: !!b.brand_organic_toggle,
      brand_content_toggle: !!b.brand_content_toggle,
      is_aigc: !!b.is_aigc,
    },
    source_info: { source: 'FILE_UPLOAD', video_size: size, ...plan },
  });
  res.status(200).json({ publish_id: data.publish_id, upload_url: data.upload_url, ...plan, video_size: size });
});
