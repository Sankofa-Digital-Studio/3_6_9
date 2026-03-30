// NSC Wizard Local v0.7.3
// Archived rollback shell for the pre-portal runtime.
// This file is preserved for rollback review and is not part of the active portal build.
// - Organogram tree (Algebra spine -> Paper 1/2)
// - Topic packs (JSON)
// - Cycle playlist (JSON)
// - 3 badges: Accuracy / Stability / Confidence
// - Lecturer mode: same URL with &lecturer=1 (server token auth)
// - Local storage persistence per student

import {
  $,
  qparam,
  isTouchDevice,
  sleep,
  safeJSONParse,
} from "./src/modules/core.js";
import { fetchJSON } from "./src/modules/api.js";
import {
  openModal,
  closeModal,
  showError,
  setModalLocked,
} from "./src/ui/modal.js";
import { session, initFromURL, ensureAccess } from "./src/state/session.js";
import { runSplash } from "./src/ui/splash.js";
import {
  openMenu,
  closeMenu,
  updateMenuActive,
  animateClose,
} from "./src/ui/menu.js";
import { setupScrollToTop, setupWhatsApp } from "./src/ui/widgets.js";
import { openTutorial } from "./src/ui/tutorial.js";
import { openTeacherDesk } from "./src/ui/teacher-desk.js";
import { bindArchiveHandlers } from "./src/features/feedback/archive.js";
import {
  getSelectedFeedbackSource,
  renderFeedbackSourceSelect,
  refreshFeedbackSources,
  bindFeedbackSourceApply,
  bindFeedbackSourceManager,
} from "./src/features/feedback/feedback.js";
import {
  getAttendanceDay as getAttendanceDayMod,
  setAttendanceDay as setAttendanceDayMod,
  getAttendanceAll as getAttendanceAllMod,
  setAttendanceAll as setAttendanceAllMod,
  getAttendanceCode as getAttendanceCodeMod,
  setAttendanceCode as setAttendanceCodeMod,
  updateAttendanceLock as updateAttendanceLockMod,
  openAttendancePrompt as openAttendancePromptMod,
  renderAttendance as renderAttendanceMod,
  bindAttendanceEvents,
} from "./src/features/attendance/attendance.js";
import {
  renderAnalysisList as renderAnalysisListMod,
  renderLatestAnalysis as renderLatestAnalysisMod,
  bindAnalysisEvents,
} from "./src/features/analysis/analysis.js";
import {
  openPack as openPackMod,
  loadQuestion as loadQuestionMod,
  checkOrder as checkOrderMod,
  reveal as revealMod,
  saveLecturerOrder as saveLecturerOrderMod,
  cbtReset as cbtResetMod,
  saveCbtNow as saveCbtNowMod,
  clearCbt as clearCbtMod,
  renderPackBadges as renderPackBadgesMod,
  renderStreak as renderStreakMod,
  renderStepbar as renderStepbarMod,
} from "./src/features/wizard/wizard.js";
import {
  renderCycle as renderCycleMod,
  renderCycleClosure as renderCycleClosureMod,
  generateNextCyclePreview as generateNextCyclePreviewMod,
} from "./src/features/cycle/cycle.js";
import {
  renderImportList as renderImportListMod,
  renderAssessmentBank as renderAssessmentBankMod,
} from "./src/features/imports/imports.js";
import {
  loadJSON,
  saveJSON,
  LS_BASE,
  LS_INPUT,
  LS_ORDERS,
  LS_STATS,
  LS_CBT,
  LS_CONF,
  LS_PREFS,
  LS_ANALYSIS,
  LS_TASKS,
  LS_ATTENDANCE,
  LS_PROFILE,
  LS_ATTENDANCE_CODE,
  LS_LECTURER_TOKEN,
  LS_ACTIVE_STUDENT,
  LS_REMEMBER,
  LS_STUDENT_TOKEN,
  LS_IMPORTS,
  LS_LESSONS_LOCAL,
  LS_ASSESSMENTS_LOCAL,
} from "./src/modules/storage.js";

// Cypress-only API stubs: keep E2E stable without requiring real serverless routes.
(() => {
  try {
    if (typeof window === "undefined" || typeof window.fetch !== "function") return;
    if (!window.Cypress) return;

    const loc = window.location;
    const realFetch = window.fetch.bind(window);
    window.__NSC_API_STUBBED__ = true;

    window.fetch = async (input, init) => {
      const reqUrl =
        typeof input === "string"
          ? input
          : input && typeof input.url === "string"
            ? input.url
            : "";

      const isApi =
        reqUrl.startsWith("/api/") ||
        (loc?.origin && reqUrl.startsWith(`${loc.origin}/api/`));

      if (!isApi) return realFetch(input, init);

      let body = { ok: false, stubbed: true, path: reqUrl };
      if (reqUrl.includes("/api/feedback-sources")) body = { ok: true, sources: [] };
      if (reqUrl.includes("/api/feedback-get")) body = { ok: true, feedback: null };
      if (reqUrl.includes("/api/students-list")) body = { ok: true, students: [{ student_code: "rorisang_chaka", display_name: "Student" }] };
      if (reqUrl.includes("/api/students-me")) body = { ok: true, student: { student_code: "rorisang_chaka", display_name: "Student" } };
      if (reqUrl.includes("/api/lecturer-auth")) body = { error: "stubbed" };
      if (reqUrl.includes("/api/student-auth")) body = { error: "stubbed" };

      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
  } catch {
    // ignore
  }
})();

// ---------- Global state ----------
let STUDENTS = [];
let TOPICS = [];
let CYCLES = [];
let ERROR_MAP = [];
let TOOLBOXES = [];
let LESSONS = [];
let TASKS = [];
let FEEDBACK_SOURCES = [];

let studentId = "";
let cycleId = "";
let currentPackId = ""; // topicId
let currentQuestionIndex = 0;

let MODE = "student"; // student | lecturer
let INPUT = "tap"; // tap | drag
let VIEW = "dashboard"; // dashboard | practice | review | org | cycle
// modal lock is managed by src/ui/modal.js
const WHATSAPP_NUMBER = "27680101289";

// DOM refs
const splash = $("splash");
const splashSecondsEl = $("splashSeconds");
const splashMessage = $("splashMessage");
const splashBarFill = $("splashBarFill");
const splashHoldBtn = $("splashHoldBtn");

const studentLabel = $("studentLabel");
const viewLabel = $("viewLabel");
const modeLabel = $("modeLabel");
const inputLabel = $("inputLabel");

const studentSelect = $("studentSelect");
const cycleSelect = $("cycleSelect");

const packLabel = $("packLabel");
const cycleLabel = $("cycleLabel");
const readinessLabel = $("readinessLabel");
const patternLabel = $("patternLabel");
const streakLabel = $("streakLabel");

const globalHint = $("globalHint");

const feedbackTitle = $("feedbackTitle");
const feedbackIntro = $("feedbackIntro");
const didRightBox = $("didRightBox");
const hesitatedBox = $("hesitatedBox");
const whyBox = $("whyBox");
const mantraLine = $("mantraLine");

const navStartBtn = $("navStartBtn");
const navPracticeBtn = $("navPracticeBtn");
const navReviewBtn = $("navReviewBtn");
const navOrgBtn = $("navOrgBtn");
const navCycleBtn = $("navCycleBtn");

const toggleModeBtn = $("toggleModeBtn");
const exportBtn = $("exportBtn");
const focusToggleBtn = $("focusToggleBtn");

const treeEl = $("tree");
const cycleGrid = $("cycleGrid");
const cycleAdvice = $("cycleAdvice");
const createCycleBtn = $("createCycleBtn");
const nextCycleBox = $("nextCycleBox");
const readinessBig = $("readinessBig");
const cycleClosureBox = $("cycleClosureBox");
const reviewSegBar = $("reviewSegBar");

const startSection = $("dashboard");
const practiceSection = $("practice");
const reviewSection = $("review");
const packSection = $("pack");
const orgSection = $("org");
const cycleSection = $("cycle");

const stepbar = $("stepbar");
const problemEl = $("problem");
const domainHintEl = $("domainHint");
const bankEl = $("bank");
const pathEl = $("path");
const modeHint = $("modeHint");

const confBefore = $("confBefore");
const confAfter = $("confAfter");
const confBeforeVal = $("confBeforeVal");
const confAfterVal = $("confAfterVal");

const packBadges = $("packBadges");
const packPattern = $("packPattern");
const inputHint = $("inputHint");
const bankHelp = $("bankHelp");

const checkBtn = $("checkBtn");
const revealBtn = $("revealBtn");
const saveOrderBtn = $("saveOrderBtn");
const resetQBtn = $("resetQBtn");
const cbtResetBtn = $("cbtResetBtn");
const statusBox = $("statusBox");

const cbtThought = $("cbtThought");
const cbtEvidence = $("cbtEvidence");
const cbtReframe = $("cbtReframe");
const cbtNext = $("cbtNext");
const saveCbtBtn = $("saveCbtBtn");
const clearCbtBtn = $("clearCbtBtn");
const errorMapPanel = $("errorMapPanel");
const errorMapBody = $("errorMapBody");
const errorMapSteps = $("errorMapSteps");
const errorMapTools = $("errorMapTools");
const errorMapShare = $("errorMapShare");
const startPracticeBtn = $("dashboardPracticeBtn");
const startClosureBtn = $("dashboardClosureBtn");
const dashAccuracy = $("dashAccuracy");
const dashStability = $("dashStability");
const dashConfidence = $("dashConfidence");
const analysisText = $("analysisText");
const analysisFile = $("analysisFile");
const analysisLink = $("analysisLink");
const analysisLoadBtn = $("analysisLoadBtn");
const analysisSaveBtn = $("analysisSaveBtn");
const analysisList = $("analysisList");
const analysisLatest = $("analysisLatest");
const menuBtn = $("menuBtn");
const menuOverlay = $("menuOverlay");
const menuCloseBtn = $("menuCloseBtn");
const menuScrim = $("menuScrim");
const menuProfileBtn = $("menuProfileBtn");
const menuTutorialBtn = $("menuTutorialBtn");
const menuTeacherBtn = $("menuTeacherBtn");
const menuThemeBtn = $("menuThemeBtn");
const quoteInfoBtn = $("quoteInfoBtn");
const profileBtn = $("profileBtn");
const modalOverlay = $("modalOverlay");
const modalCloseBtn = $("modalCloseBtn");
const modalTitle = $("modalTitle");
const modalBody = $("modalBody");
const modalDom = { modalOverlay, modalTitle, modalBody, modalCloseBtn };
const accessDom = { ...modalDom, splash };
const splashDom = {
  splash,
  splashSecondsEl,
  splashMessage,
  splashBarFill,
  splashHoldBtn,
};
const menuDom = { menuOverlay, menuCloseBtn, menuScrim };
const archiveFeedbackBtn = $("archiveFeedbackBtn");
const viewArchiveBtn = $("viewArchiveBtn");
const feedbackMeta = $("feedbackMeta");
const attendanceLock = $("attendanceLock");
const feedbackSourceSelect = $("feedbackSourceSelect");
const applyFeedbackSourceBtn = $("applyFeedbackSourceBtn");
const manageFeedbackSourcesBtn = $("manageFeedbackSourcesBtn");
const focusExitBtn = $("focusExitBtn");
const focusReviewBtn = $("focusReviewBtn");
const suggestedTasksList = $("suggestedTasksList");
const lessonFilter = $("lessonFilter");
const lessonList = $("lessonList");
const scrollTopBtn = $("scrollTopBtn");
const whatsappBtn = $("whatsappBtn");
const attendanceDate = $("attendanceDate");
const attendanceList = $("attendanceList");
const attendanceAllPresentBtn = $("attendanceAllPresentBtn");
const attendanceClearBtn = $("attendanceClearBtn");
const pdfFile = $("pdfFile");
const pdfSource = $("pdfSource");
const pdfPages = $("pdfPages");
const pdfType = $("pdfType");
const pdfTitle = $("pdfTitle");
const pdfTopic = $("pdfTopic");
const pdfExtract = $("pdfExtract");
const pdfImportSaveBtn = $("pdfImportSaveBtn");
const pdfImportClearBtn = $("pdfImportClearBtn");
const pdfImportList = $("pdfImportList");
const assessmentList = $("assessmentList");

// Review (lecturer-only) feedback workflow panel
const feedbackWorkflowPanel = $("feedbackWorkflowPanel");
const fbWfStateLabel = $("fbWfStateLabel");
const fbWfTargetLabel = $("fbWfTargetLabel");
const fbWfSaveDraftBtn = $("fbWfSaveDraftBtn");
const fbWfSaveReviewBtn = $("fbWfSaveReviewBtn");
const fbWfPublishBtn = $("fbWfPublishBtn");
const fbWfLoadCloudBtn = $("fbWfLoadCloudBtn");
const fbWfLoadDraftBtn = $("fbWfLoadDraftBtn");
const fbWfPreviewBtn = $("fbWfPreviewBtn");
const fbWfClearBtn = $("fbWfClearBtn");
const fbWfTitle = $("fbWfTitle");
const fbWfIntro = $("fbWfIntro");
const fbWfSourceLabel = $("fbWfSourceLabel");
const fbWfSourceFile = $("fbWfSourceFile");
const fbWfDidRight = $("fbWfDidRight");
const fbWfHesitated = $("fbWfHesitated");
const fbWfWhy = $("fbWfWhy");
const fbWfPreview = $("fbWfPreview");
const fbWfStatus = $("fbWfStatus");
const fbWfDraftTs = $("fbWfDraftTs");
const fbWfReviewTs = $("fbWfReviewTs");
const fbWfPublishTs = $("fbWfPublishTs");
const fbWfCloudLoadTs = $("fbWfCloudLoadTs");

// --------- Storage keys ----------
// use LS_BASE from storage module (requires studentId)

function getLecturerToken() {
  return localStorage.getItem(LS_LECTURER_TOKEN()) || "";
}
function setLecturerToken(token) {
  localStorage.setItem(LS_LECTURER_TOKEN(), token);
}
function getStudentToken() {
  return localStorage.getItem(LS_STUDENT_TOKEN()) || "";
}
function setStudentToken(token) {
  localStorage.setItem(LS_STUDENT_TOKEN(), token);
}

// --------- Lecturer: Draft -> Review -> Publish (Feedback) ----------
const LS_FEEDBACK_DRAFT = (sid, cid) =>
  `${LS_BASE(sid)}__feedback_draft__${cid || "no_cycle"}`;
const LS_FEEDBACK_WF_META = (sid, cid) =>
  `${LS_BASE(sid)}__feedback_wf_meta__${cid || "no_cycle"}`;

function fbWfFormatTs(ts) {
  if (!ts) return "--";
  try {
    return new Date(ts).toLocaleString();
  } catch {
    return String(ts);
  }
}

function fbWfLoadMeta() {
  if (!studentId) {
    return {
      last_state: "DRAFT",
      draft_ts: null,
      review_ts: null,
      publish_ts: null,
      cloud_load_ts: null,
    };
  }
  return loadJSON(LS_FEEDBACK_WF_META(studentId, cycleId), {
    last_state: "DRAFT",
    draft_ts: null,
    review_ts: null,
    publish_ts: null,
    cloud_load_ts: null,
  });
}

function fbWfSaveMeta(meta) {
  if (!studentId) return;
  saveJSON(LS_FEEDBACK_WF_META(studentId, cycleId), meta);
}

function fbWfRenderMeta(meta) {
  if (fbWfDraftTs) fbWfDraftTs.textContent = fbWfFormatTs(meta?.draft_ts);
  if (fbWfReviewTs) fbWfReviewTs.textContent = fbWfFormatTs(meta?.review_ts);
  if (fbWfPublishTs) fbWfPublishTs.textContent = fbWfFormatTs(meta?.publish_ts);
  if (fbWfCloudLoadTs)
    fbWfCloudLoadTs.textContent = fbWfFormatTs(meta?.cloud_load_ts);
}

function fbWfSetState(state, { persist = true } = {}) {
  if (fbWfStateLabel) fbWfStateLabel.textContent = state || "DRAFT";
  if (!persist) return;
  const meta = fbWfLoadMeta();
  meta.last_state = state || "DRAFT";
  fbWfSaveMeta(meta);
  fbWfRenderMeta(meta);
}

function fbWfTargetText() {
  const c = getCycleById(cycleId);
  const student = getStudentById(studentId);
  const sName = student?.studentName || studentId || "--";
  const cName = c?.name || cycleId || "--";
  return `${sName} / ${cName}`;
}

function fbWfSetStatus(msg, ok) {
  if (!fbWfStatus) return;
  fbWfStatus.textContent = msg || "";
  fbWfStatus.className = `text-xs mt-2 ${ok ? "text-emerald-300" : "text-amber-200"}`;
}

function fbWfReadForm() {
  return {
    title: (fbWfTitle?.value || "").trim(),
    intro: (fbWfIntro?.value || "").trim(),
    did_right_html: (fbWfDidRight?.value || "").trim(),
    hesitated_html: (fbWfHesitated?.value || "").trim(),
    why_html: (fbWfWhy?.value || "").trim(),
    source_label: (fbWfSourceLabel?.value || "").trim(),
    source_file: (fbWfSourceFile?.value || "").trim(),
  };
}

function fbWfWriteForm(data = {}) {
  if (fbWfTitle) fbWfTitle.value = data.title || "";
  if (fbWfIntro) fbWfIntro.value = data.intro || "";
  if (fbWfDidRight) fbWfDidRight.value = data.did_right_html || "";
  if (fbWfHesitated) fbWfHesitated.value = data.hesitated_html || "";
  if (fbWfWhy) fbWfWhy.value = data.why_html || "";
  if (fbWfSourceLabel) fbWfSourceLabel.value = data.source_label || "";
  if (fbWfSourceFile) fbWfSourceFile.value = data.source_file || "";
  fbWfRenderPreview();
}

function fbWfRenderPreview() {
  if (!fbWfPreview) return;
  const d = fbWfReadForm();
  const title = d.title || "--";
  const intro = d.intro || "";
  const did = d.did_right_html || "<strong>What you did right</strong><br>--";
  const hes = d.hesitated_html || "<strong>Where you hesitated</strong><br>--";
  const why = d.why_html || "<strong>Wizard path</strong><br>--";
  const src = d.source_label || "--";
  const file = d.source_file || "--";
  fbWfPreview.innerHTML = `
    <div class="text-xs text-amber-100/60">Preview (student will see this)</div>
    <div class="text-sm font-semibold mt-2">${title}</div>
    <div class="text-xs text-amber-100/70 mt-1">${intro}</div>
    <div class="text-xs text-amber-100/60 mt-2">Source: ${src} | File: ${file}</div>
    <div class="panel rounded-xl p-3 mt-3 ghost">${did}</div>
    <div class="panel rounded-xl p-3 mt-3 ghost">${hes}</div>
    <div class="panel rounded-xl p-3 mt-3 ghost">${why}</div>
  `;
}

async function fbWfSaveToCloud(visible) {
  if (typeof window !== "undefined" && window.__NSC_API_STUBBED__) {
    fbWfSetStatus("Cloud is disabled on this server. Run `vercel dev` or deploy to Vercel.", false);
    return null;
  }
  const token = getLecturerToken();
  if (!token) {
    fbWfSetStatus("Lecturer token missing. Sign in (Lecturer) first.", false);
    return null;
  }
  const d = fbWfReadForm();
  if (!studentId) {
    fbWfSetStatus("No student selected.", false);
    return null;
  }
  fbWfSetStatus("Saving to cloud...", true);
  try {
    const resp = await fetch("/api/feedback-save", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-lecturer-token": token,
      },
      body: JSON.stringify({
        student_code: studentId,
        cycle_id: cycleId || null,
        title: d.title || null,
        intro: d.intro || null,
        did_right_html: d.did_right_html || null,
        hesitated_html: d.hesitated_html || null,
        why_html: d.why_html || null,
        source_label: d.source_label || null,
        source_file: d.source_file || null,
        visible: !!visible,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      throw new Error(data?.error || data?.detail || `HTTP ${resp.status}`);
    }

    const meta = fbWfLoadMeta();
    const now = new Date().toISOString();
    meta.last_state = visible ? "PUBLISH" : "REVIEW";
    if (visible) meta.publish_ts = now;
    else meta.review_ts = now;
    fbWfSaveMeta(meta);
    fbWfRenderMeta(meta);
    fbWfSetState(meta.last_state, { persist: false });

    fbWfSetStatus(visible ? "Published." : "Saved for review (hidden from students).", true);
    return data.feedback || null;
  } catch (err) {
    fbWfSetStatus(`Cloud save failed: ${err?.message || "unknown error"}`, false);
    return null;
  }
}

async function fbWfLoadFromCloud() {
  if (typeof window !== "undefined" && window.__NSC_API_STUBBED__) {
    fbWfSetStatus("Cloud is disabled on this server. Run `vercel dev` or deploy to Vercel.", false);
    return;
  }
  const token = getLecturerToken();
  if (!token) {
    fbWfSetStatus("Lecturer token missing. Sign in (Lecturer) first.", false);
    return;
  }
  if (!studentId) {
    fbWfSetStatus("No student selected.", false);
    return;
  }
  fbWfSetStatus("Loading from cloud...", true);
  try {
    const qs = new URLSearchParams({
      student_code: studentId,
      cycle_id: cycleId || "",
    });
    const resp = await fetch(`/api/feedback-get?${qs.toString()}`, {
      headers: { "x-lecturer-token": token },
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data?.error || data?.detail || `HTTP ${resp.status}`);
    const f = data?.feedback || null;
    if (!f) {
      fbWfSetStatus("No feedback found in cloud for this student/cycle.", false);
      return;
    }
    fbWfWriteForm({
      title: f.title || "",
      intro: f.intro || "",
      did_right_html: f.did_right_html || "",
      hesitated_html: f.hesitated_html || "",
      why_html: f.why_html || "",
      source_label: f.source_label || "",
      source_file: f.source_file || "",
    });

    const meta = fbWfLoadMeta();
    meta.cloud_load_ts = new Date().toISOString();
    meta.last_state = f.visible ? "PUBLISH" : "REVIEW";
    fbWfSaveMeta(meta);
    fbWfRenderMeta(meta);
    fbWfSetState(meta.last_state, { persist: false });

    fbWfSetStatus(f.visible ? "Loaded (published)." : "Loaded (not published).", true);
  } catch (err) {
    fbWfSetStatus(`Cloud load failed: ${err?.message || "unknown error"}`, false);
  }
}

function fbWfSaveDraft() {
  if (!studentId) {
    fbWfSetStatus("No student selected.", false);
    return;
  }
  const d = fbWfReadForm();
  const now = new Date().toISOString();
  saveJSON(LS_FEEDBACK_DRAFT(studentId, cycleId), {
    ...d,
    _meta: { ts: now, studentId, cycleId: cycleId || null },
  });
  const meta = fbWfLoadMeta();
  meta.draft_ts = now;
  meta.last_state = "DRAFT";
  fbWfSaveMeta(meta);
  fbWfRenderMeta(meta);
  fbWfSetState("DRAFT", { persist: false });
  fbWfSetStatus("Draft saved locally.", true);
}

function fbWfLoadDraft() {
  if (!studentId) {
    fbWfSetStatus("No student selected.", false);
    return;
  }
  const d = loadJSON(LS_FEEDBACK_DRAFT(studentId, cycleId), null);
  if (!d) {
    fbWfSetStatus("No local draft found for this student/cycle.", false);
    return;
  }
  fbWfWriteForm(d);
  fbWfSetState("DRAFT");
  fbWfSetStatus("Draft loaded.", true);
}

function fbWfClear() {
  fbWfWriteForm({
    title: "",
    intro: "",
    did_right_html: "",
    hesitated_html: "",
    why_html: "",
    source_label: "",
    source_file: "",
  });
  fbWfSetState("DRAFT");
  fbWfSetStatus("Cleared.", true);
}

function fbWfPreviewOnDashboard() {
  const s = getStudentById(studentId);
  if (!s) {
    fbWfSetStatus("No student selected.", false);
    return;
  }
  const d = fbWfReadForm();
  s.feedback = {
    ...(s.feedback || {}),
    title: d.title || s.feedback?.title,
    intro: d.intro || s.feedback?.intro,
    didRightHtml: d.did_right_html || s.feedback?.didRightHtml,
    hesitatedHtml: d.hesitated_html || s.feedback?.hesitatedHtml,
    whyHtml: d.why_html || s.feedback?.whyHtml,
    sourceLabel: d.source_label || s.feedback?.sourceLabel,
    sourceFile: d.source_file || s.feedback?.sourceFile,
  };
  renderStudentFeedback();
  setView("dashboard");
  fbWfSetStatus("Preview applied to dashboard (local).", true);
}

function updateFeedbackWorkflowTarget() {
  if (fbWfTargetLabel) fbWfTargetLabel.textContent = fbWfTargetText();
  if (feedbackWorkflowPanel) {
    const meta = fbWfLoadMeta();
    fbWfRenderMeta(meta);
    fbWfSetState(meta?.last_state || "DRAFT", { persist: false });
    fbWfRenderPreview();
  }
}

function bindFeedbackWorkflowPanel() {
  if (!feedbackWorkflowPanel) return;

  updateFeedbackWorkflowTarget();

  // On static servers we intentionally stub `/api/*`. Make that obvious here.
  const apiStubbed = typeof window !== "undefined" && !!window.__NSC_API_STUBBED__;
  if (apiStubbed) {
    [fbWfLoadCloudBtn, fbWfSaveReviewBtn, fbWfPublishBtn].forEach((btn) => {
      if (!btn) return;
      btn.setAttribute("disabled", "true");
      btn.setAttribute("aria-disabled", "true");
      btn.classList.add("opacity-50");
    });
    fbWfSetStatus("Cloud actions disabled on static servers. Run `vercel dev` to save/retrieve feedback.", false);
  }

  // Live preview updates
  [fbWfTitle, fbWfIntro, fbWfDidRight, fbWfHesitated, fbWfWhy, fbWfSourceLabel, fbWfSourceFile].forEach((el) => {
    if (!el) return;
    el.addEventListener("input", () => fbWfRenderPreview());
  });

  fbWfSaveDraftBtn?.addEventListener("click", fbWfSaveDraft);
  fbWfLoadDraftBtn?.addEventListener("click", fbWfLoadDraft);
  fbWfClearBtn?.addEventListener("click", fbWfClear);
  fbWfLoadCloudBtn?.addEventListener("click", fbWfLoadFromCloud);

  fbWfSaveReviewBtn?.addEventListener("click", async () => {
    fbWfSetState("REVIEW");
    await fbWfSaveToCloud(false);
  });
  fbWfPublishBtn?.addEventListener("click", async () => {
    fbWfSetState("PUBLISH");
    await fbWfSaveToCloud(true);
  });
  fbWfPreviewBtn?.addEventListener("click", fbWfPreviewOnDashboard);
}

// --------- Theme ----------
const LS_THEME = "nscwiz_theme";
function getTheme() {
  // Default theme should match the splash vibe (blue + gold).
  return localStorage.getItem(LS_THEME) || "azure-gold";
}
function applyTheme(themeId) {
  const id = themeId || "azure-gold";
  document.documentElement.setAttribute("data-theme", id);
  localStorage.setItem(LS_THEME, id);
}
function openThemePicker() {
  const themes = [
    { id: "azure-gold", label: "Azure Gold (default)" },
    { id: "sankofa-amber", label: "Sankofa Amber" },
    { id: "cobalt-ink", label: "Cobalt Ink" },
    { id: "chalk-forest", label: "Chalk Forest" },
  ];
  const current = getTheme();
  const rows = themes
    .map((t) => {
      const active = t.id === current ? "menuItem active" : "menuItem";
      return `<button type="button" class="${active}" data-theme="${t.id}">
        <span class="label"><span>${t.label}</span></span><span class="chev">></span>
      </button>`;
    })
    .join("");

  openModal(
    modalDom,
    "Theme",
    `
      <div class="text-xs text-amber-100/70">Select a palette (not dark/light). Stored locally on this device.</div>
      <div class="grid gap-2 mt-3" id="themePicker">${rows}</div>
    `
  );

  setTimeout(() => {
    const box = document.getElementById("themePicker");
    box?.addEventListener("click", (e) => {
      const btn = e.target?.closest?.("button[data-theme]");
      const t = btn?.getAttribute?.("data-theme") || "";
      if (!t) return;
      applyTheme(t);
      closeModal(modalDom);
    });
  }, 0);
}
// --------- Preferences ----------
function getPrefs() {
  // Merge defaults so partial/older prefs objects don't create undefined behavior.
  const base = { shareErrorMap: false, focus: false, showTutorial: true };
  const raw = loadJSON(LS_PREFS(studentId), null);
  if (!raw || typeof raw !== "object") return base;
  return {
    ...base,
    ...raw,
    // Coerce to booleans to avoid `"false"` (string) becoming truthy.
    shareErrorMap: !!raw.shareErrorMap,
    focus: !!raw.focus,
    showTutorial: raw.showTutorial !== false,
  };
}
function setPrefs(prefs) {
  saveJSON(LS_PREFS(studentId), prefs);
}

// --------- PDF Imports + local banks ----------
function getImports() {
  return loadJSON(LS_IMPORTS(studentId), []);
}
function setImports(list) {
  saveJSON(LS_IMPORTS(studentId), list);
}
function addImport(item) {
  const list = getImports();
  list.unshift(item);
  setImports(list);
}
function getLocalLessons() {
  return loadJSON(LS_LESSONS_LOCAL(studentId), []);
}
function setLocalLessons(list) {
  saveJSON(LS_LESSONS_LOCAL(studentId), list);
}
function getLocalAssessments() {
  return loadJSON(LS_ASSESSMENTS_LOCAL(studentId), []);
}
function setLocalAssessments(list) {
  saveJSON(LS_ASSESSMENTS_LOCAL(studentId), list);
}

// --------- Profile ----------
function getProfile() {
  return loadJSON(LS_PROFILE(studentId), {});
}
function setProfile(p) {
  saveJSON(LS_PROFILE(studentId), p);
}

function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

// --------- Tasks (assignments) ----------
function getTaskState() {
  return loadJSON(LS_TASKS(studentId), {});
}
function setTaskState(obj) {
  saveJSON(LS_TASKS(studentId), obj);
}
function setTaskAssigned(taskId, assigned) {
  const all = getTaskState();
  all[taskId] = all[taskId] || { assigned: false, done: false, ts: null };
  all[taskId].assigned = assigned;
  all[taskId].ts = new Date().toISOString();
  setTaskState(all);
}
function setTaskDone(taskId, done) {
  const all = getTaskState();
  all[taskId] = all[taskId] || { assigned: false, done: false, ts: null };
  all[taskId].done = done;
  all[taskId].ts = new Date().toISOString();
  setTaskState(all);
}

// --------- Confidence draft (auto-save) ----------
function getConfDrafts() {
  return loadJSON(LS_CONF(studentId), {});
}
function setConfDrafts(obj) {
  saveJSON(LS_CONF(studentId), obj);
}
function loadConfDraft(topicId, qid) {
  const all = getConfDrafts();
  return all[`${topicId}__${qid}`] || null;
}
function saveConfDraft(topicId, qid, beforeVal, afterVal) {
  const all = getConfDrafts();
  all[`${topicId}__${qid}`] = {
    before: beforeVal,
    after: afterVal,
    ts: new Date().toISOString(),
  };
  setConfDrafts(all);
}

// --------- Input mode ----------
function defaultInputMode() {
  return isTouchDevice() ? "tap" : "drag";
}
function getInputMode() {
  const saved = localStorage.getItem(LS_INPUT());
  return saved === "tap" || saved === "drag" ? saved : defaultInputMode();
}
function setInputMode(mode) {
  localStorage.setItem(LS_INPUT(), mode);
  INPUT = mode;
  updateInputUI();
}

function updateInputUI() {
  inputLabel.textContent = INPUT === "tap" ? "Tap" : "Drag";
  if (INPUT === "tap") {
    inputHint.textContent =
      "Tap mode: tap card Bank <-> Path. Use Up/Down to reorder in Answer Path.";
    bankHelp.textContent = "Tap a step to move it. Tap again to send back.";
  } else {
    inputHint.textContent =
      "Drag mode: drag into Answer Path. If mobile drop fails, switch to Tap.";
    bankHelp.textContent =
      "Drag a step into Answer Path (tap mode is best on phones).";
  }
}

function getAnalysisCtx() {
  return {
    analysisText,
    analysisFile,
    analysisLink,
    analysisLoadBtn,
    analysisSaveBtn,
    analysisList,
    analysisLatest,
    loadJSON,
    saveJSON,
    LS_ANALYSIS,
    safeJSONParse,
    studentId: () => studentId,
    cycleId: () => cycleId,
    MODE: () => MODE,
    getToken: getLecturerToken,
    onRemoteStatus: setAnalysisRemoteStatus,
  };
}

function setAnalysisRemoteStatus(ok, message) {
  if (!analysisList) return;
  const row = document.createElement("div");
  row.className = `text-xs mb-2 ${ok ? "text-emerald-300" : "text-amber-200"}`;
  row.textContent = message;
  analysisList.prepend(row);
}

function renderAnalysisList() {
  renderAnalysisListMod({
    analysisList,
    loadJSON,
    LS_ANALYSIS,
    studentId: () => studentId,
  });
}

function renderLatestAnalysis() {
  renderLatestAnalysisMod({
    analysisLatest,
    loadJSON,
    LS_ANALYSIS,
    studentId: () => studentId,
    MODE: () => MODE,
  });
}

// --------- Mode ----------
function setModeAccess(mode) {
  MODE = mode;
  modeLabel.textContent = MODE === "student" ? "Student" : "Lecturer";
  document.body.classList.toggle("mode-student", MODE === "student");
}

function setMode(mode) {
  MODE = mode;
  modeLabel.textContent = MODE === "student" ? "Student" : "Lecturer";
  document.body.classList.toggle("mode-student", MODE === "student");
  try { fillStudentSelect(); } catch { /* ignore */ }
  saveOrderBtn.style.display = MODE === "lecturer" ? "inline-flex" : "none";
  modeHint.textContent =
    MODE === "student"
      ? "Student: build your order, then check."
      : "Lecturer: set the correct order, then save.";
  updateErrorMapVisibility();
  renderLatestAnalysis();
  renderSuggestedTasks();
  renderLessonBank();
  updateAttendanceLockMod({
    MODE,
    attendanceLock,
    startPracticeBtn,
    startClosureBtn,
    getAttendanceDay: (d) =>
      getAttendanceDayMod(loadJSON, LS_ATTENDANCE, studentId, d),
    studentId,
  });
  if (MODE === "lecturer")
    refreshFeedbackSources(
      FEEDBACK_SOURCES,
      () =>
        renderFeedbackSourceSelect(
          feedbackSourceSelect,
          FEEDBACK_SOURCES,
          loadJSON,
          LS_BASE,
          studentId,
        ),
      getLecturerToken,
    );
  updateFeedbackWorkflowTarget();
  refreshReviewSegments();
}

function requestLecturerAccess() {
  const attempt = prompt("Lecturer mode is locked. Enter password:");
  if (attempt === null) return false;

  return fetch("/api/lecturer-auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: attempt }),
  })
    .then(async (r) => {
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        throw new Error(data?.error || "Lecturer sign-in failed");
      }
      return data;
    })
    .then((data) => {
      if (data?.token) {
        setLecturerToken(data.token);
        return true;
      }
      return false;
    })
    .catch((err) => {
      alert(
        String(
          err?.message ||
            "Lecturer sign-in failed. Check server auth configuration.",
        ),
      );
      return false;
    });
}

function requestStudentAccess({ student_code, password }) {
  const code = String(student_code || "").trim();
  const pw = String(password || "").trim();
  if (!code || !pw) return Promise.resolve(false);

  return fetch("/api/student-auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ student_code: code, password: pw }),
  })
    .then(async (r) => {
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data?.error || "Student sign-in failed");
      return data;
    })
    .then((data) => {
      if (data?.token) {
        setStudentToken(data.token);
        return true;
      }
      return false;
    })
    .catch((err) => {
      alert(String(err?.message || "Student sign-in failed."));
      return false;
    });
}

// --------- View ----------
function setView(view) {
  VIEW = view;
  viewLabel.textContent =
    VIEW === "dashboard"
      ? "Dashboard"
      : VIEW === "practice"
        ? "Practice"
        : VIEW === "review"
          ? "Review"
          : VIEW === "org"
            ? "Organogram"
            : VIEW === "cycle"
              ? "Cycle"
              : "Dashboard";

  startSection.classList.toggle("hidden", VIEW !== "dashboard");
  practiceSection.classList.toggle("hidden", VIEW !== "practice");
  reviewSection.classList.toggle("hidden", VIEW !== "review");
  orgSection.classList.toggle("hidden", VIEW !== "org");
  cycleSection.classList.toggle("hidden", VIEW !== "cycle");
  updateMenuActive(VIEW);

  if (VIEW === "review") refreshReviewSegments();
}

// --------- Review: Segmented layout ----------
let REVIEW_SEG_SET = null;

function isStudentModeUI() {
  return document.body.classList.contains("mode-student");
}

function reviewSegKey() {
  return `${LS_BASE(studentId)}__review_seg`;
}

function getReviewSegButtons() {
  if (!reviewSegBar) return [];
  return Array.from(reviewSegBar.querySelectorAll("[data-review-seg-btn]"));
}

function getReviewSegViews() {
  if (!reviewSection) return [];
  return Array.from(reviewSection.querySelectorAll("[data-review-seg-view]"));
}

function availableReviewSegs(btns) {
  const student = isStudentModeUI();
  return btns
    .filter((b) => !(student && b.classList.contains("seg-ghost")))
    .map((b) => b.getAttribute("data-review-seg-btn") || "")
    .filter(Boolean);
}

function setReviewSeg(seg, { persist = true } = {}) {
  const btns = getReviewSegButtons();
  const views = getReviewSegViews();
  if (!btns.length || !views.length) return;

  const avail = availableReviewSegs(btns);
  const next = avail.includes(seg) ? seg : (avail[0] || seg);

  views.forEach((v) => {
    const id = v.getAttribute("data-review-seg-view");
    v.classList.toggle("hidden", id !== next);
  });

  btns.forEach((b) => {
    const id = b.getAttribute("data-review-seg-btn");
    const active = id === next;
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", active ? "true" : "false");
  });

  if (persist && studentId) saveJSON(reviewSegKey(), next);
  REVIEW_SEG_SET = (s, opts) => setReviewSeg(s, opts);
}

function bindReviewSegments() {
  const btns = getReviewSegButtons();
  if (!btns.length) return;

  btns.forEach((b) => {
    b.addEventListener("click", () => {
      const seg = b.getAttribute("data-review-seg-btn") || "readiness";
      setReviewSeg(seg, { persist: true });
    });
  });

  refreshReviewSegments();
}

function refreshReviewSegments() {
  if (!reviewSegBar) return;
  if (!REVIEW_SEG_SET) {
    const saved = loadJSON(reviewSegKey(), "readiness");
    setReviewSeg(saved || "readiness", { persist: false });
    return;
  }

  const btns = getReviewSegButtons();
  const avail = availableReviewSegs(btns);
  const saved = loadJSON(reviewSegKey(), "readiness");
  const want = avail.includes(saved) ? saved : (avail[0] || "readiness");
  REVIEW_SEG_SET(want, { persist: false });
}

// --------- Data lookup ----------
function getStudentById(id) {
  return STUDENTS.find((s) => s.id === id);
}
function getCycleById(id) {
  return CYCLES.find((c) => c.cycleId === id);
}
function getTopicById(id) {
  return TOPICS.find((t) => t.topicId === id);
}

// --------- Stats model (local) ----------
function getStats() {
  return loadJSON(LS_STATS(studentId), {
    // per topicId -> per questionId -> attempts/correct/conf arrays
    topics: {},
    streak: 0,
    lastWasCorrect: null,
  });
}
function setStats(stats) {
  saveJSON(LS_STATS(studentId), stats);
}

function topicStats(topicId) {
  const stats = getStats();
  stats.topics[topicId] = stats.topics[topicId] || {
    attempts: {},
    correct: {},
    conf: {},
    errors: {},
  };
  return stats;
}

// Record attempt + tag errors by patternKey
function recordAttempt(
  topicId,
  questionId,
  wasCorrect,
  confB,
  confA,
  patternKey,
) {
  const stats = getStats();
  const t = stats.topics[topicId] || {
    attempts: {},
    correct: {},
    conf: {},
    errors: {},
  };
  stats.topics[topicId] = t;

  t.attempts[questionId] = (t.attempts[questionId] || 0) + 1;
  if (wasCorrect) t.correct[questionId] = (t.correct[questionId] || 0) + 1;

  t.conf[questionId] = t.conf[questionId] || { before: [], after: [] };
  t.conf[questionId].before.push(confB);
  t.conf[questionId].after.push(confA);

  if (!wasCorrect && patternKey) {
    t.errors[patternKey] = (t.errors[patternKey] || 0) + 1;
  }

  if (wasCorrect) {
    stats.streak = stats.lastWasCorrect === true ? stats.streak + 1 : 1;
    stats.lastWasCorrect = true;
  } else {
    stats.streak = 0;
    stats.lastWasCorrect = false;
  }

  setStats(stats);
}

// --------- 3 badges computation ----------
function computeBadgesForTopic(topicId) {
  const stats = getStats();
  const t = stats.topics[topicId];
  if (!t)
    return {
      accuracy: { pct: null, level: "mid", label: "Accuracy: --" },
      stability: { score: null, level: "mid", label: "Stability: --" },
      confidence: { lift: null, level: "mid", label: "Confidence: --" },
    };

  let attempts = 0,
    correct = 0;
  let sumB = 0,
    countB = 0,
    sumA = 0,
    countA = 0;

  Object.keys(t.attempts).forEach((qid) => {
    const a = t.attempts[qid] || 0;
    const c = t.correct[qid] || 0;
    attempts += a;
    correct += c;

    const arrB = t.conf[qid]?.before || [];
    const arrA = t.conf[qid]?.after || [];
    arrB.forEach((v) => {
      sumB += v;
      countB++;
    });
    arrA.forEach((v) => {
      sumA += v;
      countA++;
    });
  });

  const pct = attempts ? Math.round((correct / attempts) * 100) : null;
  const avgB = countB ? sumB / countB : null;
  const avgA = countA ? sumA / countA : null;
  const lift = avgB !== null && avgA !== null ? avgA - avgB : null;

  // Stability: use streak + attempts; quick heuristic:
  // - if attempts < 4 -> unknown
  // - else stability score ~ min(100, streak*20 + pct*0.6)
  let stabilityScore = null;
  if (attempts >= 4 && pct !== null) {
    const streak = stats.streak || 0;
    stabilityScore = Math.min(100, Math.round(streak * 20 + pct * 0.6));
  }

  const accLevel =
    pct === null ? "mid" : pct >= 80 ? "good" : pct >= 60 ? "mid" : "bad";

  const stabLevel =
    stabilityScore === null
      ? "mid"
      : stabilityScore >= 75
        ? "good"
        : stabilityScore >= 50
          ? "mid"
          : "bad";

  const confLevel =
    lift === null ? "mid" : lift >= 1.0 ? "good" : lift >= 0.2 ? "mid" : "bad";

  return {
    accuracy: {
      pct,
      level: accLevel,
      label: `Accuracy: ${pct === null ? "--" : pct + "%"}`,
    },
    stability: {
      score: stabilityScore,
      level: stabLevel,
      label: `Stability: ${stabilityScore === null ? "--" : stabilityScore}`,
    },
    confidence: {
      lift,
      level: confLevel,
      label: `Confidence: ${lift === null ? "--" : (lift >= 0 ? "+" : "") + lift.toFixed(1)}`,
    },
  };
}

function renderBadge(label, level) {
  const s = document.createElement("span");
  s.className = `badge ${level}`;
  s.textContent = label;
  return s;
}

function mostCommonPattern(topicId) {
  const stats = getStats();
  const t = stats.topics[topicId];
  if (!t || !t.errors) return "--";
  const entries = Object.entries(t.errors);
  if (!entries.length) return "--";
  entries.sort((a, b) => b[1] - a[1]);
  return `${entries[0][0]} (${entries[0][1]})`;
}

// --------- Lecturer orders for a question ----------
function getOrders() {
  return loadJSON(LS_ORDERS(studentId), {});
}
function setOrders(o) {
  saveJSON(LS_ORDERS(studentId), o);
}
function getCorrectOrder(topicId, q) {
  const orders = getOrders();
  const key = `${topicId}__${q.id}`;
  return orders[key] || q.defaultOrder;
}
function saveCorrectOrder(topicId, q, orderArr) {
  const orders = getOrders();
  const key = `${topicId}__${q.id}`;
  orders[key] = orderArr;
  setOrders(orders);
}

// --------- CBT notes ----------
function getCbtAll() {
  return loadJSON(LS_CBT(studentId), {});
}
function setCbtAll(obj) {
  saveJSON(LS_CBT(studentId), obj);
}
function loadCbt(topicId, qid) {
  const all = getCbtAll();
  return all[`${topicId}__${qid}`] || {};
}
function saveCbt(topicId, qid, note) {
  const all = getCbtAll();
  all[`${topicId}__${qid}`] = note;
  setCbtAll(all);
}

// --------- Wizard (drag/tap) ----------
let dropZonesInit = false;

function setupDropZonesOnce() {
  if (dropZonesInit) return;
  setupDropZone(bankEl);
  setupDropZone(pathEl);
  dropZonesInit = true;
}

function setupDropZone(zoneEl) {
  zoneEl.addEventListener("dragover", (e) => {
    if (INPUT !== "drag") return;
    e.preventDefault();
    zoneEl.style.outline = "1px solid rgba(245,158,11,.35)";
  });
  zoneEl.addEventListener("dragleave", () => (zoneEl.style.outline = "none"));
  zoneEl.addEventListener("drop", (e) => {
    if (INPUT !== "drag") return;
    e.preventDefault();
    zoneEl.style.outline = "none";
    const key = e.dataTransfer.getData("text/plain");
    const el = document.querySelector(
      `.cardStep[data-key="${CSS.escape(key)}"]`,
    );
    if (!el) return;
    zoneEl.appendChild(el);
    refreshIndices();
  });
}

function currentPathKeys() {
  return [...pathEl.querySelectorAll(".cardStep")].map((el) => el.dataset.key);
}
function refreshIndices() {
  [...pathEl.querySelectorAll(".cardStep")].forEach(
    (el, i) => (el.querySelector(".idx").textContent = String(i + 1)),
  );
  [...bankEl.querySelectorAll(".cardStep")].forEach(
    (el) =>
      (el.querySelector(".idx").textContent = INPUT === "tap" ? "tap" : "drag"),
  );
}

function removeReorderControls(cardEl) {
  const r = cardEl.querySelector(".reorder");
  if (r) r.remove();
}
function addReorderControls(cardEl) {
  if (cardEl.querySelector(".reorder")) return;
  const box = document.createElement("div");
  box.className = "reorder";

  const up = document.createElement("button");
  up.type = "button";
  up.className = "reBtn";
  up.textContent = "Up";

  const down = document.createElement("button");
  down.type = "button";
  down.className = "reBtn";
  down.textContent = "Down";

  up.addEventListener("click", (e) => {
    e.stopPropagation();
    const prev = cardEl.previousElementSibling;
    if (prev) pathEl.insertBefore(cardEl, prev);
    refreshIndices();
  });
  down.addEventListener("click", (e) => {
    e.stopPropagation();
    const next = cardEl.nextElementSibling;
    if (next) pathEl.insertBefore(next, cardEl);
    refreshIndices();
  });

  box.appendChild(up);
  box.appendChild(down);
  cardEl.appendChild(box);
}
function moveToPath(cardEl) {
  removeReorderControls(cardEl);
  if (INPUT === "tap") addReorderControls(cardEl);
  pathEl.appendChild(cardEl);
  refreshIndices();
}
function moveToBank(cardEl) {
  removeReorderControls(cardEl);
  bankEl.appendChild(cardEl);
  refreshIndices();
}

function seededShuffle(arr, seedStr) {
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++)
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  function rand() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function makeCard(step) {
  const div = document.createElement("div");
  div.className = "cardStep";
  div.dataset.key = step.k;

  const idx = document.createElement("div");
  idx.className = "idx";
  const p = document.createElement("p");
  p.innerHTML = step.t;

  div.appendChild(idx);
  div.appendChild(p);

  if (INPUT === "drag") {
    div.classList.add("drag");
    div.draggable = true;
    div.addEventListener("dragstart", (e) => {
      if (INPUT !== "drag") return;
      e.dataTransfer.setData("text/plain", step.k);
      e.dataTransfer.effectAllowed = "move";
      div.style.opacity = "0.6";
    });
    div.addEventListener("dragend", () => (div.style.opacity = "1"));
  } else {
    div.classList.add("tap");
    div.draggable = false;
    div.addEventListener("click", () => {
      if (INPUT !== "tap") return;
      if (bankEl.contains(div)) moveToPath(div);
      else moveToBank(div);
    });
  }

  return div;
}

// --------- Suggested tasks + lesson bank ----------
function topErrorPatterns(limit = 3) {
  const stats = getStats();
  const counts = {};
  Object.values(stats.topics || {}).forEach((t) => {
    Object.entries(t.errors || {}).forEach(([k, v]) => {
      counts[k] = (counts[k] || 0) + v;
    });
  });
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([k]) => k);
}

function weakTopics() {
  const weak = [];
  TOPICS.forEach((t) => {
    const acc = computeBadgesForTopic(t.topicId).accuracy.pct;
    if (acc !== null && acc < 70) weak.push(t.topicId);
  });
  return weak;
}

function buildSuggestedTasks() {
  const patterns = topErrorPatterns(3);
  const weak = weakTopics();

  const scored = (TASKS || []).map((task) => {
    let score = 0;
    if (task.patternKey && patterns.includes(task.patternKey)) score += 3;
    if (task.topicId && weak.includes(task.topicId)) score += 2;
    if (task.core === true) score += 1;
    return { task, score };
  });

  let list = scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.task);
  if (list.length < 3) {
    const baseline = (TASKS || []).filter((t) => t.core).slice(0, 3);
    list = list.concat(
      baseline.filter((t) => !list.find((x) => x.id === t.id)),
    );
  }
  return list.slice(0, 5);
}

function renderSuggestedTasks() {
  if (!suggestedTasksList) return;
  const list = buildSuggestedTasks();
  const state = getTaskState();
  if (!list.length) {
    suggestedTasksList.innerHTML =
      '<div class="text-xs text-amber-100/60">No task suggestions yet.</div>';
    return;
  }

  suggestedTasksList.innerHTML = "";
  list.forEach((task) => {
    const row = document.createElement("div");
    row.className = "panel rounded-xl p-3";
    const s = state[task.id] || { assigned: false, done: false };
    const status = s.done ? "Done" : s.assigned ? "Assigned" : "Suggested";

    const cbt = task.cbt
      ? `CBT: ${task.cbt.thought} | Evidence: ${task.cbt.evidence} | Reframe: ${task.cbt.reframe} | Next: ${task.cbt.next}`
      : "";
    row.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="text-sm font-semibold">${task.title}</div>
          <div class="text-xs text-amber-100/60">${task.why || ""}</div>
        </div>
        <div class="chip text-xs px-3 py-1 rounded-full">${status}</div>
      </div>
      <div class="text-xs text-amber-100/70 mt-2">${(task.steps || []).join(" ? ")}</div>
      <div class="flex flex-wrap gap-2 mt-3">
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs ghost" data-task-assign="${task.id}" type="button">Assign</button>
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" data-task-done="${task.id}" type="button">Mark done</button>
      </div>
    `;
    suggestedTasksList.appendChild(row);
  });
}

function renderLessonBank() {
  if (!lessonList || !lessonFilter) return;
  const categories = ["All"].concat([
    ...new Set(
      (LESSONS || []).concat(getLocalLessons()).map((l) => l.category),
    ),
  ]);
  if (!lessonFilter.options.length) {
    lessonFilter.innerHTML = "";
    categories.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c;
      opt.textContent = c;
      lessonFilter.appendChild(opt);
    });
  }

  const active = lessonFilter.value || "All";
  const list = (LESSONS || []).filter(
    (l) => active === "All" || l.category === active,
  );
  lessonList.innerHTML = "";

  list.forEach((lesson) => {
    const div = document.createElement("div");
    div.className = "panel rounded-xl p-3";
    const steps = (lesson.steps || [])
      .map((s) => `<div class="text-xs text-amber-100/70">${s}</div>`)
      .join("");
    const practice = (lesson.practice || [])
      .map((p) => `<div class="text-xs text-amber-100/60">? ${p}</div>`)
      .join("");

    div.innerHTML = `
      <div class="text-sm font-semibold">${lesson.title}</div>
      <div class="text-xs text-amber-100/60">${lesson.summary || ""}</div>
      <div class="grid gap-1 mt-2">${steps}</div>
      <div class="text-xs text-amber-100/70 mt-2">Exam-style practice:</div>
      <div class="grid gap-1 mt-1">${practice}</div>
    `;
    lessonList.appendChild(div);
  });
}

function generateAssessmentTemplates(text) {
  if (!text) return [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const picks = [];

  const markers = lines.filter((l) => /^Q\d+\b|^Question\b|^\d+\./i.test(l));
  (markers.length ? markers : lines).slice(0, 6).forEach((line, i) => {
    picks.push({
      id: `tpl_${i + 1}`,
      prompt: line,
      steps: ["Domain/Restrictions", "Rule/Method", "Solve", "Check"],
    });
  });

  if (!picks.length) {
    picks.push({
      id: "tpl_1",
      prompt: "Solve using correct step order.",
      steps: ["Domain/Restrictions", "Rule/Method", "Solve", "Check"],
    });
  }

  return picks;
}

function getImportsCtx() {
  return {
    pdfImportList,
    assessmentList,
    getImports,
    getLocalAssessments,
  };
}

function renderImportList() {
  renderImportListMod(getImportsCtx());
}

function renderAssessmentBank() {
  renderAssessmentBankMod(getImportsCtx());
}

function setupErrorHandlers() {
  window.addEventListener("error", (e) => {
    const msg = e?.message || "Unhandled error";
    const stack = e?.error?.stack || "";
    window.__NSC_LAST_ERROR__ = {
      ts: new Date().toISOString(),
      kind: "window.error",
      msg,
      stack,
    };
    showError(modalDom, "App error", msg, "window.error", stack, studentId);
  });
  window.addEventListener("unhandledrejection", (e) => {
    const msg =
      e?.reason?.message || e?.reason?.toString?.() || "Unhandled rejection";
    const stack = e?.reason?.stack || "";
    window.__NSC_LAST_ERROR__ = {
      ts: new Date().toISOString(),
      kind: "unhandledrejection",
      msg,
      stack,
    };
    showError(
      modalDom,
      "App error",
      msg,
      "unhandledrejection",
      stack,
      studentId,
    );
  });
}

function openProfile() {
  const p = getProfile();
  const prefs = getPrefs();
  openModal(
    modalDom,
    "Edit Profile",
    `
    <div class="tabs">
      <button class="pill active" data-tab="profile">Profile</button>
      <button class="pill" data-tab="prefs">Preferences</button>
    </div>
    <div class="grid gap-2 tabPanel" data-panel="profile">
      <label class="text-xs text-amber-100/60">Name</label>
      <input id="profileName" class="w-full rounded-xl bg-black/40 border border-amber-200/20 text-sm px-3 py-2" value="${p.name || ""}" />
      <label class="text-xs text-amber-100/60">Goal</label>
      <input id="profileGoal" class="w-full rounded-xl bg-black/40 border border-amber-200/20 text-sm px-3 py-2" value="${p.goal || ""}" />
      <label class="text-xs text-amber-100/60">Tone reminder</label>
      <input id="profileTone" class="w-full rounded-xl bg-black/40 border border-amber-200/20 text-sm px-3 py-2" value="${p.tone || ""}" />
      <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs mt-2" id="profileSaveBtn" type="button">Save</button>
    </div>
    <div class="grid gap-2 tabPanel hidden" data-panel="prefs">
      <label class="text-xs text-amber-100/60">Show tutorial on load</label>
      <label class="text-xs text-amber-100/60 flex items-center gap-2">
        <input id="prefShowTutorial" type="checkbox" ${prefs.showTutorial === false ? "" : "checked"}> Enable
      </label>
    </div>
  `,
  );

  setTimeout(() => {
    document.querySelectorAll(".tabs .pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        document
          .querySelectorAll(".tabs .pill")
          .forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const tab = btn.dataset.tab;
        document
          .querySelectorAll(".tabPanel")
          .forEach((pnl) =>
            pnl.classList.toggle("hidden", pnl.dataset.panel !== tab),
          );
      });
    });
    const saveBtn = document.getElementById("profileSaveBtn");
    saveBtn?.addEventListener("click", () => {
      const name = document.getElementById("profileName")?.value?.trim() || "";
      const goal = document.getElementById("profileGoal")?.value?.trim() || "";
      const tone = document.getElementById("profileTone")?.value?.trim() || "";
      const pref = document.getElementById("prefShowTutorial");
      const prefs = getPrefs();
      if (pref) prefs.showTutorial = pref.checked;
      setPrefs(prefs);
      setProfile({ name, goal, tone });
      renderStudentFeedback();
      closeModal(modalDom);
    });
  }, 0);
}

function openFeedbackSourcesManager() {
  const token = getLecturerToken();
  if (!token) {
    alert("Lecturer access required.");
    return;
  }

  function render(items) {
    const listHtml = items.length
      ? items
          .map(
            (s, i) => `
          <div class="flex items-center justify-between gap-2 py-1 border-b border-amber-200/10">
            <div class="text-xs">
              <div class="font-semibold">${s.label}</div>
              <div class="text-amber-100/60">${s.file}</div>
            </div>
            <button class="px-2 py-1 rounded-full border border-amber-200/30 text-xs" data-del="${i}" type="button">Remove</button>
          </div>
        `,
          )
          .join("")
      : `<div class="text-xs text-amber-100/60">No sources yet.</div>`;

    openModal(
      modalDom,
      "Manage Feedback Sources",
      `
      <div class="panel rounded-xl p-3">
        <div class="text-xs text-amber-100/70">These sources are stored remotely. Only lecturers can edit them.</div>
        <div class="mt-3 grid gap-2">
          ${listHtml}
        </div>
      </div>
      <div class="panel rounded-xl p-3 mt-3">
        <div class="text-xs text-amber-100/60">Add new source</div>
        <div class="grid gap-2 mt-2">
          <input id="srcLabel" class="w-full rounded-xl bg-black/40 border border-amber-200/20 text-xs px-3 py-2" placeholder="Label" />
          <input id="srcFile" class="w-full rounded-xl bg-black/40 border border-amber-200/20 text-xs px-3 py-2" placeholder="File path (relative)" />
          <div class="flex gap-2">
            <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" id="srcAddBtn" type="button">Add</button>
            <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" id="srcRefreshBtn" type="button">Refresh</button>
          </div>
        </div>
      </div>
    `,
    );

    setTimeout(() => {
      document.querySelectorAll("[data-del]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const idx = parseInt(btn.getAttribute("data-del"), 10);
          const item = items[idx];
          if (!item?.id) return;
          await fetch("/api/feedback-sources", {
            method: "DELETE",
            headers: {
              "Content-Type": "application/json",
              "x-lecturer-token": token,
            },
            body: JSON.stringify({ id: item.id }),
          });
          load();
        });
      });
      document
        .getElementById("srcAddBtn")
        ?.addEventListener("click", async () => {
          const label =
            document.getElementById("srcLabel")?.value?.trim() || "";
          const file = document.getElementById("srcFile")?.value?.trim() || "";
          if (!label || !file) return;
          await fetch("/api/feedback-sources", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-lecturer-token": token,
            },
            body: JSON.stringify({ label, file }),
          });
          load();
        });
      document.getElementById("srcRefreshBtn")?.addEventListener("click", load);
    }, 0);
  }

  async function load() {
    const resp = await fetch("/api/feedback-sources", {
      headers: { "x-lecturer-token": token },
    });
    const data = await resp.json();
    const items = Array.isArray(data.sources) ? data.sources : [];
    FEEDBACK_SOURCES = items.map((s) => ({ label: s.label, file: s.file }));
    renderFeedbackSourceSelect(
      feedbackSourceSelect,
      FEEDBACK_SOURCES,
      loadJSON,
      LS_BASE,
      studentId,
    );
    render(items);
  }

  load();
}

// --------- Render: Student feedback ----------

function renderStudentFeedback() {
  const s = getStudentById(studentId);
  if (!s) return;
  const p = getProfile();
  const displayName = p.name || s.studentName;

  studentLabel.textContent = displayName;

  const F = s.feedback || {};
  feedbackTitle.textContent =
    F.title || `${s.studentName} - let us build method.`;
  feedbackIntro.textContent =
    F.intro || "We train the method so pressure cannot steal your marks.";
  if (feedbackMeta) {
    const sel = getSelectedFeedbackSource(loadJSON, LS_BASE, studentId);
    const src = F.sourceLabel || sel?.label || "--";
    const file = F.sourceFile || sel?.file || "--";
    feedbackMeta.textContent = `Source: ${src} | File: ${file}`;
  }
  didRightBox.innerHTML =
    F.didRightHtml ||
    "<strong>What you did right</strong><br>Effort + structure.";
  hesitatedBox.innerHTML =
    F.hesitatedHtml ||
    "<strong>Where you hesitated</strong><br>Pressure leads to shortcuts. We fix that.";
  whyBox.innerHTML =
    F.whyHtml ||
    "<strong>Wizard path</strong><br><span class='kbd'>Domain -> Rule -> Solve -> Check</span>";
  mantraLine.textContent = F.mantra || "Mantra: method > panic.";
}

async function loadRemoteFeedback() {
  try {
    const qs = new URLSearchParams({
      student_code: studentId,
      cycle_id: cycleId || "",
    });
    const headers = {};
    const lecturerToken = getLecturerToken();
    const studentToken = getStudentToken();
    if (lecturerToken) headers["x-lecturer-token"] = lecturerToken;
    else if (studentToken) headers["x-student-token"] = studentToken;
    else return;
    const res = await fetch(`/api/feedback-get?${qs.toString()}`, { headers });
    if (!res.ok) return;
    const data = await res.json();
    if (data?.feedback) {
      const s = getStudentById(studentId);
      if (s) {
        s.feedback = {
          title: data.feedback.title || s.feedback?.title,
          intro: data.feedback.intro || s.feedback?.intro,
          didRightHtml:
            data.feedback.did_right_html || s.feedback?.didRightHtml,
          hesitatedHtml:
            data.feedback.hesitated_html || s.feedback?.hesitatedHtml,
          whyHtml: data.feedback.why_html || s.feedback?.whyHtml,
          sourceLabel: data.feedback.source_label || s.feedback?.sourceLabel,
          sourceFile: data.feedback.source_file || s.feedback?.sourceFile,
          mantra: s.feedback?.mantra || "",
        };
        renderStudentFeedback();
      }
    }
  } catch {}
}

// --------- Render: Organogram ----------
function buildOrganogramModel() {
  // Minimal, meaningful tree that proves "algebra is the spine"
  // Each node references a topic pack id.
  return [
    {
      branchTitle: "Algebra Core (Spine)",
      nodes: [
        {
          title: "Algebra Core Skills",
          topicId: "algebra_core_pack",
          desc: "Manipulation, factorisation, substitution, solving - the engine behind BOTH papers.",
          onCycle: false,
        },
        {
          title: "K-method & Quadratics",
          topicId: "kmethod_pack_01",
          desc: "Factorisation & roots feed into functions, graphs, trig solving, and analytic geometry.",
          onCycle: false,
        },
      ],
    },
    {
      branchTitle: "Paper 1 (Functions & Number)",
      nodes: [
        {
          title: "Exponents & Exponential Equations",
          topicId: "exponentials_pack_01",
          desc: "Same algebra moves: rewrite -> isolate -> solve -> check domain.",
          onCycle: false,
        },
        {
          title: "Logarithms",
          topicId: "logs_pack_01",
          desc: "Log laws are algebra laws in disguise. One log -> exponent form -> solve.",
          onCycle: false,
        },
      ],
    },
    {
      branchTitle: "Paper 2 (Geometry & Trig)",
      nodes: [
        {
          title: "Algebra inside Trig",
          topicId: "algebra_core_pack",
          desc: "Rearranging, simplifying, factorising, solving - trig proofs & equations live here.",
          onCycle: false,
        },
      ],
    },
  ];
}

function isTopicInCycle(topicId) {
  const c = getCycleById(cycleId);
  if (!c) return false;
  return (c.packs || []).some((p) => p.topicId === topicId);
}

function renderTree() {
  treeEl.innerHTML = "";

  const model = buildOrganogramModel();
  model.forEach((branch) => {
    const b = document.createElement("div");
    b.className = "branch";

    const h = document.createElement("h4");
    h.textContent = branch.branchTitle;
    b.appendChild(h);

    branch.nodes.forEach((node) => {
      const t = getTopicById(node.topicId);
      if (!t) return;

      const badges = computeBadgesForTopic(node.topicId);

      const card = document.createElement("div");
      card.className = "node";
      card.onclick = () => {
        openPack(node.topicId);
        setView("pack");
      };

      const top = document.createElement("div");
      top.className = "nodeTop";

      const left = document.createElement("div");
      const title = document.createElement("div");
      title.className = "nodeTitle";
      title.textContent = node.title;

      const desc = document.createElement("div");
      desc.className = "nodeDesc";
      desc.textContent = node.desc;

      left.appendChild(title);
      left.appendChild(desc);

      const right = document.createElement("div");
      right.className = "nodeBadges";
      right.appendChild(
        renderBadge(badges.accuracy.label, badges.accuracy.level),
      );
      right.appendChild(
        renderBadge(badges.stability.label, badges.stability.level),
      );
      right.appendChild(
        renderBadge(badges.confidence.label, badges.confidence.level),
      );

      top.appendChild(left);
      top.appendChild(right);

      const meta = document.createElement("div");
      meta.className = "nodeMeta";

      const pill = document.createElement("span");
      pill.className = "pillMini";
      pill.textContent = `Pack: ${t.topicTitle}`;

      const pill2 = document.createElement("span");
      pill2.className =
        "pillMini " + (isTopicInCycle(node.topicId) ? "on" : "");
      pill2.textContent = isTopicInCycle(node.topicId)
        ? "In current Cycle"
        : "Not in Cycle";

      meta.appendChild(pill);
      meta.appendChild(pill2);

      card.appendChild(top);
      card.appendChild(meta);

      b.appendChild(card);
    });

    treeEl.appendChild(b);
  });
}

// --------- Render: Cycle view ----------
function computeCycleReadiness() {
  const c = getCycleById(cycleId);
  if (!c)
    return { score: null, label: "--", patterns: "--", advice: "Pick a cycle." };

  // Simple heuristic:
  // - Overall accuracy average across included topic packs
  // - Stability average
  // - Confidence lift average
  // Convert into readiness % and a short label.
  const packs = c.packs || [];
  if (!packs.length)
    return {
      score: null,
      label: "--",
      patterns: "--",
      advice: "Cycle has no packs.",
    };

  let accSum = 0,
    accCount = 0;
  let stabSum = 0,
    stabCount = 0;
  let confSum = 0,
    confCount = 0;

  let patternCounts = {};
  const stats = getStats();

  packs.forEach((p) => {
    const b = computeBadgesForTopic(p.topicId);

    if (b.accuracy.pct !== null) {
      accSum += b.accuracy.pct;
      accCount++;
    }
    if (b.stability.score !== null) {
      stabSum += b.stability.score;
      stabCount++;
    }
    if (b.confidence.lift !== null) {
      confSum += b.confidence.lift;
      confCount++;
    }

    // gather patterns
    const t = stats.topics[p.topicId];
    if (t?.errors) {
      for (const [k, v] of Object.entries(t.errors)) {
        patternCounts[k] = (patternCounts[k] || 0) + v;
      }
    }
  });

  const accAvg = accCount ? accSum / accCount : null;
  const stabAvg = stabCount ? stabSum / stabCount : null;

  // confidence lift mapped into 0..100 influence: lift 0 = 50, lift 1.5 = 90
  const confAvg = confCount ? confSum / confCount : null;
  const confScore =
    confAvg === null
      ? null
      : Math.max(0, Math.min(100, Math.round(50 + confAvg * 26.7)));

  let score = null;
  if (accAvg !== null || stabAvg !== null || confScore !== null) {
    const parts = [];
    if (accAvg !== null) parts.push(accAvg);
    if (stabAvg !== null) parts.push(stabAvg);
    if (confScore !== null) parts.push(confScore);
    score = Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
  }

  const label =
    score === null
      ? "--"
      : score >= 80
        ? `High (${score}%)`
        : score >= 65
          ? `Developing (${score}%)`
          : `Not ready yet (${score}%)`;

  const patternsArr = Object.entries(patternCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const patterns = patternsArr.length
    ? patternsArr.map(([k, v]) => `${k}:${v}`).join(" | ")
    : "--";

  const advice =
    score === null
      ? "Start practice inside the cycle packs."
      : score >= 80
        ? "You're close to exam-ready. Next cycle should be harder combos + time pressure."
        : score >= 65
          ? "Build stability: repeat same pack until streak improves, then add combo questions."
          : "We go back to core method. Reduce patterns first. One clean method beats 10 rushed tries.";

  return { score, label, patterns, advice, accAvg, stabAvg, confScore };
}

// --------- Error map ----------
function findErrorPattern(key) {
  return ERROR_MAP.find((e) => e.key === key);
}
function updateErrorMapVisibility() {
  if (!errorMapPanel) return;
  const prefs = getPrefs();
  const canSee = MODE === "lecturer" || prefs.shareErrorMap;
  errorMapPanel.classList.toggle("hidden", !canSee);
}
function renderErrorMap(patternKey) {
  if (!errorMapBody) return;
  const p = findErrorPattern(patternKey);
  if (!p) {
    errorMapBody.textContent = "No error map for this pattern yet.";
    errorMapSteps.innerHTML = "";
    errorMapTools.innerHTML = "";
    return;
  }

  errorMapBody.innerHTML = `<b>${p.label}</b><br>${p.summary}`;
  errorMapSteps.innerHTML = "";
  (p.steps || []).forEach((s, i) => {
    const div = document.createElement("div");
    div.className = "stepItem";
    div.innerHTML = `<b>Step ${i + 1}:</b> ${s}`;
    errorMapSteps.appendChild(div);
  });

  errorMapTools.innerHTML = "";
  (p.toolbox || []).forEach((tKey) => {
    const t = TOOLBOXES.find((tb) => tb.key === tKey);
    if (!t) return;
    const div = document.createElement("div");
    div.className = "toolItem";
    div.innerHTML = `<b>${t.name}</b><br>${t.use}<br><span class="mono">${t.formula}</span>`;
    errorMapTools.appendChild(div);
  });
}

function getCycleCtx() {
  return {
    getStats,
    getCycleById,
    getTopicById,
    cycleId,
    cycleGrid,
    nextCycleBox,
    cycleClosureBox,
    computeCycleReadiness,
    computeBadgesForTopic,
    renderBadge,
    openPack,
    setView,
    readinessLabel,
    patternLabel,
    readinessBig,
    cycleAdvice,
    renderDashboard,
  };
}

function generateNextCyclePreview() {
  generateNextCyclePreviewMod(getCycleCtx());
}

function renderCycleClosure() {
  renderCycleClosureMod(getCycleCtx());
}

function renderCycle() {
  renderCycleMod(getCycleCtx());
}

// --------- Pack/Wizard load ----------
function getWizardCtx() {
  return {
    getCurrentPackId: () => currentPackId,
    setCurrentPackId: (v) => {
      currentPackId = v;
    },
    getCurrentQuestionIndex: () => currentQuestionIndex,
    setCurrentQuestionIndex: (v) => {
      currentQuestionIndex = v;
    },
    getTopicById,
    getStats,
    loadConfDraft,
    loadCbt,
    saveCbt,
    packLabel,
    packBadges,
    packPattern,
    globalHint,
    stepbar,
    bankEl,
    pathEl,
    problemEl,
    domainHintEl,
    confBefore,
    confAfter,
    confBeforeVal,
    confAfterVal,
    cbtThought,
    cbtEvidence,
    cbtReframe,
    cbtNext,
    statusBox,
    streakLabel,
    updateInputUI,
    setupDropZonesOnce,
    seededShuffle,
    makeCard,
    renderErrorMap,
    refreshIndices,
    renderBadge,
    computeBadgesForTopic,
    mostCommonPattern,
    currentPathKeys,
    getCorrectOrder,
    recordAttempt,
    saveCorrectOrder,
    renderDashboard,
    renderTree,
    renderCycle,
    loadQuestion: () => loadQuestion(),
    renderStepbar: (topic) => renderStepbarMod(getWizardCtx(), topic),
  };
}

function renderStepbar(topic) {
  renderStepbarMod(getWizardCtx(), topic);
}

function renderPackBadges() {
  renderPackBadgesMod(getWizardCtx());
}

function renderStreak() {
  renderStreakMod(getWizardCtx());
}

function openPack(topicId) {
  openPackMod(getWizardCtx(), topicId);
}

function loadQuestion() {
  loadQuestionMod(getWizardCtx());
}

function checkOrder() {
  checkOrderMod(getWizardCtx());
}

function reveal() {
  revealMod(getWizardCtx());
}

function saveLecturerOrder() {
  saveLecturerOrderMod(getWizardCtx());
}

// --------- CBT actions ----------
function cbtReset() {
  cbtResetMod(getWizardCtx());
}
function saveCbtNow() {
  saveCbtNowMod(getWizardCtx());
}
function clearCbt() {
  clearCbtMod(getWizardCtx());
}

// --------- Export ----------
function exportProgress() {
  const s = getStudentById(studentId);
  const stats = getStats();

  const lines = [];
  lines.push(`${s?.studentName || "Student"} -- NSC Wizard Export`);
  lines.push(`Date: ${new Date().toLocaleString()}`);
  lines.push(`Cycle: ${cycleId || "--"} | Mode: ${MODE} | Input: ${INPUT}`);
  lines.push("");

  // Export per topic in current cycle first
  const c = getCycleById(cycleId);
  const topicIds =
    c?.packs?.map((p) => p.topicId) || TOPICS.map((t) => t.topicId);

  topicIds.forEach((tid) => {
    const t = getTopicById(tid);
    if (!t) return;
    const b = computeBadgesForTopic(tid);
    lines.push(`== ${t.topicTitle} ==`);
    lines.push(
      `${b.accuracy.label} | ${b.stability.label} | ${b.confidence.label}`,
    );
    lines.push(`Top pattern: ${mostCommonPattern(tid)}`);

    const topicStats = stats.topics[tid];
    if (topicStats) {
      Object.keys(topicStats.attempts).forEach((qid) => {
        const a = topicStats.attempts[qid] || 0;
        const c = topicStats.correct[qid] || 0;
        const acc = a ? Math.round((c / a) * 100) : 0;
        lines.push(
          `- ${qid}: attempts ${a}, correct ${c}, acc ${a ? acc + "%" : "--"}`,
        );
      });
    } else {
      lines.push("- (no attempts yet)");
    }
    lines.push("");
  });

  const out = lines.join("\n");
  if (navigator.clipboard?.writeText) {
    navigator.clipboard
      .writeText(out)
      .then(() => alert("Export copied to clipboard"))
      .catch(() => prompt("Copy export:", out));
  } else {
    prompt("Copy export:", out);
  }
}

// --------- Populate selects ----------
function fillStudentSelect() {
  studentSelect.innerHTML = "";
  const list = MODE === "lecturer"
    ? STUDENTS
    : (getStudentById(studentId) ? [getStudentById(studentId)] : STUDENTS.slice(0, 1));

  list.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = s.studentName;
    studentSelect.appendChild(opt);
  });
  studentSelect.value = studentId;
  studentSelect.disabled = MODE !== "lecturer";
}

function fillCycleSelect() {
  cycleSelect.innerHTML = "";
  CYCLES.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.cycleId;
    opt.textContent = c.name;
    cycleSelect.appendChild(opt);
  });
  cycleSelect.value = cycleId;
}

// --------- Load all data ----------
async function loadAllData({ mode, studentId } = {}) {
  // Declared before topicFiles because topicFiles includes cycle-closure packs derived from this list.
  const cycleFiles = [
    "cycle_demo_v1",
  ];

  const topicFiles = [
    "algebra_core_pack",
    "logs_pack_01",
    "kmethod_pack_01",
    "exponentials_pack_01",
    "cycle_closure_100",
    "overview",
  ];

  async function loadList(kind, files, basePath) {
    const out = [];
    for (const f of files) {
      const path = `${basePath}${f}.json`;
      try {
        out.push(await fetchJSON(path));
      } catch (e) {
        console.error(`X ${kind} load failed:`, path, e);
        throw e;
      }
    }
    return out;
  }

  async function loadStudentsFromApi() {
    if (mode === "lecturer") {
      const tok = getLecturerToken();
      if (!tok) {
        try {
          if (typeof window !== "undefined" && window.Cypress) {
            return [{ id: "rorisang_chaka", studentName: "Student", feedback: {} }];
          }
        } catch { /* ignore */ }
        throw new Error("Lecturer token missing.");
      }
      const resp = await fetch("/api/students-list", {
        headers: { "x-lecturer-token": tok },
        cache: "no-store",
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data?.error || `HTTP ${resp.status}`);
      const list = Array.isArray(data.students) ? data.students : [];
      return list.map((s) => ({
        id: s.student_code,
        studentName: s.display_name || s.student_code,
        feedback: {},
      }));
    }

    const tok = getStudentToken();
    if (!tok) {
      try {
        if (typeof window !== "undefined" && window.Cypress) {
          const sid = studentId || "rorisang_chaka";
          return [{ id: sid, studentName: "Student", feedback: {} }];
        }
      } catch { /* ignore */ }
      throw new Error("Student token missing.");
    }
    const resp = await fetch("/api/students-me", {
      headers: { "x-student-token": tok },
      cache: "no-store",
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data?.error || `HTTP ${resp.status}`);
    const s = data?.student || null;
    if (!s?.student_code) throw new Error("Student profile missing.");
    if (studentId && String(studentId) !== String(s.student_code)) {
      throw new Error("Signed-in student does not match selected student id.");
    }
    return [
      {
        id: s.student_code,
        studentName: s.display_name || s.student_code,
        feedback: {},
      },
    ];
  }

  STUDENTS = await loadStudentsFromApi();
  TOPICS = await loadList(
    "Topic",
    topicFiles,
    "./data/topics/algebraic_equations/",
  );
  CYCLES = await loadList("Cycle", cycleFiles, "./data/cycles/");
  ERROR_MAP = await fetchJSON("./data/error_map.json");
  TOOLBOXES = await fetchJSON("./data/toolbox_library.json");
  LESSONS = await fetchJSON("./data/lesson_bank.json");
  TASKS = await fetchJSON("./data/tasks_bank.json");
  // Production: feedback sources come from the secured API (/api/feedback-sources) for lecturers.
  FEEDBACK_SOURCES = [];
}

// --------- URL init ----------
// --------- Global header labels ----------
function renderTopLabels() {
  const c = getCycleById(cycleId);
  cycleLabel.textContent = c ? c.name : "--";

  const t = getTopicById(currentPackId);
  packLabel.textContent = t ? t.topicTitle : "--";

  const r = computeCycleReadiness();
  readinessLabel.textContent = r.label;
  patternLabel.textContent = r.patterns;
  renderStreak();
  renderDashboard();
  renderLatestAnalysis();
  renderSuggestedTasks();
  renderLessonBank();
}
function renderDashboard() {
  const r = computeCycleReadiness();
  if (dashAccuracy)
    dashAccuracy.textContent =
      r.accAvg === null ? "--" : `${Math.round(r.accAvg)}%`;
  if (dashStability)
    dashStability.textContent =
      r.stabAvg === null ? "--" : `${Math.round(r.stabAvg)}`;
  if (dashConfidence)
    dashConfidence.textContent =
      r.confScore === null ? "--" : `${Math.round(r.confScore)}`;
}

// --------- Splash ----------
// --------- Wire events ----------
function wireUI() {
  if (menuBtn) menuBtn.addEventListener("click", () => openMenu(menuDom));
  if (menuCloseBtn)
    menuCloseBtn.addEventListener("click", () =>
      animateClose(menuCloseBtn, () => closeMenu(menuDom)),
    );
  if (menuScrim) menuScrim.addEventListener("click", () => closeMenu(menuDom));

  if (navStartBtn)
    navStartBtn.addEventListener("click", () => {
      setView("dashboard");
      closeMenu(menuDom);
    });
  if (navPracticeBtn)
    navPracticeBtn.addEventListener("click", () => {
      setView("practice");
      closeMenu(menuDom);
    });
  if (navReviewBtn)
    navReviewBtn.addEventListener("click", () => {
      setView("review");
      closeMenu(menuDom);
    });
  if (navOrgBtn)
    navOrgBtn.addEventListener("click", () => {
      setView("org");
      closeMenu(menuDom);
    });
  if (navCycleBtn)
    navCycleBtn.addEventListener("click", () => {
      setView("cycle");
      closeMenu(menuDom);
    });

  if (startPracticeBtn)
    startPracticeBtn.addEventListener("click", () => {
      if (!currentPackId) {
        const c = getCycleById(cycleId);
        const first = c?.packs?.[0]?.topicId;
        if (first) openPack(first);
      }
      setView("practice");
    });
  if (startClosureBtn)
    startClosureBtn.addEventListener("click", () => {
      openPack("cycle_closure_100");
      setView("practice");
    });

  if (focusExitBtn) {
    focusExitBtn.addEventListener("click", () => {
      const prefs = getPrefs();
      prefs.focus = false;
      setPrefs(prefs);
      document.body.classList.remove("focus-on");
      document.body.classList.add("focus-off");
    });
  }

  if (focusReviewBtn) {
    focusReviewBtn.addEventListener("click", () => setView("review"));
  }

  if (focusToggleBtn) {
    focusToggleBtn.addEventListener("click", () => {
      const prefs = getPrefs();
      prefs.focus = !prefs.focus;
      setPrefs(prefs);
      document.body.classList.toggle("focus-on", prefs.focus);
      document.body.classList.toggle("focus-off", !prefs.focus);
      if (prefs.focus) setView("practice");
      closeMenu(menuDom);
    });
  }

  if (errorMapShare) {
    errorMapShare.addEventListener("change", () => {
      const prefs = getPrefs();
      prefs.shareErrorMap = !!errorMapShare.checked;
      setPrefs(prefs);
      updateErrorMapVisibility();
    });
  }

  bindAnalysisEvents({
    ...getAnalysisCtx(),
    onSaved: () => {
      renderSuggestedTasks();
      renderLessonBank();
    },
  });

  bindReviewSegments();

  toggleModeBtn.addEventListener("click", async () => {
    if (MODE === "student") {
      const ok = await requestLecturerAccess();
      if (ok) {
        setMode("lecturer");
        openLecturerWelcome();
      }
    } else {
      setMode("student");
    }
  });

  exportBtn.addEventListener("click", exportProgress);

  if (quoteInfoBtn)
    quoteInfoBtn.addEventListener("click", () => openTeacherDesk(modalDom));
  if (menuTeacherBtn)
    menuTeacherBtn.addEventListener("click", () => {
      openTeacherDesk(modalDom);
      closeMenu(menuDom);
    });
  if (menuProfileBtn)
    menuProfileBtn.addEventListener("click", () => {
      openProfile();
      closeMenu(menuDom);
    });
  if (profileBtn) profileBtn.addEventListener("click", openProfile);
if (menuTutorialBtn)
menuTutorialBtn.addEventListener("click", () => {
  openTutorial(modalDom, getPrefs, setPrefs);
  closeMenu(menuDom);
});
if (menuThemeBtn)
  menuThemeBtn.addEventListener("click", () => {
    openThemePicker();
    closeMenu(menuDom);
  });
  if (modalCloseBtn)
    modalCloseBtn.addEventListener("click", () =>
      animateClose(modalCloseBtn, () => closeModal(modalDom)),
    );
  if (modalOverlay)
    modalOverlay.addEventListener("click", (e) => {
      if (e.target?.classList.contains("modalScrim")) closeModal(modalDom);
    });

  studentSelect.addEventListener("change", () => {
    if (MODE !== "lecturer") {
      studentSelect.value = studentId;
      return;
    }
    studentId = studentSelect.value;
    INPUT = getInputMode();
    updateInputUI();
    renderStudentFeedback();
    updateAttendanceLockMod({
      MODE,
      attendanceLock,
      startPracticeBtn,
      startClosureBtn,
      getAttendanceDay: (d) =>
        getAttendanceDayMod(loadJSON, LS_ATTENDANCE, studentId, d),
      studentId,
    });
    renderTree();
    renderCycle();
    renderTopLabels();
    renderAnalysisList();
    renderFeedbackSourceSelect(
      feedbackSourceSelect,
      FEEDBACK_SOURCES,
      loadJSON,
      LS_BASE,
      studentId,
    );
    loadRemoteFeedback();
    updateFeedbackWorkflowTarget();
    refreshReviewSegments();
    renderImportList();
    renderAssessmentBank();
    if (currentPackId) openPack(currentPackId);
  });

  cycleSelect.addEventListener("change", () => {
    cycleId = cycleSelect.value;
    renderTree();
    renderCycle();
    renderTopLabels();
    updateFeedbackWorkflowTarget();
    refreshReviewSegments();
  });

  if (createCycleBtn) {
    createCycleBtn.addEventListener("click", generateNextCyclePreview);
  }

  if (lessonFilter) {
    lessonFilter.addEventListener("change", renderLessonBank);
  }

  confBefore.addEventListener("input", () => {
    confBeforeVal.textContent = confBefore.value;
    if (currentPackId) {
      const topic = getTopicById(currentPackId);
      const q = topic?.questions?.[currentQuestionIndex];
      if (q)
        saveConfDraft(
          topic.topicId,
          q.id,
          parseInt(confBefore.value, 10),
          parseInt(confAfter.value, 10),
        );
    }
  });
  confAfter.addEventListener("input", () => {
    confAfterVal.textContent = confAfter.value;
    if (currentPackId) {
      const topic = getTopicById(currentPackId);
      const q = topic?.questions?.[currentQuestionIndex];
      if (q)
        saveConfDraft(
          topic.topicId,
          q.id,
          parseInt(confBefore.value, 10),
          parseInt(confAfter.value, 10),
        );
    }
  });

  checkBtn.addEventListener("click", checkOrder);
  revealBtn.addEventListener("click", reveal);
  saveOrderBtn.addEventListener("click", saveLecturerOrder);
  resetQBtn.addEventListener("click", loadQuestion);
  cbtResetBtn.addEventListener("click", cbtReset);

  saveCbtBtn.addEventListener("click", saveCbtNow);
  clearCbtBtn.addEventListener("click", clearCbt);

  if (suggestedTasksList) {
    suggestedTasksList.addEventListener("click", (e) => {
      const assignId = e.target?.dataset?.taskAssign;
      const doneId = e.target?.dataset?.taskDone;
      if (assignId) {
        setTaskAssigned(assignId, true);
        renderSuggestedTasks();
      }
      if (doneId) {
        setTaskDone(doneId, true);
        renderSuggestedTasks();
      }
    });
  }

  bindFeedbackSourceApply({
    applyBtn: applyFeedbackSourceBtn,
    selectEl: feedbackSourceSelect,
    FEEDBACK_SOURCES,
    renderStudentFeedback,
    loadJSON,
    saveJSON,
    LS_BASE,
    studentId: () => studentId,
    getStudentById,
  });

  bindFeedbackSourceManager(
    manageFeedbackSourcesBtn,
    openFeedbackSourcesManager,
  );

  bindArchiveHandlers({
    archiveFeedbackBtn,
    viewArchiveBtn,
    getStudentById,
    getStudentId: () => studentId,
    getLecturerToken,
    getStudentToken,
    modalDom,
    openModal,
  });

  bindFeedbackWorkflowPanel();

  if (attendanceLock) {
    attendanceLock.addEventListener("click", (e) => {
      if (e.target?.id === "attendanceEnterBtn") {
        openAttendancePromptMod({
          openModal,
          closeModal,
          modalDom,
          loadJSON,
          saveJSON,
          LS_ATTENDANCE,
          LS_ATTENDANCE_CODE,
          studentId,
        });
      }
    });
  }
  bindAttendanceEvents({
    attendanceDate,
    attendanceAllPresentBtn,
    attendanceClearBtn,
    attendanceList,
    STUDENTS,
    loadJSON,
    saveJSON,
    LS_ATTENDANCE,
    LS_ATTENDANCE_CODE,
    studentId: () => studentId,
    getAttendanceDay: (d) =>
      getAttendanceDayMod(loadJSON, LS_ATTENDANCE, studentId, d),
    setAttendanceDay: (d, day) =>
      setAttendanceDayMod(saveJSON, LS_ATTENDANCE, studentId, d, day),
    renderAttendance: () =>
      renderAttendanceMod({
        MODE,
        attendanceDate,
        attendanceList,
        STUDENTS,
        getAttendanceDay: (d) =>
          getAttendanceDayMod(loadJSON, LS_ATTENDANCE, studentId, d),
        getTodayKey: getTodayKey,
        studentId,
      }),
    LS_ATTENDANCE_CODE,
  });
  if (scrollTopBtn) {
    setupScrollToTop(scrollTopBtn);
  }

  if (whatsappBtn) {
    setupWhatsApp(whatsappBtn, WHATSAPP_NUMBER);
  }

  // Fast "home" affordance (requested): always available in header.
  const homeBtn = $("homeBtn");
  if (homeBtn) {
    homeBtn.addEventListener("click", () => {
      setView("dashboard");
      try {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch {
        window.scrollTo(0, 0);
      }
    });
  }

  // Logout: clears role tokens + remembered student, then returns to access modal.
  const logoutBtn = $("logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      try {
        localStorage.removeItem(LS_LECTURER_TOKEN());
        localStorage.removeItem(LS_STUDENT_TOKEN());
        localStorage.removeItem(LS_ACTIVE_STUDENT());
        localStorage.setItem(LS_REMEMBER(), "false");
      } catch {
        // ignore
      }
      try {
        location.href = "./";
      } catch {
        location.reload();
      }
    });
  }
}

function openLecturerWelcome() {
  // Lecturer should not see the student tutorial. Give a compact "what next" entry point.
  openModal(
    modalDom,
    "Welcome back",
    `
      <div class="panel rounded-xl p-3">
        <div class="text-sm font-semibold">Lecturer panel is active</div>
        <div class="text-xs text-amber-100/70 mt-2">
          Quick actions: jump to Review, open Feedback workflow, or open the class register.
        </div>
      </div>
      <div class="flex flex-wrap gap-2 mt-3">
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" id="lwGoReview" type="button">Go to Review</button>
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" id="lwGoFeedback" type="button">Feedback workflow</button>
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" id="lwGoRegister" type="button">Class register</button>
      </div>
      <div class="text-xs text-amber-100/60 mt-3">
        Tip: Tutorial is student-only. If you want it back, enable it in Profile preferences.
      </div>
    `,
  );

  setTimeout(() => {
    document.getElementById("lwGoReview")?.addEventListener("click", () => {
      closeModal(modalDom);
      setView("review");
    });
    document.getElementById("lwGoFeedback")?.addEventListener("click", () => {
      closeModal(modalDom);
      setView("review");
      setReviewSeg("lecturer", { persist: false });
    });
    document.getElementById("lwGoRegister")?.addEventListener("click", () => {
      closeModal(modalDom);
      setView("review");
      setReviewSeg("lecturer", { persist: false });
      try {
        document.getElementById("attendancePanel")?.scrollIntoView({ behavior: "smooth" });
      } catch {
        document.getElementById("attendancePanel")?.scrollIntoView();
      }
    });
  }, 0);
}

// --------- Boot ----------
async function boot() {
  setupErrorHandlers();
  applyTheme(getTheme());
  initFromURL();
  studentId = session.studentId || studentId;
  cycleId = session.cycleId || cycleId;

  let bootWatchdog = setTimeout(() => {
    if (splash && splash.style.display !== "none") {
      splash.style.display = "none";
      showError(
        modalDom,
        "Startup taking too long",
        "The app is still loading.",
        "boot.watchdog",
        "",
        studentId,
      );
    }
  }, 12000);

  // Production access gate happens before loading student rosters (privacy).
  await ensureAccess({
    dom: accessDom,
    requestStudentAccess,
    requestLecturerAccess,
    getStudentToken,
    getLecturerToken,
    setMode: setModeAccess,
  });
  const modeAtAccess = MODE;
  studentId = session.studentId || studentId;
  cycleId = session.cycleId || cycleId;

  try {
    await loadAllData({ mode: MODE, studentId });
  } catch (err) {
    showError(
      modalDom,
      "Data load failed",
      err?.message || "One or more data files could not be loaded.",
      "loadAllData",
      err?.stack,
      studentId,
    );
    if (splash) splash.style.display = "none";
    clearTimeout(bootWatchdog);
    return;
  }

  if (MODE === "lecturer") {
    if (!getStudentById(studentId)) studentId = STUDENTS[0]?.id || "";
  } else {
    if (!getStudentById(studentId)) {
      showError(
        modalDom,
        "Student data not found",
        "Your account is valid, but your student profile file was not found on this deployment.",
        "boot.student_profile_missing",
        "",
        studentId,
      );
      clearTimeout(bootWatchdog);
      return;
    }
  }
  if (!getCycleById(cycleId)) cycleId = CYCLES[0].cycleId;

  INPUT = getInputMode();
  updateInputUI();

  fillStudentSelect();
  fillCycleSelect();

  renderStudentFeedback();
  setMode(MODE);

  renderTree();
  renderCycle();
  renderTopLabels();
  renderAnalysisList();
  renderFeedbackSourceSelect(
    feedbackSourceSelect,
    FEEDBACK_SOURCES,
    loadJSON,
    LS_BASE,
    studentId,
  );
  loadRemoteFeedback();

  const prefs = getPrefs();
  document.body.classList.toggle("focus-on", prefs.focus);
  document.body.classList.toggle("focus-off", !prefs.focus);
  if (errorMapShare) errorMapShare.checked = !!prefs.shareErrorMap;
  updateErrorMapVisibility();

  if (currentPackId && getTopicById(currentPackId)) {
    openPack(currentPackId);
    setView("practice");
  } else {
    setView("dashboard");
  }

  wireUI();

  // Cypress/automation hook (localhost only): setView without relying on hidden menu clicks.
  try {
    const host = window?.location?.hostname || "";
    const isLocal = host === "localhost" || host === "127.0.0.1";
    if (isLocal) {
      window.__NSC_TEST__ = window.__NSC_TEST__ || {};
      window.__NSC_TEST__.ready = true;
      window.__NSC_TEST__.setView = (v) => setView(v);
      window.__NSC_TEST__.setMode = (m) => setMode(m);
      window.__NSC_TEST__.getView = () => VIEW;
    }
    document.body.dataset.nscWired = "true";
  } catch {
    // ignore
  }

  if (splash) {
    setTimeout(() => {
      splash.style.display = "none";
    }, 6000);
  }
  try {
    await runSplash(splashDom);
  } catch (err) {
    showError(
      modalDom,
      "Splash error",
      err?.message || "Splash failed to load.",
      "runSplash",
      err?.stack,
      studentId,
    );
    if (splash) splash.style.display = "none";
  }
  const prefs2 = getPrefs();
  if (MODE === "student" && prefs2.showTutorial !== false) {
    openTutorial(modalDom, getPrefs, setPrefs);
  }
  if (modeAtAccess === "lecturer") {
    // Lecturer welcome replaces tutorial (requested).
    openLecturerWelcome();
  }
  updateAttendanceLockMod({
    MODE,
    attendanceLock,
    startPracticeBtn,
    startClosureBtn,
    getAttendanceDay: (d) =>
      getAttendanceDayMod(loadJSON, LS_ATTENDANCE, studentId, d),
    studentId,
  });
  clearTimeout(bootWatchdog);
}

boot().catch((err) => {
  console.error(err);
  if (splash) splash.style.display = "none";
  showError(
    modalDom,
    "Startup failed",
    err?.message || "The app failed to boot.",
    "boot.catch",
    err?.stack,
    studentId,
  );
});

