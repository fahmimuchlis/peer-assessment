import { sql } from '../../lib/db.js';
import { verifyUser, isAdmin, handler, HttpError } from '../../lib/auth.js';

// GET /api/admin/results             -> course list with progress
// GET /api/admin/results?courseId=N  -> per-student summary + every evaluation row
export default handler(async (req) => {
  const user = await verifyUser(req);
  if (!(await isAdmin(user.email))) throw new HttpError(403, 'Lecturer access only.');
  const db = sql();
  const courseId = req.query.courseId ? Number(req.query.courseId) : null;

  if (!courseId) {
    const courses = await db`
      SELECT c.id, c.name, c.academic_year, c.course_code,
        (SELECT count(*) FROM students s WHERE s.course_id = c.id)::int AS students,
        (SELECT count(*) FROM students s WHERE s.course_id = c.id AND s.email IS NOT NULL AND s.email <> '')::int AS with_email,
        (SELECT count(DISTINCT evaluator_id) FROM submissions x WHERE x.course_id = c.id)::int AS submitted
      FROM courses c ORDER BY c.academic_year DESC, c.name`;
    return { ok: true, courses };
  }

  const summary = await db`
    SELECT s.id, s.name, s.email, s.group_no,
      round(avg(e.total), 2)::float AS final_score,
      count(e.id)::int AS times_evaluated,
      (SELECT count(*) FROM submissions x WHERE x.evaluator_id = s.id)::int AS submitted
    FROM students s
    LEFT JOIN evaluations e ON e.evaluatee_id = s.id
    WHERE s.course_id = ${courseId}
    GROUP BY s.id ORDER BY length(s.group_no) NULLS LAST, s.group_no, s.name`;
  const rows = await db`
    SELECT x.created_at, x.evaluator_email, ev.name AS evaluator, ee.name AS evaluatee,
      e.scores::float[] AS scores, e.total::float AS total, e.comment
    FROM evaluations e
    JOIN submissions x ON x.id = e.submission_id
    JOIN students ev ON ev.id = x.evaluator_id
    JOIN students ee ON ee.id = e.evaluatee_id
    WHERE x.course_id = ${courseId}
    ORDER BY x.created_at, ev.name, ee.name`;
  return { ok: true, summary, rows };
});
