import { sql } from '../../lib/db.js';
import { verifyUser, isAdmin, ownerEmails, ensureAdminsTable, handler, HttpError } from '../../lib/auth.js';

const GMAIL = /^[^\s@'"<>`]+@[^\s@'"<>`]+\.[^\s@'"<>`]+$/;

// GET    /api/admin/lecturers                     -> list lecturers
// POST   /api/admin/lecturers { email }           -> add a lecturer
// DELETE /api/admin/lecturers { email }           -> remove a lecturer (main lecturers cannot be removed)
export default handler(async (req) => {
  const user = await verifyUser(req);
  if (!(await isAdmin(user.email))) throw new HttpError(403, 'Lecturer access only.');
  await ensureAdminsTable();
  const db = sql();
  const owners = ownerEmails();

  if (req.method === 'POST' || req.method === 'DELETE') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const email = String(body.email || '').trim().toLowerCase();
    if (!GMAIL.test(email)) throw new HttpError(400, 'Enter a valid email address.');
    if (req.method === 'POST') {
      if (owners.includes(email)) throw new HttpError(400, 'That email is already a main lecturer.');
      await db`INSERT INTO admins (email, added_by) VALUES (${email}, ${user.email}) ON CONFLICT (email) DO NOTHING`;
    } else {
      if (owners.includes(email)) throw new HttpError(400, 'Main lecturers are set in Vercel and cannot be removed here.');
      if (email === user.email) throw new HttpError(400, 'You cannot remove yourself.');
      await db`DELETE FROM admins WHERE email = ${email}`;
    }
  } else if (req.method !== 'GET') {
    throw new HttpError(405, 'Use GET, POST or DELETE.');
  }

  const added = await db`SELECT email, added_by, created_at FROM admins ORDER BY created_at`;
  return {
    ok: true,
    me: user.email,
    lecturers: [
      ...owners.map(email => ({ email, main: true })),
      ...added.map(a => ({ email: a.email, main: false, added_by: a.added_by, created_at: a.created_at }))
    ]
  };
});
