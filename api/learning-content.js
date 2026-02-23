const { json, getEnv, verifyJwt, readProjectJson } = require("./_utils");

function parseUrl(req) {
  return new URL(req.url, "http://localhost");
}

function toPositiveInt(raw, fallback, max = 100) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), max);
}

function includesNeedle(value, needle) {
  if (!needle) return true;
  return String(value || "").toLowerCase().includes(needle);
}

function ensureAccess(req) {
  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  const studentSecret = getEnv("STUDENT_JWT_SECRET");
  if (!lecturerSecret || !studentSecret) {
    return { ok: false, status: 500, error: "Server not configured" };
  }

  const lecturerToken = (req.headers["x-lecturer-token"] || "").toString();
  const studentToken = (req.headers["x-student-token"] || "").toString();
  const lecturer = verifyJwt(lecturerToken, lecturerSecret);
  const student = verifyJwt(studentToken, studentSecret);
  if (!lecturer && !student) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  return { ok: true, lecturer, student };
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });

  const access = ensureAccess(req);
  if (!access.ok) return json(res, access.status, { error: access.error });

  let lessons = [];
  let tasks = [];
  try {
    lessons = readProjectJson("data/lesson_bank.json");
    tasks = readProjectJson("data/tasks_bank.json");
  } catch (err) {
    return json(res, 500, { error: "Failed to load content files" });
  }

  const url = parseUrl(req);
  const topicId = (url.searchParams.get("topic_id") || "").trim().toLowerCase();
  const category = (url.searchParams.get("category") || "").trim().toLowerCase();
  const tag = (url.searchParams.get("tag") || "").trim().toLowerCase();
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const lessonLimit = toPositiveInt(url.searchParams.get("lesson_limit"), 30, 200);
  const taskLimit = toPositiveInt(url.searchParams.get("task_limit"), 40, 300);

  const filteredLessons = (Array.isArray(lessons) ? lessons : [])
    .filter((item) => {
      const tags = Array.isArray(item?.tags) ? item.tags : [];
      const topicMatch = !topicId || includesNeedle(item?.topicId || item?.id, topicId);
      const categoryMatch = !category || includesNeedle(item?.category, category);
      const tagMatch =
        !tag ||
        tags.some((t) => includesNeedle(t, tag)) ||
        includesNeedle(item?.title, tag) ||
        includesNeedle(item?.summary, tag);
      const qMatch =
        !q ||
        includesNeedle(item?.title, q) ||
        includesNeedle(item?.summary, q) ||
        includesNeedle((item?.steps || []).join(" "), q);
      return topicMatch && categoryMatch && tagMatch && qMatch;
    })
    .slice(0, lessonLimit);

  const filteredTasks = (Array.isArray(tasks) ? tasks : [])
    .filter((item) => {
      const tags = Array.isArray(item?.tags) ? item.tags : [];
      const topicMatch = !topicId || includesNeedle(item?.topicId || item?.id, topicId);
      const tagMatch =
        !tag ||
        tags.some((t) => includesNeedle(t, tag)) ||
        includesNeedle(item?.patternKey, tag) ||
        includesNeedle(item?.title, tag);
      const qMatch =
        !q ||
        includesNeedle(item?.title, q) ||
        includesNeedle(item?.why, q) ||
        includesNeedle((item?.steps || []).join(" "), q);
      return topicMatch && tagMatch && qMatch;
    })
    .slice(0, taskLimit);

  return json(res, 200, {
    ok: true,
    lessons: filteredLessons,
    tasks: filteredTasks,
    total_lessons: filteredLessons.length,
    total_tasks: filteredTasks.length,
  });
};
