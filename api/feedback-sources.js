const { json, readBody, getEnv, verifyJwt, supabaseFetch } = require("./_utils");

module.exports = async function handler(req, res) {
  const token = (req.headers["x-lecturer-token"] || "").toString();
  const secret = getEnv("LECTURER_JWT_SECRET", getEnv("LECTURER_PASSWORD"));
  const ok = verifyJwt(token, secret);

  if (!ok) {
    return json(res, 401, { error: "Unauthorized" });
  }

  if (req.method === "GET") {
    const resp = await supabaseFetch(
      "/rest/v1/feedback_sources?select=*&order=label.asc",
      { method: "GET" }
    );
    if (!resp.ok) {
      const t = await resp.text();
      return json(res, 500, { error: "Supabase error", detail: t });
    }
    const rows = await resp.json();
    return json(res, 200, { ok: true, sources: rows });
  }

  if (req.method === "POST") {
    try {
      const body = await readBody(req);
      const items = Array.isArray(body.items) ? body.items : [body];
      const payload = items
        .filter((i) => i && i.label && i.file)
        .map((i) => ({ label: i.label, file: i.file }));

      if (!payload.length) {
        return json(res, 400, { error: "items required" });
      }

      const resp = await supabaseFetch("/rest/v1/feedback_sources", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(payload)
      });

      if (!resp.ok) {
        const t = await resp.text();
        return json(res, 500, { error: "Supabase error", detail: t });
      }

      const rows = await resp.json();
      return json(res, 200, { ok: true, sources: rows });
    } catch {
      return json(res, 400, { error: "Invalid request" });
    }
  }

  if (req.method === "DELETE") {
    try {
      const body = await readBody(req);
      if (!body.id) return json(res, 400, { error: "id required" });

      const resp = await supabaseFetch(
        `/rest/v1/feedback_sources?id=eq.${encodeURIComponent(body.id)}`,
        { method: "DELETE", headers: { Prefer: "return=representation" } }
      );
      if (!resp.ok) {
        const t = await resp.text();
        return json(res, 500, { error: "Supabase error", detail: t });
      }
      const rows = await resp.json();
      return json(res, 200, { ok: true, sources: rows });
    } catch {
      return json(res, 400, { error: "Invalid request" });
    }
  }

  return json(res, 405, { error: "Method not allowed" });
};
