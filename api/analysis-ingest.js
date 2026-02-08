const { json, readBody, getEnv, verifyJwt, supabaseFetch } = require("./_utils");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  const token = (req.headers["x-lecturer-token"] || "").toString();
  const secret = getEnv("LECTURER_JWT_SECRET", getEnv("LECTURER_PASSWORD"));
  const ok = verifyJwt(token, secret);
  if (!ok) return json(res, 401, { error: "Unauthorized" });

  try {
    const body = await readBody(req);
    const items = Array.isArray(body) ? body : body.items;
    if (!Array.isArray(items) || !items.length) {
      return json(res, 400, { error: "items array required" });
    }

    const payload = items.map((i) => ({
      student_code: i.student_code,
      cycle_id: i.cycle_id || null,
      question_id: i.question_id || null,
      analysis: i.analysis || null,
      score: i.score ?? null,
      tags: i.tags || null,
      visible: i.visible !== false,
    }));

    const resp = await supabaseFetch("/rest/v1/analysis", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(payload),
    });

    if (!resp.ok) {
      const t = await resp.text();
      return json(res, 500, { error: "Supabase error", detail: t });
    }

    const rows = await resp.json();
    return json(res, 200, { ok: true, count: rows.length });
  } catch {
    return json(res, 400, { error: "Invalid request" });
  }
};
