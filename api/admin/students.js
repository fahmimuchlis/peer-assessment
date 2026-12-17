import { sql } from '../../lib/db.js';
import { verifyUser, isAdmin, handler, HttpError } from '../../lib/auth.js';

// POST /api/admin/students  { rows: [{ academic_year, course_code, course, name, email, group }] }
// Adds new students or updates email/group of existing ones (matched by academic year + course + name).
/** One entry per course (academic year + name); the code is the first non-empty one given. */
function courseKeysOf(rows) {
  const m = new Map();
  for (const r of rows) {
    const k = r.year + '\u0000' + r.course, cur = m.get(k);
    if (!cur) m.set(k, { year: r.year, course: r.course, code: r.code });
    else if (!cur.code && r.code) cur.code = r.code;
  }
  return [...m.values()];
}

export default handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST.');
  const user = await verifyUser(req);
  if (!(await isAdmin(user.email))) throw new HttpError(403, 'Lecturer access only.');
  const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
  const rows = (body.rows || [])
    .map(r => ({
      year: String(r.academic_year ?? r.tahun_ajaran ?? r.year ?? '').trim(),
      code: String(r.course_code ?? r.kode_mk ?? r.code ?? '').trim(),
      course: String(r.course || '').trim(),
      name: String(r.name || '').trim(),
      email: String(r.email || '').trim().toLowerCase() || null,
      group: String(r.group ?? '').trim() || null
    }))
    .filter(r => r.course && r.name);
  if (!rows.length) throw new HttpError(400, 'No valid rows (need course and name).');
  const db = sql();
  const courseKeys = courseKeysOf(rows);
  await db`INSERT INTO courses (name, academic_year, course_code)
    SELECT * FROM unnest(${courseKeys.map(r => r.course)}::text[], ${courseKeys.map(r => r.year)}::text[], ${courseKeys.map(r => r.code)}::text[])
    ON CONFLICT (name, academic_year) DO UPDATE
      SET course_code = CASE WHEN EXCLUDED.course_code <> '' THEN EXCLUDED.course_code ELSE courses.course_code END`;
  await db`
    INSERT INTO students (course_id, name, email, group_no)
    SELECT c.id, r.name, r.email, r.grp
    FROM unnest(${rows.map(r => r.course)}::text[], ${rows.map(r => r.year)}::text[], ${rows.map(r => r.name)}::text[],
                ${rows.map(r => r.email)}::text[], ${rows.map(r => r.group)}::text[]) AS r(course, yr, name, email, grp)
    JOIN courses c ON c.name = r.course AND c.academic_year = r.yr
    ON CONFLICT (course_id, name) DO UPDATE SET email = EXCLUDED.email, group_no = EXCLUDED.group_no`;
  return { ok: true, message: `Imported ${rows.length} students into ${courseKeys.length} course(s).` };
});
