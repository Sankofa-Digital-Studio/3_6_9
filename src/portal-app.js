const $ = (id) => document.getElementById(id);

const PASS_THRESHOLD = 80;
const WHATSAPP_NUMBER = "27680101289";
const LS_STUDENT_PASSWORDS = "nsc_portal_saved_student_passwords";
const LS_LECTURER_PASSWORD = "nsc_portal_saved_lecturer_password";
const LS_STUDENT_CODE = "nsc_portal_student_code";

const state = {
  mode: "student", // student | lecturer
  activeTab: "overview",
  studentToken: "",
  lecturerToken: "",
  healthPanelOpen: false,
  signupEnabled: true,
  signupExpanded: false,
  signupCodeSuffix: "",
  studentProfile: null,
  students: [],
  selectedStudentCode: "",
  blueprint: null,
  portalData: null,
  comfortItems: [],
  comfortDraft: new Map(),
  roadmap: null,
  attempts: [],
  stepConfig: {
    paperId: "",
    topicId: "",
    questionId: "",
    mode: "practice",
    testLevel: "level4",
    selections: [],
  },
  timerStartAt: null,
  timerInterval: null,
  latestFeedback: null,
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

function formatDate(value) {
  if (!value) return "--";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "--";
  return d.toLocaleString();
}

function setStatus(message, kind = "info") {
  const box = $("statusBar");
  if (!box) return;
  box.className = `status ${kind}`;
  box.textContent = message;
}

function setButtonBusy(button, busy, busyLabel = "Working...") {
  if (!button) return () => {};
  if (busy) {
    if (!button.dataset.defaultLabel) button.dataset.defaultLabel = button.textContent || "";
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.classList.add("loading");
    button.textContent = busyLabel;
    return () => setButtonBusy(button, false);
  }
  button.disabled = false;
  button.removeAttribute("aria-busy");
  button.classList.remove("loading");
  if (button.dataset.defaultLabel) {
    button.textContent = button.dataset.defaultLabel;
  }
  return () => {};
}

function escapeForSelector(value) {
  const raw = String(value || "");
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(raw);
  }
  return raw.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function debounce(fn, delayMs = 180) {
  let timer = null;
  return (...args) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delayMs);
  };
}

function currentAuthMode() {
  return state.mode === "student" ? "student" : "lecturer";
}

function togglePasswordInputVisibility(inputId, btn) {
  const input = $(inputId);
  if (!input || !btn) return;
  const nextVisible = input.type === "password";
  input.type = nextVisible ? "text" : "password";
  btn.setAttribute("aria-label", nextVisible ? "Hide password" : "Show password");
  btn.dataset.visible = nextVisible ? "true" : "false";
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
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }

  const resp = await fetch(path, init);
  const text = await resp.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = null; }
  if (!resp.ok) {
    const message = parsed?.error || parsed?.detail || text || `Request failed (${resp.status})`;
    throw new Error(message);
  }
  return parsed || {};
}

function setMode(mode) {
  state.mode = mode === "lecturer" ? "lecturer" : "student";
  const isStudentMode = state.mode === "student";
  const canUseSignup = isStudentMode && state.signupEnabled;
  const lecturerToolsVisible = isLecturerSession();
  const lecturerTabLocked = !!state.studentToken && !state.lecturerToken;
  $("modeStudentBtn")?.classList.toggle("active", isStudentMode);
  $("modeLecturerBtn")?.classList.toggle("active", !isStudentMode);
  if ($("modeLecturerBtn")) $("modeLecturerBtn").disabled = lecturerTabLocked;
  $("studentLoginForm")?.classList.toggle("hidden", !isStudentMode);
  $("lecturerLoginForm")?.classList.toggle("hidden", isStudentMode);
  $("signupToggleWrap")?.classList.toggle("hidden", !canUseSignup);
  $("healthBtn")?.classList.toggle("hidden", !lecturerToolsVisible);
  $("healthPanel")?.classList.toggle("hidden", !(lecturerToolsVisible && state.healthPanelOpen));
  setSignupExpanded(canUseSignup && state.signupExpanded);

  const modeHint = $("authModeHint");
  if (modeHint) {
    modeHint.textContent = isStudentMode
      ? "Student mode: sign in with student code and password."
      : "Lecturer mode: sign in with lecturer password to manage student context.";
  }

  const introEyebrow = $("authIntroEyebrow");
  const introTitle = $("authIntroTitle");
  const introBody = $("authIntroBody");
  const introList = $("authIntroList");
  if (introEyebrow && introTitle && introBody && introList) {
    if (isStudentMode) {
      introEyebrow.textContent = "Student Path";
      introTitle.textContent = "Access";
      introBody.textContent = "Sign in and continue your next focused practice step.";
      introList.innerHTML = "<li>Build confidence through steady, corrected method.</li>";
    } else {
      introEyebrow.textContent = "Lecturer Desk";
      introTitle.textContent = "Session Access";
      introBody.textContent = "Sign in to guide student sessions and monitor progress patterns.";
      introList.innerHTML = "<li>Support method recovery and confidence with guided review.</li>";
    }
  }

  updateAuthSubmitButtons();

}

function setSignupExpanded(expanded) {
  const allowed = state.mode === "student" && state.signupEnabled;
  const next = allowed ? !!expanded : false;
  state.signupExpanded = next;
  $("studentLoginForm")?.classList.toggle("hidden", !allowed || next);
  $("studentSignupForm")?.classList.toggle("hidden", !next);
  if (next) refreshGeneratedSignupCode();
  const btn = $("signupToggleBtn");
  if (btn) {
    btn.textContent = next ? "Back to sign in" : "Create student account";
    btn.setAttribute("aria-expanded", String(next));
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

function readLocalJson(key, fallbackValue) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallbackValue;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : fallbackValue;
  } catch {
    return fallbackValue;
  }
}

function writeLocalJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota/privacy-mode errors
  }
}

function normalizeStudentCode(code) {
  return String(code || "").trim().toLowerCase();
}

function getSavedStudentPasswords() {
  return readLocalJson(LS_STUDENT_PASSWORDS, {});
}

function getSavedStudentPassword(code) {
  const map = getSavedStudentPasswords();
  return String(map[normalizeStudentCode(code)] || "");
}

function saveStudentPassword(code, password, remember) {
  const map = getSavedStudentPasswords();
  const key = normalizeStudentCode(code);
  if (!key) return;
  if (remember) map[key] = String(password || "");
  else delete map[key];
  writeLocalJson(LS_STUDENT_PASSWORDS, map);
}

function getSavedLecturerPassword() {
  try {
    return String(localStorage.getItem(LS_LECTURER_PASSWORD) || "");
  } catch {
    return "";
  }
}

function saveLecturerPassword(password, remember) {
  try {
    if (remember) localStorage.setItem(LS_LECTURER_PASSWORD, String(password || ""));
    else localStorage.removeItem(LS_LECTURER_PASSWORD);
  } catch {
    // ignore storage quota/privacy-mode errors
  }
}

function updateAutofillButtons() {
  const studentCode = normalizeStudentCode($("studentCodeInput")?.value);
  const signupCode = normalizeStudentCode($("signupCodeInput")?.value) || studentCode;
  const studentSaved = getSavedStudentPassword(studentCode);
  const signupSaved = getSavedStudentPassword(signupCode);
  const lecturerSaved = getSavedLecturerPassword();

  const studentFillBtn = $("studentPasswordFillBtn");
  if (studentFillBtn) studentFillBtn.disabled = !studentSaved;
  const signupFillBtn = $("signupPasswordFillBtn");
  if (signupFillBtn) signupFillBtn.disabled = !signupSaved;
  const lecturerFillBtn = $("lecturerPasswordFillBtn");
  if (lecturerFillBtn) lecturerFillBtn.disabled = !lecturerSaved;
}

function evaluatePasswordPolicy(password) {
  const value = String(password || "");
  return {
    length: value.length >= 8,
    upper: /[A-Z]/.test(value),
    lower: /[a-z]/.test(value),
    digit: /[0-9]/.test(value),
    symbol: /[^A-Za-z0-9]/.test(value),
  };
}

function isPasswordPolicyValid(password) {
  const p = evaluatePasswordPolicy(password);
  return p.length && p.upper && p.lower && p.digit && p.symbol;
}

function renderSignupPasswordRules(password) {
  const list = $("signupPasswordRules");
  const input = $("signupPasswordInput");
  if (!list || !input) return true;
  const policy = evaluatePasswordPolicy(password);
  for (const li of list.querySelectorAll("[data-rule]")) {
    const key = li.getAttribute("data-rule");
    const pass = !!policy[key];
    li.classList.toggle("good", pass);
    li.classList.toggle("bad", !pass);
  }
  const valid = isPasswordPolicyValid(password);
  const message = valid
    ? ""
    : "Password must be 8+ chars with uppercase, lowercase, number, and symbol.";
  input.setCustomValidity(message);
  return valid;
}

function createSignupSuffix() {
  return Math.random().toString(36).slice(2, 6);
}

function buildSignupCode(displayName, suffix) {
  const rawName = String(displayName || "").toLowerCase();
  const base = rawName
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20);
  const stem = base || "student";
  const tail = String(suffix || "").replace(/[^a-z0-9]/g, "").slice(0, 6) || createSignupSuffix();
  return `${stem}_${tail}`.slice(0, 32);
}

function refreshGeneratedSignupCode() {
  if (!state.signupCodeSuffix) state.signupCodeSuffix = createSignupSuffix();
  const name = $("signupNameInput")?.value || "";
  const nextCode = buildSignupCode(name, state.signupCodeSuffix);
  if ($("signupCodeInput")) $("signupCodeInput").value = nextCode;
  updateAutofillButtons();
  updateAuthSubmitButtons();
}

function resolveLockedStudentCode() {
  try {
    const params = new URLSearchParams(window.location.search || "");
    const fromUrl = normalizeStudentCode(params.get("student") || "");
    if (fromUrl) return fromUrl;
  } catch {
    // ignore URL parsing issues
  }

  try {
    const fromLocal = normalizeStudentCode(localStorage.getItem(LS_STUDENT_CODE) || "");
    if (fromLocal) return fromLocal;
  } catch {
    // ignore storage read issues
  }

  const saved = getSavedStudentPasswords();
  return Object.keys(saved)[0] || "";
}

function persistLockedStudentCode(code) {
  const normalized = normalizeStudentCode(code);
  if (!normalized) return;
  try {
    localStorage.setItem(LS_STUDENT_CODE, normalized);
  } catch {
    // ignore storage quota/privacy-mode errors
  }
}

function hydrateSavedCredentials() {
  const studentCodeInput = $("studentCodeInput");
  const studentPasswordInput = $("studentPasswordInput");
  const studentRemember = $("studentRememberPassword");
  if (studentCodeInput && studentPasswordInput && studentRemember) {
    const code = resolveLockedStudentCode();
    if (code) {
      studentCodeInput.value = code;
      studentPasswordInput.value = getSavedStudentPassword(code);
      studentRemember.checked = !!studentPasswordInput.value;
    }
  }

  const lecturerPasswordInput = $("lecturerPasswordInput");
  const lecturerRemember = $("lecturerRememberPassword");
  if (lecturerPasswordInput && lecturerRemember) {
    const saved = getSavedLecturerPassword();
    if (saved) {
      lecturerPasswordInput.value = saved;
      lecturerRemember.checked = true;
    }
  }

  updateAutofillButtons();
  renderSignupPasswordRules($("signupPasswordInput")?.value || "");
  updateAuthSubmitButtons();
}

function updateAuthSubmitButtons() {
  const studentCode = normalizeStudentCode($("studentCodeInput")?.value || "");
  const studentPw = String($("studentPasswordInput")?.value || "");
  const lecturerPw = String($("lecturerPasswordInput")?.value || "");
  const signupCode = normalizeStudentCode($("signupCodeInput")?.value || "");
  const signupPw = String($("signupPasswordInput")?.value || "");

  const studentReady = !!studentCode && studentPw.length > 0;
  const lecturerReady = lecturerPw.length > 0;
  const signupReady = state.signupEnabled && !!signupCode && isPasswordPolicyValid(signupPw);

  const studentLoginSubmitBtn = $("studentLoginSubmitBtn");
  if (studentLoginSubmitBtn) studentLoginSubmitBtn.disabled = !studentReady;
  const lecturerLoginSubmitBtn = $("lecturerLoginSubmitBtn");
  if (lecturerLoginSubmitBtn) lecturerLoginSubmitBtn.disabled = !lecturerReady;
  const studentSignupSubmitBtn = $("studentSignupSubmitBtn");
  if (studentSignupSubmitBtn) studentSignupSubmitBtn.disabled = !signupReady;
}

function hasSession() {
  return !!(state.studentToken || state.lecturerToken);
}

function isLecturerSession() {
  return state.mode === "lecturer" && !!state.lecturerToken;
}

function syncSessionChrome() {
  const loggedIn = hasSession();
  $("portalShell")?.classList.toggle("hidden", !loggedIn);
  $("authCard")?.classList.toggle("collapsed", loggedIn);
  $("sessionActions")?.classList.toggle("hidden", !loggedIn);
  $("whatsappFab")?.classList.toggle("hidden", !loggedIn);
}

function switchTab(tab, { focusTop = false } = {}) {
  state.activeTab = tab;
  let activeSection = null;
  for (const btn of document.querySelectorAll("[data-tab]")) {
    const isActive = btn.getAttribute("data-tab") === tab;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", isActive ? "true" : "false");
  }
  for (const section of document.querySelectorAll("[data-tab-section]")) {
    const isActive = section.getAttribute("data-tab-section") === tab;
    section.classList.toggle("hidden", !isActive);
    if (isActive) activeSection = section;
  }
  if (focusTop && activeSection) {
    try {
      activeSection.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch {
      // ignore browser scroll option support issues
      activeSection.scrollIntoView();
    }
  }
}

function getBlueprintTopics() {
  return Array.isArray(state.blueprint?.topics) ? state.blueprint.topics : [];
}

function getBlueprintPapers() {
  return Array.isArray(state.blueprint?.papers) ? state.blueprint.papers : [];
}

function getTopicById(topicId) {
  return getBlueprintTopics().find((t) => t.topic_id === topicId) || null;
}

function getQuestionByIds(topicId, questionId) {
  const topic = getTopicById(topicId);
  if (!topic) return null;
  return (topic.questions || []).find((q) => q.id === questionId) || null;
}

function studentCodeForContext() {
  if (state.mode === "student") return state.studentProfile?.student_code || "";
  return state.selectedStudentCode || "";
}

function updateWhatsAppLink() {
  const fab = $("whatsappFab");
  if (!fab) return;
  const code = studentCodeForContext() || "student_code";
  const msg = [
    `NSC Script Upload | ${code}`,
    "Please attach clear photos/PDF of your written paper script.",
    "Include: paper, topic, date, and question numbers.",
    "Portal uses your upload for lecturer review + corrective feedback.",
  ].join("\n");
  fab.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
}

function clearTimer() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
}

function timerSeconds() {
  if (!state.timerStartAt) return 0;
  return Math.max(0, Math.floor((Date.now() - state.timerStartAt) / 1000));
}

function renderTimer() {
  const t = timerSeconds();
  const mm = String(Math.floor(t / 60)).padStart(2, "0");
  const ss = String(t % 60).padStart(2, "0");
  const timerEl = $("timerDisplay");
  if (timerEl) timerEl.textContent = `${mm}:${ss}`;
}

function ensureStepDefaults() {
  const papers = getBlueprintPapers();
  const topics = getBlueprintTopics();
  if (!state.stepConfig.paperId && papers[0]) state.stepConfig.paperId = papers[0].id;

  const paperTopics = topics.filter((t) => t.paper_id === state.stepConfig.paperId);
  if (!paperTopics.some((t) => t.topic_id === state.stepConfig.topicId)) {
    state.stepConfig.topicId = paperTopics[0]?.topic_id || "";
  }

  const currentTopic = getTopicById(state.stepConfig.topicId);
  const topicQuestions = Array.isArray(currentTopic?.questions) ? currentTopic.questions : [];
  if (!topicQuestions.some((q) => q.id === state.stepConfig.questionId)) {
    state.stepConfig.questionId = topicQuestions[0]?.id || "";
  }

  const question = getQuestionByIds(state.stepConfig.topicId, state.stepConfig.questionId);
  const slotCount = Array.isArray(question?.correct_order) ? question.correct_order.length : 0;
  if (slotCount !== state.stepConfig.selections.length) {
    state.stepConfig.selections = Array.from({ length: slotCount }, (_, i) => state.stepConfig.selections[i] || "");
  }
}

async function loadStudentBundle() {
  const [me, blueprint, portal, comfort, roadmap, attempts] = await Promise.all([
    api("/api/students-me", { auth: "student" }),
    api("/api/mastery-blueprint", { auth: "student" }),
    api("/api/portal-student", { auth: "student" }),
    api("/api/comfort-list", { auth: "student" }),
    api("/api/roadmap", { auth: "student" }),
    api("/api/step-attempts-list?limit=40", { auth: "student" }),
  ]);

  state.studentProfile = me.student || null;
  state.blueprint = blueprint;
  state.portalData = portal;
  state.comfortItems = comfort.items || [];
  state.roadmap = roadmap;
  state.attempts = attempts.items || [];
  state.selectedStudentCode = state.studentProfile?.student_code || "";
  state.comfortDraft.clear();
  ensureStepDefaults();
}

async function loadLecturerBase() {
  const [studentsResp, blueprint] = await Promise.all([
    api("/api/students-list", { auth: "lecturer" }),
    api("/api/mastery-blueprint", { auth: "lecturer" }),
  ]);
  state.students = studentsResp.students || [];
  state.blueprint = blueprint;
  if (!state.selectedStudentCode) {
    state.selectedStudentCode = state.students[0]?.student_code || "";
  }
}

async function loadLecturerStudentBundle(studentCode) {
  const code = studentCode || state.selectedStudentCode;
  if (!code) return;
  const q = `student_code=${encodeURIComponent(code)}`;
  const [portal, comfort, roadmap, attempts] = await Promise.all([
    api(`/api/portal-lecturer?${q}`, { auth: "lecturer" }),
    api(`/api/comfort-list?${q}`, { auth: "lecturer" }),
    api(`/api/roadmap?${q}`, { auth: "lecturer" }),
    api(`/api/step-attempts-list?${q}&limit=60`, { auth: "lecturer" }),
  ]);
  state.portalData = portal;
  state.comfortItems = comfort.items || [];
  state.roadmap = roadmap;
  state.attempts = attempts.items || [];
  state.selectedStudentCode = code;
  state.comfortDraft.clear();
  ensureStepDefaults();
}

function renderStudentPicker() {
  const wrap = $("studentSelectorWrap");
  const select = $("studentPicker");
  if (!wrap || !select) return;
  wrap.classList.toggle("hidden", state.mode !== "lecturer");
  if (state.mode !== "lecturer") return;
  const options = state.students
    .map(
      (s) =>
        `<option value="${escapeHtml(s.student_code)}">${escapeHtml(s.display_name)} (${escapeHtml(
          s.student_code
        )})</option>`
    )
    .join("");
  select.innerHTML = options;
  if (state.selectedStudentCode) select.value = state.selectedStudentCode;
  updateStudentPickerActionState();
}

function updateStudentPickerActionState() {
  const select = $("studentPicker");
  const btn = $("loadStudentBtn");
  if (!select || !btn) return;
  const selected = String(select.value || "").trim();
  const active = String(state.selectedStudentCode || "").trim();
  btn.disabled = state.mode !== "lecturer" || !selected || selected === active;
}

async function loadLecturerContext(studentCode, { startMessage = "", successMessage = "" } = {}) {
  const code = String(studentCode || "").trim();
  if (!code) {
    setStatus("Select a student first.", "warn");
    return false;
  }
  try {
    if (startMessage) setStatus(startMessage, "info");
    await loadLecturerStudentBundle(code);
    renderAll();
    if (successMessage) setStatus(successMessage, "ok");
    return true;
  } catch (err) {
    setStatus(`Could not load student: ${err.message}`, "error");
    return false;
  }
}

function renderOverview() {
  const metrics = $("overviewMetrics");
  const warningsBox = $("overviewWarnings");
  const landing = $("overviewLanding");
  const tierTitle = $("overviewTierTitle");
  if (!metrics || !warningsBox || !landing || !tierTitle) return;

  const selectedStudent =
    state.students.find((s) => s.student_code === state.selectedStudentCode) ||
    (state.selectedStudentCode
      ? { student_code: state.selectedStudentCode, display_name: state.selectedStudentCode }
      : null);

  const overall = Number(state.roadmap?.overall_score || 0);
  const passGap = Math.max(0, PASS_THRESHOLD - overall);
  const attemptCount = Array.isArray(state.attempts) ? state.attempts.length : 0;
  const hasAttempts = attemptCount > 0;
  const attemptsBelowPass = (state.attempts || []).filter((a) => Number(a.score || 0) < PASS_THRESHOLD).length;
  const feedbackCount =
    state.mode === "lecturer"
      ? (Array.isArray(state.portalData?.feedback) ? state.portalData.feedback.length : 0)
      : (state.portalData?.feedback_latest ? 1 : 0);
  const latestAttempt = (state.attempts || [])[0] || null;
  const tier = state.roadmap?.tier;
  const tierLabel = tier?.label || "Not started";
  const tierIntent = tier?.intent || "No tier yet. Run the first step attempt to establish a baseline tier.";
  const priorityStatus = !hasAttempts
    ? "Baseline attempt needed"
    : (attemptsBelowPass > 0 ? `${attemptsBelowPass} below pass threshold` : "No urgent repeats");
  const nextActionTab = !hasAttempts ? "steplab" : (attemptsBelowPass > 0 ? "steplab" : "roadmap");
  const nextActionLabel = !hasAttempts ? "Start First Step Lab" : (attemptsBelowPass > 0 ? "Open Step Lab" : "Open Roadmap");
  const quickActions = [
    { tab: nextActionTab, label: nextActionLabel },
    { tab: "support", label: "Open Support Desk" },
    { tab: "diagnose", label: "Open Diagnose" },
    { tab: "roadmap", label: "Open Roadmap" },
  ].filter((item, index, all) => all.findIndex((x) => x.tab === item.tab) === index);
  const quickActionsHtml = quickActions
    .map((item) => `<button class="btn quick small" type="button" data-quick-tab="${item.tab}">${item.label}</button>`)
    .join("");

  if (state.mode === "lecturer") {
    landing.classList.remove("hidden");
    landing.innerHTML = `
      <div class="overview-landing-head">
        <div>
          <h3>Lecturer Landing</h3>
          <p class="overview-landing-sub">Guide the selected learner with quick actions and focused review.</p>
        </div>
        <span class="pill">${escapeHtml(selectedStudent?.student_code || "--")}</span>
      </div>
      <div class="overview-landing-grid">
        <article class="overview-landing-card">
          <div class="label">Selected Learner</div>
          <div class="value">${escapeHtml(selectedStudent?.display_name || "No learner selected")}</div>
        </article>
        <article class="overview-landing-card">
          <div class="label">Latest Attempt</div>
          <div class="value">${escapeHtml(latestAttempt ? `${latestAttempt.topic_id || "--"} / ${latestAttempt.question_id || "--"}` : "No attempts yet")}</div>
        </article>
        <article class="overview-landing-card">
          <div class="label">Priority Status</div>
          <div class="value">${priorityStatus}</div>
        </article>
      </div>
      <div class="overview-quick-actions">
        ${quickActionsHtml}
      </div>
    `;
    metrics.innerHTML = `
      <article class="metric">
        <h3>Selected Learner Mastery</h3>
        <div class="value">${overall}%</div>
      </article>
      <article class="metric">
        <h3>Attempts Below 80%</h3>
        <div class="value">${attemptsBelowPass}</div>
      </article>
      <article class="metric">
        <h3>Recent Feedback (max 20)</h3>
        <div class="value">${feedbackCount}</div>
      </article>
    `;
    tierTitle.textContent = "Selected Learner Tier";
  } else {
    landing.classList.add("hidden");
    landing.innerHTML = "";
    metrics.innerHTML = `
      <article class="metric">
        <h3>Overall Mastery</h3>
        <div class="value">${overall}%</div>
      </article>
      <article class="metric">
        <h3>Pass Gap to 80%</h3>
        <div class="value">${passGap}%</div>
      </article>
      <article class="metric">
        <h3>Step Attempts Logged</h3>
        <div class="value">${attemptCount}</div>
      </article>
    `;
    tierTitle.textContent = "Tier and Pass Rule";
  }

  $("tierBadge").textContent = tierLabel;
  $("tierIntent").textContent = tierIntent;
  $("passRuleText").textContent = state.roadmap?.repeat_rule
    || (hasAttempts
      ? "System pass is 80%. Repeat sections below 80%."
      : "System pass is 80%. First attempt sets baseline and next intervention.");

  const warningSet = [
    ...(state.portalData?.warnings || []),
    ...(state.roadmap?.warnings || []),
  ];
  if (!warningSet.length) {
    warningsBox.innerHTML = `<div class="ok-item">No service warnings. Live routes responding.</div>`;
  } else {
    warningsBox.innerHTML = warningSet.map((w) => `<div class="warning-item">${escapeHtml(w)}</div>`).join("");
  }
}

function comfortRecordFor(topicId) {
  return state.comfortDraft.get(topicId) || state.comfortItems.find((c) => c.topic_id === topicId) || null;
}

function summarizeDiagnoseTopics({ fromDom = false } = {}) {
  const topics = getBlueprintTopics();
  let comfortableCount = 0;
  let confidenceTotal = 0;
  let confidenceCount = 0;
  let notesCount = 0;

  for (const topic of topics) {
    const topicId = topic.topic_id;
    let comfortable = false;
    let confidence = 50;
    let note = "";

    if (fromDom) {
      const escapedTopicId = escapeForSelector(topicId);
      const comfortableEl = document.querySelector(`[data-comfortable="${escapedTopicId}"]`);
      const confidenceEl = document.querySelector(`[data-confidence="${escapedTopicId}"]`);
      const noteEl = document.querySelector(`[data-note="${escapedTopicId}"]`);
      if (comfortableEl) comfortable = String(comfortableEl.value) === "true";
      if (confidenceEl) confidence = Number(confidenceEl.value || 0);
      if (noteEl) note = String(noteEl.value || "").trim();
    } else {
      const c = comfortRecordFor(topicId);
      comfortable = c?.comfortable === true;
      confidence = Number.isFinite(Number(c?.confidence)) ? Number(c.confidence) : 50;
      note = String(c?.note || "").trim();
    }

    if (comfortable) comfortableCount += 1;
    if (Number.isFinite(confidence)) {
      confidenceTotal += confidence;
      confidenceCount += 1;
    }
    if (note) notesCount += 1;
  }

  return {
    topicCount: topics.length,
    comfortableCount,
    confidenceAvg: confidenceCount ? Math.round(confidenceTotal / confidenceCount) : 0,
    notesCount,
  };
}

function renderDiagnoseSummary({ fromDom = false } = {}) {
  const summaryEl = $("diagnoseSummary");
  const saveBtn = $("saveComfortBtn");
  if (!summaryEl) return;
  const summary = summarizeDiagnoseTopics({ fromDom });
  const pendingCount = Math.max(0, summary.topicCount - summary.comfortableCount);
  summaryEl.innerHTML = `
    <article class="roadmap-stat">
      <div class="label">Topics Loaded</div>
      <div class="value">${summary.topicCount}</div>
    </article>
    <article class="roadmap-stat">
      <div class="label">Comfortable</div>
      <div class="value">${summary.comfortableCount}</div>
    </article>
    <article class="roadmap-stat">
      <div class="label">Need Support</div>
      <div class="value">${pendingCount}</div>
    </article>
    <article class="roadmap-stat">
      <div class="label">Avg Confidence</div>
      <div class="value">${summary.confidenceAvg}%</div>
    </article>
  `;
  if (saveBtn) saveBtn.disabled = summary.topicCount === 0;
}

function renderDiagnose() {
  const summaryEl = $("diagnoseSummary");
  const comfortGrid = $("comfortGrid");
  if (!comfortGrid || !summaryEl) return;
  const papers = getBlueprintPapers();
  const topics = getBlueprintTopics();

  if (!topics.length) {
    summaryEl.innerHTML = `<div class="empty">No topic blueprint loaded yet.</div>`;
    comfortGrid.innerHTML = `<div class="empty">Diagnose panel will activate after blueprint loads.</div>`;
    if ($("saveComfortBtn")) $("saveComfortBtn").disabled = true;
    return;
  }

  const blocks = papers.map((paper) => {
    const paperTopics = topics.filter((t) => t.paper_id === paper.id);
    const topicCards = paperTopics
      .map((topic) => {
        const c = comfortRecordFor(topic.topic_id);
        const comfortable = c?.comfortable === true;
        const confidence = Number.isFinite(Number(c?.confidence)) ? Number(c.confidence) : 50;
        const note = c?.note || "";
        const badgeClass = comfortable ? "pill ok" : "pill warn";
        const badgeLabel = comfortable ? "comfortable" : "needs support";
        return `
          <article class="card" data-topic-card="${escapeHtml(topic.topic_id)}">
            <div class="section-head">
              <h3>${escapeHtml(topic.title)}</h3>
              <span class="${badgeClass}">${badgeLabel}</span>
            </div>
            <p>${escapeHtml(topic.exam_weight || "Medium")} weight</p>
            <div class="grid two" style="margin-top:8px;">
              <div>
                <label>Comfortable?</label>
                <select data-comfortable="${escapeHtml(topic.topic_id)}">
                  <option value="false"${comfortable ? "" : " selected"}>Not yet</option>
                  <option value="true"${comfortable ? " selected" : ""}>Yes</option>
                </select>
              </div>
              <div>
                <label>Confidence (0-100)</label>
                <input data-confidence="${escapeHtml(topic.topic_id)}" type="number" min="0" max="100" value="${confidence}" />
              </div>
            </div>
            <label style="margin-top:8px;">Note</label>
            <textarea data-note="${escapeHtml(topic.topic_id)}">${escapeHtml(note)}</textarea>
          </article>
        `;
      })
      .join("");
    return `
      <section>
        <div class="section-head">
          <h3>${escapeHtml(paper.title)}</h3>
          <span class="pill">${escapeHtml(paper.exam_focus || "")}</span>
        </div>
        <div class="grid">${topicCards}</div>
      </section>
    `;
  });
  comfortGrid.innerHTML = blocks.join("");
  renderDiagnoseSummary({ fromDom: false });
}

function renderStepLabSelectors() {
  ensureStepDefaults();
  const papers = getBlueprintPapers();
  const topics = getBlueprintTopics();
  const paperSelect = $("paperSelect");
  const topicSelect = $("topicSelect");
  const questionSelect = $("questionSelect");
  if (!paperSelect || !topicSelect || !questionSelect) return;

  paperSelect.innerHTML = papers
    .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.title)}</option>`)
    .join("");
  paperSelect.value = state.stepConfig.paperId || papers[0]?.id || "";

  const paperTopics = topics.filter((t) => t.paper_id === state.stepConfig.paperId);
  topicSelect.innerHTML = paperTopics
    .map((t) => `<option value="${escapeHtml(t.topic_id)}">${escapeHtml(t.title)}</option>`)
    .join("");
  topicSelect.value = state.stepConfig.topicId || paperTopics[0]?.topic_id || "";

  const topic = getTopicById(state.stepConfig.topicId);
  const questions = topic?.questions || [];
  questionSelect.innerHTML = questions
    .map((q) => `<option value="${escapeHtml(q.id)}">${escapeHtml(q.prompt)}</option>`)
    .join("");
  questionSelect.value = state.stepConfig.questionId || questions[0]?.id || "";

  $("attemptMode").value = state.stepConfig.mode;
  $("testLevel").value = state.stepConfig.testLevel;
}

function getStepLabSelectionSummary() {
  const selections = Array.isArray(state.stepConfig.selections) ? state.stepConfig.selections : [];
  const normalized = selections.map((s) => String(s || "").trim()).filter(Boolean);
  const counts = new Map();
  for (const step of normalized) {
    counts.set(step, (counts.get(step) || 0) + 1);
  }
  const duplicates = Array.from(counts.entries())
    .filter(([, count]) => count > 1)
    .map(([step]) => step);
  return {
    total: selections.length,
    filled: normalized.length,
    duplicates,
  };
}

function updateStepLabActionState() {
  const completion = $("stepCompletionLabel");
  const duplicate = $("stepDuplicateLabel");
  const submitBtn = $("submitStepBtn");
  const summary = getStepLabSelectionSummary();
  const done = summary.total > 0 && summary.filled === summary.total;
  const hasDupes = summary.duplicates.length > 0;

  if (completion) {
    completion.textContent = `${summary.filled}/${summary.total} slots filled`;
    completion.className = done ? "pill ok" : "pill warn";
  }
  if (duplicate) {
    duplicate.textContent = hasDupes
      ? `Duplicate: ${summary.duplicates[0]}${summary.duplicates.length > 1 ? " +" : ""}`
      : "No duplicate steps";
    duplicate.className = hasDupes ? "pill err" : "pill ok";
  }
  if (submitBtn) {
    submitBtn.disabled = !(done && !hasDupes);
  }
}

function resetStepSelections({ silent = false } = {}) {
  state.stepConfig.selections = state.stepConfig.selections.map(() => "");
  renderStepLabQuestion();
  if (!silent) {
    setStatus("Step slots reset. Rebuild the method order and submit again.", "info");
  }
}

function renderStepLabQuestion() {
  ensureStepDefaults();
  const topic = getTopicById(state.stepConfig.topicId);
  const question = getQuestionByIds(state.stepConfig.topicId, state.stepConfig.questionId);
  const prompt = $("questionPrompt");
  const slots = $("stepSlots");
  if (!prompt || !slots) return;

  if (!question || !topic) {
    prompt.textContent = "Select topic/question.";
    slots.innerHTML = `<div class="empty">No question loaded.</div>`;
    state.stepConfig.selections = [];
    updateStepLabActionState();
    return;
  }

  prompt.textContent = question.prompt || "Question prompt unavailable.";
  const pool = Array.isArray(question.step_pool) ? question.step_pool : [];
  const slotCount = Array.isArray(question.correct_order) ? question.correct_order.length : 0;
  const rows = [];
  for (let i = 0; i < slotCount; i += 1) {
    const selected = state.stepConfig.selections[i] || "";
    const options = [`<option value="">Select step...</option>`]
      .concat(pool.map((step) => `<option value="${escapeHtml(step)}"${selected === step ? " selected" : ""}>${escapeHtml(step)}</option>`))
      .join("");
    rows.push(`
      <div class="step-slot">
        <div class="slot-title">Step Slot ${i + 1}</div>
        <select data-step-slot="${i}">${options}</select>
      </div>
    `);
  }
  slots.innerHTML = rows.join("");
  updateStepLabActionState();
}

function renderStepFeedback() {
  const box = $("stepFeedbackBox");
  if (!box) return;
  const f = state.latestFeedback;
  if (!f) {
    box.className = "empty";
    box.textContent = "Submit a step-order attempt to get feedback.";
    return;
  }

  const badgeClass = f.passed ? "pill ok" : "pill err";
  box.className = "card";
  box.innerHTML = `
    <div class="section-head">
      <h3>Score: ${escapeHtml(f.score)}% (Pass target ${escapeHtml(f.pass_threshold)}%)</h3>
      <span class="${badgeClass}">${f.passed ? "passed" : "repeat required"}</span>
    </div>
    <p>${escapeHtml(f.encouragement || "")}</p>
    <div class="grid two" style="margin-top:8px;">
      <section>
        <h3>What You Did Right</h3>
        <ul>${(f.what_you_did_right || []).map((x) => `<li>${escapeHtml(x)}</li>`).join("") || "<li>None yet</li>"}</ul>
      </section>
      <section>
        <h3>Where Doubt Crept In</h3>
        <ul>${(f.where_doubt_crept_in || []).map((x) => `<li>${escapeHtml(x)}</li>`).join("") || "<li>No ordering leaks detected</li>"}</ul>
      </section>
      <section>
        <h3>Correct Step Order</h3>
        <ol>${(f.corrective_order || []).map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ol>
      </section>
      <section>
        <h3>Toolbox + Mini Drills</h3>
        <ul>${(f.toolbox || []).map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>
        <ul>${(f.mini_drills || []).map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>
      </section>
    </div>
    <div class="card" style="margin-top:8px;">
      <h3>CBT Frame</h3>
      <p><strong>Thought:</strong> ${escapeHtml(f.cbt_frame?.thought || "--")}</p>
      <p><strong>Evidence:</strong> ${escapeHtml(f.cbt_frame?.evidence || "--")}</p>
      <p><strong>Reframe:</strong> ${escapeHtml(f.cbt_frame?.reframe || "--")}</p>
      <p><strong>Next Action:</strong> ${escapeHtml(f.cbt_frame?.next_action || "--")}</p>
    </div>
    <div class="card" style="margin-top:8px;">
      <h3>Leakage Impact (If Not Fixed)</h3>
      <ul>${(f.leakage_impact || []).map((l) => `<li>${escapeHtml(l.topic_id)}: ${escapeHtml(l.impact)}</li>`).join("") || "<li>No cross-topic leak noted.</li>"}</ul>
    </div>
  `;
}

function renderRoadmap() {
  const quick = $("roadmapQuickWins");
  const papersBox = $("roadmapPapers");
  if (!quick || !papersBox) return;
  if (!state.roadmap) {
    quick.innerHTML = `<div class="empty">Roadmap unavailable.</div>`;
    papersBox.innerHTML = "";
    return;
  }

  const papers = state.roadmap.paper_roadmaps || [];
  const allTopics = papers.flatMap((paper) => paper.topics || []);
  const masteredCount = allTopics.filter((t) => t.state === "mastered").length;
  const repeatCount = allTopics.filter((t) => t.state === "repeat_to_80").length;
  const warmCount = allTopics.filter((t) => t.state === "warming_up").length;
  const wins = state.roadmap.rescue_quick_wins || [];
  const boosts = state.roadmap.distinction_boosters || [];
  quick.innerHTML = `
    <div class="roadmap-summary">
      <article class="roadmap-stat">
        <div class="label">Papers Active</div>
        <div class="value">${papers.length}</div>
      </article>
      <article class="roadmap-stat">
        <div class="label">Mastered Topics</div>
        <div class="value">${masteredCount}</div>
      </article>
      <article class="roadmap-stat">
        <div class="label">Repeat Required</div>
        <div class="value">${repeatCount}</div>
      </article>
      <article class="roadmap-stat">
        <div class="label">Warming Up</div>
        <div class="value">${warmCount}</div>
      </article>
    </div>
    <div class="grid two">
      <article class="card">
        <h3>Rescue Quick Wins (10-20% -> Pass Path)</h3>
        <p class="meta">Start with one targeted repeat loop, then verify in Step Lab.</p>
        <ul>${wins.map((w) => `<li>${escapeHtml(w.title)}: ${escapeHtml(w.action)}</li>`).join("") || "<li>No pending rescue topics.</li>"}</ul>
        <div class="roadmap-topic-actions">
          <button class="btn quick small" type="button" data-nav-tab="steplab">Open Step Lab</button>
        </div>
      </article>
      <article class="card">
        <h3>Distinction Boosters (50-60% -> 80%+)</h3>
        <p class="meta">Use Diagnose to lock confidence gaps before timed runs.</p>
        <ul>${boosts.map((w) => `<li>${escapeHtml(w.title)}: ${escapeHtml(w.action)}</li>`).join("") || "<li>Complete more pass-level topics first.</li>"}</ul>
        <div class="roadmap-topic-actions">
          <button class="btn quick small" type="button" data-nav-tab="diagnose">Open Diagnose</button>
        </div>
      </article>
    </div>
  `;

  papersBox.innerHTML = papers
    .map((paper) => {
      const topicCards = (paper.topics || [])
        .map((t) => {
          const badgeClass =
            t.state === "mastered"
              ? "pill ok"
              : t.state === "repeat_to_80"
                ? "pill err"
                : "pill warn";
          const stateLabel = String(t.state || "warming_up").replaceAll("_", " ");
          const nextTab = t.state === "repeat_to_80" ? "steplab" : t.state === "mastered" ? "support" : "diagnose";
          const nextLabel = t.state === "repeat_to_80"
            ? "Retry in Step Lab"
            : t.state === "mastered"
              ? "Publish reinforcement"
              : "Refine in Diagnose";
          return `
            <article class="card roadmap-topic-card">
              <div class="section-head">
                <h3>${escapeHtml(t.title)}</h3>
                <span class="${badgeClass}">${escapeHtml(stateLabel)}</span>
              </div>
              <p>${escapeHtml(t.next_action)}</p>
              <p class="meta">Latest: ${Number.isFinite(t.latest_score) ? `${t.latest_score}%` : "No attempt yet"} | Target: ${PASS_THRESHOLD}%</p>
              <div class="roadmap-topic-actions">
                <button class="btn quick small" type="button" data-nav-tab="${nextTab}">${nextLabel}</button>
              </div>
            </article>
          `;
        })
        .join("");
      return `
        <section class="card roadmap-paper-card">
          <h3>${escapeHtml(paper.paper_title)}</h3>
          <p>${escapeHtml(paper.exam_focus || "")}</p>
          <div class="grid" style="margin-top:8px;">${topicCards}</div>
        </section>
      `;
    })
    .join("");
}

function renderFeedbackPanel() {
  const panel = $("feedbackPanel");
  if (!panel) return;
  const feedbackHistory = state.mode === "student" ? [state.portalData?.feedback_latest].filter(Boolean) : state.portalData?.feedback || [];
  const attempts = state.attempts.slice(0, 6);

  const feedbackHtml = feedbackHistory.length
    ? feedbackHistory
      .map(
        (f) => `
          <article class="card">
            <h3>${escapeHtml(f.title || "Feedback")}</h3>
            <p>${escapeHtml(f.intro || "")}</p>
            <div class="meta">${escapeHtml(formatDate(f.created_at))}</div>
          </article>
        `
      )
      .join("")
    : `<div class="empty">No feedback published yet.</div>`;

  const attemptHtml = attempts.length
    ? attempts
      .map(
        (a) => `
          <article class="card">
            <div class="section-head">
              <h3>${escapeHtml(a.topic_id || "topic")} / ${escapeHtml(a.question_id || "question")}</h3>
              <span class="pill ${a.passed ? "ok" : "err"}">${a.passed ? "pass" : "repeat"}</span>
            </div>
            <p>Score: ${Number.isFinite(Number(a.score)) ? `${a.score}%` : "--"} | Mode: ${escapeHtml(a.mode || "--")}</p>
            <div class="meta">${escapeHtml(formatDate(a.created_at))}</div>
          </article>
        `
      )
      .join("")
    : `<div class="empty">No step attempts yet.</div>`;

  panel.innerHTML = `
    <div class="grid">
      <section>
        <h3>Published Feedback</h3>
        ${feedbackHtml}
      </section>
      <section>
        <h3>Recent Step Attempts</h3>
        ${attemptHtml}
      </section>
    </div>
  `;
}

function renderResources() {
  const list = $("resourceList");
  if (!list) return;
  const resources = state.portalData?.resources || [];
  const q = state.resourceQuery.trim().toLowerCase();
  const kind = state.resourceKind.trim().toLowerCase();

  const filtered = resources.filter((r) => {
    const kindMatch = !kind || String(r.kind || "").toLowerCase() === kind;
    const qMatch =
      !q ||
      String(r.title || "").toLowerCase().includes(q) ||
      String(r.path || "").toLowerCase().includes(q) ||
      (Array.isArray(r.tags) && r.tags.some((t) => String(t).toLowerCase().includes(q)));
    return kindMatch && qMatch;
  });

  list.innerHTML = filtered.length
    ? filtered
      .map(
        (r) => `
          <article class="card">
            <div class="section-head">
              <h3>${escapeHtml(r.title || "Resource")}</h3>
              <span class="pill">${escapeHtml(r.kind || "resource")}</span>
            </div>
            <p>${escapeHtml((r.tags || []).join(", "))}</p>
            <a class="btn small" href="${escapeHtml(r.url_path || "#")}" target="_blank" rel="noopener noreferrer">Open</a>
          </article>
        `
      )
      .join("")
    : `<div class="empty">No resources match this filter.</div>`;
}

function selectedStudentProfile() {
  return state.students.find((s) => s.student_code === state.selectedStudentCode)
    || (state.selectedStudentCode
      ? { student_code: state.selectedStudentCode, display_name: state.selectedStudentCode }
      : null);
}

function updateLecturerFeedbackFormState() {
  const saveBtn = $("saveFeedbackBtn");
  const hint = $("lecturerDeskHint");
  const student = selectedStudentProfile();
  const hasStudent = !!(student && student.student_code);
  const title = String($("fbTitle")?.value || "").trim();
  const intro = String($("fbIntro")?.value || "").trim();
  const did = String($("fbDid")?.value || "").trim();
  const hesitated = String($("fbHesitated")?.value || "").trim();
  const why = String($("fbWhy")?.value || "").trim();
  const hasBody = !!(did || hesitated || why);
  const ready = state.mode === "lecturer" && hasStudent && !!title && !!intro && hasBody;

  if (saveBtn) saveBtn.disabled = !ready;
  if (hint) {
    if (!hasStudent) {
      hint.textContent = "Select a learner first, then prepare targeted feedback.";
    } else if (!title || !intro) {
      hint.textContent = "Add a clear title and intro to frame this intervention.";
    } else if (!hasBody) {
      hint.textContent = "Add at least one guidance section before publishing.";
    } else {
      hint.textContent = "Ready to publish this feedback to the selected learner.";
    }
  }
}

function renderLecturerDesk() {
  const desk = $("lecturerDesk");
  if (!desk) return;
  desk.classList.toggle("hidden", state.mode !== "lecturer");
  if (state.mode !== "lecturer") return;
  const student = selectedStudentProfile();
  if ($("lecturerDeskStudent")) {
    $("lecturerDeskStudent").textContent = String(student?.student_code || "--").toUpperCase();
  }
  updateLecturerFeedbackFormState();
}

function renderIdentity() {
  $("roleBadge").textContent = state.mode.toUpperCase();
  $("currentUserLabel").textContent =
    state.mode === "student"
      ? state.studentProfile?.display_name || state.studentProfile?.student_code || "Student"
      : state.selectedStudentCode || "Lecturer";
}

function renderAll() {
  syncSessionChrome();
  renderIdentity();
  renderStudentPicker();
  renderOverview();
  renderDiagnose();
  renderStepLabSelectors();
  renderStepLabQuestion();
  renderStepFeedback();
  renderRoadmap();
  renderFeedbackPanel();
  renderResources();
  renderLecturerDesk();
  renderTimer();
  updateWhatsAppLink();
}

async function refreshRoadmapAndAttempts() {
  const code = studentCodeForContext();
  if (!code) return;
  const q = `student_code=${encodeURIComponent(code)}`;
  const auth = currentAuthMode();
  const [roadmap, attempts] = await Promise.all([
    api(state.mode === "student" ? "/api/roadmap" : `/api/roadmap?${q}`, { auth }),
    api(state.mode === "student" ? "/api/step-attempts-list?limit=40" : `/api/step-attempts-list?${q}&limit=60`, { auth }),
  ]);
  state.roadmap = roadmap;
  state.attempts = attempts.items || [];
}

async function onStudentLogin(e) {
  e.preventDefault();
  const resetBusy = setButtonBusy(
    document.querySelector("#studentLoginForm button[type='submit']"),
    true,
    "Signing in..."
  );
  try {
    setStatus("Signing in student...", "info");
    const student_code = normalizeStudentCode($("studentCodeInput").value);
    const password = $("studentPasswordInput").value;
    const passwordForAuth = String(password || "").trim();
    if (!student_code) throw new Error("Student code is not configured for this device.");
    const rememberPassword = !!$("studentRememberPassword")?.checked;
    const auth = await api("/api/student-auth", {
      method: "POST",
      body: { student_code, password: passwordForAuth },
    });
    persistLockedStudentCode(student_code);
    saveStudentPassword(student_code, passwordForAuth, rememberPassword);
    updateAutofillButtons();
    updateAuthSubmitButtons();
    state.studentToken = auth.token || "";
    state.lecturerToken = "";
    setMode("student");
    setSignupExpanded(false);
    switchTab("overview");

    const [bundleResult, healthResult] = await Promise.allSettled([
      loadStudentBundle(),
      api("/api/dev-health?deep=1"),
    ]);

    if (bundleResult.status !== "fulfilled") {
      throw bundleResult.reason;
    }
    if (healthResult.status === "fulfilled") {
      state.signupEnabled = parseBooleanish(healthResult.value?.features?.student_signup_enabled, state.signupEnabled);
      setMode(state.mode);
      $("healthOutput").textContent = JSON.stringify(healthResult.value, null, 2);
    }

    renderAll();
    if (healthResult.status === "fulfilled" && healthResult.value && healthResult.value.ok === false) {
      setStatus("Student portal loaded. Some services are limited right now.", "warn");
    } else {
      setStatus("Student portal loaded. Write on paper, then submit step order.", "ok");
    }
  } catch (err) {
    setStatus(`Student login failed: ${err.message}`, "error");
  } finally {
    resetBusy();
    updateAuthSubmitButtons();
  }
}


async function onStudentSignup(e) {
  e.preventDefault();
  if (!state.signupEnabled) {
    setStatus("Student sign up is disabled on this environment.", "warn");
    return;
  }
  const resetBusy = setButtonBusy(
    document.querySelector("#studentSignupForm button[type='submit']"),
    true,
    "Creating..."
  );
  try {
    setStatus("Creating student account...", "info");
    const display_name = $("signupNameInput")?.value?.trim() || "";
    const student_code = $("signupCodeInput")?.value?.trim() || "";
    const password = $("signupPasswordInput")?.value || "";
    const rememberSignupPassword = !!$("signupRememberPassword")?.checked;
    if (!renderSignupPasswordRules(password)) {
      throw new Error("Password must be 8+ chars with uppercase, lowercase, number, and symbol.");
    }

    const out = await api("/api/student-signup", {
      method: "POST",
      body: { display_name, student_code, password },
    });

    $("studentCodeInput").value = out?.student?.student_code || student_code;
    $("studentPasswordInput").value = password;
    if ($("studentRememberPassword")) $("studentRememberPassword").checked = rememberSignupPassword;
    if ($("signupNameInput")) $("signupNameInput").value = "";
    if ($("signupCodeInput")) $("signupCodeInput").value = "";
    if ($("signupPasswordInput")) $("signupPasswordInput").value = "";
    if ($("signupRememberPassword")) $("signupRememberPassword").checked = false;
    if (rememberSignupPassword) {
      saveStudentPassword(student_code, password, true);
      updateAutofillButtons();
    }
    persistLockedStudentCode(student_code);
    updateAuthSubmitButtons();
    setSignupExpanded(false);

    setStatus("Account created. Signing in...", "ok");
    await onStudentLogin(new Event("submit"));
  } catch (err) {
    if (String(err?.message || "").toLowerCase().includes("already exists")) {
      state.signupCodeSuffix = createSignupSuffix();
      refreshGeneratedSignupCode();
    }
    if (String(err?.message || "").toLowerCase().includes("sign-up is disabled")) {
      state.signupEnabled = false;
      state.signupExpanded = false;
      setMode("student");
    }
    setStatus(`Student sign up failed: ${err.message}`, "error");
  } finally {
    resetBusy();
    updateAuthSubmitButtons();
  }
}

async function onLecturerLogin(e) {
  e.preventDefault();
  const resetBusy = setButtonBusy(
    document.querySelector("#lecturerLoginForm button[type='submit']"),
    true,
    "Signing in..."
  );
  try {
    setStatus("Signing in lecturer...", "info");
    const password = String($("lecturerPasswordInput").value || "").trim();
    const rememberPassword = !!$("lecturerRememberPassword")?.checked;
    const auth = await api("/api/lecturer-auth", {
      method: "POST",
      body: { password },
    });
    saveLecturerPassword(password, rememberPassword);
    updateAutofillButtons();
    updateAuthSubmitButtons();
    state.lecturerToken = auth.token || "";
    state.studentToken = "";
    state.healthPanelOpen = false;
    setMode("lecturer");
    switchTab("overview");
    await loadLecturerBase();
    let bundleWarning = "";
    try {
      await loadLecturerStudentBundle(state.selectedStudentCode);
    } catch (bundleErr) {
      state.portalData = state.portalData || { ok: false, warnings: [] };
      state.comfortItems = [];
      state.roadmap = null;
      state.attempts = [];
      bundleWarning = bundleErr?.message || String(bundleErr || "Failed to load lecturer data.");
    }
    renderAll();
    if (bundleWarning) {
      setStatus("Lecturer desk loaded in dev mode. Some live analytics are currently limited.", "warn");
    } else {
      setStatus("Lecturer desk loaded.", "ok");
    }
  } catch (err) {
    setStatus(`Lecturer login failed: ${err.message}`, "error");
  } finally {
    resetBusy();
    updateAuthSubmitButtons();
  }
}

function gatherComfortDraftFromDom() {
  const draft = new Map();
  for (const topic of getBlueprintTopics()) {
    const topicId = topic.topic_id;
    const escapedTopicId = escapeForSelector(topicId);
    const comfortableEl = document.querySelector(`[data-comfortable="${escapedTopicId}"]`);
    const confidenceEl = document.querySelector(`[data-confidence="${escapedTopicId}"]`);
    const noteEl = document.querySelector(`[data-note="${escapedTopicId}"]`);
    if (!comfortableEl || !confidenceEl || !noteEl) continue;

    draft.set(topicId, {
      topic_id: topicId,
      paper_id: topic.paper_id,
      comfortable: String(comfortableEl.value) === "true",
      confidence: Number(confidenceEl.value),
      note: noteEl.value || "",
    });
  }
  state.comfortDraft = draft;
}

async function onSaveComfort() {
  const resetBusy = setButtonBusy($("saveComfortBtn"), true, "Saving...");
  try {
    gatherComfortDraftFromDom();
    setStatus("Saving comfort map...", "info");
    const code = studentCodeForContext();
    if (!code) throw new Error("No student selected.");
    const auth = currentAuthMode();
    const tasks = [];
    for (const [topicId, item] of state.comfortDraft.entries()) {
      tasks.push(
        api("/api/comfort-save", {
          method: "POST",
          auth,
          body: {
            student_code: code,
            topic_id: topicId,
            paper_id: item.paper_id,
            comfortable: item.comfortable,
            confidence: item.confidence,
            note: item.note,
          },
        })
      );
    }
    await Promise.all(tasks);
    const q = `student_code=${encodeURIComponent(code)}`;
    const comfortResp = await api(state.mode === "student" ? "/api/comfort-list" : `/api/comfort-list?${q}`, { auth });
    state.comfortItems = comfortResp.items || [];
    await refreshRoadmapAndAttempts();
    renderAll();
    setStatus("Comfort map saved. Roadmap updated.", "ok");
  } catch (err) {
    setStatus(`Comfort save failed: ${err.message}`, "error");
  } finally {
    resetBusy();
  }
}

function selectedStepsFromUi() {
  const out = [];
  for (const select of document.querySelectorAll("[data-step-slot]")) {
    const idx = Number(select.getAttribute("data-step-slot"));
    out[idx] = select.value || "";
  }
  return out;
}

function startTimer() {
  clearTimer();
  state.timerStartAt = Date.now();
  state.timerInterval = setInterval(renderTimer, 1000);
  renderTimer();
  setStatus("Timer started. Write on paper, then submit step order.", "info");
}

async function onSubmitStepAssessment() {
  const resetBusy = setButtonBusy($("submitStepBtn"), true, "Submitting...");
  try {
    const code = studentCodeForContext();
    if (!code) throw new Error("No student selected.");
    const topicId = state.stepConfig.topicId;
    const questionId = state.stepConfig.questionId;
    const paperId = state.stepConfig.paperId;
    if (!topicId || !questionId || !paperId) throw new Error("Select paper/topic/question first.");

    const selections = selectedStepsFromUi();
    state.stepConfig.selections = selections;
    if (!selections.length || selections.some((s) => !s)) {
      throw new Error("Complete all step slots before submitting.");
    }
    const summary = getStepLabSelectionSummary();
    if (summary.duplicates.length) {
      throw new Error("Duplicate steps selected. Use each step once.");
    }

    const auth = currentAuthMode();
    const duration = timerSeconds();
    setStatus("Evaluating step order...", "info");
    const resp = await api("/api/step-assessment-submit", {
      method: "POST",
      auth,
      body: {
        student_code: code,
        paper_id: paperId,
        topic_id: topicId,
        question_id: questionId,
        selected_steps: selections,
        mode: state.stepConfig.mode,
        test_level: state.stepConfig.testLevel,
        duration_sec: duration,
      },
    });

    state.latestFeedback = resp.feedback || null;
    clearTimer();
    state.timerStartAt = null;
    await refreshRoadmapAndAttempts();
    renderAll();
    setStatus(
      resp.feedback?.passed
        ? "Section passed at 80%+."
        : "Below 80%. Repeat this section until pass.",
      resp.feedback?.passed ? "ok" : "warn"
    );
  } catch (err) {
    setStatus(`Step submission failed: ${err.message}`, "error");
  } finally {
    resetBusy();
    updateStepLabActionState();
  }
}

async function onSaveLecturerFeedback() {
  updateLecturerFeedbackFormState();
  if ($("saveFeedbackBtn")?.disabled) {
    setStatus("Complete title, intro, and at least one guidance section before publishing.", "warn");
    return;
  }
  const resetBusy = setButtonBusy($("saveFeedbackBtn"), true, "Publishing...");
  try {
    const studentCode = studentCodeForContext();
    if (!studentCode) throw new Error("Select a student.");
    setStatus("Publishing lecturer feedback...", "info");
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
    if ($("fbTitle")) $("fbTitle").value = "";
    if ($("fbIntro")) $("fbIntro").value = "";
    if ($("fbDid")) $("fbDid").value = "";
    if ($("fbHesitated")) $("fbHesitated").value = "";
    if ($("fbWhy")) $("fbWhy").value = "";
    await loadLecturerStudentBundle(studentCode);
    renderAll();
    setStatus("Feedback published.", "ok");
  } catch (err) {
    setStatus(`Feedback publish failed: ${err.message}`, "error");
  } finally {
    resetBusy();
    updateLecturerFeedbackFormState();
  }
}

function resetSession() {
  clearTimer();
  state.studentToken = "";
  state.lecturerToken = "";
  state.studentProfile = null;
  state.students = [];
  state.selectedStudentCode = "";
  state.blueprint = null;
  state.portalData = null;
  state.healthPanelOpen = false;
  state.comfortItems = [];
  state.comfortDraft.clear();
  state.roadmap = null;
  state.attempts = [];
  state.latestFeedback = null;
  state.stepConfig = {
    paperId: "",
    topicId: "",
    questionId: "",
    mode: "practice",
    testLevel: "level4",
    selections: [],
  };
  state.timerStartAt = null;
}

function logout() {
  resetSession();
  syncSessionChrome();
  setMode("student");
  switchTab("overview");
  renderTimer();
  setStatus("Logged out.", "info");
}

async function refreshCurrent() {
  const resetBusy = setButtonBusy($("refreshBtn"), true, "Refreshing...");
  try {
    setStatus("Refreshing live data...", "info");
    if (state.mode === "student") {
      await loadStudentBundle();
    } else {
      await loadLecturerBase();
      await loadLecturerStudentBundle(state.selectedStudentCode);
    }
    renderAll();
    setStatus("Live data refreshed.", "ok");
  } catch (err) {
    setStatus(`Refresh failed: ${err.message}`, "error");
  } finally {
    resetBusy();
  }
}

async function runHealthCheck() {
  if (!isLecturerSession()) {
    setStatus("Deep health is available to authenticated lecturer sessions only.", "warn");
    return;
  }
  state.healthPanelOpen = !state.healthPanelOpen;
  setMode(state.mode);
  if (!state.healthPanelOpen) {
    setStatus("Diagnostics hidden.", "info");
    return;
  }
  const resetBusy = setButtonBusy($("healthBtn"), true, "Checking...");
  try {
    setStatus("Running diagnostics check...", "info");
    const data = await api("/api/dev-health?deep=1");
    state.signupEnabled = parseBooleanish(data?.features?.student_signup_enabled, state.signupEnabled);
    setMode(state.mode);
    $("healthOutput").textContent = JSON.stringify(data, null, 2);
    setStatus(data.ok ? "Diagnostics check passed." : "Diagnostics found blockers.", data.ok ? "ok" : "warn");
  } catch (err) {
    setStatus(`Health check failed: ${err.message}`, "error");
  } finally {
    resetBusy();
  }
}

async function loadAuthCapabilities() {
  try {
    const health = await api("/api/dev-health");
    state.signupEnabled = parseBooleanish(health?.features?.student_signup_enabled, true);
    $("healthOutput").textContent = JSON.stringify(health, null, 2);
    const missing = Array.isArray(health?.missing_env) ? health.missing_env : [];
    const invalidJson = Array.isArray(health?.invalid_json_env) ? health.invalid_json_env : [];
    const placeholders = Array.isArray(health?.placeholder_env) ? health.placeholder_env : [];
    if (missing.length || invalidJson.length || placeholders.length) {
      const issues = [
        missing.length ? `missing: ${missing.join(", ")}` : "",
        invalidJson.length ? `invalid json: ${invalidJson.join(", ")}` : "",
        placeholders.length ? `placeholder values: ${placeholders.join(", ")}` : "",
      ]
        .filter(Boolean)
        .join(" | ");
      setStatus(`Auth setup needs attention (${issues}).`, "warn");
    }
  } catch {
    // If unavailable, default to enabled so local static work is not blocked.
    state.signupEnabled = true;
  } finally {
    setMode(state.mode);
  }
}

function bindStepLabEvents() {
  $("paperSelect")?.addEventListener("change", (e) => {
    state.stepConfig.paperId = e.target.value || "";
    state.stepConfig.topicId = "";
    state.stepConfig.questionId = "";
    ensureStepDefaults();
    renderStepLabSelectors();
    renderStepLabQuestion();
  });
  $("topicSelect")?.addEventListener("change", (e) => {
    state.stepConfig.topicId = e.target.value || "";
    state.stepConfig.questionId = "";
    ensureStepDefaults();
    renderStepLabSelectors();
    renderStepLabQuestion();
  });
  $("questionSelect")?.addEventListener("change", (e) => {
    state.stepConfig.questionId = e.target.value || "";
    ensureStepDefaults();
    renderStepLabQuestion();
  });
  $("attemptMode")?.addEventListener("change", (e) => {
    state.stepConfig.mode = e.target.value || "practice";
  });
  $("testLevel")?.addEventListener("change", (e) => {
    state.stepConfig.testLevel = e.target.value || "level4";
  });
  $("stepSlots")?.addEventListener("change", (e) => {
    const target = e.target.closest("[data-step-slot]");
    if (!target) return;
    const idx = Number(target.getAttribute("data-step-slot"));
    state.stepConfig.selections[idx] = target.value || "";
    updateStepLabActionState();
  });
}

function bindMainEvents() {
  for (const btn of document.querySelectorAll("[data-toggle-password]")) {
    const inputId = btn.getAttribute("data-toggle-password") || "";
    btn.addEventListener("click", () => togglePasswordInputVisibility(inputId, btn));
  }

  $("overviewLanding")?.addEventListener("click", (event) => {
    const target = event.target.closest("[data-quick-tab]");
    if (!target) return;
    const tab = target.getAttribute("data-quick-tab");
    if (!tab) return;
    switchTab(tab, { focusTop: true });
  });
  $("roadmapQuickWins")?.addEventListener("click", (event) => {
    const target = event.target.closest("[data-nav-tab]");
    if (!target) return;
    const tab = target.getAttribute("data-nav-tab");
    if (!tab) return;
    switchTab(tab, { focusTop: true });
  });
  $("roadmapPapers")?.addEventListener("click", (event) => {
    const target = event.target.closest("[data-nav-tab]");
    if (!target) return;
    const tab = target.getAttribute("data-nav-tab");
    if (!tab) return;
    switchTab(tab, { focusTop: true });
  });

  $("modeStudentBtn")?.addEventListener("click", () => setMode("student"));
  $("modeLecturerBtn")?.addEventListener("click", () => setMode("lecturer"));
  $("signupToggleBtn")?.addEventListener("click", () => setSignupExpanded(!state.signupExpanded));

  $("studentPasswordFillBtn")?.addEventListener("click", () => {
    const code = $("studentCodeInput")?.value || "";
    const saved = getSavedStudentPassword(code);
    if (!saved) return;
    $("studentPasswordInput").value = saved;
    if ($("studentRememberPassword")) $("studentRememberPassword").checked = true;
    updateAuthSubmitButtons();
  });
  $("signupPasswordFillBtn")?.addEventListener("click", () => {
    const code = $("signupCodeInput")?.value || $("studentCodeInput")?.value || "";
    const saved = getSavedStudentPassword(code);
    if (!saved) return;
    $("signupPasswordInput").value = saved;
    renderSignupPasswordRules(saved);
    updateAuthSubmitButtons();
  });
  $("lecturerPasswordFillBtn")?.addEventListener("click", () => {
    const saved = getSavedLecturerPassword();
    if (!saved) return;
    $("lecturerPasswordInput").value = saved;
    if ($("lecturerRememberPassword")) $("lecturerRememberPassword").checked = true;
    updateAuthSubmitButtons();
  });

  $("studentCodeInput")?.addEventListener("input", () => {
    const code = normalizeStudentCode($("studentCodeInput")?.value);
    const saved = getSavedStudentPassword(code);
    if ($("studentRememberPassword")) $("studentRememberPassword").checked = !!saved;
    updateAutofillButtons();
    updateAuthSubmitButtons();
  });
  $("studentPasswordInput")?.addEventListener("input", updateAuthSubmitButtons);
  $("lecturerPasswordInput")?.addEventListener("input", updateAuthSubmitButtons);
  $("signupCodeInput")?.addEventListener("input", () => {
    updateAutofillButtons();
    updateAuthSubmitButtons();
  });
  $("signupPasswordInput")?.addEventListener("input", (e) => {
    renderSignupPasswordRules(e.target.value || "");
    updateAuthSubmitButtons();
  });

  $("studentLoginForm")?.addEventListener("submit", onStudentLogin);
  $("studentSignupForm")?.addEventListener("submit", onStudentSignup);
  $("lecturerLoginForm")?.addEventListener("submit", onLecturerLogin);
  $("logoutBtn")?.addEventListener("click", logout);
  $("refreshBtn")?.addEventListener("click", refreshCurrent);
  $("healthBtn")?.addEventListener("click", runHealthCheck);
  $("saveComfortBtn")?.addEventListener("click", onSaveComfort);
  $("startTimerBtn")?.addEventListener("click", startTimer);
  $("resetStepSlotsBtn")?.addEventListener("click", () => resetStepSelections({ silent: false }));
  $("submitStepBtn")?.addEventListener("click", onSubmitStepAssessment);
  $("refreshRoadmapBtn")?.addEventListener("click", async () => {
    await refreshRoadmapAndAttempts();
    renderAll();
  });
  $("saveFeedbackBtn")?.addEventListener("click", onSaveLecturerFeedback);
  $("fbTitle")?.addEventListener("input", updateLecturerFeedbackFormState);
  $("fbIntro")?.addEventListener("input", updateLecturerFeedbackFormState);
  $("fbDid")?.addEventListener("input", updateLecturerFeedbackFormState);
  $("fbHesitated")?.addEventListener("input", updateLecturerFeedbackFormState);
  $("fbWhy")?.addEventListener("input", updateLecturerFeedbackFormState);

  const debouncedResourceRender = debounce(() => renderResources(), 150);
  $("resourceSearch")?.addEventListener("input", (e) => {
    state.resourceQuery = e.target.value || "";
    debouncedResourceRender();
  });
  $("resourceKind")?.addEventListener("change", (e) => {
    state.resourceKind = e.target.value || "";
    renderResources();
  });
  $("comfortGrid")?.addEventListener("input", () => renderDiagnoseSummary({ fromDom: true }));
  $("comfortGrid")?.addEventListener("change", () => renderDiagnoseSummary({ fromDom: true }));

  $("studentPicker")?.addEventListener("change", async (e) => {
    if (state.mode !== "lecturer") return;
    const code = String(e.target.value || "").trim();
    updateStudentPickerActionState();
    if (!code || code === state.selectedStudentCode) return;
    const ok = await loadLecturerContext(code, {
      startMessage: "Switching learner context...",
      successMessage: "Learner context switched.",
    });
    if (!ok && $("studentPicker")) {
      $("studentPicker").value = state.selectedStudentCode || "";
    }
    updateStudentPickerActionState();
  });

  $("loadStudentBtn")?.addEventListener("click", async () => {
    const resetBusy = setButtonBusy($("loadStudentBtn"), true, "Loading...");
    const code = $("studentPicker")?.value;
    await loadLecturerContext(code, {
      startMessage: "Loading student context...",
      successMessage: "Student context loaded.",
    });
    resetBusy();
    updateStudentPickerActionState();
  });

  for (const btn of document.querySelectorAll("[data-tab]")) {
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab"), { focusTop: true }));
  }

  bindStepLabEvents();
}

function boot() {
  bindMainEvents();
  setMode("student");
  setSignupExpanded(false);
  hydrateSavedCredentials();
  syncSessionChrome();
  switchTab("overview");
  setStatus("Ready. Login and start deliberate paper-first practice.", "info");
  renderTimer();
  updateWhatsAppLink();
  loadAuthCapabilities();
}

boot();
