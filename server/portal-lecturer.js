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

function toStudents(profiles) {
  const out = [];
  for (const [student_code, profile] of Object.entries(profiles || {})) {
    if (!student_code) continue;
    if (typeof profile === "string") out.push({ student_code, display_name: profile });
    else out.push({ student_code, display_name: String(profile?.display_name || student_code) });
  }
  out.sort((a, b) => a.display_name.localeCompare(b.display_name));
  return out;
}

async function safeGet(path, warnings) {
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

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });

  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  if (!lecturerSecret) return json(res, 500, { error: "Server not configured" });

  const token = (req.headers["x-lecturer-token"] || "").toString();
  const lecturer = verifyJwt(token, lecturerSecret);
  if (!lecturer || lecturer.role !== "lecturer") return json(res, 401, { error: "Unauthorized" });

  const profiles = parseProfiles();

  let lessons = [];
  let tasks = [];
  let resources = [];
  try {
    lessons = readProjectJson("data/lesson_bank.json") || [];
    tasks = readProjectJson("data/tasks_bank.json") || [];
    resources = (readProjectJson("data/library_manifest.json") || {}).items || [];
  } catch {
    return json(res, 500, { error: "Failed to load content files" });
  }

  const warnings = [];
  const students = toStudents(profiles);
  const url = new URL(req.url, "http://localhost");
  const student_code = (url.searchParams.get("student_code") || "").trim();

  const feedback_sources = await safeGet("/rest/v1/feedback_sources?select=*&order=label.asc&limit=200", warnings);

  let student = null;
  let feedback = [];
  let analysis = [];
  let progress = [];
  if (student_code) {
    student = students.find((s) => s.student_code === student_code) || null;
    feedback =
      (await safeGet(
        `/rest/v1/feedback?student_code=eq.${encodeURIComponent(student_code)}&order=created_at.desc&limit=20`,
        warnings
      )) || [];
    analysis =
      (await safeGet(
        `/rest/v1/analysis?student_code=eq.${encodeURIComponent(student_code)}&order=created_at.desc&limit=20`,
        warnings
      )) || [];
    progress =
      (await safeGet(
        `/rest/v1/learning_progress?student_code=eq.${encodeURIComponent(student_code)}&order=updated_at.desc&limit=80`,
        warnings
      )) || [];
  }

  return json(res, 200, {
    ok: true,
    students,
    selected_student: student,
    learning: {
      lessons: lessons.slice(0, 40),
      tasks: tasks.slice(0, 80),
    },
    resources: resources.slice(0, 120).map((item) => ({
      ...item,
      url_path: String(item?.path || "").replace(/\\/g, "/").replace(/^\.\//, "/"),
    })),
    feedback_sources: Array.isArray(feedback_sources) ? feedback_sources : [],
    feedback: Array.isArray(feedback) ? feedback : [],
    analysis: Array.isArray(analysis) ? analysis : [],
    progress: Array.isArray(progress) ? progress : [],
    warnings,
  });
};

