// GET /api/auth/start -> redirects to TikTok's consent screen.
import crypto from 'node:crypto';
import { CLIENT_KEY, REDIRECT_URI, SCOPES, setState, handler } from '../_lib.js';

export default handler(['GET'], async (req, res) => {
  const state = crypto.randomBytes(16).toString('hex');
  setState(res, state);
  const url = new URL('https://www.tiktok.com/v2/auth/authorize/');
  url.search = new URLSearchParams({
    client_key: CLIENT_KEY,
    response_type: 'code',
    scope: SCOPES,
    redirect_uri: REDIRECT_URI,
    state,
  }).toString();
  res.statusCode = 302;
  res.setHeader('Location', url.toString());
  res.end();
});
