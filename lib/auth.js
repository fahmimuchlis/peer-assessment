import { OAuth2Client } from 'google-auth-library';

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const client = new OAuth2Client(CLIENT_ID);

export class HttpError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

/** Verifies the Google ID token from the Authorization header. Returns { email, name }. */
export async function verifyUser(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) throw new HttpError(401, 'Not signed in.', 'NO_TOKEN');
  let payload;
  try {
    const ticket = await client.verifyIdToken({ idToken: token, audience: CLIENT_ID });
    payload = ticket.getPayload();
  } catch {
    throw new HttpError(401, 'Login session is invalid or expired. Please sign in again.', 'BAD_TOKEN');
  }
  if (!payload.email_verified) throw new HttpError(403, 'Google email is not verified.');
  return { email: payload.email.toLowerCase(), name: payload.name || '' };
}

export function isAdmin(email) {
  return (process.env.ADMIN_EMAILS || '')
    .split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
    .includes(email);
}

/** Wraps a handler: JSON responses + uniform error handling. */
export function handler(fn) {
  return async (req, res) => {
    try {
      const out = await fn(req, res);
      if (out !== undefined) res.status(200).json(out);
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(e);
      res.status(status).json({ ok: false, code: e.code, message: status === 500 ? 'Server error: ' + e.message : e.message });
    }
  };
}
