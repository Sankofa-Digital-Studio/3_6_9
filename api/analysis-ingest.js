const { json, readBody, getEnv, verifyJwt, supabaseFetch } = require("./_utils");

function coalesce(obj, keys) {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
}

function toBool(val, fallback = false) {
  return typeof val === "boolean" ? val : fallback;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  const token = (req.headers["x-lecturer-token"] || "").toString();
  const secret = getEnv("LECTURER_JWT_SECRET");
  if (!secret) return json(res, 500, { error: "Server not configured" });
  const ok = verifyJwt(token, secret);
  if (!ok) return json(res, 401, { error: "Unauthorized" });

  try {
    const body = await readBody(req);
    const items = Array.isArray(body) ? body : body.items;
    if (!Array.isArray(items) || !items.length) {
      return json(res, 400, { error: "items array required" });
    }

    const payload = [];
    for (let idx = 0; idx < items.length; idx++) {
      const i = items[idx] || {};

      // Accept both frontend camelCase and backend snake_case.
      const student_code = String(
        coalesce(i, ["student_code", "studentId", "student_id"]) || ""
      ).trim();
      const cycle_id = coalesce(i, ["cycle_id", "cycleId"]) || null;
      const question_id = coalesce(i, ["question_id", "questionId"]) || null;
      const analysis = String(coalesce(i, ["analysis"]) || "").trim();
      const score = typeof i.score === "number" ? i.score : i.score ?? null;
      const tags = Array.isArray(i.tags) ? i.tags : (i.tags ? [String(i.tags)] : null);
      const visible = toBool(i.visible, false); // safer default: hidden unless explicit

      if (!student_code) {
        return json(res, 400, { error: `items[${idx}].student_code required` });
      }
      if (!analysis) {
        return json(res, 400, { error: `items[${idx}].analysis required` });
      }

      payload.push({
        student_code,
        cycle_id,
        question_id,
        analysis,
        score,
        tags,
        visible,
      });
    }

    let resp;
    try {
      resp = await supabaseFetch("/rest/v1/analysis", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      return json(res, 500, { error: "Server not configured" });
    }

    if (!resp.ok) {
      const t = await resp.text();
      return json(res, 500, { error: "Supabase error", detail: t });
    }

    const rows = await resp.json();
    return json(res, 200, { ok: true, count: rows.length });
  } catch (err) {
    return json(res, 400, { error: "Invalid request" });
  }
};
