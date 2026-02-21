const $ = (id) => document.getElementById(id);

const state = {
  lecturerToken: "",
  studentToken: "",
};

function tokenPreview(token) {
  if (!token) return "(none)";
  if (token.length < 18) return token;
  return `${token.slice(0, 8)}...${token.slice(-8)}`;
}

function renderTokens() {
  const lecturerTokenEl = $("lecturerToken");
  const studentTokenEl = $("studentToken");
  if (lecturerTokenEl) lecturerTokenEl.textContent = tokenPreview(state.lecturerToken);
  if (studentTokenEl) studentTokenEl.textContent = tokenPreview(state.studentToken);
}

function setMeta(message, ok = true) {
  const el = $("requestMeta");
  if (!el) return;
  el.textContent = message;
  el.className = ok ? "meta ok" : "meta err";
}

function setOutput(value) {
  const out = $("responseOutput");
  if (!out) return;
  out.textContent = value;
}

function parseMaybeJson(text) {
  if (!text || !text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function requestApi(path, { method = "GET", headers = {}, body } = {}) {
  const options = { method, headers: { ...headers } };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  const response = await fetch(path, options);
  const raw = await response.text();
  const json = parseMaybeJson(raw);
  return { response, raw, json };
}

async function refreshHealth() {
  try {
    const { response, json, raw } = await requestApi("/api/dev-health");
    const out = json || raw;
    setMeta(`GET /api/dev-health -> ${response.status} ${response.statusText}`, response.ok);
    setOutput(typeof out === "string" ? out : JSON.stringify(out, null, 2));
  } catch (err) {
    setMeta(`Health check failed: ${err.message}`, false);
    setOutput("");
  }
}

async function lecturerLogin() {
  const password = ($("lecturerPassword")?.value || "").trim();
  if (!password) {
    setMeta("Enter lecturer password.", false);
    return;
  }

  try {
    const { response, json, raw } = await requestApi("/api/lecturer-auth", {
      method: "POST",
      body: { password },
    });

    if (!response.ok) {
      const msg = json?.error || raw || "Unknown error";
      setMeta(`Lecturer login failed: ${msg}`, false);
      return;
    }

    state.lecturerToken = json?.token || "";
    renderTokens();
    setMeta("Lecturer token loaded.", true);
  } catch (err) {
    setMeta(`Lecturer login error: ${err.message}`, false);
  }
}

async function studentLogin() {
  const student_code = ($("studentCode")?.value || "").trim();
  const password = ($("studentPassword")?.value || "").trim();
  if (!student_code || !password) {
    setMeta("Enter student code and student password.", false);
    return;
  }

  try {
    const { response, json, raw } = await requestApi("/api/student-auth", {
      method: "POST",
      body: { student_code, password },
    });

    if (!response.ok) {
      const msg = json?.error || raw || "Unknown error";
      setMeta(`Student login failed: ${msg}`, false);
      return;
    }

    state.studentToken = json?.token || "";
    renderTokens();
    setMeta("Student token loaded.", true);
  } catch (err) {
    setMeta(`Student login error: ${err.message}`, false);
  }
}

function applyPreset(method, path, body = "") {
  const methodEl = $("requestMethod");
  const pathEl = $("requestPath");
  const bodyEl = $("requestBody");
  if (methodEl) methodEl.value = method;
  if (pathEl) pathEl.value = path;
  if (bodyEl) bodyEl.value = body;
}

function bindPresets() {
  const buttons = document.querySelectorAll("[data-preset]");
  for (const btn of buttons) {
    btn.addEventListener("click", () => {
      const method = btn.getAttribute("data-method") || "GET";
      const path = btn.getAttribute("data-path") || "/api/dev-health";
      const body = btn.getAttribute("data-body") || "";
      applyPreset(method, path, body);
    });
  }
}

async function sendCustomRequest() {
  const method = ($("requestMethod")?.value || "GET").toUpperCase();
  const path = ($("requestPath")?.value || "").trim();
  const bodyText = $("requestBody")?.value || "";
  const useLecturer = !!$("useLecturerToken")?.checked;
  const useStudent = !!$("useStudentToken")?.checked;

  if (!path) {
    setMeta("Request path is required.", false);
    return;
  }

  const headers = {};
  if (useLecturer && state.lecturerToken) {
    headers["x-lecturer-token"] = state.lecturerToken;
  }
  if (useStudent && state.studentToken) {
    headers["x-student-token"] = state.studentToken;
  }

  let body;
  const allowsBody = method !== "GET" && method !== "HEAD";
  if (allowsBody && bodyText.trim()) {
    try {
      body = JSON.parse(bodyText);
    } catch {
      setMeta("Body must be valid JSON.", false);
      return;
    }
  }

  try {
    const { response, json, raw } = await requestApi(path, { method, headers, body });
    const out = json || raw || "(no body)";
    setMeta(`${method} ${path} -> ${response.status} ${response.statusText}`, response.ok);
    setOutput(typeof out === "string" ? out : JSON.stringify(out, null, 2));
  } catch (err) {
    setMeta(`Request failed: ${err.message}`, false);
    setOutput("");
  }
}

function clearTokens() {
  state.lecturerToken = "";
  state.studentToken = "";
  renderTokens();
  setMeta("Tokens cleared.", true);
}

function boot() {
  renderTokens();
  bindPresets();

  $("refreshHealthBtn")?.addEventListener("click", refreshHealth);
  $("loginLecturerBtn")?.addEventListener("click", lecturerLogin);
  $("loginStudentBtn")?.addEventListener("click", studentLogin);
  $("sendRequestBtn")?.addEventListener("click", sendCustomRequest);
  $("clearTokensBtn")?.addEventListener("click", clearTokens);

  refreshHealth();
}

boot();
