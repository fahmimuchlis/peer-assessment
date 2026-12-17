import { sql } from '../../lib/db.js';
import { verifyUser, isAdmin, handler, HttpError } from '../../lib/auth.js';

// POST /api/admin/courses { id, name, academic_year, course_code } -> edit a course's code, name or academic year
export default handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST.');
  const user = await verifyUser(req);
  if (!(await isAdmin(user.email))) throw new HttpError(403, 'Lecturer access only.');
  const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
  const id = Number(body.id);
  const name = String(body.name || '').trim();
  const year = String(body.academic_year || '').trim();
  const code = String(body.course_code || '').trim();
  if (!id || !name) throw new HttpError(400, 'Course name is required.');
  const db = sql();
  const clash = await db`SELECT 1 FROM courses WHERE name = ${name} AND academic_year = ${year} AND id <> ${id}`;
  if (clash.length) throw new HttpError(409, 'Another course already has that name and academic year.');
  const r = await db`UPDATE courses SET name = ${name}, academic_year = ${year}, course_code = ${code} WHERE id = ${id} RETURNING id`;
  if (!r.length) throw new HttpError(404, 'Course not found.');
  return { ok: true };
});
