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
