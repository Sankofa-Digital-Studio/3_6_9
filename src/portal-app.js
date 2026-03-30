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
import { createAccordionController } from "./portal/accordion.js";
import { createHealthMonitor, getHealthWarningMessages } from "./portal/health-monitor.js";
import { createOverviewPanel } from "./portal/overview-panel.js";
import { createDiagnosePanel } from "./portal/diagnose-panel.js";
import { createStepLabPanel } from "./portal/step-lab-panel.js";
import { createLibraryIntakePanel } from "./portal/library-intake-panel.js";
import { createQuestionBankPanel } from "./portal/question-bank-panel.js";
import { createStudentProvisionPanel } from "./portal/student-provision-panel.js";
import { createQuestionBankProvider } from "./portal/question-bank-provider.js";
import { mapTaskTypeToPackType, resolvePackRecord } from "./portal/question-pack-rules.js";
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
    taskType: "baseline_pack",
    selections: [],
  },
  timerStartAt: null,
  timerInterval: null,
  latestFeedback: null,
  resourceQuery: "",
  resourceKind: "",
  latestHealth: null,
  lastHealthWarningKey: "",
  lessonBank: [],
  questionPacks: [],
  questionBankReady: false,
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

const diagnosticsAccordion = createAccordionController();
let questionBankLoadPromise = null;
const questionBankProvider = createQuestionBankProvider({
  fetchJson: async (path) => {
    const resp = await fetch(path, { cache: "no-store" });
    if (!resp.ok) throw new Error(`Question bank request failed (${resp.status})`);
    return resp.json();
  },
});

function setStatus(message, kind = "info") {
  const box = $("statusBar");
  if (!box) return;
  box.className = `status ${kind}`;
  box.textContent = message;
}

const healthMonitor = createHealthMonitor({
  state,
  api,
  setStatus,
  escapeHtml,
  parseBooleanish,
  getStartupWarningsEl: () => $("startupWarnings"),
  getHealthOutputEl: () => $("healthOutput"),
});

const overviewPanel = createOverviewPanel({
  root: $("overviewCommandCenter"),
  onNavigate: (tab) => switchTab(tab, { focusTop: true }),
});

const diagnosePanel = createDiagnosePanel({
  root: $("diagnoseCommandCenter"),
  onSave: () => onSaveComfort(),
  onDraftChange: () => renderDiagnoseSummary({ fromDom: true }),
});

const stepLabPanel = createStepLabPanel({
  root: $("stepLabBuilder"),
});

const libraryIntakePanel = createLibraryIntakePanel({
  root: $("libraryIntakePanel"),
  onStatus: (message) => setStatus(message, "info"),
  onPublish: publishLibraryRecordsFromIntake,
});

const questionBankPanel = createQuestionBankPanel({
  root: $("questionBankPanel"),
  onStatus: (message) => setStatus(message, "info"),
  onLoadQuestions: loadQuestionBankTopicQuestions,
  onPublish: publishCuratedQuestionRecord,
  onSavePack: saveCuratedQuestionPack,
});

const studentProvisionPanel = createStudentProvisionPanel({
  root: $("studentProvisionPanel"),
  onCreate: createStudentInvite,
  onSelectStudent: (code) => loadLecturerContext(code, { startMessage: "Loading student context...", successMessage: "Student context loaded." }),
  onStatus: (message) => setStatus(message, "info"),
});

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

function getApiBase() {
  const { protocol, hostname, port } = window.location;
  if ((hostname === "127.0.0.1" || hostname === "localhost") && port === "8080") {
    return `${protocol}//127.0.0.1:3000`;
  }
  return "";
}

function buildApiUrl(path) {
  const normalizedPath = String(path || "").startsWith("/") ? String(path) : `/${String(path || "")}`;
  const base = getApiBase();
  return base ? `${base}${normalizedPath}` : normalizedPath;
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

  const resp = await fetch(buildApiUrl(path), init);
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
  const diagnosticsAvailable = lecturerToolsVisible;
  $("healthBtn")?.classList.toggle("hidden", !diagnosticsAvailable);
  diagnosticsAccordion.setDisabled("dev-diagnostics", !diagnosticsAvailable);
  if (diagnosticsAvailable && state.healthPanelOpen) diagnosticsAccordion.open("dev-diagnostics");
  else diagnosticsAccordion.close("dev-diagnostics");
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
  $("studentLoginForm")?.classList.toggle("hidden", state.mode !== "student" || next);
  $("studentSignupForm")?.classList.toggle("hidden", !(allowed && next));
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

function mapBlueprintTopicForStepLab(topic) {
  if (!topic) return null;
  return {
    id: topic.topic_id,
    topic_id: topic.topic_id,
    title: topic.title,
    label: topic.title,
    paperId: topic.paper_id,
    paper_id: topic.paper_id,
    sourceKind: "blueprint",
    payload: topic,
    questions: Array.isArray(topic.questions) ? topic.questions : [],
  };
}

function getStepLabPapers() {
  return getBlueprintPapers();
}

function getStepLabTopics(paperId) {
  if (questionBankProvider.isReady()) {
    return questionBankProvider.getTopicsForPaper(getBlueprintTopics(), paperId);
  }
  return getBlueprintTopics()
    .filter((topic) => String(topic.paper_id) === String(paperId))
    .map((topic) => mapBlueprintTopicForStepLab(topic));
}

function getStepLabQuestionsByTopic(topicId) {
  if (questionBankProvider.isReady()) {
    return questionBankProvider.getQuestionsByTopic(getBlueprintTopics(), topicId);
  }
  const topic = getTopicById(topicId);
  return Array.isArray(topic?.questions) ? topic.questions : [];
}

function getStepLabTopicById(topicId) {
  if (questionBankProvider.isReady()) {
    const topic = questionBankProvider.getTopicById(getBlueprintTopics(), topicId);
    if (!topic) return null;
    return {
      id: topic.id,
      topic_id: topic.id,
      title: topic.title,
      label: topic.payload?.label || topic.title,
      paperId: topic.paper_id,
      paper_id: topic.paper_id,
      sourceKind: topic.sourceKind,
      payload: topic.payload,
      questions: getStepLabQuestionsByTopic(topic.id),
    };
  }
  return mapBlueprintTopicForStepLab(getTopicById(topicId));
}

function getStepLabQuestionByIds(topicId, questionId) {
  if (questionBankProvider.isReady()) {
    return questionBankProvider.getQuestionByIds(getBlueprintTopics(), topicId, questionId);
  }
  return getQuestionByIds(topicId, questionId);
}

function getSavedQuestionPacks(topicId, taskType) {
  const normalizedTopicId = String(topicId || "").trim();
  const normalizedPackType = mapTaskTypeToPackType(taskType || state.stepConfig.taskType || "baseline_pack");
  return (Array.isArray(state.questionPacks) ? state.questionPacks : []).filter((pack) => {
    return String(pack?.topicId || "").trim() === normalizedTopicId
      && String(pack?.packType || "").trim() === normalizedPackType;
  });
}

function getStepLabPackRecord(topicId, taskType = state.stepConfig.taskType) {
  const normalizedTopicId = String(topicId || "").trim();
  if (!normalizedTopicId) return null;
  const questions = getStepLabQuestionsByTopic(normalizedTopicId);
  return resolvePackRecord({
    topicId: normalizedTopicId,
    taskType,
    savedPacks: getSavedQuestionPacks(normalizedTopicId, taskType),
    questions,
    attempts: state.attempts,
    comfortRecord: comfortRecordFor(normalizedTopicId),
  });
}

function getStepLabPackQuestions(topicId, taskType = state.stepConfig.taskType) {
  const pack = getStepLabPackRecord(topicId, taskType);
  if (pack && Array.isArray(pack.questions) && pack.questions.length) return pack.questions;
  return getStepLabQuestionsByTopic(topicId);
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
    getStepLabPapers,
    getStepLabTopics,
    getStepLabTopicById,
    getStepLabPackQuestions,
    getStepLabQuestionByIds,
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
  await loadQuestionBankLibrary();
  ensureStepDefaults();
  await loadCurrentStepLabTopicData();
  ensureStepDefaults();
}

async function loadLecturerBase() {
  const [studentsResp, blueprint] = await Promise.all([
    api("/api/students-list", { auth: "lecturer" }),
    api("/api/mastery-blueprint", { auth: "lecturer" }),
  ]);
  state.students = studentsResp.students || [];
  state.blueprint = blueprint;
  await loadQuestionBankLibrary();
  if (!state.students.some((student) => student.student_code === state.selectedStudentCode)) {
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
  await loadCurrentStepLabTopicData();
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

function buildOverviewModel() {
  const selectedStudent = selectedStudentProfile();
  const overall = Number(state.roadmap?.overall_score || 0);
  const passGap = Math.max(0, PASS_THRESHOLD - overall);
  const attemptCount = Array.isArray(state.attempts) ? state.attempts.length : 0;
  const hasAttempts = attemptCount > 0;
  const attemptsBelowPass = (state.attempts || []).filter((attempt) => Number(attempt.score || 0) < PASS_THRESHOLD).length;
  const latestAttempt = (state.attempts || [])[0] || null;
  const feedbackHistory = state.mode === "lecturer"
    ? (Array.isArray(state.portalData?.feedback) ? state.portalData.feedback : [])
    : [state.portalData?.feedback_latest].filter(Boolean);
  const feedbackCount = feedbackHistory.length;
  const tier = state.roadmap?.tier;
  const tierLabel = tier?.label || "Not started";
  const tierIntent = tier?.intent || "No tier yet. Run the first step attempt to establish a baseline tier.";
  const passRuleText = state.roadmap?.repeat_rule
    || (hasAttempts
      ? "System pass is 80%. Repeat sections below 80%."
      : "System pass is 80%. First attempt sets baseline and next intervention.");
  const helperCopy = state.mode === "lecturer"
    ? (!hasAttempts
      ? "Tier is the current support level. Start one baseline attempt to place this learner correctly."
      : "Tier shows how much support is needed now. Use it to set coaching intensity.")
    : (!hasAttempts
      ? "Tier is your support level. One baseline attempt places you into the right next step."
      : "Tier tells you how much support you need right now and what to practice next.");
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
  const workflowDone = buildWorkflowSteps().filter((step) => step.status === "done").length;
  const warningSet = Array.from(new Set([
    ...getHealthWarningMessages(state.latestHealth),
    ...(state.portalData?.warnings || []),
    ...(state.roadmap?.warnings || []),
  ].filter(Boolean).map((value) => String(value))));

  const metricCards = state.mode === "lecturer"
    ? [
        {
          label: "Selected Learner Mastery",
          value: `${overall}%`,
          deltaHtml: renderDeltaBadge(masteryDelta, { suffix: " pts", flatLabel: "0 pts" }),
          detail: "Mastery delta vs previous scored attempt.",
        },
        {
          label: "Step Attempts Logged",
          value: String(attemptCount),
          deltaHtml: renderDeltaBadge(attemptDelta, { flatLabel: "0" }),
          detail: `7-day delta vs prior week | Below 80%: ${attemptsBelowPass}`,
        },
        {
          label: "Feedback Touchpoints",
          value: String(feedbackCount),
          deltaHtml: renderDeltaBadge(feedbackDelta, { flatLabel: "0" }),
          detail: "7-day feedback delta vs prior week.",
        },
      ]
    : [
        {
          label: "Overall Mastery",
          value: `${overall}%`,
          detail: "Current combined performance across scored attempts.",
        },
        {
          label: "Pass Gap to 80%",
          value: `${passGap}%`,
          detail: "Gap remaining before the current pass rule is met.",
        },
        {
          label: "Step Attempts Logged",
          value: String(attemptCount),
          detail: "Submitted step-order attempts in this portal session history.",
        },
      ];

  if (state.mode === "lecturer" && state.expertMode) {
    metricCards.push(
      {
        label: "Attempt -> Feedback",
        value: Number.isFinite(criticMetrics.attemptToFeedbackMinutes)
          ? formatMetricDuration(criticMetrics.attemptToFeedbackMinutes)
          : (Number.isFinite(feedbackLatencyHours) ? `${feedbackLatencyHours}h` : "--"),
        detail: "Average time from latest attempt submission to published lecturer feedback.",
      },
      {
        label: "First Intervention",
        value: formatMetricDuration(criticMetrics.firstInterventionMinutes),
        detail: "Time from learner context load to first coaching action off overview.",
      },
      {
        label: "Handoff Completion",
        value: Number.isFinite(criticMetrics.handoffCompletionRate) ? `${criticMetrics.handoffCompletionRate}%` : "--",
        detail: "Support handoffs reopened into Step Lab during this lecturer session.",
      },
      {
        label: "80% Uplift",
        value: Number.isFinite(criticMetrics.passUplift)
          ? `${criticMetrics.passUplift > 0 ? "+" : ""}${criticMetrics.passUplift} pts`
          : "--",
        detail: "Pass-rate change against the session starting point for this learner.",
      },
      {
        label: "Confidence Gap",
        value: Number.isFinite(confidenceGap) ? `${confidenceGap > 0 ? "+" : ""}${confidenceGap} pts` : "--",
        detail: "Average self-confidence minus mastery score.",
      },
      {
        label: "Repeat Burden",
        value: Number.isFinite(repeatBurden) ? `${repeatBurden}%` : "--",
        detail: "Share of attempts still below the 80% pass rule.",
      }
    );
  }

  const heroCards = state.mode === "lecturer"
    ? [
        {
          label: "Selected Learner",
          value: selectedStudent?.display_name || "No learner selected",
          detail: selectedStudent?.student_code || "Load a learner context before assigning a task.",
        },
        {
          label: "Current Tier",
          value: tierLabel,
          detail: tierIntent,
        },
        {
          label: "Workflow Progress",
          value: `${workflowDone}/5 complete`,
          detail: "Context, Baseline, Review, Diagnose, Roadmap.",
        },
        {
          label: "Service State",
          value: warningSet.length ? `${warningSet.length} active` : "Healthy",
          detail: warningSet.length ? "Some live services still need attention." : "No live blockers in the overview.",
        },
      ]
    : [
        {
          label: "Current Focus",
          value: tierLabel,
          detail: tierIntent,
        },
        {
          label: "Pass Gap",
          value: `${passGap}%`,
          detail: "Gap remaining before the current pass rule is met.",
        },
        {
          label: "Service State",
          value: warningSet.length ? `${warningSet.length} active` : "Healthy",
          detail: warningSet.length ? "Some live services still need attention." : "No live blockers in the overview.",
        },
      ];

  const nextActionCards = [
    {
      label: "Priority Status",
      value: priorityStatus,
      detail: guidedActionHint,
    },
    {
      label: "Latest Attempt",
      value: latestAttemptLabel,
      detail: latestAttempt?.created_at ? `Last attempt ${formatDate(latestAttempt.created_at)}` : "No scored evidence yet.",
    },
    {
      label: "Support Intent",
      value: hasAttempts ? "Targeted coaching" : "Baseline placement",
      detail: helperCopy,
    },
  ];

  const riskCards = [
    {
      label: "Pass Gap",
      value: `${passGap}%`,
      detail: hasAttempts ? "Gap to the 80% rule on current overall mastery." : "No baseline yet. Gap starts after first scored pack.",
    },
    {
      label: "Below Pass Threshold",
      value: String(attemptsBelowPass),
      detail: hasAttempts ? "Attempts still under the 80% pass rule." : "No attempts logged yet.",
    },
    {
      label: "Confidence Gap",
      value: Number.isFinite(confidenceGap) ? `${confidenceGap > 0 ? "+" : ""}${confidenceGap} pts` : "--",
      detail: "Positive means confidence is ahead of demonstrated mastery.",
    },
    {
      label: "Repeat Burden",
      value: Number.isFinite(repeatBurden) ? `${repeatBurden}%` : "--",
      detail: "Share of attempts below the current pass rule.",
    },
  ];

  const evidenceCards = [
    {
      label: "Latest Attempt",
      value: latestAttemptLabel,
      detail: latestAttempt?.created_at ? `Logged ${formatDate(latestAttempt.created_at)}` : "No attempt evidence loaded.",
    },
    {
      label: "Feedback Touchpoints",
      value: String(feedbackCount),
      detail: feedbackCount ? "Feedback history is available for review and support handoff." : "No feedback published yet.",
    },
    {
      label: "Attempt -> Feedback",
      value: Number.isFinite(feedbackLatencyHours) ? `${feedbackLatencyHours}h` : "--",
      detail: "Hours from latest attempt to latest lecturer feedback.",
    },
    {
      label: "Expert Mode",
      value: state.expertMode ? "On" : "Off",
      detail: state.expertMode ? "Trend metrics are visible in the command center." : "Turn on expert mode for critic-loop metrics.",
    },
  ];

  return {
    kicker: state.mode === "lecturer" ? "Lecturer Command Center" : "Student Overview",
    title: state.mode === "lecturer" ? "Overview" : "Your Overview",
    subtitle: state.mode === "lecturer"
      ? "Run one guided action first. Everything else collapses until you need deeper evidence."
      : "Focus on the next deliberate task and expand detail only when you need it.",
    identityPill: {
      label: state.mode === "lecturer"
        ? (selectedStudent?.student_code || "No learner")
        : (state.studentProfile?.student_code || "Student"),
      tone: state.mode === "lecturer" && !selectedStudent?.student_code ? "warn" : "",
    },
    heroPrimaryAction: {
      label: guidedActionLabel,
      tab: guidedActionTab,
      detail: guidedActionHint,
      disabled: !!nextTask.disabled,
    },
    heroActions: quickActions,
    heroCards,
    heroMeta: state.mode === "lecturer"
      ? [
          `Next action: ${guidedActionLabel}`,
          `Workflow progress: ${workflowDone}/5`,
          `Warnings: ${warningSet.length}`,
        ]
      : [
          `Next action: ${guidedActionLabel}`,
          `Attempts logged: ${attemptCount}`,
          `Warnings: ${warningSet.length}`,
        ],
    sections: [
      {
        id: "overview-next-action",
        title: "Next Action",
        summary: guidedActionLabel,
        badge: { label: nextTask.disabled ? "Blocked" : "Ready", tone: nextTask.disabled ? "err" : "ok" },
        expanded: true,
        intro: state.mode === "lecturer"
          ? "Start here. The command center keeps one clear action above everything else."
          : "Start here. One deliberate action is enough before opening more detail.",
        cards: nextActionCards,
      },
      {
        id: "overview-mastery",
        title: "Mastery Snapshot",
        summary: `${overall}% mastery`,
        badge: { label: passGap > 0 ? `${passGap}% gap` : "On track", tone: passGap > 0 ? "warn" : "ok" },
        cards: metricCards,
      },
      {
        id: "overview-tier",
        title: state.mode === "lecturer" ? "Tier and Pass Rule" : "Tier and Support Rule",
        summary: tierLabel,
        badge: { label: tierLabel, tone: hasAttempts ? "ok" : "warn" },
        intro: helperCopy,
        cards: [
          {
            label: "Current Tier",
            value: tierLabel,
            detail: tierIntent,
          },
          {
            label: "Pass Rule",
            value: `${PASS_THRESHOLD}%`,
            detail: passRuleText,
          },
          {
            label: "Support Intent",
            value: hasAttempts ? "Targeted coaching" : "Baseline placement",
            detail: helperCopy,
          },
        ],
      },
      {
        id: "overview-risks",
        title: "Current Risks",
        summary: priorityStatus,
        badge: { label: attemptsBelowPass > 0 || !hasAttempts ? "Needs attention" : "Stable", tone: attemptsBelowPass > 0 || !hasAttempts ? "warn" : "ok" },
        intro: "These are the pressure points most likely to delay topic mastery if left unattended.",
        cards: riskCards,
      },
      {
        id: "overview-evidence",
        title: "Recent Evidence",
        summary: `${attemptCount} attempts | ${feedbackCount} feedback`,
        badge: { label: feedbackCount ? "Evidence loaded" : "Thin evidence", tone: feedbackCount ? "ok" : "warn" },
        intro: "Use recent evidence before diagnosing deeper or assigning recovery work.",
        cards: evidenceCards,
      },
      {
        id: "overview-warnings",
        title: "Service Warnings",
        summary: warningSet.length ? `${warningSet.length} issue${warningSet.length === 1 ? "" : "s"}` : "Routes healthy",
        badge: { label: warningSet.length ? "Attention" : "Healthy", tone: warningSet.length ? "warn" : "ok" },
        intro: warningSet.length
          ? "Warnings stay available here without taking over the teaching surface."
          : "No current service blockers are affecting the overview.",
        bodyHtml: warningSet.length
          ? warningSet.map((warning) => `<div class="warning-item">${escapeHtml(warning)}</div>`).join("")
          : '<div class="ok-item">No service warnings. Live routes responding.</div>',
      },
    ],
  };
}
function renderOverview() {
  overviewPanel.render(buildOverviewModel());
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

function buildDiagnoseSummaryCards({ fromDom = false } = {}) {
  const summary = summarizeDiagnoseTopics({ fromDom });
  const pendingCount = Math.max(0, summary.topicCount - summary.comfortableCount);
  return {
    cards: [
      { label: "Topics Loaded", value: summary.topicCount },
      { label: "Comfortable", value: summary.comfortableCount },
      { label: "Need Support", value: pendingCount },
      { label: "Avg Confidence", value: `${summary.confidenceAvg}%` },
    ],
    saveDisabled: summary.topicCount === 0,
  };
}

function buildDiagnoseModel() {
  const helper = state.mode === "lecturer"
    ? "Diagnose marks where the learner feels stable vs unsure. Expand one paper, then one topic, and map confidence before assigning recovery work."
    : "Diagnose marks what feels solid vs shaky so your next practice targets the right gaps.";
  const papers = getBlueprintPapers();
  const topics = getBlueprintTopics();
  const summaryModel = buildDiagnoseSummaryCards({ fromDom: false });

  if (!topics.length) {
    return {
      empty: "Diagnose panel will activate after blueprint loads.",
      saveDisabled: true,
    };
  }

  const paperModels = papers
    .map((paper, paperIndex) => {
      const paperTopics = topics
        .filter((topic) => topic.paper_id === paper.id)
        .map((topic) => {
          const record = comfortRecordFor(topic.topic_id);
          const comfortable = record?.comfortable === true;
          const confidence = Number.isFinite(Number(record?.confidence)) ? Number(record.confidence) : 50;
          const note = String(record?.note || "").trim();
          const topicAttempts = (state.attempts || []).filter((attempt) => attempt.topic_id === topic.topic_id);
          const latestAttempt = topicAttempts[0] || null;
          const latestScore = Number(latestAttempt?.score);
          const hasLatestScore = Number.isFinite(latestScore);
          const riskScore = (comfortable ? 0 : 45) + (100 - confidence) + (hasLatestScore ? Math.max(0, PASS_THRESHOLD - latestScore) : 15);
          return {
            id: `diagnose-topic-${topic.topic_id}`,
            topicId: topic.topic_id,
            title: topic.title,
            weight: topic.exam_weight || "Medium",
            summary: `${comfortable ? "Comfortable" : "Needs support"} | ${confidence}% confidence${hasLatestScore ? ` | ${latestScore}% latest` : " | no attempt yet"}`,
            badge: { label: comfortable ? "Comfortable" : "Needs support", tone: comfortable ? "ok" : "warn" },
            evidencePill: hasLatestScore
              ? { label: `${latestScore}% latest`, tone: latestScore >= PASS_THRESHOLD ? "ok" : "warn" }
              : { label: "No attempt", tone: "warn" },
            comfortable,
            confidence,
            note,
            riskScore,
            expanded: false,
          };
        })
        .sort((a, b) => b.riskScore - a.riskScore || a.title.localeCompare(b.title));

      if (paperTopics[0]) paperTopics[0].expanded = true;
      const supportCount = paperTopics.filter((topic) => !topic.comfortable).length;
      const confidenceAvg = paperTopics.length
        ? Math.round(paperTopics.reduce((sum, topic) => sum + topic.confidence, 0) / paperTopics.length)
        : 0;

      return {
        id: `diagnose-paper-${paper.id}`,
        title: paper.title,
        focus: paper.exam_focus || "Focus pending",
        summary: `${paperTopics.length} topics | ${supportCount} need support | ${confidenceAvg}% avg confidence`,
        supportLabel: supportCount ? `${supportCount} need support` : "All mapped",
        badge: { label: supportCount ? "Needs attention" : "Stable", tone: supportCount ? "warn" : "ok" },
        expanded: paperIndex === 0,
        topics: paperTopics,
      };
    })
    .filter((paper) => paper.topics.length);

  return {
    title: "Comfort Mapping (Flexible, Not Forced)",
    helper,
    summaryCards: summaryModel.cards,
    saveDisabled: summaryModel.saveDisabled,
    papers: paperModels,
  };
}

function renderDiagnoseSummary({ fromDom = false } = {}) {
  const summaryModel = buildDiagnoseSummaryCards({ fromDom });
  diagnosePanel.updateSummary(summaryModel);
}

function renderDiagnose() {
  diagnosePanel.render(buildDiagnoseModel());
  renderDiagnoseSummary({ fromDom: false });
}
function renderStepLabSelectors() {
  renderStepLabSelectorsMod({
    $,
    state,
    getStepLabPapers,
    getStepLabTopics,
    getStepLabPackQuestions,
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
    renderStepLabShell,
  });
}

function resetStepSelections({ silent = false } = {}) {
  resetStepSelectionsMod(
    {
      state,
      renderStepLabQuestion,
      renderStepLabShell,
      setStatus,
    },
    { silent }
  );
}

function renderStepLabQuestion() {
  renderStepLabQuestionMod({
    $,
    state,
    getStepLabTopicById,
    getStepLabQuestionByIds,
    getStepLabPackRecord,
    escapeHtml,
    ensureStepDefaults,
    updateStepLabActionState,
    renderStepLabShell,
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
function buildStepLabModel() {
  ensureStepDefaults();
  const papers = getStepLabPapers();
  const paper = papers.find((item) => item.id === state.stepConfig.paperId) || null;
  const topic = getStepLabTopicById(state.stepConfig.topicId);
  const question = getStepLabQuestionByIds(state.stepConfig.topicId, state.stepConfig.questionId);
  const pack = getStepLabPackRecord(state.stepConfig.topicId, state.stepConfig.taskType);
  const summary = getStepLabSelectionSummary();
  const slotCount = Array.isArray(question?.correct_order) ? question.correct_order.length : 0;
  const taskTypeMap = {
    baseline_pack: "Baseline Pack",
    guided_recovery: "Guided Recovery Pack",
    drill_pack: "Drill Pack",
    cycle_closure: "Cycle Closure",
    paper_segment: "Paper Segment",
  };
  const taskTypeLabel = taskTypeMap[state.stepConfig.taskType] || "Baseline Pack";

  return {
    setupSummary: [paper?.title, topic?.title, taskTypeLabel].filter(Boolean).join(" | ") || "Select paper, topic, and pack type",
    packSummary: pack
      ? `${pack.source === "saved" ? "Saved" : "Suggested"} ${pack.title || "pack"} | ${pack.questions?.length || pack.questionIds?.length || 0} question${(pack.questions?.length || pack.questionIds?.length || 0) === 1 ? "" : "s"}`
      : (question ? `Library anchor: ${question.prompt}` : "Choose the anchor question from the library"),
    briefSummary: question ? `${slotCount} mark-bearing step${slotCount === 1 ? "" : "s"} expected` : "Question brief will appear after a question is selected",
    timerSummary: state.timerStartAt ? "Whole-pack timer running" : "Whole-pack timer idle",
    mappingSummary: summary.total ? `${summary.filled}/${summary.total} slots filled` : "Build the step order before submitting",
    reviewSummary: state.latestFeedback
      ? `${state.latestFeedback.score}% ${state.latestFeedback.passed ? "passed" : "repeat required"}`
      : "Awaiting submission",
    openSection: state.latestFeedback
      ? "steplab-review"
      : (question ? "steplab-mapping" : "steplab-setup"),
  };
}

function renderStepLabShell() {
  stepLabPanel.render(buildStepLabModel());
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
  const nextStudentTopic = allTopics.find((topic) => topic.state === "repeat_to_80")
    || allTopics.find((topic) => topic.state === "warming_up")
    || allTopics[0]
    || null;
  const studentLeadHtml = state.mode === "student" && nextStudentTopic
    ? `
      <section class="card roadmap-focus-card">
        <div class="section-head">
          <div>
            <h3>What To Do Now</h3>
            <p class="meta">One exact target first, then come back for the next instruction.</p>
          </div>
          <span class="pill ${nextStudentTopic.state === "mastered" ? "ok" : nextStudentTopic.state === "repeat_to_80" ? "err" : "warn"}">${escapeHtml(String(nextStudentTopic.state || "warming_up").replaceAll("_", " "))}</span>
        </div>
        <p>${escapeHtml(nextStudentTopic.next_action || "Open the next target and work it on paper.")}</p>
        <p class="meta">Topic: ${escapeHtml(nextStudentTopic.title || nextStudentTopic.topic_id || "--")}</p>
        <div class="roadmap-topic-actions">
          <button class="btn primary small" type="button" data-roadmap-topic="${escapeHtml(nextStudentTopic.topic_id || "")}">Open Exact Step Lab Target</button>
        </div>
      </section>
    `
    : "";
  quick.innerHTML = `
    ${studentLeadHtml}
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
  const topic = getStepLabTopicById(attempt.topic_id || "");
  const question = getStepLabQuestionByIds(attempt.topic_id || "", attempt.question_id || "");
  if (!topic || !question) {
    setStatus("Could not reopen the latest attempt in Step Lab.", "warn");
    return false;
  }

  state.stepConfig.paperId = attempt.paper_id || topic.paper_id || topic.paperId || state.stepConfig.paperId;
  state.stepConfig.topicId = topic.topic_id || topic.id;
  state.stepConfig.questionId = question.id;
  state.stepConfig.mode = attempt.mode || state.stepConfig.mode || "practice";
  state.stepConfig.testLevel = attempt.test_level || state.stepConfig.testLevel || "level4";
  state.stepConfig.taskType = "guided_recovery";
  state.stepConfig.selections = [];

  renderStepLabSelectors();
  renderStepLabQuestion();
  renderBaselineHelper();
  updateStepLabActionState();
  renderStepLabShell();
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
  const topic = getStepLabTopicById(topicId || "");
  if (!topic) return { topic: null, attempt: null, question: null };
  const normalizedTopicId = topic.topic_id || topic.id;
  const attempt = findTargetAttemptForTopic(normalizedTopicId);
  const question = getStepLabQuestionByIds(normalizedTopicId, attempt?.question_id || "") || (topic.questions || [])[0] || null;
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

  state.stepConfig.paperId = targetAttempt?.paper_id || topic.paper_id || topic.paperId || state.stepConfig.paperId;
  state.stepConfig.topicId = topic.topic_id || topic.id;
  state.stepConfig.taskType = targetAttempt && Number(targetAttempt?.score || 0) < PASS_THRESHOLD ? "guided_recovery" : "baseline_pack";
  state.stepConfig.questionId = question.id;
  state.stepConfig.mode = targetAttempt?.mode || "practice";
  state.stepConfig.testLevel = targetAttempt?.test_level || state.stepConfig.testLevel || "level4";
  state.stepConfig.selections = [];

  renderStepLabSelectors();
  renderStepLabQuestion();
  renderBaselineHelper();
  updateStepLabActionState();
  renderStepLabShell();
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
  const studentLeadHtml = state.mode === "student"
    ? `
      <section class="card support-focus-card">
        <div class="section-head">
          <div>
            <h3>Read This First</h3>
            <p class="meta">Start with the latest coaching note before reviewing older attempts.</p>
          </div>
          <span class="pill ${latestAttempt?.passed ? "ok" : "warn"}">${latestAttempt ? (latestAttempt.passed ? "passed" : "repeat next") : "no attempt yet"}</span>
        </div>
        <p>${escapeHtml(feedbackHistory[0]?.intro || "No feedback published yet. Open Step Lab and submit one attempt to generate the first coaching note.")}</p>
        ${latestAttempt ? `<p class="meta">${escapeHtml(latestAttempt.topic_id || "topic")} / ${escapeHtml(latestAttempt.question_id || "question")} | ${Number.isFinite(Number(latestAttempt.score)) ? `${latestAttempt.score}%` : "--"}</p>` : ""}
        ${latestAttempt ? `<button class="btn primary small" type="button" data-support-action="open-latest-attempt">Open Latest Step Lab Target</button>` : ""}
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
    <div class="support-stack">
      ${studentLeadHtml}
      ${handoffHtml}
      <section>
        <h3>${state.mode === "student" ? "Your Published Feedback" : "Published Feedback"}</h3>
        ${feedbackHtml}
      </section>
      <section>
        <h3>${state.mode === "student" ? "Recent Attempts" : "Recent Step Attempts"}</h3>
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
            ${r.url_path ? `<a class="btn small" href="${escapeHtml(r.url_path)}" target="_blank" rel="noopener noreferrer">Open</a>` : `<span class="pill">metadata only</span>`}
          </article>
        `
      )
      .join("")
    : `<div class="empty">No resources match this filter.</div>`;
}

function renderLibraryIntake() {
  const isStaticLocal = window.location.hostname === "127.0.0.1" && window.location.port === "8080";
  libraryIntakePanel.render({
    visible: isLecturerSession(),
    libraryCount: Array.isArray(state.portalData?.resources) ? state.portalData.resources.length : 0,
    lessonCount: Array.isArray(state.lessonBank) ? state.lessonBank.length : 0,
    publishHint: isStaticLocal
      ? "Static review mode detected. Use http://127.0.0.1:3000 to publish into local JSON library files."
      : "Publish writes extracted lessons into the local JSON library files when the API is available."
  });
}
async function publishLibraryRecordsFromIntake({ lessons, manifestItems }) {
  if (!isLecturerSession()) throw new Error("Lecturer session required");
  const result = await api("/api/library-publish", {
    method: "POST",
    auth: "lecturer",
    body: {
      lessons,
      manifest_items: manifestItems,
    },
  });
  await loadLessonBank();
  await loadLecturerBase();
  await loadLecturerStudentBundle(state.selectedStudentCode);
  renderAll();
  setStatus(`Published ${result.published_count || lessons.length} lesson records to the local library.`, "ok");
  return result;
}

function renderQuestionBankPanel() {
  const isStaticLocal = window.location.hostname === "127.0.0.1" && window.location.port === "8080";
  questionBankPanel.render({
    visible: isLecturerSession() && state.questionBankReady,
    curatedCount: questionBankProvider.getCuratedItems().length,
    expertMode: state.expertMode,
    publishHint: isStaticLocal
      ? "Static review mode detected. Use http://127.0.0.1:3000 to publish curated questions into the local question bank."
      : "Curated questions publish into the local overlay and become available to Step Lab.",
    topicOptionsByPaper: {
      paper1: questionBankProvider.getTopicsForPaper([], "paper1"),
      paper2: questionBankProvider.getTopicsForPaper([], "paper2"),
    },
  });
  questionBankPanel.loadInitialTopic();
}

async function loadQuestionBankTopicQuestions({ topicId }) {
  await loadQuestionBankLibrary();
  await questionBankProvider.ensureTopicLoaded(topicId);
  const generatedQuestions = questionBankProvider.getGeneratedQuestionsByTopic([], topicId);
  const curatedQuestions = questionBankProvider.getCuratedQuestionsByTopic(topicId);
  const questions = curatedQuestions.concat(generatedQuestions.filter((question) => !curatedQuestions.some((curated) => curated.id === question.id)));
  const packs = (Array.isArray(state.questionPacks) ? state.questionPacks : []).filter((pack) => String(pack.topicId) === String(topicId));
  return {
    questions,
    generatedQuestions,
    curatedQuestions,
    packs,
  };
}

async function publishCuratedQuestionRecord(question) {
  if (!isLecturerSession()) throw new Error("Lecturer session required");
  const result = await api("/api/question-bank-publish", {
    method: "POST",
    auth: "lecturer",
    body: {
      questions: [question],
    },
  });
  await loadQuestionBankLibrary({ force: true });
  renderQuestionBankPanel();
  renderStepLabSelectors();
  renderStepLabQuestion();
  renderStepLabShell();
  setStatus(`Published question ${question.id} to the curated bank.`, "ok");
  return result;
}

async function saveCuratedQuestionPack(pack) {
  if (!isLecturerSession()) throw new Error("Lecturer session required");
  const result = await api("/api/question-pack-save", {
    method: "POST",
    auth: "lecturer",
    body: {
      pack,
    },
  });
  await loadQuestionPackLibrary({ force: true });
  renderQuestionBankPanel();
  setStatus(`Saved pack ${pack.id}.`, "ok");
  return result;
}

function renderStudentProvision() {
  studentProvisionPanel.render({
    visible: isLecturerSession(),
    students: state.students,
    selectedStudentCode: state.selectedStudentCode,
  });
}

async function createStudentInvite(payload) {
  if (!isLecturerSession()) throw new Error("Lecturer session required");
  const result = await api("/api/student-create", {
    method: "POST",
    auth: "lecturer",
    body: payload,
  });
  await loadLecturerBase();
  state.selectedStudentCode = result?.student?.student_code || state.selectedStudentCode;
  await loadLecturerStudentBundle(state.selectedStudentCode);
  renderAll();
  setStatus(`Student ${result?.student?.student_code || ""} created and loaded.`, "ok");
  return result;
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
  renderStepLabShell();
  renderRoadmap();
  renderFeedbackPanel();
  renderResources();
  renderLibraryIntake();
  renderQuestionBankPanel();
  renderStudentProvision();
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
    if (healthResult.status === "fulfilled") healthMonitor.applyHealthState(healthResult.value);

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
    taskType: "baseline_pack",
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
    healthMonitor.applyHealthState(data);
    setMode(state.mode);
    setStatus(data.ok ? "Diagnostics check passed." : "Diagnostics found blockers.", data.ok ? "ok" : "warn");
  } catch (err) {
    setStatus(`Health check failed: ${err.message}`, "error");
  } finally {
    resetBusy();
  }
}

async function loadAuthCapabilities() {
  try {
    const health = await api("/api/dev-health?deep=1");
    healthMonitor.applyHealthState(health, { setWarnStatus: true });
  } catch {
    // If unavailable, default to enabled so local static work is not blocked.
    state.signupEnabled = true;
  } finally {
    setMode(state.mode);
  }
}

async function loadLessonBank() {
  try {
    const resp = await fetch("./data/lesson_bank.json", { cache: "no-store" });
    if (!resp.ok) throw new Error(`Lesson bank request failed (${resp.status})`);
    const data = await resp.json();
    state.lessonBank = Array.isArray(data) ? data : [];
  } catch {
    state.lessonBank = [];
  } finally {
    renderLibraryIntake();
  }
}

async function loadQuestionBankLibrary({ force = false } = {}) {
  if (state.questionBankReady && !force) return true;
  if (questionBankLoadPromise && !force) return questionBankLoadPromise;

  questionBankLoadPromise = (async () => {
    try {
      await Promise.all([
        questionBankProvider.load({ force }),
        loadQuestionPackLibrary({ force }),
      ]);
      state.questionBankReady = true;
      return true;
    } catch {
      state.questionBankReady = false;
      return false;
    } finally {
      questionBankLoadPromise = null;
      ensureStepDefaults();
      renderStepLabSelectors();
      renderStepLabQuestion();
      renderStepLabShell();
      renderQuestionBankPanel();
    }
  })();

  return questionBankLoadPromise;
}

async function loadQuestionPackLibrary({ force = false } = {}) {
  if (state.questionPacks.length && !force) return state.questionPacks;
  try {
    const resp = await fetch("./data/question_packs_curated.json", { cache: "no-store" });
    if (!resp.ok) throw new Error(`Question pack request failed (${resp.status})`);
    const parsed = await resp.json();
    state.questionPacks = Array.isArray(parsed?.packs) ? parsed.packs : [];
  } catch {
    state.questionPacks = [];
  }
  return state.questionPacks;
}

async function loadCurrentStepLabTopicData(topicId = "") {
  const resolvedTopicId = String(topicId || state.stepConfig.topicId || "").trim();
  if (!resolvedTopicId || !questionBankProvider.isReady()) return false;
  const stepTopic = getStepLabTopicById(resolvedTopicId);
  if (!stepTopic || stepTopic.sourceKind === "blueprint") return false;
  try {
    await questionBankProvider.ensureTopicLoaded(resolvedTopicId);
    return true;
  } catch {
    return false;
  } finally {
    ensureStepDefaults();
    renderStepLabSelectors();
    renderStepLabQuestion();
    renderStepLabShell();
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
    renderStepLabShell,
    onPaperChange: () => loadCurrentStepLabTopicData(),
    onTopicChange: (topicId) => loadCurrentStepLabTopicData(topicId),
  });
}
function bindMainEvents() {
  diagnosticsAccordion.register($("healthBtn"), $("healthPanel"), {
    id: "dev-diagnostics",
    expanded: false,
    disabled: !isLecturerSession(),
    bindEvents: false,
  });
  for (const btn of document.querySelectorAll("[data-toggle-password]")) {
    const inputId = btn.getAttribute("data-toggle-password") || "";
    btn.addEventListener("click", () => togglePasswordInputVisibility(inputId, btn));
  }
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
    renderQuestionBankPanel();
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
  loadLessonBank();
  loadQuestionBankLibrary();
}

boot();






























