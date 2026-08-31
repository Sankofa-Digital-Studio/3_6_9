const { json, getEnv, verifyJwt, supabaseFetch, readProjectJson, readDevStudentsRegistry } = require("./_utils");

function parseProfiles() {
  let out = {};
  const raw = getEnv("STUDENT_PROFILES_JSON");
  if (raw) {
    try {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === "object") out = obj;
    } catch {
      // ignore invalid env JSON in dev fallback mode
    }
  }
  const registry = readDevStudentsRegistry();
  for (const [code, item] of Object.entries(registry.students || {})) {
    if (!item || typeof item !== "object") continue;
    out[String(code)] = { display_name: String(item.display_name || code) };
  }
  return out;
}

function displayNameFor(profiles, code) {
  const val = profiles?.[String(code)];
  if (!val) return String(code);
  if (typeof val === "string") return val;
  if (typeof val === "object" && val.display_name) return String(val.display_name);
  return String(code);
}

function toLimit(raw, fallback, max) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), max);
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });

  const studentSecret = getEnv("STUDENT_JWT_SECRET");
  if (!studentSecret) return json(res, 500, { error: "Server not configured" });

  const token = (req.headers["x-student-token"] || "").toString();
  const student = verifyJwt(token, studentSecret);
  if (!student || student.role !== "student" || !student.student_code) {
    return json(res, 401, { error: "Unauthorized" });
  }

  const student_code = String(student.student_code);
  const url = new URL(req.url, "http://localhost");
  const lessonLimit = toLimit(url.searchParams.get("lesson_limit"), 12, 60);
  const taskLimit = toLimit(url.searchParams.get("task_limit"), 20, 120);
  const resourceLimit = toLimit(url.searchParams.get("resource_limit"), 24, 120);

  const warnings = [];
  let lessons = [];
  let tasks = [];
  let resources = [];
  try {
    lessons = (readProjectJson("data/lesson_bank.json") || []).slice(0, lessonLimit);
    tasks = (readProjectJson("data/tasks_bank.json") || []).slice(0, taskLimit);
    resources = ((readProjectJson("data/library_manifest.json") || {}).items || [])
      .sort((a, b) => Number(b?.kind === "learning_source") - Number(a?.kind === "learning_source"))
      .slice(0, resourceLimit);
  } catch {
    return json(res, 500, { error: "Failed to load content files" });
  }

  const profiles = parseProfiles();
  const studentProfile = {
    student_code,
    display_name: displayNameFor(profiles, student_code),
  };

  async function safeGet(path) {
    try {
      const r = await supabaseFetch(path, { method: "GET" });
      if (!r.ok) {
        warnings.push(`Supabase GET failed for ${path}`);
        return null;
      }
      return await r.json();
    } catch {
      warnings.push(`Supabase unavailable for ${path}`);
      return null;
    }
  }

  const feedback = await safeGet(
    `/rest/v1/feedback?student_code=eq.${encodeURIComponent(student_code)}&visible=eq.true&order=created_at.desc&limit=1`
  );
  const analysis = await safeGet(
    `/rest/v1/analysis?student_code=eq.${encodeURIComponent(student_code)}&visible=eq.true&order=created_at.desc&limit=8`
  );
  const progress = await safeGet(
    `/rest/v1/learning_progress?student_code=eq.${encodeURIComponent(student_code)}&order=updated_at.desc&limit=80`
  );
  const registry = readDevStudentsRegistry();
  const localProgress = registry.students?.[student_code]?.progress || [];

  return json(res, 200, {
    ok: true,
    student: studentProfile,
    learning: {
      lessons,
      tasks,
    },
    resources: resources.map((item) => ({
      ...item,
      url_path: String(item?.path || "").replace(/\\/g, "/").replace(/^\.\//, "/"),
    })),
    feedback_latest: Array.isArray(feedback) ? feedback[0] || null : null,
    analysis: Array.isArray(analysis) ? analysis : [],
    progress: Array.isArray(progress) && progress.length ? progress : localProgress,
    warnings,
  });
};
