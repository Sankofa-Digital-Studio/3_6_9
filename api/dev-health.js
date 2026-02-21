const { json, getEnv, getSupabaseUrl, getSupabaseServiceKey } = require("./_utils");

function isJsonObject(value) {
  try {
    const parsed = JSON.parse(value || "");
    return !!parsed && typeof parsed === "object" && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return json(res, 405, { error: "Method not allowed" });
  }

  const authRequired = [
    "LECTURER_PASSWORD",
    "LECTURER_JWT_SECRET",
    "STUDENT_JWT_SECRET",
  ];

  const authMissing = authRequired.filter((k) => !getEnv(k));

  const studentPasswordsRaw = getEnv("STUDENT_PASSWORDS_JSON");
  const studentProfilesRaw = getEnv("STUDENT_PROFILES_JSON");
  const invalidJson = [];
  if (!studentPasswordsRaw) authMissing.push("STUDENT_PASSWORDS_JSON");
  else if (!isJsonObject(studentPasswordsRaw)) invalidJson.push("STUDENT_PASSWORDS_JSON");
  if (!studentProfilesRaw) authMissing.push("STUDENT_PROFILES_JSON");
  else if (!isJsonObject(studentProfilesRaw)) invalidJson.push("STUDENT_PROFILES_JSON");

  const supabaseConfigured = !!(getSupabaseUrl() && getSupabaseServiceKey());
  const authConfigured = authMissing.length === 0 && invalidJson.length === 0;

  return json(res, 200, {
    ok: authConfigured && supabaseConfigured,
    checks: {
      auth_configured: authConfigured,
      supabase_configured: supabaseConfigured,
    },
    missing_env: authMissing,
    invalid_json_env: invalidJson,
    notes: [
      "Auth endpoints require all auth env vars.",
      "Supabase-backed endpoints require SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or accepted aliases).",
    ],
  });
};
