// POST /api/auth/callback {code, state} -> exchanges the code for tokens and
// stores them in an encrypted, HttpOnly cookie. Called by /callback.
import { exchangeCode, getState, clearState, setSession, readJson, handler, HttpError } from '../_lib.js';

export default handler(['POST'], async (req, res) => {
  const { code, state } = await readJson(req);
  const expected = getState(req);
  clearState(res);
  if (!code) throw new HttpError(400, 'missing_code', 'TikTok did not return an authorization code.');
  if (!state || !expected || state !== expected) {
    throw new HttpError(400, 'bad_state', 'This login link is stale or was not started here. Please connect again.');
  }
  const session = await exchangeCode(code);
  setSession(res, session);
  res.status(200).json({ ok: true, scope: session.scope });
});
