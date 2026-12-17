import { sql } from '../lib/db.js';
import { verifyUser, handler, HttpError } from '../lib/auth.js';
import { normalise, cleanScores } from '../lib/scoring.js';

// POST /api/submit  { courseId, members: [{ id, scores[19], comment }] }
export default handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST.');
  const user = await verifyUser(req);
  const db = sql();
  const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
  const courseId = Number(body.courseId);

  const [me] = await db`SELECT id, name FROM students WHERE course_id = ${courseId} AND lower(email) = ${user.email}`;
  if (!me) throw new HttpError(403, 'You are not registered in this course.');

  const [{ value: allow } = { value: 'false' }] = await db`SELECT value FROM settings WHERE key = 'allow_resubmit'`;
  if (allow !== 'true') {
    const prev = await db`SELECT 1 FROM submissions WHERE course_id = ${courseId} AND evaluator_id = ${me.id} LIMIT 1`;
    if (prev.length) throw new HttpError(409, 'You have already submitted an evaluation for this course.');
  }

  const members = Array.isArray(body.members) ? body.members : [];
  if (members.length < 2) throw new HttpError(400, 'Select at least one other group member.');
  const ids = members.map(m => Number(m.id));
  if (new Set(ids).size !== ids.length) throw new HttpError(400, 'A member appears twice.');
  if (!ids.includes(me.id)) throw new HttpError(400, 'You must also evaluate yourself.');

  const valid = await db`SELECT id, name FROM students WHERE course_id = ${courseId} AND id = ANY(${ids})`;
  if (valid.length !== ids.length) throw new HttpError(400, 'Some members are not in this course.');
  const nameOf = Object.fromEntries(valid.map(v => [v.id, v.name]));

  const rows = members.map(m => {
    let scores;
    try { scores = cleanScores(m.scores, nameOf[m.id]); } catch (e) { throw new HttpError(400, e.message); }
    return { id: Number(m.id), scores, total: normalise(scores), comment: String(m.comment || '').slice(0, 5000) };
  });

  // Rule: the highest final score may belong to one member only.
  const max = Math.max(...rows.map(r => r.total));
  const tied = rows.filter(r => r.total === max).length;
  if (tied > 1) throw new HttpError(400, `The top score cannot be tied (${tied} members at ${max}).`);

  // One transaction: submission header + one row per evaluated member.
  const queries = [
    db`INSERT INTO submissions (course_id, evaluator_id, evaluator_email) VALUES (${courseId}, ${me.id}, ${user.email})`,
    ...rows.map(r => db`
      INSERT INTO evaluations (submission_id, evaluatee_id, scores, total, comment)
      VALUES ((SELECT max(id) FROM submissions WHERE evaluator_id = ${me.id}), ${r.id}, ${r.scores}, ${r.total}, ${r.comment})`)
  ];
  await db.transaction(queries);
  return { ok: true, message: `Saved ${rows.length} evaluations.` };
});
