const { getSupabaseUrl, getSupabaseServiceKey, json, readBody, supabaseFetch } = require("./_utils");

let errorLogsTableUnavailable = false;
function isMissingErrorLogsTable(status, text) {
  if (status !== 404) return false;

  try {
    const parsed = JSON.parse(text || "{}");
    const message = String(parsed?.message || "");
    return parsed?.code === "PGRST205" && message.includes("public.error_logs");
  } catch {
    return false;
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  try {
    // Error logging must never break the app experience. If the server isn't configured
    // (common in new Vercel environments), acknowledge and no-op.
    const hasSupabase = !!getSupabaseUrl() && !!getSupabaseServiceKey();
    if (!hasSupabase) {
      return json(res, 200, { ok: false, skipped: true, reason: "server_not_configured" });
    }

    if (errorLogsTableUnavailable) {
      return json(res, 200, { ok: false, skipped: true, reason: "missing_error_logs_table" });
    }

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
      if (isMissingErrorLogsTable(resp.status, t)) {
        errorLogsTableUnavailable = true;
        return json(res, 200, { ok: false, skipped: true, reason: "missing_error_logs_table" });
      }

      // Best-effort: don't surface as a 500 to the browser (avoids noisy console errors).
      return json(res, 200, { ok: false, stored: false });
    }

    const rows = await resp.json();
    return json(res, 200, { ok: true, error: rows[0] });
  } catch (err) {
    // Best-effort: don't surface as a 4xx/5xx to the browser.
    return json(res, 200, { ok: false, stored: false });
  }
};
