// Creates the tables and (optionally) imports a student CSV with header academic_year,course,name,email,group.
// Usage: DATABASE_URL=postgres://... node scripts/setup-db.js [path/to/students.csv]
// Keep student CSVs out of git: they contain personal data.
import { neon } from '@neondatabase/serverless';
import { readFileSync } from 'node:fs';

const sql = neon(process.env.DATABASE_URL);
const here = new URL('../db/', import.meta.url);

const schema = readFileSync(new URL('schema.sql', here), 'utf8');
for (const stmt of schema.split(/;\s*\n/).map(s => s.replace(/--.*$/gm, '').trim()).filter(Boolean)) {
  await sql.query(stmt);
}

function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const csvPath = process.argv[2];
if (!csvPath) { console.log('Schema ready. No CSV given, no students imported.'); process.exit(0); }
const [head, ...data] = parseCsv(readFileSync(csvPath, 'utf8'));
const idx = Object.fromEntries(head.map((h, i) => [h.trim(), i]));
const rows = data.filter(r => r[idx.course] && r[idx.name]).map(r => ({
  year: (r[idx.academic_year] || '').trim(), course: r[idx.course].trim(), name: r[idx.name].trim(),
  email: (r[idx.email] || '').trim().toLowerCase() || null, group: (r[idx.group] || '').trim() || null
}));
const keys = [...new Map(rows.map(r => [r.year + '\u0000' + r.course, r])).values()];
const courses = keys.map(k => k.year ? `${k.course} (${k.year})` : k.course);
await sql`INSERT INTO courses (name, academic_year)
  SELECT * FROM unnest(${keys.map(r => r.course)}::text[], ${keys.map(r => r.year)}::text[])
  ON CONFLICT (name, academic_year) DO NOTHING`;
await sql`
  INSERT INTO students (course_id, name, email, group_no)
  SELECT c.id, r.name, r.email, r.grp
  FROM unnest(${rows.map(r => r.course)}::text[], ${rows.map(r => r.year)}::text[], ${rows.map(r => r.name)}::text[],
              ${rows.map(r => r.email)}::text[], ${rows.map(r => r.group)}::text[]) AS r(course, yr, name, email, grp)
  JOIN courses c ON c.name = r.course AND c.academic_year = r.yr
  ON CONFLICT (course_id, name) DO UPDATE SET email = EXCLUDED.email, group_no = EXCLUDED.group_no`;
const [{ n }] = await sql`SELECT count(*)::int AS n FROM students`;
console.log(`Schema ready. ${rows.length} rows imported, ${n} students in database, courses: ${courses.join(', ')}`);
