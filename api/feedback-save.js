const { json, readBody, getEnv, verifyJwt, supabaseFetch } = require("./_utils");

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
    const required = ["student_code"];
    for (const r of required) {
      if (!body[r]) return json(res, 400, { error: `${r} required` });
    }

    const payload = {
      student_code: body.student_code,
      cycle_id: body.cycle_id || null,
      topic_id: body.topic_id || null,
      question_id: body.question_id || null,
      title: body.title || null,
      intro: body.intro || null,
      did_right_html: body.did_right_html || null,
      hesitated_html: body.hesitated_html || null,
      why_html: body.why_html || null,
      source_label: body.source_label || null,
      source_file: body.source_file || null,
      visible: body.visible !== false,
    };

    let resp;
    try {
      resp = await supabaseFetch("/rest/v1/feedback", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(payload),
      });
    } catch {
      return json(res, 500, { error: "Server not configured" });
    }

    if (!resp.ok) {
      const t = await resp.text();
      return json(res, 500, { error: "Supabase error", detail: t });
    }
    const rows = await resp.json();
    return json(res, 200, { ok: true, feedback: rows[0] });
  } catch {
    return json(res, 400, { error: "Invalid request" });
  }
};
