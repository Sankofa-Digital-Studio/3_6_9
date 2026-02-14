const { json, readBody, supabaseFetch } = require("./_utils");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  try {
    const body = await readBody(req);
    const payload = {
      student_code: body.student_code || null,
      title: body.title || "Client error",
      detail: body.detail || null,
      context: body.context || null,
      stack: body.stack || null,
      url: body.url || null
    };

    const resp = await supabaseFetch("/rest/v1/error_logs", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(payload)
    });

    if (!resp.ok) {
      const t = await resp.text();
      return json(res, 500, { error: "Supabase error", detail: t });
    }

    const rows = await resp.json();
    return json(res, 200, { ok: true, error: rows[0] });
  } catch {
    return json(res, 400, { error: "Invalid request" });
  }
};
