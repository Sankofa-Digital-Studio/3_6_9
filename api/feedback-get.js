const { json, supabaseFetch } = require("./_utils");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return json(res, 405, { error: "Method not allowed" });
  }

  const { student_code, cycle_id } = req.query || {};
  if (!student_code) {
    return json(res, 400, { error: "student_code required" });
  }

  const params = new URLSearchParams();
  params.set("student_code", `eq.${student_code}`);
  if (cycle_id) params.set("cycle_id", `eq.${cycle_id}`);
  params.set("order", "created_at.desc");
  params.set("limit", "1");

  const resp = await supabaseFetch(`/rest/v1/feedback?${params.toString()}`, {
    method: "GET",
  });

  if (!resp.ok) {
    const t = await resp.text();
    return json(res, 500, { error: "Supabase error", detail: t });
  }

  const rows = await resp.json();
  return json(res, 200, { feedback: rows[0] || null });
};
