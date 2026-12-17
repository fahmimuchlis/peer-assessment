import { sql } from '../lib/db.js';
import { verifyUser, isAdmin, handler, HttpError } from '../lib/auth.js';

// GET /api/me — who am I, which courses am I registered in, who is in them.
export default handler(async (req) => {
  const user = await verifyUser(req);
  const db = sql();
  const mine = await db`
    SELECT s.id, s.name, s.group_no, c.id AS course_id, c.name AS course, c.academic_year, c.course_code
    FROM students s JOIN courses c ON c.id = s.course_id
    WHERE lower(s.email) = ${user.email}
    ORDER BY c.academic_year DESC, c.name`;
  const admin = (await isAdmin(user.email));
  if (mine.length === 0 && !admin) {
    throw new HttpError(403, `Email ${user.email} is not registered. Please contact your lecturer.`, 'NOT_REGISTERED');
  }
  const [{ value: allow } = { value: 'false' }] = await db`SELECT value FROM settings WHERE key = 'allow_resubmit'`;
  const courseIds = mine.map(m => m.course_id);
  const members = courseIds.length ? await db`
    SELECT id, name, group_no, course_id FROM students WHERE course_id = ANY(${courseIds}) ORDER BY name` : [];
  const done = courseIds.length ? await db`
    SELECT DISTINCT course_id FROM submissions WHERE evaluator_id = ANY(${mine.map(m => m.id)})` : [];
  const doneSet = new Set(done.map(d => d.course_id));

  return {
    ok: true,
    email: user.email,
    isAdmin: admin,
    allowResubmit: allow === 'true',
    courses: mine.map(m => ({
      courseId: m.course_id,
      course: (m.course_code ? m.course_code + ' – ' : '') + m.course + (m.academic_year ? ` (${m.academic_year})` : ''),
      courseCode: m.course_code,
      academicYear: m.academic_year,
      me: { id: m.id, name: m.name, group: m.group_no },
      submitted: doneSet.has(m.course_id),
      students: members.filter(s => s.course_id === m.course_id)
        .map(s => ({ id: s.id, name: s.name, group: s.group_no }))
    }))
  };
});
