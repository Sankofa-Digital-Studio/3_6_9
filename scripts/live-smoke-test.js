const fs = require("fs");
const path = require("path");

function parseEnvText(text) {
  const out = {};
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const idx = line.indexOf("=");
    if (idx <= 0) continue;
    const k = line.slice(0, idx).trim();
    let v = line.slice(idx + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[k] = v;
  }
  return out;
}

function loadLocalEnv() {
  const root = process.cwd();
  const files = [".env", ".env.local"];
  for (const file of files) {
    const p = path.join(root, file);
    if (!fs.existsSync(p)) continue;
    const parsed = parseEnvText(fs.readFileSync(p, "utf8"));
    for (const [k, v] of Object.entries(parsed)) {
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

function env(name, fallback = "") {
  return process.env[name] || fallback;
}

function isPlaceholder(value) {
  const v = String(value || "").toLowerCase();
  return !v || v.includes("change-me") || v.includes("placeholder") || v.includes("place_holder");
}

async function request(baseUrl, pathName, { method = "GET", headers = {}, body } = {}) {
  const url = `${baseUrl}${pathName}`;
  const init = { method, headers: { ...headers } };
  if (typeof body !== "undefined") {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  const resp = await fetch(url, init);
  const text = await resp.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = null; }
  return { resp, text, parsed };
}

function assertOk(cond, message) {
  if (!cond) throw new Error(message);
}

async function main() {
  loadLocalEnv();
  const baseUrl = env("LIVE_BASE_URL", "http://127.0.0.1:3000");
  const lecturerPassword = env("LECTURER_PASSWORD");
  const rawStudentPasswords = env("STUDENT_PASSWORDS_JSON");
  const rawStudentProfiles = env("STUDENT_PROFILES_JSON");

  assertOk(!isPlaceholder(lecturerPassword), "LECTURER_PASSWORD is missing or placeholder.");
  assertOk(rawStudentPasswords, "STUDENT_PASSWORDS_JSON missing.");
  assertOk(rawStudentProfiles, "STUDENT_PROFILES_JSON missing.");

  const studentPasswords = JSON.parse(rawStudentPasswords);
  const studentCodeFromEnv = env("LIVE_STUDENT_CODE");
  const studentCode = studentCodeFromEnv || Object.keys(studentPasswords)[0];
  assertOk(studentCode, "Could not determine a student code for smoke test.");
  const studentPassword = studentPasswords[studentCode];
  assertOk(!isPlaceholder(studentPassword), `Student password for ${studentCode} is missing or placeholder.`);

  console.log(`Live smoke test base URL: ${baseUrl}`);

  const health = await request(baseUrl, "/api/dev-health?deep=1");
  assertOk(health.resp.ok, `/api/dev-health failed: ${health.text}`);
  assertOk(health.parsed?.ok === true, `Deep health not ready: ${JSON.stringify(health.parsed)}`);
  console.log("OK /api/dev-health?deep=1");

  const lecturerAuth = await request(baseUrl, "/api/lecturer-auth", {
    method: "POST",
    body: { password: lecturerPassword },
  });
  assertOk(lecturerAuth.resp.ok && lecturerAuth.parsed?.token, `/api/lecturer-auth failed: ${lecturerAuth.text}`);
  const lecturerToken = lecturerAuth.parsed.token;
  console.log("OK /api/lecturer-auth");

  const studentAuth = await request(baseUrl, "/api/student-auth", {
    method: "POST",
    body: { student_code: studentCode, password: studentPassword },
  });
  assertOk(studentAuth.resp.ok && studentAuth.parsed?.token, `/api/student-auth failed: ${studentAuth.text}`);
  const studentToken = studentAuth.parsed.token;
  console.log("OK /api/student-auth");

  const me = await request(baseUrl, "/api/students-me", {
    headers: { "x-student-token": studentToken },
  });
  assertOk(me.resp.ok && me.parsed?.student?.student_code === studentCode, `/api/students-me failed: ${me.text}`);
  console.log("OK /api/students-me");

  const students = await request(baseUrl, "/api/students-list", {
    headers: { "x-lecturer-token": lecturerToken },
  });
  assertOk(students.resp.ok && Array.isArray(students.parsed?.students), `/api/students-list failed: ${students.text}`);
  console.log("OK /api/students-list");

  const learning = await request(baseUrl, "/api/learning-content?lesson_limit=6&task_limit=8", {
    headers: { "x-student-token": studentToken },
  });
  assertOk(learning.resp.ok && Array.isArray(learning.parsed?.tasks), `/api/learning-content failed: ${learning.text}`);
  console.log("OK /api/learning-content");

  const blueprint = await request(baseUrl, "/api/mastery-blueprint", {
    headers: { "x-student-token": studentToken },
  });
  assertOk(blueprint.resp.ok && Array.isArray(blueprint.parsed?.topics), `/api/mastery-blueprint failed: ${blueprint.text}`);
  console.log("OK /api/mastery-blueprint");

  const resources = await request(baseUrl, "/api/resources-list?limit=8", {
    headers: { "x-student-token": studentToken },
  });
  assertOk(resources.resp.ok && Array.isArray(resources.parsed?.items), `/api/resources-list failed: ${resources.text}`);
  console.log("OK /api/resources-list");

  const portalStudent = await request(baseUrl, "/api/portal-student", {
    headers: { "x-student-token": studentToken },
  });
  assertOk(portalStudent.resp.ok && portalStudent.parsed?.student?.student_code === studentCode, `/api/portal-student failed: ${portalStudent.text}`);
  console.log("OK /api/portal-student");

  const portalLecturer = await request(baseUrl, `/api/portal-lecturer?student_code=${encodeURIComponent(studentCode)}`, {
    headers: { "x-lecturer-token": lecturerToken },
  });
  assertOk(portalLecturer.resp.ok && Array.isArray(portalLecturer.parsed?.students), `/api/portal-lecturer failed: ${portalLecturer.text}`);
  console.log("OK /api/portal-lecturer");

  const topic = blueprint.parsed?.topics?.[0];
  const question = topic?.questions?.[0];
  assertOk(topic && question, "Blueprint does not contain testable topic/question.");

  const firstTaskId = portalStudent.parsed?.learning?.tasks?.[0]?.id || learning.parsed?.tasks?.[0]?.id;
  if (firstTaskId) {
    const saveProgress = await request(baseUrl, "/api/progress-save", {
      method: "POST",
      headers: { "x-student-token": studentToken },
      body: { task_id: firstTaskId, status: "completed" },
    });
    assertOk(saveProgress.resp.ok && saveProgress.parsed?.ok, `/api/progress-save failed: ${saveProgress.text}`);
    console.log("OK /api/progress-save");
  }

  const listProgress = await request(baseUrl, `/api/progress-list?student_code=${encodeURIComponent(studentCode)}&limit=10`, {
    headers: { "x-student-token": studentToken },
  });
  assertOk(listProgress.resp.ok && Array.isArray(listProgress.parsed?.items), `/api/progress-list failed: ${listProgress.text}`);
  console.log("OK /api/progress-list");

  const saveComfort = await request(baseUrl, "/api/comfort-save", {
    method: "POST",
    headers: { "x-student-token": studentToken },
    body: {
      topic_id: topic.topic_id,
      paper_id: topic.paper_id,
      comfortable: true,
      confidence: 70,
      note: "Smoke test comfort entry"
    },
  });
  assertOk(saveComfort.resp.ok && saveComfort.parsed?.ok, `/api/comfort-save failed: ${saveComfort.text}`);
  console.log("OK /api/comfort-save");

  const listComfort = await request(baseUrl, `/api/comfort-list?student_code=${encodeURIComponent(studentCode)}&limit=10`, {
    headers: { "x-student-token": studentToken },
  });
  assertOk(listComfort.resp.ok && Array.isArray(listComfort.parsed?.items), `/api/comfort-list failed: ${listComfort.text}`);
  console.log("OK /api/comfort-list");

  const stepSubmit = await request(baseUrl, "/api/step-assessment-submit", {
    method: "POST",
    headers: { "x-student-token": studentToken },
    body: {
      paper_id: topic.paper_id,
      topic_id: topic.topic_id,
      question_id: question.id,
      selected_steps: question.correct_order,
      mode: "practice",
      test_level: "level4",
      duration_sec: 20
    },
  });
  assertOk(stepSubmit.resp.ok && stepSubmit.parsed?.feedback, `/api/step-assessment-submit failed: ${stepSubmit.text}`);
  console.log("OK /api/step-assessment-submit");

  const stepAttempts = await request(baseUrl, `/api/step-attempts-list?student_code=${encodeURIComponent(studentCode)}&limit=10`, {
    headers: { "x-student-token": studentToken },
  });
  assertOk(stepAttempts.resp.ok && Array.isArray(stepAttempts.parsed?.items), `/api/step-attempts-list failed: ${stepAttempts.text}`);
  console.log("OK /api/step-attempts-list");

  const roadmap = await request(baseUrl, `/api/roadmap?student_code=${encodeURIComponent(studentCode)}`, {
    headers: { "x-student-token": studentToken },
  });
  assertOk(roadmap.resp.ok && Array.isArray(roadmap.parsed?.paper_roadmaps), `/api/roadmap failed: ${roadmap.text}`);
  console.log("OK /api/roadmap");

  const feedbackGet = await request(baseUrl, `/api/feedback-get?student_code=${encodeURIComponent(studentCode)}`, {
    headers: { "x-student-token": studentToken },
  });
  assertOk(feedbackGet.resp.ok, `/api/feedback-get failed: ${feedbackGet.text}`);
  console.log("OK /api/feedback-get");

  const analysisList = await request(baseUrl, `/api/analysis-list?student_code=${encodeURIComponent(studentCode)}&limit=5`, {
    headers: { "x-student-token": studentToken },
  });
  assertOk(analysisList.resp.ok && Array.isArray(analysisList.parsed?.items), `/api/analysis-list failed: ${analysisList.text}`);
  console.log("OK /api/analysis-list");

  console.log("Live smoke test passed.");
}

main().catch((err) => {
  console.error(`Live smoke test failed: ${err.message}`);
  process.exit(1);
});
