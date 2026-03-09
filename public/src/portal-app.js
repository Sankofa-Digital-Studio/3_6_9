import {
  escapeHtml,
  formatDate,
  setButtonBusy,
  escapeForSelector,
  debounce,
  parseBooleanish,
  evaluatePasswordPolicy,
  isPasswordPolicyValid,
  createSignupSuffix,
  buildSignupCode,
} from "./portal/utils.js";
import { createAuthStorage } from "./portal/auth-storage.js";
import {
  ensureStepDefaults as ensureStepDefaultsMod,
  renderStepLabSelectors as renderStepLabSelectorsMod,
  getStepLabSelectionSummary as getStepLabSelectionSummaryMod,
  updateStepLabActionState as updateStepLabActionStateMod,
  resetStepSelections as resetStepSelectionsMod,
  renderStepLabQuestion as renderStepLabQuestionMod,
  selectedStepsFromUi as selectedStepsFromUiMod,
  bindStepLabEvents as bindStepLabEventsMod,
} from "./portal/step-lab.js";
const $ = (id) => document.getElementById(id);

const PASS_THRESHOLD = 80;
const WHATSAPP_NUMBER = "27680101289";
const LS_STUDENT_PASSWORDS = "nsc_portal_saved_student_passwords";
const LS_LECTURER_PASSWORD = "nsc_portal_saved_lecturer_password";
const LS_STUDENT_CODE = "nsc_portal_student_code";

const authStorage = createAuthStorage({
  studentPasswordsKey: LS_STUDENT_PASSWORDS,
  lecturerPasswordKey: LS_LECTURER_PASSWORD,
  studentCodeKey: LS_STUDENT_CODE,
});
const {
  normalizeStudentCode,
  getSavedStudentPassword,
  saveStudentPassword,
  getSavedLecturerPassword,
  saveLecturerPassword,
  resolveLockedStudentCode,
  persistLockedStudentCode,
} = authStorage;

const state = {
  mode: "student", // student | lecturer
  activeTab: "overview",
  expertMode: false,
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
  criticMetrics: {
    learnerCode: "",
    sessionStartedAt: null,
    firstInterventionAt: null,
    handoffOffered: 0,
    handoffCompleted: 0,
    attemptToFeedbackMinutes: [],
    baselinePassRate: null,
    lastAttemptAt: null,
    lastHandoffKey: "",
  },
};

function setStatus(message, kind = "info") {
  const box = $("statusBar");
  if (!box) return;
  box.className = `status ${kind}`;
  box.textContent = message;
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

function refreshGeneratedSignupCode() {
  if (!state.signupCodeSuffix) state.signupCodeSuffix = createSignupSuffix();
  const name = $("signupNameInput")?.value || "";
  const nextCode = buildSignupCode(name, state.signupCodeSuffix);
  if ($("signupCodeInput")) $("signupCodeInput").value = nextCode;
  updateAutofillButtons();
  updateAuthSubmitButtons();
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
      activeSection.scrollIntoView();
    }
  }
  noteCriticIntervention(tab);
  renderWorkflowRail();
  renderActiveContextChecklist();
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

function createCriticMetrics(learnerCode = "", baselinePassRate = null) {
  return {
    learnerCode,
    sessionStartedAt: learnerCode ? Date.now() : null,
    firstInterventionAt: null,
    handoffOffered: 0,
    handoffCompleted: 0,
    attemptToFeedbackMinutes: [],
    baselinePassRate,
    lastAttemptAt: null,
    lastHandoffKey: "",
  };
}

function computePassRate(attempts) {
  const items = Array.isArray(attempts) ? attempts : [];
  if (!items.length) return null;
  const passed = items.filter((attempt) => attempt?.passed === true).length;
  return Math.round((passed / items.length) * 100);
}

function startCriticSession(learnerCode) {
  state.criticMetrics = createCriticMetrics(learnerCode, computePassRate(state.attempts || []));
}

function noteCriticIntervention(tab) {
  if (!isLecturerSession()) return;
  if (!state.criticMetrics?.sessionStartedAt) return;
  if (tab === "overview") return;
  if (!state.criticMetrics.firstInterventionAt) {
    state.criticMetrics.firstInterventionAt = Date.now();
  }
}

function noteSupportHandoffOffered(attempt) {
  if (!isLecturerSession() || !attempt) return;
  const key = [attempt.created_at || "", attempt.topic_id || "", attempt.question_id || ""].join("|");
  if (!key || state.criticMetrics.lastHandoffKey === key) return;
  state.criticMetrics.lastHandoffKey = key;
  state.criticMetrics.handoffOffered += 1;
}

function noteSupportHandoffCompleted() {
  if (!isLecturerSession()) return;
  state.criticMetrics.handoffCompleted += 1;
}

function noteAttemptSubmitted(previousPassRate = null) {
  if (!isLecturerSession()) return;
  if (state.criticMetrics.baselinePassRate === null && Number.isFinite(previousPassRate)) {
    state.criticMetrics.baselinePassRate = previousPassRate;
  }
  state.criticMetrics.lastAttemptAt = Date.now();
}

function noteFeedbackPublished() {
  if (!isLecturerSession()) return;
  const lastAttemptAt = state.criticMetrics.lastAttemptAt;
  if (!Number.isFinite(lastAttemptAt)) return;
  const minutes = Math.max(0, Math.round((Date.now() - lastAttemptAt) / (60 * 1000)));
  state.criticMetrics.attemptToFeedbackMinutes = [...state.criticMetrics.attemptToFeedbackMinutes, minutes].slice(-12);
  state.criticMetrics.lastAttemptAt = null;
}

function getCriticMetricsSummary() {
  const metrics = state.criticMetrics || createCriticMetrics();
  const currentPassRate = computePassRate(state.attempts || []);
  const attemptToFeedbackMinutes = metrics.attemptToFeedbackMinutes.length
    ? Math.round(metrics.attemptToFeedbackMinutes.reduce((sum, value) => sum + value, 0) / metrics.attemptToFeedbackMinutes.length)
    : null;
  const firstInterventionMinutes = Number.isFinite(metrics.sessionStartedAt) && Number.isFinite(metrics.firstInterventionAt)
    ? Math.max(0, Math.round((metrics.firstInterventionAt - metrics.sessionStartedAt) / (60 * 1000)))
    : null;
  const handoffCompletionRate = metrics.handoffOffered
    ? Math.round((metrics.handoffCompleted / metrics.handoffOffered) * 100)
    : null;
  const passUplift = Number.isFinite(metrics.baselinePassRate) && Number.isFinite(currentPassRate)
    ? Math.round(currentPassRate - metrics.baselinePassRate)
    : null;
  return { attemptToFeedbackMinutes, firstInterventionMinutes, handoffCompletionRate, passUplift };
}

function formatMetricDuration(minutes) {
  if (!Number.isFinite(minutes)) return "--";
  if (minutes < 60) return String(minutes) + "m";
  const hours = minutes / 60;
  return String(hours >= 10 ? Math.round(hours) : hours.toFixed(1)) + "h";
}

function renderTimer() {
  const t = timerSeconds();
  const mm = String(Math.floor(t / 60)).padStart(2, "0");
  const ss = String(t % 60).padStart(2, "0");
  const timerEl = $("timerDisplay");
  if (timerEl) timerEl.textContent = `${mm}:${ss}`;
}

function ensureStepDefaults() {
  ensureStepDefaultsMod({
    state,
    getBlueprintPapers,
    getBlueprintTopics,
    getTopicById,
    getQuestionByIds,
  });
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
  if (state.criticMetrics.learnerCode !== code || !state.criticMetrics.sessionStartedAt) {
    startCriticSession(code);
  } else if (state.criticMetrics.baselinePassRate === null) {
    state.criticMetrics.baselinePassRate = computePassRate(state.attempts || []);
  }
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

function parseIsoTimestamp(value) {
  const ts = Date.parse(value || "");
  return Number.isFinite(ts) ? ts : null;
}

function computeWindowDelta(items, { dateKey = "created_at", windowDays = 7 } = {}) {
  if (!Array.isArray(items) || !items.length) return null;
  const now = Date.now();
  const windowMs = windowDays * 24 * 60 * 60 * 1000;
  const recentStart = now - windowMs;
  const previousStart = now - windowMs * 2;
  let recent = 0;
  let previous = 0;
  let observed = 0;

  for (const item of items) {
    const ts = parseIsoTimestamp(item?.[dateKey]);
    if (!ts) continue;
    observed += 1;
    if (ts >= recentStart && ts <= now) {
      recent += 1;
    } else if (ts >= previousStart && ts < recentStart) {
      previous += 1;
    }
  }

  if (!observed) return null;
  return recent - previous;
}

function computeMasteryDelta(attempts) {
  if (!Array.isArray(attempts) || attempts.length < 2) return null;
  const scored = attempts
    .map((attempt) => ({
      score: Number(attempt?.score),
      ts: parseIsoTimestamp(attempt?.created_at) || 0,
    }))
    .filter((entry) => Number.isFinite(entry.score));

  if (scored.length < 2) return null;
  scored.sort((a, b) => b.ts - a.ts);
  return Math.round(scored[0].score - scored[1].score);
}

function renderDeltaBadge(delta, { suffix = "", flatLabel = "0", invert = false } = {}) {
  if (!Number.isFinite(delta)) {
    return '<span class="delta-badge neutral">n/a</span>';
  }
  if (delta === 0) {
    return `<span class="delta-badge flat">${flatLabel}</span>`;
  }
  const improved = invert ? delta < 0 : delta > 0;
  const cls = improved ? "up" : "down";
  const sign = delta > 0 ? "+" : "";
  return `<span class="delta-badge ${cls}">${sign}${delta}${suffix}</span>`;
}

function computeAverageConfidence() {
  const confidences = (state.comfortItems || [])
    .map((item) => Number(item?.confidence))
    .filter((value) => Number.isFinite(value));
  if (!confidences.length) return null;
  return Math.round(confidences.reduce((sum, value) => sum + value, 0) / confidences.length);
}

function computeConfidenceGap(overall) {
  const averageConfidence = computeAverageConfidence();
  if (!Number.isFinite(averageConfidence)) return null;
  return Math.round(averageConfidence - overall);
}

function computeFeedbackLatencyHours(attempts, feedbackHistory) {
  if (!Array.isArray(attempts) || !attempts.length) return null;
  if (!Array.isArray(feedbackHistory) || !feedbackHistory.length) return null;
  const latestAttemptTs = parseIsoTimestamp(attempts[0]?.created_at);
  const latestFeedbackTs = feedbackHistory
    .map((item) => parseIsoTimestamp(item?.created_at))
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => b - a)[0];
  if (!Number.isFinite(latestAttemptTs) || !Number.isFinite(latestFeedbackTs)) return null;
  const hours = Math.round((latestFeedbackTs - latestAttemptTs) / (60 * 60 * 1000));
  return hours >= 0 ? hours : null;
}

function resolveNextTask() {
  const hasContext = state.mode === "student"
    ? !!state.studentProfile?.student_code
    : !!state.selectedStudentCode;
  const latestAttempt = (state.attempts || [])[0] || null;
  const overall = Number(state.roadmap?.overall_score || 0);
  const confidenceGap = computeConfidenceGap(overall);

  if (state.mode === "lecturer" && !hasContext) {
    return {
      label: "Load learner context",
      tab: "overview",
      detail: "Select a learner before starting the coaching loop.",
      disabled: true,
    };
  }
  if (!latestAttempt) {
    return {
      label: "Start Baseline Attempt",
      tab: "steplab",
      detail: "Run the first scored Step Lab attempt to place the learner correctly.",
    };
  }
  if (latestAttempt.passed === false) {
    return {
      label: "Review Latest Attempt",
      tab: "support",
      detail: "Open the latest attempt, review the coaching evidence, then relaunch Step Lab.",
    };
  }
  if (Number.isFinite(confidenceGap) && Math.abs(confidenceGap) >= 20) {
    return {
      label: "Resolve Confidence Gap",
      tab: "diagnose",
      detail: "Diagnose topics where confidence and actual performance are drifting apart.",
    };
  }
  return {
    label: "Open Roadmap Priorities",
    tab: "roadmap",
    detail: "Convert the latest evidence into a clear next assignment.",
  };
}

function buildWorkflowSteps() {
  const feedbackHistory = state.mode === "student"
    ? [state.portalData?.feedback_latest].filter(Boolean)
    : (state.portalData?.feedback || []);
  const hasContext = state.mode === "student"
    ? !!state.studentProfile?.student_code
    : !!state.selectedStudentCode;
  const hasAttempts = Array.isArray(state.attempts) && state.attempts.length > 0;
  const hasFeedback = Array.isArray(feedbackHistory) && feedbackHistory.length > 0;
  const hasDiagnose = Array.isArray(state.comfortItems) && state.comfortItems.length > 0;
  const hasRoadmap = !!state.roadmap;

  return [
    {
      tab: "overview",
      label: "Context",
      status: hasContext ? (state.activeTab === "overview" ? "in-progress" : "done") : "blocked",
      statusText: hasContext ? "active" : "select learner",
    },
    {
      tab: "steplab",
      label: "Baseline",
      status: hasAttempts ? "done" : (hasContext ? (state.activeTab === "steplab" ? "in-progress" : "pending") : "blocked"),
      statusText: hasAttempts ? "complete" : (hasContext ? "ready" : "blocked"),
    },
    {
      tab: "support",
      label: "Review",
      status: !hasAttempts ? "blocked" : (hasFeedback ? (state.activeTab === "support" ? "in-progress" : "done") : (state.activeTab === "support" ? "in-progress" : "pending")),
      statusText: !hasAttempts ? "blocked" : (hasFeedback ? "feedback live" : "pending"),
    },
    {
      tab: "diagnose",
      label: "Diagnose",
      status: !hasAttempts ? "blocked" : (hasDiagnose ? (state.activeTab === "diagnose" ? "in-progress" : "done") : (state.activeTab === "diagnose" ? "in-progress" : "pending")),
      statusText: !hasAttempts ? "blocked" : (hasDiagnose ? "mapped" : "pending"),
    },
    {
      tab: "roadmap",
      label: "Roadmap",
      status: !hasAttempts ? "blocked" : (hasRoadmap ? (state.activeTab === "roadmap" ? "in-progress" : "done") : "pending"),
      statusText: !hasAttempts ? "blocked" : (hasRoadmap ? "ready" : "pending"),
    },
  ];
}

function renderWorkflowRail() {
  const rail = $("workflowRail");
  if (!rail) return;
  const steps = buildWorkflowSteps();
  rail.innerHTML = steps
    .map((step, index) => `
      <button class="workflow-step ${step.status}" type="button" data-workflow-tab="${step.tab}" ${step.status === "blocked" ? "disabled" : ""}>
        <span class="kicker">Step ${index + 1}</span>
        <span class="label">${escapeHtml(step.label)}</span>
        <span class="status">${escapeHtml(step.statusText)}</span>
      </button>
    `)
    .join("");
}

function renderNextTaskChip() {
  const chip = $("nextTaskChip");
  if (!chip) return;
  const visible = isLecturerSession();
  chip.classList.toggle("hidden", !visible);
  if (!visible) return;
  const nextTask = resolveNextTask();
  chip.textContent = `Next: ${nextTask.label}`;
  chip.dataset.nextTab = nextTask.tab || "overview";
  chip.title = nextTask.detail || nextTask.label;
  chip.disabled = !!nextTask.disabled;
}

function renderOverview() {
  const metrics = $("overviewMetrics");
  const warningsBox = $("overviewWarnings");
  const landing = $("overviewLanding");
  const tierTitle = $("overviewTierTitle");
  const tierHelper = $("tierHelperCopy");
  if (!metrics || !warningsBox || !landing || !tierTitle) return;

  const selectedStudent = selectedStudentProfile();
  const overall = Number(state.roadmap?.overall_score || 0);
  const passGap = Math.max(0, PASS_THRESHOLD - overall);
  const attemptCount = Array.isArray(state.attempts) ? state.attempts.length : 0;
  const hasAttempts = attemptCount > 0;
  const attemptsBelowPass = (state.attempts || []).filter((a) => Number(a.score || 0) < PASS_THRESHOLD).length;
  const latestAttempt = (state.attempts || [])[0] || null;
  const feedbackHistory = state.mode === "lecturer"
    ? (Array.isArray(state.portalData?.feedback) ? state.portalData.feedback : [])
    : [state.portalData?.feedback_latest].filter(Boolean);
  const feedbackCount = feedbackHistory.length;
  const tier = state.roadmap?.tier;
  const tierLabel = tier?.label || "Not started";
  const tierIntent = tier?.intent || "No tier yet. Run the first step attempt to establish a baseline tier.";
  const priorityStatus = !hasAttempts
    ? "Baseline attempt needed"
    : (attemptsBelowPass > 0 ? `${attemptsBelowPass} below pass threshold` : "No urgent repeats");
  const nextTask = resolveNextTask();
  const guidedActionTab = nextTask.tab || "overview";
  const guidedActionLabel = nextTask.label;
  const guidedActionHint = nextTask.detail;

  const quickActions = [
    { tab: "steplab", label: "Open Step Lab" },
    { tab: "diagnose", label: "Open Diagnose" },
    { tab: "roadmap", label: "Open Roadmap" },
    { tab: "support", label: "Open Support Desk" },
  ].filter((item) => item.tab !== guidedActionTab);

  const quickActionsHtml = quickActions
    .map((item) => `<button class="btn quick small" type="button" data-quick-tab="${item.tab}">${item.label}</button>`)
    .join("");

  const masteryDelta = computeMasteryDelta(state.attempts || []);
  const attemptDelta = computeWindowDelta(state.attempts || []);
  const feedbackDelta = computeWindowDelta(feedbackHistory || []);
  const latestAttemptLabel = latestAttempt
    ? `${latestAttempt.topic_id || "--"} / ${latestAttempt.question_id || "--"}`
    : "No attempts yet";
  const confidenceGap = computeConfidenceGap(overall);
  const feedbackLatencyHours = computeFeedbackLatencyHours(state.attempts || [], feedbackHistory || []);
  const repeatBurden = attemptCount ? Math.round((attemptsBelowPass / attemptCount) * 100) : null;
  const criticMetrics = getCriticMetricsSummary();
  const expertMetricsHtml = state.mode === "lecturer" && state.expertMode
    ? 
                              `
      <article class="metric expert-metric">
        <h3>Attempt -> Feedback</h3>
        <div class="value">${Number.isFinite(criticMetrics.attemptToFeedbackMinutes) ? formatMetricDuration(criticMetrics.attemptToFeedbackMinutes) : (Number.isFinite(feedbackLatencyHours) ? String(feedbackLatencyHours) + "h" : "--")}</div>
        <p class="meta">Average time from latest attempt submission to published lecturer feedback.</p>
      </article>
      <article class="metric expert-metric">
        <h3>First Intervention</h3>
        <div class="value">${formatMetricDuration(criticMetrics.firstInterventionMinutes)}</div>
        <p class="meta">Time from learner context load to first coaching action off overview.</p>
      </article>
      <article class="metric expert-metric">
        <h3>Handoff Completion</h3>
        <div class="value">${Number.isFinite(criticMetrics.handoffCompletionRate) ? String(criticMetrics.handoffCompletionRate) + "%" : "--"}</div>
        <p class="meta">Support handoffs reopened into Step Lab during this lecturer session.</p>
      </article>
      <article class="metric expert-metric">
        <h3>80% Uplift</h3>
        <div class="value">${Number.isFinite(criticMetrics.passUplift) ? (criticMetrics.passUplift > 0 ? "+" : "") + criticMetrics.passUplift + " pts" : "--"}</div>
        <p class="meta">Pass-rate change against the session starting point for this learner.</p>
      </article>
      <article class="metric expert-metric">
        <h3>Confidence Gap</h3>
        <div class="value">${Number.isFinite(confidenceGap) ? (confidenceGap > 0 ? "+" : "") + confidenceGap + " pts" : "--"}</div>
        <p class="meta">Average self-confidence minus mastery score.</p>
      </article>
      <article class="metric expert-metric">
        <h3>Repeat Burden</h3>
        <div class="value">${Number.isFinite(repeatBurden) ? String(repeatBurden) + "%" : "--"}</div>
        <p class="meta">Share of attempts still below the 80% pass rule.</p>
      </article>
    `
    : "";

  if (state.mode === "lecturer") {
    landing.classList.remove("hidden");
    landing.innerHTML = `
      <div class="overview-landing-head">
        <div>
          <h3>Lecturer Overview</h3>
          <p class="overview-landing-sub">Run one guided action, then move through the workflow rail with evidence.</p>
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
          <div class="value">${escapeHtml(latestAttemptLabel)}</div>
        </article>
        <article class="overview-landing-card">
          <div class="label">Priority Status</div>
          <div class="value">${escapeHtml(priorityStatus)}</div>
        </article>
      </div>
      <div class="overview-guided-cta">
        <button class="btn primary guided-cta-btn" type="button" data-quick-tab="${guidedActionTab}" ${nextTask.disabled ? "disabled" : ""}>${guidedActionLabel}</button>
        <p class="meta">${escapeHtml(guidedActionHint)}</p>
      </div>
      <div class="overview-quick-actions">
        ${quickActionsHtml}
      </div>
    `;

    metrics.innerHTML = `
      <article class="metric">
        <h3>Selected Learner Mastery</h3>
        <div class="metric-value-row">
          <div class="value">${overall}%</div>
          ${renderDeltaBadge(masteryDelta, { suffix: " pts", flatLabel: "0 pts" })}
        </div>
        <p class="meta">Mastery delta vs previous scored attempt.</p>
      </article>
      <article class="metric">
        <h3>Step Attempts Logged</h3>
        <div class="metric-value-row">
          <div class="value">${attemptCount}</div>
          ${renderDeltaBadge(attemptDelta, { flatLabel: "0" })}
        </div>
        <p class="meta">7-day delta vs prior week | Below 80%: ${attemptsBelowPass}</p>
      </article>
      <article class="metric">
        <h3>Feedback Touchpoints</h3>
        <div class="metric-value-row">
          <div class="value">${feedbackCount}</div>
          ${renderDeltaBadge(feedbackDelta, { flatLabel: "0" })}
        </div>
        <p class="meta">7-day feedback delta vs prior week.</p>
      </article>
      ${expertMetricsHtml}
    `;
    tierTitle.textContent = "Selected Learner Tier";
    if (tierHelper) {
      tierHelper.textContent = !hasAttempts
        ? "Tier is the current support level. Start one baseline attempt to place this learner correctly."
        : "Tier shows how much support is needed now. Use it to set coaching intensity.";
    }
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
    if (tierHelper) {
      tierHelper.textContent = !hasAttempts
        ? "Tier is your support level. One baseline attempt places you into the right next step."
        : "Tier tells you how much support you need right now and what to practice next.";
    }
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
  const helper = $("diagnoseHelperCopy");
  if (!comfortGrid || !summaryEl) return;
  if (helper) {
    helper.textContent = state.mode === "lecturer"
      ? "Diagnose marks where the learner feels stable vs unsure. Use it to target coaching before timed attempts."
      : "Diagnose marks what feels solid vs shaky so your next practice targets the right gaps.";
  }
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
  renderStepLabSelectorsMod({
    $,
    state,
    getBlueprintPapers,
    getBlueprintTopics,
    getTopicById,
    escapeHtml,
    ensureStepDefaults,
  });
}
function getStepLabSelectionSummary() {
  return getStepLabSelectionSummaryMod({ state });
}
function updateStepLabActionState() {
  updateStepLabActionStateMod({
    $,
    getStepLabSelectionSummary,
  });
}
function resetStepSelections({ silent = false } = {}) {
  resetStepSelectionsMod(
    {
      state,
      renderStepLabQuestion,
      setStatus,
    },
    { silent }
  );
}
function renderStepLabQuestion() {
  renderStepLabQuestionMod({
    $,
    state,
    getTopicById,
    getQuestionByIds,
    escapeHtml,
    ensureStepDefaults,
    updateStepLabActionState,
  });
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
          const topicId = t.topic_id || "";
          const stepLabTarget = getStepLabTargetForTopic(topicId);
          const canLaunchStepLab = !!stepLabTarget?.topic;
          const fallbackTab = t.state === "repeat_to_80" ? "steplab" : t.state === "mastered" ? "support" : "diagnose";
          const fallbackLabel = t.state === "repeat_to_80" ? "Open Step Lab" : t.state === "mastered" ? "Open Support" : "Open Diagnose";
          const stepLabLabel = t.state === "repeat_to_80"
            ? "Retry Exact Target"
            : t.state === "mastered"
              ? "Reinforce Exact Target"
              : "Open Exact Target";
          const targetLabel = stepLabTarget?.question
            ? `${stepLabTarget.question.id}: ${stepLabTarget.question.prompt}`
            : "Default Step Lab question will open for this topic.";
          const actionButton = canLaunchStepLab
            ? `<button class="btn quick small" type="button" data-roadmap-topic="${escapeHtml(topicId)}">${stepLabLabel}</button>`
            : `<button class="btn quick small" type="button" data-nav-tab="${fallbackTab}">${fallbackLabel}</button>`;
          return `
            <article class="card roadmap-topic-card">
              <div class="section-head">
                <h3>${escapeHtml(t.title)}</h3>
                <span class="${badgeClass}">${escapeHtml(stateLabel)}</span>
              </div>
              <p>${escapeHtml(t.next_action)}</p>
              <p class="meta">Latest: ${Number.isFinite(t.latest_score) ? `${t.latest_score}%` : "No attempt yet"} | Target: ${PASS_THRESHOLD}%</p>
              <p class="meta">Step Lab target: ${escapeHtml(targetLabel)}</p>
              <div class="roadmap-topic-actions">
                ${actionButton}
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

function openAttemptInStepLab(attempt, { focusTop = true } = {}) {
  if (!attempt) {
    setStatus("No latest attempt available to load into Step Lab.", "warn");
    return false;
  }
  const topic = getTopicById(attempt.topic_id || "");
  const question = getQuestionByIds(attempt.topic_id || "", attempt.question_id || "");
  if (!topic || !question) {
    setStatus("Could not reopen the latest attempt in Step Lab.", "warn");
    return false;
  }

  state.stepConfig.paperId = attempt.paper_id || topic.paper_id || state.stepConfig.paperId;
  state.stepConfig.topicId = topic.topic_id;
  state.stepConfig.questionId = question.id;
  state.stepConfig.mode = attempt.mode || state.stepConfig.mode || "practice";
  state.stepConfig.testLevel = attempt.test_level || state.stepConfig.testLevel || "level4";
  state.stepConfig.selections = [];

  renderStepLabSelectors();
  renderStepLabQuestion();
  renderBaselineHelper();
  updateStepLabActionState();
  switchTab("steplab", { focusTop });
  setStatus(`Loaded ${topic.title} / ${question.id} into Step Lab.`, "info");
  return true;
}

function openLatestAttemptInStepLab(options) {
  return openAttemptInStepLab((state.attempts || [])[0] || null, options);
}

function findTargetAttemptForTopic(topicId) {
  const attemptsForTopic = (state.attempts || []).filter((attempt) => attempt.topic_id === topicId);
  if (!attemptsForTopic.length) return null;
  return attemptsForTopic
    .slice()
    .sort((a, b) => {
      const scoreA = Number.isFinite(Number(a?.score)) ? Number(a.score) : Number.POSITIVE_INFINITY;
      const scoreB = Number.isFinite(Number(b?.score)) ? Number(b.score) : Number.POSITIVE_INFINITY;
      if (scoreA !== scoreB) return scoreA - scoreB;
      return (Date.parse(b?.created_at || 0) || 0) - (Date.parse(a?.created_at || 0) || 0);
    })[0];
}

function getStepLabTargetForTopic(topicId) {
  const topic = getTopicById(topicId || "");
  if (!topic) return { topic: null, attempt: null, question: null };
  const attempt = findTargetAttemptForTopic(topic.topic_id);
  const question = getQuestionByIds(topic.topic_id, attempt?.question_id || "") || (topic.questions || [])[0] || null;
  return { topic, attempt, question };
}

function openTopicInStepLab(topicId, { focusTop = true } = {}) {
  const { topic, attempt: targetAttempt, question } = getStepLabTargetForTopic(topicId);
  if (!topic) {
    setStatus("Could not find that roadmap topic in Step Lab.", "warn");
    return false;
  }
  if (!question) {
    setStatus("This topic has no Step Lab question configured yet.", "warn");
    return false;
  }

  state.stepConfig.paperId = targetAttempt?.paper_id || topic.paper_id || state.stepConfig.paperId;
  state.stepConfig.topicId = topic.topic_id;
  state.stepConfig.questionId = question.id;
  state.stepConfig.mode = targetAttempt?.mode || "practice";
  state.stepConfig.testLevel = targetAttempt?.test_level || state.stepConfig.testLevel || "level4";
  state.stepConfig.selections = [];

  renderStepLabSelectors();
  renderStepLabQuestion();
  renderBaselineHelper();
  updateStepLabActionState();
  switchTab("steplab", { focusTop });
  setStatus(`Loaded ${topic.title} / ${question.id} from roadmap.`, "info");
  return true;
}

function renderFeedbackPanel() {
  const panel = $("feedbackPanel");
  if (!panel) return;
  const feedbackHistory = state.mode === "student" ? [state.portalData?.feedback_latest].filter(Boolean) : state.portalData?.feedback || [];
  const attempts = state.attempts.slice(0, 6);
  const latestAttempt = attempts[0] || null;

  if (state.mode === "lecturer" && latestAttempt) {
    noteSupportHandoffOffered(latestAttempt);
  }

  const handoffHtml = state.mode === "lecturer" && latestAttempt
    ? `
      <section class="card support-handoff">
        <div class="section-head">
          <h3>Latest Attempt Handoff</h3>
          <span class="pill ${latestAttempt.passed ? "ok" : "err"}">${latestAttempt.passed ? "passed" : "needs retry"}</span>
        </div>
        <p>Move directly from review back into Step Lab with the latest paper, topic, and question already loaded.</p>
        <p class="meta">${escapeHtml(latestAttempt.topic_id || "topic")} / ${escapeHtml(latestAttempt.question_id || "question")} | ${Number.isFinite(Number(latestAttempt.score)) ? `${latestAttempt.score}%` : "--"}</p>
        <button class="btn primary small" type="button" data-support-action="open-latest-attempt">Reopen In Step Lab</button>
      </section>
    `
    : "";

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
      ${handoffHtml}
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

function renderActiveContextChecklist() {
  const box = $("activeContextChecklist");
  if (!box) return;
  const visible = hasSession();
  box.classList.toggle("hidden", !visible);
  if (!visible) {
    box.innerHTML = "";
    return;
  }
  const steps = buildWorkflowSteps();
  box.innerHTML = steps
    .map((step) => `<button class="context-check-item ${step.status}" type="button" data-workflow-tab="${step.tab}" ${step.status === "blocked" ? "disabled" : ""}>${escapeHtml(step.label)}</button>`)
    .join("");
}

function renderIdentity() {
  const roleBadge = $("roleBadge");
  const currentUserLabel = $("currentUserLabel");
  const activeContextMeta = $("activeContextMeta");
  if (roleBadge) roleBadge.textContent = state.mode.toUpperCase();

  if (state.mode === "student") {
    const learnerName = state.studentProfile?.display_name || state.studentProfile?.student_code || "Student";
    if (currentUserLabel) currentUserLabel.textContent = learnerName;
    if (activeContextMeta) {
      activeContextMeta.textContent = "Student workspace active. Use Diagnose, Baseline, and Roadmap in sequence.";
    }
    return;
  }

  const selected = selectedStudentProfile();
  const learnerName = selected?.display_name || selected?.student_code || "No learner selected";
  if (currentUserLabel) currentUserLabel.textContent = "Lecturer - " + learnerName;
  if (activeContextMeta) {
    activeContextMeta.textContent = selected?.student_code
      ? "Learner " + String(selected.student_code).toUpperCase() + " active for coaching and feedback."
      : "Select a learner to activate context.";
  }
}

function renderExpertControls() {
  const btn = $("expertModeToggle");
  const visible = isLecturerSession();
  document.body.classList.toggle("expert-mode", visible && !!state.expertMode);
  if (!btn) return;
  btn.classList.toggle("hidden", !visible);
  if (!visible) {
    btn.setAttribute("aria-pressed", "false");
    return;
  }
  btn.textContent = state.expertMode ? "Expert Mode: On" : "Expert Mode: Off";
  btn.setAttribute("aria-pressed", state.expertMode ? "true" : "false");
}

function renderBaselineHelper() {
  const helper = $("baselineHelperCopy");
  if (!helper) return;
  const hasAttempts = Array.isArray(state.attempts) && state.attempts.length > 0;
  helper.textContent = hasAttempts
    ? "Baseline is set. Use Step Lab to retest weak sections and confirm improvement."
    : "Baseline attempt means the first scored Step Lab submission. It sets the starting tier and next intervention.";
}

function renderAll() {
  syncSessionChrome();
  renderIdentity();
  renderExpertControls();
  renderStudentPicker();
  renderOverview();
  renderNextTaskChip();
  renderWorkflowRail();
  renderActiveContextChecklist();
  renderDiagnose();
  renderStepLabSelectors();
  renderStepLabQuestion();
  renderBaselineHelper();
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
  return selectedStepsFromUiMod();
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
    const previousPassRate = computePassRate(state.attempts || []);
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
    noteAttemptSubmitted(previousPassRate);
    renderAll();
    if (isLecturerSession()) {
      switchTab("support", { focusTop: true });
    }
    setStatus(
      resp.feedback?.passed
        ? (isLecturerSession() ? "Section passed. Review the latest attempt and publish reinforcement." : "Section passed at 80%+.")
        : (isLecturerSession() ? "Below 80%. Review the latest attempt, then relaunch Step Lab." : "Below 80%. Repeat this section until pass."),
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
    noteFeedbackPublished();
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
  state.criticMetrics = createCriticMetrics();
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
  bindStepLabEventsMod({
    $,
    state,
    ensureStepDefaults,
    renderStepLabSelectors,
    renderStepLabQuestion,
    updateStepLabActionState,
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
    const topicTarget = event.target.closest("[data-roadmap-topic]");
    if (topicTarget) {
      const topicId = topicTarget.getAttribute("data-roadmap-topic");
      if (topicId) openTopicInStepLab(topicId, { focusTop: true });
      return;
    }
    const target = event.target.closest("[data-nav-tab]");
    if (!target) return;
    const tab = target.getAttribute("data-nav-tab");
    if (!tab) return;
    switchTab(tab, { focusTop: true });
  });
  $("roadmapPapers")?.addEventListener("click", (event) => {
    const topicTarget = event.target.closest("[data-roadmap-topic]");
    if (topicTarget) {
      const topicId = topicTarget.getAttribute("data-roadmap-topic");
      if (topicId) openTopicInStepLab(topicId, { focusTop: true });
      return;
    }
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

  $("workflowRail")?.addEventListener("click", (event) => {
    const target = event.target.closest("[data-workflow-tab]");
    if (!target || target.disabled) return;
    const tab = target.getAttribute("data-workflow-tab");
    if (!tab) return;
    switchTab(tab, { focusTop: true });
  });

  $("activeContextChecklist")?.addEventListener("click", (event) => {
    const target = event.target.closest("[data-workflow-tab]");
    if (!target || target.disabled) return;
    const tab = target.getAttribute("data-workflow-tab");
    if (!tab) return;
    switchTab(tab, { focusTop: true });
  });

  $("nextTaskChip")?.addEventListener("click", () => {
    const targetTab = $("nextTaskChip")?.dataset.nextTab || "overview";
    if ($("nextTaskChip")?.disabled) return;
    switchTab(targetTab, { focusTop: true });
  });

  $("expertModeToggle")?.addEventListener("click", () => {
    if (!isLecturerSession()) return;
    state.expertMode = !state.expertMode;
    renderExpertControls();
    renderOverview();
  });

  $("feedbackPanel")?.addEventListener("click", (event) => {
    const target = event.target.closest("[data-support-action]");
    if (!target) return;
    const action = target.getAttribute("data-support-action");
    if (action === "open-latest-attempt" && openLatestAttemptInStepLab({ focusTop: true })) {
      noteSupportHandoffCompleted();
    }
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

