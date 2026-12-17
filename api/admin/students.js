import { sql } from '../../lib/db.js';
import { verifyUser, isAdmin, handler, HttpError } from '../../lib/auth.js';

// POST /api/admin/students  { rows: [{ course, name, email, group }] }
// Adds new students or updates email/group of existing ones (matched by course + name).
export default handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST.');
  const user = await verifyUser(req);
  if (!(await isAdmin(user.email))) throw new HttpError(403, 'Lecturer access only.');
  const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
  const rows = (body.rows || [])
    .map(r => ({
      course: String(r.course || '').trim(),
      name: String(r.name || '').trim(),
      email: String(r.email || '').trim().toLowerCase() || null,
      group: String(r.group ?? '').trim() || null
    }))
    .filter(r => r.course && r.name);
  if (!rows.length) throw new HttpError(400, 'No valid rows (need course and name).');
  const db = sql();
  const courses = [...new Set(rows.map(r => r.course))];
  await db`INSERT INTO courses (name) SELECT unnest(${courses}::text[]) ON CONFLICT (name) DO NOTHING`;
  await db`
    INSERT INTO students (course_id, name, email, group_no)
    SELECT c.id, r.name, r.email, r.grp
    FROM unnest(${rows.map(r => r.course)}::text[], ${rows.map(r => r.name)}::text[],
                ${rows.map(r => r.email)}::text[], ${rows.map(r => r.group)}::text[]) AS r(course, name, email, grp)
    JOIN courses c ON c.name = r.course
    ON CONFLICT (course_id, name) DO UPDATE SET email = EXCLUDED.email, group_no = EXCLUDED.group_no`;
  return { ok: true, message: `Imported ${rows.length} students into ${courses.length} course(s).` };
});
