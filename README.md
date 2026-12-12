# Squad Voice site

Static pages (`/`, `/terms`, `/privacy`, `/callback`) plus the TikTok posting page (`/post`) and its Vercel serverless functions in `api/`.

## Vercel environment variables

| Name | Required | Value |
|---|---|---|
| `TIKTOK_CLIENT_SECRET` | yes | Client secret from the TikTok developer portal. Never commit it. |
| `TIKTOK_CLIENT_KEY` | no | Defaults to `aw6ghvop7v9xffyb`. Set it to the Sandbox client key when testing in Sandbox, if that key differs. |
| `TIKTOK_REDIRECT_URI` | no | Defaults to `https://squad-voice-site.vercel.app/callback`. |
| `SESSION_SECRET` | no | Long random string used to encrypt the login cookie. Defaults to a key derived from the client secret. |

After changing environment variables, redeploy.

## Flow

1. `/post` → "Continue with TikTok" → `/api/auth/start` (sets a state cookie, redirects to TikTok).
2. TikTok returns to `/callback`, which posts the code to `/api/auth/callback`. Tokens are stored only in an encrypted, HttpOnly cookie (no database).
3. `/post` loads `creator_info/query` on every render, then shows the Direct Post form.
4. Post → `/api/tiktok/init` (FILE_UPLOAD) → the browser PUTs the file to TikTok's `upload_url` in chunks (small files fall back to `/api/tiktok/upload` if the browser cannot reach TikTok directly) → `/api/tiktok/status` is polled until `PUBLISH_COMPLETE` or `FAILED`.

Unaudited TikTok apps can only post with privacy "Only me" (SELF_ONLY) to a private account.
