const { json, getEnv, getSupabaseUrl, getSupabaseServiceKey, supabaseFetch } = require("./_utils");

function isJsonObject(value) {
  try {
    const parsed = JSON.parse(value || "");
    return !!parsed && typeof parsed === "object" && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

function parseBooleanish(value, fallback = false) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  const text = String(value || "").trim().toLowerCase();
  if (!text) return fallback;
  if (["1", "true", "yes", "on", "enabled"].includes(text)) return true;
  if (["0", "false", "no", "off", "disabled"].includes(text)) return false;
  return fallback;
}

function isSignupEnabled() {
  const raw = getEnv("ALLOW_STUDENT_SIGNUP");
  if (raw) return parseBooleanish(raw, false);
  return process.env.NODE_ENV !== "production";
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

  const supabaseUrl = getSupabaseUrl();
  const supabaseKey = getSupabaseServiceKey();
  const supabaseConfigured = !!(supabaseUrl && supabaseKey);
  const placeholderEnv = [];
  const secretLikeKeys = [
    "LECTURER_PASSWORD",
    "LECTURER_JWT_SECRET",
    "STUDENT_JWT_SECRET",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_SERVICE_KEY",
    "SUPABASE_SECRET_KEY",
  ];
  for (const k of secretLikeKeys) {
    const v = getEnv(k);
    if (!v) continue;
    const low = String(v).toLowerCase();
    if (low.includes("change-me") || low.includes("placeholder") || low.includes("place_holder")) {
      placeholderEnv.push(k);
    }
  }

  const url = new URL(req.url, "http://localhost");
  const deep = (url.searchParams.get("deep") || "") === "1";
  const tableChecks = {};
  if (deep && supabaseConfigured) {
    const tables = [
      "feedback",
      "analysis",
      "error_logs",
      "feedback_sources",
      "feedback_archive",
      "attendance_sessions",
      "attendance_marks",
      "learning_progress",
      "student_comfort",
      "step_attempts",
    ];
    for (const table of tables) {
      try {
        const resp = await supabaseFetch(`/rest/v1/${table}?select=*&limit=1`, { method: "GET" });
        tableChecks[table] = resp.ok;
      } catch {
        tableChecks[table] = false;
      }
    }
  }

  const authConfigured = authMissing.length === 0 && invalidJson.length === 0;
  const secretsReady = placeholderEnv.length === 0;
  const tablesReady = !deep || Object.values(tableChecks).every(Boolean);
  const studentSignupEnabled = isSignupEnabled();

  return json(res, 200, {
    ok: authConfigured && supabaseConfigured && secretsReady && tablesReady,
    checks: {
      auth_configured: authConfigured,
      supabase_configured: supabaseConfigured,
      secrets_ready: secretsReady,
      tables_ready: tablesReady,
    },
    missing_env: authMissing,
    invalid_json_env: invalidJson,
    placeholder_env: placeholderEnv,
    features: {
      student_signup_enabled: studentSignupEnabled,
    },
    table_checks: tableChecks,
    notes: [
      "Auth endpoints require all auth env vars.",
      "Supabase-backed endpoints require SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or accepted aliases).",
      "Student self-sign-up can be controlled via ALLOW_STUDENT_SIGNUP.",
      "Use /api/dev-health?deep=1 before full live testing to verify required tables.",
    ],
  });
};
