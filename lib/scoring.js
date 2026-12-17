export const QUESTION_COUNT = 19;

/** Same formula as the original form: raw sum of 19 sliders (1–4) normalised to 0–100. */
export function normalise(scores) {
  const raw = scores.reduce((a, b) => a + b, 0);
  return Math.max(0, Math.round(((raw - 19) / 57) * 100 * 100) / 100);
}

export function cleanScores(scores, who) {
  if (!Array.isArray(scores) || scores.length !== QUESTION_COUNT) throw new Error(`Incomplete scores for ${who}.`);
  return scores.map(s => {
    const v = Math.round(Number(s) * 10) / 10;
    if (!(v >= 1 && v <= 4)) throw new Error(`Score out of range (1–4) for ${who}.`);
    return v;
  });
}
