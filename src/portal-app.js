const $ = (id) => document.getElementById(id);

const state = {
  mode: "student", // student | lecturer
  activeTab: "overview", // overview | learning | feedback | resources
  studentToken: "",
  lecturerToken: "",
  studentData: null,
  lecturerData: null,
  selectedStudentCode: "",
  learningQuery: "",
  resourceQuery: "",
  resourceKind: "",
};

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function toPrettyDate(value) {
  if (!value) return "--";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "--";
  return d.toLocaleString();
}

async function api(path, { method = "GET", body, auth = "none" } = {}) {
  const headers = {};
  if (auth === "student" || auth === "either") {
    if (state.studentToken) headers["x-student-token"] = state.studentToken;
  }
  if (auth === "lecturer" || auth === "either") {
    if (state.lecturerToken) headers["x-lecturer-token"] = state.lecturerToken;
  }
  const init = { method, headers };
  if (typeof body !== "undefined") {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }

  const resp = await fetch(path, init);
  const text = await resp.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (!resp.ok) {
    const message = parsed?.error || parsed?.detail || text || `Request failed: ${resp.status}`;
    throw new Error(message);
  }
  return parsed || {};
}

function setStatus(msg, kind = "info") {
  const box = $("statusBar");
  if (!box) return;
  box.textContent = msg;
  box.className = `status ${kind}`;
}

function setMode(mode) {
  state.mode = mode === "lecturer" ? "lecturer" : "student";
  $("modeStudentBtn")?.classList.toggle("active", state.mode === "student");
  $("modeLecturerBtn")?.classList.toggle("active", state.mode === "lecturer");
  $("studentLoginForm")?.classList.toggle("hidden", state.mode !== "student");
  $("lecturerLoginForm")?.classList.toggle("hidden", state.mode !== "lecturer");
}

function switchTab(tab) {
  state.activeTab = tab;
  for (const btn of document.querySelectorAll("[data-tab]")) {
    btn.classList.toggle("active", btn.getAttribute("data-tab") === tab);
  }
  for (const section of document.querySelectorAll("[data-tab-section]")) {
    section.classList.toggle("hidden", section.getAttribute("data-tab-section") !== tab);
  }
}

function currentProgressMap() {
  const items = state.studentData?.progress || [];
  const map = new Map();
  for (const p of items) map.set(p.task_id, p);
  return map;
}

function renderOverview() {
  const cards = $("overviewCards");
  const warningsBox = $("warningsBox");
  if (!cards || !warningsBox) return;

  if (state.mode === "student") {
    const learning = state.studentData?.learning || {};
    const progress = state.studentData?.progress || [];
    const completed = progress.filter((p) => p.status === "completed").length;
    cards.innerHTML = `
      <article class="metric">
        <h3>Lessons</h3>
        <div class="value">${learning.lessons?.length || 0}</div>
      </article>
      <article class="metric">
        <h3>Tasks Completed</h3>
        <div class="value">${completed}</div>
      </article>
      <article class="metric">
        <h3>Resources</h3>
        <div class="value">${state.studentData?.resources?.length || 0}</div>
      </article>
    `;

    const warnings = state.studentData?.warnings || [];
    warningsBox.innerHTML = warnings.length
      ? warnings.map((w) => `<div class="warning-item">${escapeHtml(w)}</div>`).join("")
      : `<div class="ok-item">All core services are reachable.</div>`;
    return;
  }

  const students = state.lecturerData?.students || [];
  const progress = state.lecturerData?.progress || [];
  const feedback = state.lecturerData?.feedback || [];
  cards.innerHTML = `
    <article class="metric">
      <h3>Students</h3>
      <div class="value">${students.length}</div>
    </article>
    <article class="metric">
      <h3>Progress Records</h3>
      <div class="value">${progress.length}</div>
    </article>
    <article class="metric">
      <h3>Feedback Entries</h3>
      <div class="value">${feedback.length}</div>
    </article>
  `;

  const warnings = state.lecturerData?.warnings || [];
  warningsBox.innerHTML = warnings.length
    ? warnings.map((w) => `<div class="warning-item">${escapeHtml(w)}</div>`).join("")
    : `<div class="ok-item">All core services are reachable.</div>`;
}

function renderLearning() {
  const lessonList = $("lessonList");
  const taskList = $("taskList");
  if (!lessonList || !taskList) return;

  const source = state.mode === "student" ? state.studentData : state.lecturerData;
  const lessons = source?.learning?.lessons || [];
  const tasks = source?.learning?.tasks || [];
  const q = state.learningQuery.trim().toLowerCase();
  const progressMap = currentProgressMap();

  const filteredLessons = lessons.filter((l) => {
    if (!q) return true;
    return String(l.title || "").toLowerCase().includes(q) || String(l.summary || "").toLowerCase().includes(q);
  });
  const filteredTasks = tasks.filter((t) => {
    if (!q) return true;
    return String(t.title || "").toLowerCase().includes(q) || String(t.why || "").toLowerCase().includes(q);
  });

  lessonList.innerHTML = filteredLessons.length
    ? filteredLessons
      .map(
        (l) => `
      <article class="card">
        <div class="eyebrow">${escapeHtml(l.category || "Lesson")}</div>
        <h3>${escapeHtml(l.title || "Untitled")}</h3>
        <p>${escapeHtml(l.summary || "")}</p>
        <ul>
          ${(l.steps || []).slice(0, 3).map((s) => `<li>${escapeHtml(s)}</li>`).join("")}
        </ul>
      </article>
    `
      )
      .join("")
    : `<div class="empty">No lessons found for this filter.</div>`;

  taskList.innerHTML = filteredTasks.length
    ? filteredTasks
      .map((t) => {
        const p = progressMap.get(t.id);
        const status = p?.status || "not_started";
        const score = typeof p?.score === "number" ? `${p.score}%` : "--";
        const action =
          state.mode === "student"
            ? `<button class="btn small" data-mark-task="${escapeHtml(t.id)}" data-topic-id="${escapeHtml(
              t.topicId || ""
            )}">Mark Complete</button>`
            : "";
        return `
        <article class="card task">
          <div class="row">
            <h3>${escapeHtml(t.title || "Task")}</h3>
            <span class="pill">${escapeHtml(status)}</span>
          </div>
          <p>${escapeHtml(t.why || "")}</p>
          <div class="meta">Score: ${escapeHtml(score)}</div>
          ${action}
        </article>
      `;
      })
      .join("")
    : `<div class="empty">No tasks found for this filter.</div>`;
}

function renderFeedback() {
  const studentView = $("studentFeedbackView");
  const lecturerView = $("lecturerFeedbackView");
  if (!studentView || !lecturerView) return;

  studentView.classList.toggle("hidden", state.mode !== "student");
  lecturerView.classList.toggle("hidden", state.mode !== "lecturer");

  if (state.mode === "student") {
    const latest = state.studentData?.feedback_latest;
    const analysis = state.studentData?.analysis || [];
    $("feedbackLatestBox").innerHTML = latest
      ? `
      <article class="card">
        <h3>${escapeHtml(latest.title || "Latest feedback")}</h3>
        <p>${escapeHtml(latest.intro || "")}</p>
        <section>${latest.did_right_html || ""}</section>
        <section>${latest.hesitated_html || ""}</section>
        <section>${latest.why_html || ""}</section>
        <div class="meta">Updated: ${escapeHtml(toPrettyDate(latest.created_at))}</div>
      </article>
    `
      : `<div class="empty">No feedback published yet.</div>`;

    $("analysisList").innerHTML = analysis.length
      ? analysis
        .map(
          (a) => `
        <article class="card">
          <h3>${escapeHtml(a.question_id || "General analysis")}</h3>
          <p>${escapeHtml(a.analysis || "")}</p>
          <div class="meta">Score: ${typeof a.score === "number" ? a.score : "--"} | ${escapeHtml(
            toPrettyDate(a.created_at)
          )}</div>
        </article>
      `
        )
        .join("")
      : `<div class="empty">No analysis entries yet.</div>`;
    return;
  }

  const selectedStudent = state.lecturerData?.selected_student;
  $("selectedStudentLabel").textContent = selectedStudent
    ? `${selectedStudent.display_name} (${selectedStudent.student_code})`
    : "Select a student to review.";

  const history = state.lecturerData?.feedback || [];
  $("feedbackHistoryList").innerHTML = history.length
    ? history
      .map(
        (f) => `
      <article class="card">
        <div class="row">
          <h3>${escapeHtml(f.title || "Feedback")}</h3>
          <span class="pill ${f.visible ? "ok" : "warn"}">${f.visible ? "published" : "hidden"}</span>
        </div>
        <p>${escapeHtml(f.intro || "")}</p>
        <div class="meta">${escapeHtml(toPrettyDate(f.created_at))}</div>
      </article>
    `
      )
      .join("")
    : `<div class="empty">No feedback history for this student.</div>`;

  const progress = state.lecturerData?.progress || [];
  $("progressList").innerHTML = progress.length
    ? progress
      .map(
        (p) => `
      <article class="card">
        <div class="row">
          <h3>${escapeHtml(p.task_id || "Task")}</h3>
          <span class="pill">${escapeHtml(p.status || "--")}</span>
        </div>
        <div class="meta">Score: ${typeof p.score === "number" ? p.score : "--"} | ${escapeHtml(
          toPrettyDate(p.updated_at || p.created_at)
        )}</div>
      </article>
    `
      )
      .join("")
    : `<div class="empty">No progress records for this student.</div>`;
}

function renderResources() {
  const list = $("resourceList");
  if (!list) return;

  const source = state.mode === "student" ? state.studentData : state.lecturerData;
  const resources = source?.resources || [];
  const q = state.resourceQuery.trim().toLowerCase();
  const kind = state.resourceKind.trim().toLowerCase();
  const filtered = resources.filter((r) => {
    const kindMatch = !kind || String(r.kind || "").toLowerCase() === kind;
    const qMatch =
      !q ||
      String(r.title || "").toLowerCase().includes(q) ||
      String(r.path || "").toLowerCase().includes(q) ||
      (Array.isArray(r.tags) ? r.tags.some((t) => String(t).toLowerCase().includes(q)) : false);
    return kindMatch && qMatch;
  });

  list.innerHTML = filtered.length
    ? filtered
      .map(
        (r) => `
      <article class="card">
        <div class="row">
          <h3>${escapeHtml(r.title || "Resource")}</h3>
          <span class="pill">${escapeHtml(r.kind || "resource")}</span>
        </div>
        <p>${escapeHtml((r.tags || []).join(", "))}</p>
        <a class="btn link" href="${escapeHtml(r.url_path || "#")}" target="_blank" rel="noopener noreferrer">Open Resource</a>
      </article>
    `
      )
      .join("")
    : `<div class="empty">No resources found for this filter.</div>`;
}

function renderAll() {
  $("portalShell")?.classList.remove("hidden");
  $("authCard")?.classList.add("collapsed");
  $("roleBadge").textContent = state.mode.toUpperCase();
  $("currentUserLabel").textContent =
    state.mode === "student"
      ? state.studentData?.student?.display_name || state.studentData?.student?.student_code || "Student"
      : "Lecturer";

  $("lecturerControls").classList.toggle("hidden", state.mode !== "lecturer");
  renderOverview();
  renderLearning();
  renderFeedback();
  renderResources();
}

async function loadStudentPortal() {
  const data = await api("/api/portal-student?lesson_limit=18&task_limit=40&resource_limit=80", {
    auth: "student",
  });
  state.studentData = data;
  renderAll();
}

function populateStudentPicker(students = []) {
  const select = $("studentPicker");
  if (!select) return;
  const options = students
    .map((s) => `<option value="${escapeHtml(s.student_code)}">${escapeHtml(s.display_name)} (${escapeHtml(s.student_code)})</option>`)
    .join("");
  select.innerHTML = `<option value="">Select student...</option>${options}`;
  if (state.selectedStudentCode) select.value = state.selectedStudentCode;
}

async function loadLecturerPortal(studentCode = "") {
  const qs = studentCode ? `?student_code=${encodeURIComponent(studentCode)}` : "";
  const data = await api(`/api/portal-lecturer${qs}`, { auth: "lecturer" });
  state.lecturerData = data;
  if (studentCode) {
    state.selectedStudentCode = studentCode;
  } else if (!state.selectedStudentCode) {
    state.selectedStudentCode = data.students?.[0]?.student_code || "";
  }

  if (!studentCode && state.selectedStudentCode && !data.selected_student) {
    await loadLecturerPortal(state.selectedStudentCode);
    return;
  }

  populateStudentPicker(data.students || []);
  renderAll();
}

async function onStudentLogin(e) {
  e.preventDefault();
  try {
    setStatus("Signing in student...", "info");
    const student_code = $("studentCodeInput").value.trim();
    const password = $("studentPasswordInput").value;
    const auth = await api("/api/student-auth", {
      method: "POST",
      body: { student_code, password },
    });
    state.studentToken = auth.token || "";
    state.lecturerToken = "";
    state.mode = "student";
    switchTab("overview");
    await loadStudentPortal();
    setStatus("Student portal ready for live use.", "ok");
  } catch (err) {
    setStatus(`Student login failed: ${err.message}`, "error");
  }
}

async function onLecturerLogin(e) {
  e.preventDefault();
  try {
    setStatus("Signing in lecturer...", "info");
    const password = $("lecturerPasswordInput").value;
    const auth = await api("/api/lecturer-auth", {
      method: "POST",
      body: { password },
    });
    state.lecturerToken = auth.token || "";
    state.studentToken = "";
    state.mode = "lecturer";
    switchTab("overview");
    await loadLecturerPortal();
    setStatus("Lecturer portal ready for live use.", "ok");
  } catch (err) {
    setStatus(`Lecturer login failed: ${err.message}`, "error");
  }
}

async function onMarkTaskComplete(taskId, topicId) {
  try {
    setStatus("Saving task progress...", "info");
    await api("/api/progress-save", {
      method: "POST",
      auth: "student",
      body: {
        task_id: taskId,
        topic_id: topicId || null,
        status: "completed",
      },
    });
    await loadStudentPortal();
    setStatus("Progress saved to live backend.", "ok");
  } catch (err) {
    setStatus(`Could not save progress: ${err.message}`, "error");
  }
}

async function onSaveLecturerFeedback() {
  try {
    const studentCode = state.selectedStudentCode || $("studentPicker").value;
    if (!studentCode) {
      setStatus("Select a student before saving feedback.", "error");
      return;
    }
    setStatus("Publishing feedback...", "info");
    await api("/api/feedback-save", {
      method: "POST",
      auth: "lecturer",
      body: {
        student_code: studentCode,
        title: $("fbTitle").value.trim(),
        intro: $("fbIntro").value.trim(),
        did_right_html: $("fbDid").value.trim(),
        hesitated_html: $("fbHesitated").value.trim(),
        why_html: $("fbWhy").value.trim(),
        visible: $("fbVisible").checked,
      },
    });
    await loadLecturerPortal(studentCode);
    setStatus("Feedback saved to live backend.", "ok");
  } catch (err) {
    setStatus(`Feedback save failed: ${err.message}`, "error");
  }
}

async function refreshCurrentPortal() {
  try {
    setStatus("Refreshing live data...", "info");
    if (state.mode === "student") await loadStudentPortal();
    else await loadLecturerPortal(state.selectedStudentCode);
    setStatus("Portal data refreshed.", "ok");
  } catch (err) {
    setStatus(`Refresh failed: ${err.message}`, "error");
  }
}

async function runHealthCheck() {
  try {
    setStatus("Running deep health check...", "info");
    const data = await api("/api/dev-health?deep=1");
    const out = $("healthOutput");
    if (out) out.textContent = JSON.stringify(data, null, 2);
    setStatus(data.ok ? "Deep health check passed." : "Deep health check found issues.", data.ok ? "ok" : "warn");
  } catch (err) {
    setStatus(`Health check failed: ${err.message}`, "error");
  }
}

function logout() {
  state.studentToken = "";
  state.lecturerToken = "";
  state.studentData = null;
  state.lecturerData = null;
  state.selectedStudentCode = "";
  $("portalShell")?.classList.add("hidden");
  $("authCard")?.classList.remove("collapsed");
  setStatus("Signed out. Choose mode and login again.", "info");
}

function bindEvents() {
  $("modeStudentBtn")?.addEventListener("click", () => setMode("student"));
  $("modeLecturerBtn")?.addEventListener("click", () => setMode("lecturer"));
  $("studentLoginForm")?.addEventListener("submit", onStudentLogin);
  $("lecturerLoginForm")?.addEventListener("submit", onLecturerLogin);
  $("logoutBtn")?.addEventListener("click", logout);
  $("refreshBtn")?.addEventListener("click", refreshCurrentPortal);
  $("healthBtn")?.addEventListener("click", runHealthCheck);

  for (const btn of document.querySelectorAll("[data-tab]")) {
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
  }

  $("learningSearch")?.addEventListener("input", (e) => {
    state.learningQuery = e.target.value || "";
    renderLearning();
  });

  $("resourceSearch")?.addEventListener("input", (e) => {
    state.resourceQuery = e.target.value || "";
    renderResources();
  });
  $("resourceKind")?.addEventListener("change", (e) => {
    state.resourceKind = e.target.value || "";
    renderResources();
  });

  $("taskList")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-mark-task]");
    if (!btn) return;
    const taskId = btn.getAttribute("data-mark-task");
    const topicId = btn.getAttribute("data-topic-id");
    if (!taskId) return;
    onMarkTaskComplete(taskId, topicId);
  });

  $("saveFeedbackBtn")?.addEventListener("click", onSaveLecturerFeedback);
  $("loadStudentBtn")?.addEventListener("click", async () => {
    const code = $("studentPicker").value;
    state.selectedStudentCode = code;
    if (!code) {
      setStatus("Pick a student first.", "warn");
      return;
    }
    await loadLecturerPortal(code);
  });
}

function boot() {
  bindEvents();
  setMode("student");
  switchTab("overview");
  setStatus("Ready. Run deep health check, then login.", "info");
}

boot();
