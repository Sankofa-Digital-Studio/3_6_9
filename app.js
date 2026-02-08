// NSC Wizard Local v0.7
// - Organogram tree (Algebra spine -> Paper 1/2)
// - Topic packs (JSON)
// - Cycle playlist (JSON)
// - 3 badges: Accuracy / Stability / Confidence
// - Lecturer mode: same URL with &lecturer=1 (local password check)
// - Local storage persistence per student

const $ = (id) => document.getElementById(id);

function qparam(name){
  const u = new URL(window.location.href);
  return u.searchParams.get(name);
}

function isTouchDevice(){
  return (("ontouchstart" in window) || navigator.maxTouchPoints > 0);
}

function sleep(ms){ return new Promise(r=>setTimeout(r, ms)); }

function safeJSONParse(str, fallback){
  try{ return JSON.parse(str); } catch { return fallback; }
}

async function fetchJSON(path){
  const res = await fetch(path, { cache: "no-store" });

  // If status is not OK, read body text so we can see server message
  if(!res.ok){
    const body = await res.text().catch(()=> "");
    throw new Error(
      `Failed to load JSON: ${path}\n` +
      `Status: ${res.status} ${res.statusText}\n` +
      `Body (first 200 chars): ${body.slice(0,200)}`
    );
  }

  // Read raw text first so we can detect empty or HTML
  const text = await res.text();

  if(!text.trim()){
    throw new Error(`Empty JSON file (0 bytes or not saved): ${path}`);
  }

  // If server returned HTML (common for mis-paths), catch it early
  const ct = res.headers.get("content-type") || "";
  const looksLikeHTML = text.trim().startsWith("<!doctype") || text.trim().startsWith("<html");
  if(looksLikeHTML || ct.includes("text/html")){
    throw new Error(
      `Expected JSON but got HTML for: ${path}\n` +
      `This usually means the file path is wrong or the server is returning index.html.\n` +
      `HTML (first 200 chars): ${text.slice(0,200)}`
    );
  }

  try{
    return JSON.parse(text);
  } catch(err){
    throw new Error(
      `Invalid JSON in: ${path}\n` +
      `Parse error: ${err.message}\n` +
      `Content (first 200 chars): ${text.slice(0,200)}`
    );
  }
}


// --------- Local “Security” note ---------
// This is intentionally local-only for Phase 1 visual build.
// For real security later, we move lecturer auth to server/API + env var.
const LOCAL_LECTURER_PASSWORD = "SANKOFA2026";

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
let currentPackId = "";  // topicId
let currentQuestionIndex = 0;

let MODE = "student"; // student | lecturer
let INPUT = "tap";    // tap | drag
let VIEW = "dashboard";   // dashboard | practice | review | org | cycle
let MODAL_LOCKED = false;
const WHATSAPP_NUMBER = "27680101289";

// DOM refs
const splash = $("splash");
const splashSecondsEl = $("splashSeconds");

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
const quoteInfoBtn = $("quoteInfoBtn");
const profileBtn = $("profileBtn");
const modalOverlay = $("modalOverlay");
const modalCloseBtn = $("modalCloseBtn");
const modalTitle = $("modalTitle");
const modalBody = $("modalBody");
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

// --------- Storage keys ----------
function LS_BASE(){
  return `nscwiz_local__${studentId || "anon"}`;
}
function LS_INPUT(){ return `${LS_BASE()}__input`; }
function LS_ORDERS(){ return `${LS_BASE()}__orders`; }
function LS_STATS(){ return `${LS_BASE()}__stats`; }
function LS_CBT(){ return `${LS_BASE()}__cbt`; }
function LS_CONF(){ return `${LS_BASE()}__conf`; }
function LS_PREFS(){ return `${LS_BASE()}__prefs`; }
function LS_ANALYSIS(){ return `${LS_BASE()}__analysis`; }
function LS_TASKS(){ return `${LS_BASE()}__tasks`; }
function LS_ATTENDANCE(){ return `${LS_BASE()}__attendance`; }
function LS_PROFILE(){ return `${LS_BASE()}__profile`; }
function LS_FEEDBACK_ARCHIVE(){ return `${LS_BASE()}__feedback_archive`; }
function LS_ATTENDANCE_CODE(){ return `nscwiz_attendance_code`; }
function LS_LECTURER_TOKEN(){ return `nscwiz_lecturer_token`; }
function LS_ACTIVE_STUDENT(){ return `nscwiz_active_student`; }
function LS_REMEMBER(){ return `nscwiz_remember`; }
function LS_IMPORTS(){ return `${LS_BASE()}__imports`; }
function LS_LESSONS_LOCAL(){ return `${LS_BASE()}__lessons_local`; }
function LS_ASSESSMENTS_LOCAL(){ return `${LS_BASE()}__assessments_local`; }

// --------- Local storage helpers ----------
function loadJSON(key, fallback){
  const raw = localStorage.getItem(key);
  return raw ? safeJSONParse(raw, fallback) : fallback;
}
function saveJSON(key, value){
  localStorage.setItem(key, JSON.stringify(value));
}

function getLecturerToken(){ return localStorage.getItem(LS_LECTURER_TOKEN()) || ""; }
function setLecturerToken(token){ localStorage.setItem(LS_LECTURER_TOKEN(), token); }
function getRememberChoice(){ return localStorage.getItem(LS_REMEMBER()) !== "false"; }
function setRememberChoice(val){ localStorage.setItem(LS_REMEMBER(), val ? "true" : "false"); }
function getActiveStudent(){ return getRememberChoice() ? (localStorage.getItem(LS_ACTIVE_STUDENT()) || "") : ""; }
function setActiveStudent(id){ if(id && getRememberChoice()) localStorage.setItem(LS_ACTIVE_STUDENT(), id); }

// --------- Preferences ----------
function getPrefs(){
  return loadJSON(LS_PREFS(), { shareErrorMap:false, focus:false });
}
function setPrefs(prefs){
  saveJSON(LS_PREFS(), prefs);
}

// --------- Analysis storage ----------
function getAnalysisAll(){ return loadJSON(LS_ANALYSIS(), []); }
function setAnalysisAll(list){ saveJSON(LS_ANALYSIS(), list); }
function addAnalysisItems(items){
  const cur = getAnalysisAll();
  const next = cur.concat(items || []);
  setAnalysisAll(next);
}



// --------- PDF Imports + local banks ----------
function getImports(){ return loadJSON(LS_IMPORTS(), []); }
function setImports(list){ saveJSON(LS_IMPORTS(), list); }
function addImport(item){
  const list = getImports();
  list.unshift(item);
  setImports(list);
}
function getLocalLessons(){ return loadJSON(LS_LESSONS_LOCAL(), []); }
function setLocalLessons(list){ saveJSON(LS_LESSONS_LOCAL(), list); }
function getLocalAssessments(){ return loadJSON(LS_ASSESSMENTS_LOCAL(), []); }
function setLocalAssessments(list){ saveJSON(LS_ASSESSMENTS_LOCAL(), list); }


// --------- Profile ----------
function getProfile(){ return loadJSON(LS_PROFILE(), {}); }
function setProfile(p){ saveJSON(LS_PROFILE(), p); }

// --------- Feedback archive (remote) ----------
async function saveFeedbackArchiveRemote(item){
  const token = getLecturerToken();
  if(!token){
    alert("Lecturer access required to archive feedback.");
    return null;
  }
  const resp = await fetch("/api/feedback-archive-save", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-lecturer-token": token
    },
    body: JSON.stringify({
      student_code: item.studentId,
      title: item.title,
      intro: item.intro,
      did_right_html: item.didRightHtml,
      hesitated_html: item.hesitatedHtml,
      why_html: item.whyHtml,
      source_label: item.sourceLabel,
      source_file: item.sourceFile
    })
  });
  if(!resp.ok) throw new Error("Archive save failed");
  const data = await resp.json();
  return data.archive || null;
}

async function loadFeedbackArchiveRemote(studentCode){
  const token = getLecturerToken();
  const qs = new URLSearchParams({ student_code: studentCode });
  const resp = await fetch(`/api/feedback-archive-list?${qs.toString()}`, {
    headers: token ? { "x-lecturer-token": token } : {}
  });
  if(!resp.ok) throw new Error("Archive load failed");
  const data = await resp.json();
  return Array.isArray(data.archive) ? data.archive : [];
}

function getTodayKey(){
  return new Date().toISOString().slice(0,10);
}

function getAttendanceCode(){
  return loadJSON(LS_ATTENDANCE_CODE(), { code:"", date:getTodayKey() });
}
function setAttendanceCode(code){
  saveJSON(LS_ATTENDANCE_CODE(), { code, date:getTodayKey() });
}

// --------- Feedback source selector ----------
function getSelectedFeedbackSource(){
  return loadJSON(`${LS_BASE()}__feedback_source`, {});
}
function setSelectedFeedbackSource(src){
  saveJSON(`${LS_BASE()}__feedback_source`, src);
}
function renderFeedbackSourceSelect(){
  if(!feedbackSourceSelect) return;
  feedbackSourceSelect.innerHTML = "";
  const placeholder = document.createElement("option");
  placeholder.value = "-1";
  placeholder.textContent = "Select source...";
  feedbackSourceSelect.appendChild(placeholder);
  FEEDBACK_SOURCES.forEach((s, idx)=>{
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = s.label;
    feedbackSourceSelect.appendChild(opt);
  });
  const cur = getSelectedFeedbackSource();
  if(cur?.index !== undefined) feedbackSourceSelect.value = String(cur.index);
}

async function refreshFeedbackSources(){
  const token = getLecturerToken();
  if(!token) return;
  try{
    const resp = await fetch("/api/feedback-sources", {
      headers: { "x-lecturer-token": token }
    });
    if(!resp.ok) return;
    const data = await resp.json();
    if(Array.isArray(data.sources)){
      FEEDBACK_SOURCES = data.sources.map(s=>({ label: s.label, file: s.file }));
      renderFeedbackSourceSelect();
    }
  } catch {
    // keep local list
  }
}

// --------- Tasks (assignments) ----------
function getTaskState(){ return loadJSON(LS_TASKS(), {}); }
function setTaskState(obj){ saveJSON(LS_TASKS(), obj); }
function setTaskAssigned(taskId, assigned){
  const all = getTaskState();
  all[taskId] = all[taskId] || { assigned:false, done:false, ts:null };
  all[taskId].assigned = assigned;
  all[taskId].ts = new Date().toISOString();
  setTaskState(all);
}
function setTaskDone(taskId, done){
  const all = getTaskState();
  all[taskId] = all[taskId] || { assigned:false, done:false, ts:null };
  all[taskId].done = done;
  all[taskId].ts = new Date().toISOString();
  setTaskState(all);
}

// --------- Attendance ----------
function getAttendanceAll(){ return loadJSON(LS_ATTENDANCE(), {}); }
function setAttendanceAll(obj){ saveJSON(LS_ATTENDANCE(), obj); }
function getAttendanceDay(dateStr){
  const all = getAttendanceAll();
  return all[dateStr] || {};
}
function setAttendanceDay(dateStr, day){
  const all = getAttendanceAll();
  all[dateStr] = day;
  setAttendanceAll(all);
}

// --------- Confidence draft (auto-save) ----------
function getConfDrafts(){ return loadJSON(LS_CONF(), {}); }
function setConfDrafts(obj){ saveJSON(LS_CONF(), obj); }
function loadConfDraft(topicId, qid){
  const all = getConfDrafts();
  return all[`${topicId}__${qid}`] || null;
}
function saveConfDraft(topicId, qid, beforeVal, afterVal){
  const all = getConfDrafts();
  all[`${topicId}__${qid}`] = {
    before: beforeVal,
    after: afterVal,
    ts: new Date().toISOString()
  };
  setConfDrafts(all);
}

// --------- Input mode ----------
function defaultInputMode(){
  return isTouchDevice() ? "tap" : "drag";
}
function getInputMode(){
  const saved = localStorage.getItem(LS_INPUT());
  return (saved === "tap" || saved === "drag") ? saved : defaultInputMode();
}
function setInputMode(mode){
  localStorage.setItem(LS_INPUT(), mode);
  INPUT = mode;
  updateInputUI();
}

function updateInputUI(){
  inputLabel.textContent = (INPUT==="tap") ? "Tap" : "Drag";
  if(INPUT === "tap"){
    inputHint.textContent = "Tap mode: tap card Bank <-> Path. Use Up/Down to reorder in Answer Path.";
    bankHelp.textContent = "Tap a step to move it. Tap again to send back.";
  } else {
    inputHint.textContent = "Drag mode: drag into Answer Path. If mobile drop fails, switch to Tap.";
    bankHelp.textContent = "Drag a step into Answer Path (tap mode is best on phones).";
  }
}

// --------- Mode ----------
function setMode(mode){
  MODE = mode;
  modeLabel.textContent = (MODE === "student") ? "Student" : "Lecturer";
  document.body.classList.toggle("mode-student", MODE === "student");
  saveOrderBtn.style.display = (MODE === "lecturer") ? "inline-flex" : "none";
  modeHint.textContent =
    (MODE === "student")
      ? "Student: build your order, then check."
      : "Lecturer: set the correct order, then save.";
  updateErrorMapVisibility();
  renderLatestAnalysis();
  renderSuggestedTasks();
  renderLessonBank();
  updateAttendanceLock();
  if(MODE === "lecturer") refreshFeedbackSources();
}

function requestLecturerAccess(){
  const attempt = prompt("Lecturer mode is locked. Enter password:");
  if(attempt === null) return false;

  // Try server auth first
  return fetch("/api/lecturer-auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: attempt })
  })
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(data => {
      if(data?.token){
        setLecturerToken(data.token);
        return true;
      }
      return false;
    })
    .catch(() => {
      // fallback for local-only dev
      if(attempt === LOCAL_LECTURER_PASSWORD) return true;
      alert("Incorrect password.");
      return false;
    });
}


function openMenu(){
  if(!menuOverlay) return;
  menuOverlay.classList.remove("hidden");
  menuOverlay.classList.add("open");
  menuOverlay.setAttribute("aria-hidden","false");
}
function closeMenu(){
  if(!menuOverlay) return;
  menuOverlay.classList.remove("open");
  menuOverlay.classList.add("hidden");
  menuOverlay.setAttribute("aria-hidden","true");
}
function animateClose(btn, onDone){
  const icon = btn?.querySelector?.(".icon");
  if(!icon){
    onDone();
    return;
  }
  icon.classList.add("animate-bee-fly-away");
  setTimeout(()=>{
    icon.classList.remove("animate-bee-fly-away");
    onDone();
  }, 240);
}
function updateMenuActive(view){
  const items = document.querySelectorAll('.menuItem[data-view]');
  items.forEach(i=> i.classList.toggle('active', i.dataset.view === view));
}

// --------- View ----------
function setView(view){
  VIEW = view;
  viewLabel.textContent =
    (VIEW==="dashboard") ? "Dashboard" :
    (VIEW==="practice") ? "Practice" :
    (VIEW==="review") ? "Review" :
    (VIEW==="org") ? "Organogram" :
    (VIEW==="cycle") ? "Cycle" :
    "Dashboard";

  startSection.classList.toggle("hidden", VIEW!=="dashboard");
  practiceSection.classList.toggle("hidden", VIEW!=="practice");
  reviewSection.classList.toggle("hidden", VIEW!=="review");
  orgSection.classList.toggle("hidden", VIEW!=="org");
  cycleSection.classList.toggle("hidden", VIEW!=="cycle");
}

// --------- Data lookup ----------
function getStudentById(id){ return STUDENTS.find(s=>s.id===id); }
function getCycleById(id){ return CYCLES.find(c=>c.cycleId===id); }
function getTopicById(id){ return TOPICS.find(t=>t.topicId===id); }

// --------- Stats model (local) ----------
function getStats(){
  return loadJSON(LS_STATS(), {
    // per topicId -> per questionId -> attempts/correct/conf arrays
    topics: {},
    streak: 0,
    lastWasCorrect: null
  });
}
function setStats(stats){ saveJSON(LS_STATS(), stats); }

function topicStats(topicId){
  const stats = getStats();
  stats.topics[topicId] = stats.topics[topicId] || { attempts:{}, correct:{}, conf:{} , errors:{} };
  return stats;
}

// Record attempt + tag errors by patternKey
function recordAttempt(topicId, questionId, wasCorrect, confB, confA, patternKey){
  const stats = getStats();
  const t = stats.topics[topicId] || { attempts:{}, correct:{}, conf:{}, errors:{} };
  stats.topics[topicId] = t;

  t.attempts[questionId] = (t.attempts[questionId] || 0) + 1;
  if(wasCorrect) t.correct[questionId] = (t.correct[questionId] || 0) + 1;

  t.conf[questionId] = t.conf[questionId] || { before:[], after:[] };
  t.conf[questionId].before.push(confB);
  t.conf[questionId].after.push(confA);

  if(!wasCorrect && patternKey){
    t.errors[patternKey] = (t.errors[patternKey] || 0) + 1;
  }

  if(wasCorrect){
    stats.streak = (stats.lastWasCorrect === true) ? (stats.streak + 1) : 1;
    stats.lastWasCorrect = true;
  } else {
    stats.streak = 0;
    stats.lastWasCorrect = false;
  }

  setStats(stats);
}

// --------- 3 badges computation ----------
function computeBadgesForTopic(topicId){
  const stats = getStats();
  const t = stats.topics[topicId];
  if(!t) return {
    accuracy:{pct:null, level:"mid", label:"Accuracy: --"},
    stability:{score:null, level:"mid", label:"Stability: --"},
    confidence:{lift:null, level:"mid", label:"Confidence: --"},
  };

  let attempts=0, correct=0;
  let sumB=0,countB=0, sumA=0,countA=0;

  Object.keys(t.attempts).forEach(qid=>{
    const a = t.attempts[qid] || 0;
    const c = t.correct[qid] || 0;
    attempts += a; correct += c;

    const arrB = t.conf[qid]?.before || [];
    const arrA = t.conf[qid]?.after || [];
    arrB.forEach(v=>{sumB+=v;countB++;});
    arrA.forEach(v=>{sumA+=v;countA++;});
  });

  const pct = attempts ? Math.round((correct/attempts)*100) : null;
  const avgB = countB ? (sumB/countB) : null;
  const avgA = countA ? (sumA/countA) : null;
  const lift = (avgB!==null && avgA!==null) ? (avgA-avgB) : null;

  // Stability: use streak + attempts; quick heuristic:
  // - if attempts < 4 -> unknown
  // - else stability score ~ min(100, streak*20 + pct*0.6)
  let stabilityScore = null;
  if(attempts >= 4 && pct !== null){
    const streak = stats.streak || 0;
    stabilityScore = Math.min(100, Math.round(streak*20 + pct*0.6));
  }

  const accLevel =
    (pct===null) ? "mid" :
    (pct>=80) ? "good" :
    (pct>=60) ? "mid" : "bad";

  const stabLevel =
    (stabilityScore===null) ? "mid" :
    (stabilityScore>=75) ? "good" :
    (stabilityScore>=50) ? "mid" : "bad";

  const confLevel =
    (lift===null) ? "mid" :
    (lift>=1.0) ? "good" :
    (lift>=0.2) ? "mid" : "bad";

  return {
    accuracy:{pct, level:accLevel, label:`Accuracy: ${pct===null?"—":pct+"%"}`},
    stability:{score:stabilityScore, level:stabLevel, label:`Stability: ${stabilityScore===null?"—":stabilityScore}`},
    confidence:{lift, level:confLevel, label:`Confidence: ${lift===null?"—":(lift>=0?"+":"")+lift.toFixed(1)}`},
  };
}

function renderBadge(label, level){
  const s = document.createElement("span");
  s.className = `badge ${level}`;
  s.textContent = label;
  return s;
}

function mostCommonPattern(topicId){
  const stats = getStats();
  const t = stats.topics[topicId];
  if(!t || !t.errors) return "--";
  const entries = Object.entries(t.errors);
  if(!entries.length) return "--";
  entries.sort((a,b)=>b[1]-a[1]);
  return `${entries[0][0]} (${entries[0][1]})`;
}

// --------- Lecturer orders for a question ----------
function getOrders(){ return loadJSON(LS_ORDERS(), {}); }
function setOrders(o){ saveJSON(LS_ORDERS(), o); }
function getCorrectOrder(topicId, q){
  const orders = getOrders();
  const key = `${topicId}__${q.id}`;
  return orders[key] || q.defaultOrder;
}
function saveCorrectOrder(topicId, q, orderArr){
  const orders = getOrders();
  const key = `${topicId}__${q.id}`;
  orders[key] = orderArr;
  setOrders(orders);
}

// --------- CBT notes ----------
function getCbtAll(){ return loadJSON(LS_CBT(), {}); }
function setCbtAll(obj){ saveJSON(LS_CBT(), obj); }
function loadCbt(topicId, qid){
  const all = getCbtAll();
  return all[`${topicId}__${qid}`] || {};
}
function saveCbt(topicId, qid, note){
  const all = getCbtAll();
  all[`${topicId}__${qid}`] = note;
  setCbtAll(all);
}

// --------- Wizard (drag/tap) ----------
let dropZonesInit = false;

function setupDropZonesOnce(){
  if(dropZonesInit) return;
  setupDropZone(bankEl);
  setupDropZone(pathEl);
  dropZonesInit = true;
}

function setupDropZone(zoneEl){
  zoneEl.addEventListener("dragover", (e)=>{
    if(INPUT!=="drag") return;
    e.preventDefault();
    zoneEl.style.outline="1px solid rgba(245,158,11,.35)";
  });
  zoneEl.addEventListener("dragleave", ()=> zoneEl.style.outline="none");
  zoneEl.addEventListener("drop", (e)=>{
    if(INPUT!=="drag") return;
    e.preventDefault();
    zoneEl.style.outline="none";
    const key = e.dataTransfer.getData("text/plain");
    const el = document.querySelector(`.cardStep[data-key="${CSS.escape(key)}"]`);
    if(!el) return;
    zoneEl.appendChild(el);
    refreshIndices();
  });
}

function currentPathKeys(){
  return [...pathEl.querySelectorAll(".cardStep")].map(el => el.dataset.key);
}
function refreshIndices(){
  [...pathEl.querySelectorAll(".cardStep")].forEach((el, i) => el.querySelector(".idx").textContent = String(i+1));
  [...bankEl.querySelectorAll(".cardStep")].forEach((el) => el.querySelector(".idx").textContent = (INPUT==="tap") ? "tap" : "↕");
}

function removeReorderControls(cardEl){
  const r = cardEl.querySelector(".reorder");
  if(r) r.remove();
}
function addReorderControls(cardEl){
  if(cardEl.querySelector(".reorder")) return;
  const box = document.createElement("div");
  box.className = "reorder";

  const up = document.createElement("button");
  up.type="button"; up.className="reBtn"; up.textContent="↑";

  const down = document.createElement("button");
  down.type="button"; down.className="reBtn"; down.textContent="↓";

  up.addEventListener("click", (e)=>{
    e.stopPropagation();
    const prev = cardEl.previousElementSibling;
    if(prev) pathEl.insertBefore(cardEl, prev);
    refreshIndices();
  });
  down.addEventListener("click", (e)=>{
    e.stopPropagation();
    const next = cardEl.nextElementSibling;
    if(next) pathEl.insertBefore(next, cardEl);
    refreshIndices();
  });

  box.appendChild(up); box.appendChild(down);
  cardEl.appendChild(box);
}
function moveToPath(cardEl){
  removeReorderControls(cardEl);
  if(INPUT==="tap") addReorderControls(cardEl);
  pathEl.appendChild(cardEl);
  refreshIndices();
}
function moveToBank(cardEl){
  removeReorderControls(cardEl);
  bankEl.appendChild(cardEl);
  refreshIndices();
}

function seededShuffle(arr, seedStr){
  let seed = 0;
  for (let i=0;i<seedStr.length;i++) seed = (seed*31 + seedStr.charCodeAt(i)) >>> 0;
  function rand(){ seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; }
  for(let i=arr.length-1;i>0;i--){
    const j = Math.floor(rand()*(i+1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function makeCard(step){
  const div = document.createElement("div");
  div.className = "cardStep";
  div.dataset.key = step.k;

  const idx = document.createElement("div");
  idx.className = "idx";
  const p = document.createElement("p");
  p.innerHTML = step.t;

  div.appendChild(idx);
  div.appendChild(p);

  if(INPUT==="drag"){
    div.classList.add("drag");
    div.draggable = true;
    div.addEventListener("dragstart", (e)=>{
      if(INPUT!=="drag") return;
      e.dataTransfer.setData("text/plain", step.k);
      e.dataTransfer.effectAllowed = "move";
      div.style.opacity="0.6";
    });
    div.addEventListener("dragend", ()=> div.style.opacity="1");
  } else {
    div.classList.add("tap");
    div.draggable = false;
    div.addEventListener("click", ()=>{
      if(INPUT!=="tap") return;
      if(bankEl.contains(div)) moveToPath(div);
      else moveToBank(div);
    });
  }

  return div;
}


// --------- Suggested tasks + lesson bank ----------
function topErrorPatterns(limit=3){
  const stats = getStats();
  const counts = {};
  Object.values(stats.topics || {}).forEach(t=>{
    Object.entries(t.errors || {}).forEach(([k,v])=>{ counts[k] = (counts[k]||0) + v; });
  });
  return Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0, limit).map(([k])=>k);
}

function weakTopics(){
  const weak = [];
  TOPICS.forEach(t=>{
    const acc = computeBadgesForTopic(t.topicId).accuracy.pct;
    if(acc !== null && acc < 70) weak.push(t.topicId);
  });
  return weak;
}

function buildSuggestedTasks(){
  const patterns = topErrorPatterns(3);
  const weak = weakTopics();

  const scored = (TASKS || []).map(task=>{
    let score = 0;
    if(task.patternKey && patterns.includes(task.patternKey)) score += 3;
    if(task.topicId && weak.includes(task.topicId)) score += 2;
    if(task.core === true) score += 1;
    return { task, score };
  });

  let list = scored.filter(s=>s.score>0).sort((a,b)=>b.score-a.score).map(s=>s.task);
  if(list.length < 3){
    const baseline = (TASKS || []).filter(t=>t.core).slice(0,3);
    list = list.concat(baseline.filter(t=>!list.find(x=>x.id===t.id)));
  }
  return list.slice(0,5);
}

function renderSuggestedTasks(){
  if(!suggestedTasksList) return;
  const list = buildSuggestedTasks();
  const state = getTaskState();
  if(!list.length){
    suggestedTasksList.innerHTML = '<div class="text-xs text-amber-100/60">No task suggestions yet.</div>';
    return;
  }

  suggestedTasksList.innerHTML = '';
  list.forEach(task=>{
    const row = document.createElement('div');
    row.className = 'panel rounded-xl p-3';
    const s = state[task.id] || { assigned:false, done:false };
    const status = s.done ? 'Done' : (s.assigned ? 'Assigned' : 'Suggested');

    const cbt = task.cbt ? `CBT: ${task.cbt.thought} | Evidence: ${task.cbt.evidence} | Reframe: ${task.cbt.reframe} | Next: ${task.cbt.next}` : "";
    row.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="text-sm font-semibold">${task.title}</div>
          <div class="text-xs text-amber-100/60">${task.why || ''}</div>
        </div>
        <div class="chip text-xs px-3 py-1 rounded-full">${status}</div>
      </div>
      <div class="text-xs text-amber-100/70 mt-2">${(task.steps||[]).join(' ? ')}</div>
      <div class="flex flex-wrap gap-2 mt-3">
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs ghost" data-task-assign="${task.id}" type="button">Assign</button>
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" data-task-done="${task.id}" type="button">Mark done</button>
      </div>
    `;
    suggestedTasksList.appendChild(row);
  });
}

function renderLessonBank(){
  if(!lessonList || !lessonFilter) return;
  const categories = ['All'].concat([...new Set(((LESSONS||[]).concat(getLocalLessons())).map(l=>l.category))]);
  if(!lessonFilter.options.length){
    lessonFilter.innerHTML = '';
    categories.forEach(c=>{
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      lessonFilter.appendChild(opt);
    });
  }

  const active = lessonFilter.value || 'All';
  const list = (LESSONS||[]).filter(l => active === 'All' || l.category === active);
  lessonList.innerHTML = '';

  list.forEach(lesson=>{
    const div = document.createElement('div');
    div.className = 'panel rounded-xl p-3';
    const steps = (lesson.steps || []).map(s=>`<div class="text-xs text-amber-100/70">${s}</div>`).join('');
    const practice = (lesson.practice || []).map(p=>`<div class="text-xs text-amber-100/60">? ${p}</div>`).join('');

    div.innerHTML = `
      <div class="text-sm font-semibold">${lesson.title}</div>
      <div class="text-xs text-amber-100/60">${lesson.summary || ''}</div>
      <div class="grid gap-1 mt-2">${steps}</div>
      <div class="text-xs text-amber-100/70 mt-2">Exam-style practice:</div>
      <div class="grid gap-1 mt-1">${practice}</div>
    `;
    lessonList.appendChild(div);
  });
}



function generateAssessmentTemplates(text){
  if(!text) return [];
  const lines = text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
  const picks = [];

  const markers = lines.filter(l => /^Q\d+\b|^Question\b|^\d+\./i.test(l));
  (markers.length ? markers : lines).slice(0, 6).forEach((line, i)=>{
    picks.push({
      id: `tpl_${i+1}`,
      prompt: line,
      steps: ["Domain/Restrictions", "Rule/Method", "Solve", "Check"]
    });
  });

  if(!picks.length){
    picks.push({
      id: "tpl_1",
      prompt: "Solve using correct step order.",
      steps: ["Domain/Restrictions", "Rule/Method", "Solve", "Check"]
    });
  }

  return picks;
}



function renderImportList(){
  if(!pdfImportList) return;
  const items = getImports();
  if(!items.length){
    pdfImportList.innerHTML = '<div class="text-xs text-amber-100/60">No imports yet.</div>';
    return;
  }
  pdfImportList.innerHTML = '';
  items.slice(0,8).forEach(item=>{
    const row = document.createElement('div');
    row.className = 'panel rounded-xl p-3';
    row.innerHTML = `
      <div class="text-sm font-semibold">${item.title || 'Untitled'} <span class="chip text-xs px-2 py-1 rounded-full">${item.type}</span></div>
      <div class="text-xs text-amber-100/60">${item.source || 'PDF'} | pages ${item.pages || '--'} | ${item.topic || 'General'}</div>
      <div class="text-xs text-amber-100/70 mt-2">${(item.extract || '').slice(0,160)}${(item.extract || '').length>160?'...':''}</div>
    `;
    pdfImportList.appendChild(row);
  });
}

function renderAssessmentBank(){
  if(!assessmentList) return;
  const list = getLocalAssessments();
  if(!list.length){
    assessmentList.innerHTML = '<div class="text-xs text-amber-100/60">No assessments yet.</div>';
    return;
  }
  assessmentList.innerHTML = '';
  list.forEach(item=>{
    const row = document.createElement('div');
    row.className = 'panel rounded-xl p-3';
    const templates = (item.templates || []).map(t=>`<div class="text-xs text-amber-100/70">- ${t.prompt}</div>`).join("");
    row.innerHTML = `
      <div class="text-sm font-semibold">${item.title || 'Assessment'}</div>
      <div class="text-xs text-amber-100/60">${item.source || 'PDF'} | pages ${item.pages || '--'} | ${item.topic || 'General'}</div>
      <div class="text-xs text-amber-100/70 mt-2">${(item.extract || '').slice(0,160)}${(item.extract || '').length>160?'...':''}</div>
      ${templates ? `<div class="text-xs text-amber-100/60 mt-2">Templates:</div><div class="grid gap-1 mt-1">${templates}</div>` : ``}
    `;
    assessmentList.appendChild(row);
  });
}

function renderAttendance(){
  if(!attendanceList || !attendanceDate) return;
  const dateStr = attendanceDate.value;
  if(!dateStr){
    attendanceList.innerHTML = '<div class="text-xs text-amber-100/60">Select a date.</div>';
    return;
  }

  const day = getAttendanceDay(dateStr);
  const codeObj = getAttendanceCode();
  if(MODE === "lecturer"){
    attendanceList.innerHTML = `
      <div class="panel rounded-xl p-3">
        <div class="text-xs text-amber-100/60">Today's attendance code</div>
        <div class="flex gap-2 mt-2">
          <input id="attendanceCodeInput" class="w-full rounded-xl bg-black/40 border border-amber-200/20 text-xs px-3 py-2" value="${codeObj.code || ''}" />
          <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" id="attendanceCodeSaveBtn" type="button">Save</button>
        </div>
      </div>
    `;
  } else {
    attendanceList.innerHTML = '';
  }

  STUDENTS.forEach(s=>{
    const entry = day[s.id] || { status: 'absent', note: '' };
    const row = document.createElement('div');
    row.className = 'panel rounded-xl p-3';
    const cbt = task.cbt ? `CBT: ${task.cbt.thought} | Evidence: ${task.cbt.evidence} | Reframe: ${task.cbt.reframe} | Next: ${task.cbt.next}` : "";
    row.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="text-sm font-semibold">${s.studentName}</div>
        <select class="rounded-xl bg-black/40 border border-amber-200/20 text-xs px-3 py-2" data-attendance-status="${s.id}">
          <option value="present" ${entry.status==='present'?'selected':''}>Present</option>
          <option value="late" ${entry.status==='late'?'selected':''}>Late</option>
          <option value="absent" ${entry.status==='absent'?'selected':''}>Absent</option>
        </select>
      </div>
      <input class="w-full mt-2 rounded-xl bg-black/40 border border-amber-200/20 text-xs px-3 py-2" data-attendance-note="${s.id}" placeholder="Note..." value="${entry.note || ''}" />
    `;
    attendanceList.appendChild(row);
  });
}


function openModal(title, html){
  if(!modalOverlay || !modalTitle || !modalBody) return;
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modalOverlay.classList.remove("hidden");
  document.body.classList.add("modal-open");
}
function closeModal(){
  if(MODAL_LOCKED) return;
  if(!modalOverlay) return;
  modalOverlay.classList.add("hidden");
  document.body.classList.remove("modal-open");
}

function showError(title, detail, context, stack){
  const safeDetail = detail || "Something went wrong. Please try again.";
  openModal(title || "Something broke", `
    <div class="panel rounded-xl p-3">
      <div class="text-sm font-semibold">What happened</div>
      <div class="text-xs text-amber-100/70 mt-2">${safeDetail}</div>
    </div>
    <div class="panel rounded-xl p-3 mt-3">
      <div class="text-xs text-amber-100/60">What you can do</div>
      <div class="text-xs text-amber-100/70 mt-2">Reload the page. If it keeps happening, tell your lecturer the time and the action you took.</div>
    </div>
  `);
  logErrorRemote({ title, detail, context, stack });
}

async function logErrorRemote({ title, detail, context, stack } = {}){
  try{
    await fetch("/api/error-log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        student_code: studentId || null,
        title: title || "Client error",
        detail: detail || null,
        context: context || null,
        stack: stack || null,
        url: location.href
      })
    });
  } catch {
    // ignore
  }
}

function setupErrorHandlers(){
  window.addEventListener("error", (e)=>{
    const msg = e?.message || "Unhandled error";
    const stack = e?.error?.stack || "";
    showError("App error", msg, "window.error", stack);
  });
  window.addEventListener("unhandledrejection", (e)=>{
    const msg = e?.reason?.message || e?.reason?.toString?.() || "Unhandled rejection";
    const stack = e?.reason?.stack || "";
    showError("App error", msg, "unhandledrejection", stack);
  });
}

function openTeacherDesk(){
  openModal("Teacher's Desk", `
    <div class="panel rounded-xl p-3">
      <div class="text-sm font-semibold">Why this quote matters</div>
      <div class="text-xs text-amber-100/70 mt-2">It reminds us that struggle is not the enemy. The enemy is wasting the struggle by skipping the method.</div>
    </div>
    <div class="panel rounded-xl p-3 mt-3">
      <div class="text-sm font-semibold">Letter from the teacher</div>
      <div class="text-xs text-amber-100/70 mt-2">When you work slowly and correctly, you are worthy of your effort. You prove to yourself that pressure does not decide your marks ? your method does.</div>
      <div class="text-xs text-amber-100/70 mt-2"><b>Question:</b> Which step do you skip when you feel rushed, and how will you fix it today?</div>
    </div>
  `);
}

function openProfile(){
  const p = getProfile();
  const prefs = getPrefs();
  openModal("Edit Profile", `
    <div class="tabs">
      <button class="pill active" data-tab="profile">Profile</button>
      <button class="pill" data-tab="prefs">Preferences</button>
    </div>
    <div class="grid gap-2 tabPanel" data-panel="profile">
      <label class="text-xs text-amber-100/60">Name</label>
      <input id="profileName" class="w-full rounded-xl bg-black/40 border border-amber-200/20 text-sm px-3 py-2" value="${p.name || ''}" />
      <label class="text-xs text-amber-100/60">Goal</label>
      <input id="profileGoal" class="w-full rounded-xl bg-black/40 border border-amber-200/20 text-sm px-3 py-2" value="${p.goal || ''}" />
      <label class="text-xs text-amber-100/60">Tone reminder</label>
      <input id="profileTone" class="w-full rounded-xl bg-black/40 border border-amber-200/20 text-sm px-3 py-2" value="${p.tone || ''}" />
      <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs mt-2" id="profileSaveBtn" type="button">Save</button>
    </div>
    <div class="grid gap-2 tabPanel hidden" data-panel="prefs">
      <label class="text-xs text-amber-100/60">Show tutorial on load</label>
      <label class="text-xs text-amber-100/60 flex items-center gap-2">
        <input id="prefShowTutorial" type="checkbox" ${prefs.showTutorial === false ? "" : "checked"}> Enable
      </label>
    </div>
  `);

  setTimeout(()=>{
    document.querySelectorAll('.tabs .pill').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        document.querySelectorAll('.tabs .pill').forEach(b=>b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.dataset.tab;
        document.querySelectorAll('.tabPanel').forEach(pnl=>pnl.classList.toggle('hidden', pnl.dataset.panel !== tab));
      });
    });
    const saveBtn = document.getElementById('profileSaveBtn');
    saveBtn?.addEventListener('click', ()=>{
      const name = document.getElementById('profileName')?.value?.trim() || '';
      const goal = document.getElementById('profileGoal')?.value?.trim() || '';
      const tone = document.getElementById('profileTone')?.value?.trim() || '';
      const pref = document.getElementById('prefShowTutorial');
      const prefs = getPrefs();
      if(pref) prefs.showTutorial = pref.checked;
      setPrefs(prefs);
      setProfile({ name, goal, tone });
      renderStudentFeedback();
      closeModal();
    });
  }, 0);
}

function openTutorial(){
  const steps = [
    { title: "Welcome", body: "This wizard trains method, not panic. Your job is to follow the steps every time." },
    { title: "Dashboard: Cycle & Readiness", body: "Choose your cycle, then read the readiness, patterns, and feedback summary. This sets the direction for practice." },
    { title: "Dashboard: Feedback Cards", body: "Read what you did right, where you hesitated, and why the method matters. This is your correction map." },
    { title: "Dashboard: Tasks & Knowledge Bank", body: "Use suggested tasks first, then open lessons to build foundation and exam readiness." },
    { title: "Practice", body: "Build the step order, check, reflect, and repeat. The order is the marks." },
    { title: "Review", body: "See readiness, imported analysis, and cycle closure questions. This is exam-style consolidation." }
  ];
  let idx = 0;

  function renderStep(){
    const s = steps[idx];
    openModal("Tutorial", `
      <div class="panel rounded-xl p-3">
        <div class="text-sm font-semibold">${s.title}</div>
        <div class="text-xs text-amber-100/70 mt-2">${s.body}</div>
      </div>
      <div class="flex gap-2 mt-3">
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" id="tutorialPrev" type="button">Back</button>
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" id="tutorialNext" type="button">Next</button>
      </div>
      <label class="text-xs text-amber-100/60 mt-3 flex items-center gap-2">
        <input id="tutorialDisable" type="checkbox"> Don't show on next visit
      </label>
    `);

    setTimeout(()=>{
      document.getElementById('tutorialPrev')?.addEventListener('click', ()=>{ idx = Math.max(0, idx-1); renderStep(); });
      document.getElementById('tutorialNext')?.addEventListener('click', ()=>{ idx = Math.min(steps.length-1, idx+1); renderStep(); });
      document.getElementById('tutorialDisable')?.addEventListener('change', (e)=>{
        const prefs = getPrefs();
        prefs.showTutorial = !e.target.checked;
        setPrefs(prefs);
      });
    }, 0);
  }

  renderStep();
}

function openFeedbackSourcesManager(){
  const token = getLecturerToken();
  if(!token){
    alert("Lecturer access required.");
    return;
  }

  function render(items){
    const listHtml = items.length
      ? items.map((s, i)=>`
          <div class="flex items-center justify-between gap-2 py-1 border-b border-amber-200/10">
            <div class="text-xs">
              <div class="font-semibold">${s.label}</div>
              <div class="text-amber-100/60">${s.file}</div>
            </div>
            <button class="px-2 py-1 rounded-full border border-amber-200/30 text-xs" data-del="${i}" type="button">Remove</button>
          </div>
        `).join("")
      : `<div class="text-xs text-amber-100/60">No sources yet.</div>`;

    openModal("Manage Feedback Sources", `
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
    `);

    setTimeout(()=>{
      document.querySelectorAll('[data-del]').forEach(btn=>{
        btn.addEventListener('click', async ()=>{
          const idx = parseInt(btn.getAttribute('data-del'), 10);
          const item = items[idx];
          if(!item?.id) return;
          await fetch("/api/feedback-sources", {
            method: "DELETE",
            headers: {
              "Content-Type": "application/json",
              "x-lecturer-token": token
            },
            body: JSON.stringify({ id: item.id })
          });
          load();
        });
      });
      document.getElementById('srcAddBtn')?.addEventListener('click', async ()=>{
        const label = document.getElementById('srcLabel')?.value?.trim() || "";
        const file = document.getElementById('srcFile')?.value?.trim() || "";
        if(!label || !file) return;
        await fetch("/api/feedback-sources", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-lecturer-token": token
          },
          body: JSON.stringify({ label, file })
        });
        load();
      });
      document.getElementById('srcRefreshBtn')?.addEventListener('click', load);
    }, 0);
  }

  async function load(){
    const resp = await fetch("/api/feedback-sources", {
      headers: { "x-lecturer-token": token }
    });
    const data = await resp.json();
    const items = Array.isArray(data.sources) ? data.sources : [];
    FEEDBACK_SOURCES = items.map(s=>({ label: s.label, file: s.file }));
    renderFeedbackSourceSelect();
    render(items);
  }

  load();
}

// --------- Render: Student feedback ----------
function updateAttendanceLock(){
  if(!attendanceLock) return;
  if(MODE !== "student"){
    attendanceLock.style.display = "none";
    return;
  }
  const today = getTodayKey();
  const day = getAttendanceDay(today);
  const status = day?.[studentId]?.status;
  if(status === "present" || status === "late"){
    attendanceLock.style.display = "none";
    if(startPracticeBtn) startPracticeBtn.disabled = false;
    if(startClosureBtn) startClosureBtn.disabled = false;
    return;
  }
  attendanceLock.style.display = "block";
  attendanceLock.innerHTML = `<strong>Attendance required:</strong> Ask your lecturer for today’s code and mark attendance before practice.
  <div class="flex gap-2 mt-2"><button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" id="attendanceEnterBtn" type="button">Enter code</button></div>`;
  if(startPracticeBtn) startPracticeBtn.disabled = true;
  if(startClosureBtn) startClosureBtn.disabled = true;
}

function openAttendancePrompt(){
  const codeObj = getAttendanceCode();
  openModal("Attendance check", `
    <div class="panel rounded-xl p-3">
      <div class="text-xs text-amber-100/70">Enter the code shown by your lecturer. This is a local check (no backend).</div>
      <input id="attendanceCodeEntry" class="w-full mt-2 rounded-xl bg-black/40 border border-amber-200/20 text-sm px-3 py-2" placeholder="Code" />
      <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs mt-2" id="attendanceSubmitBtn" type="button">Confirm</button>
    </div>
  `);
  setTimeout(()=>{
    document.getElementById("attendanceSubmitBtn")?.addEventListener("click", ()=>{
      const entered = document.getElementById("attendanceCodeEntry")?.value?.trim() || "";
      if(!codeObj.code || entered !== codeObj.code){
        alert("Incorrect code.");
        return;
      }
      const day = getAttendanceDay(getTodayKey());
      day[studentId] = { status:"present", note:"" };
      setAttendanceDay(getTodayKey(), day);
      updateAttendanceLock();
      closeModal();
    });
  }, 0);
}

function renderStudentFeedback(){
  const s = getStudentById(studentId);
  if(!s) return;
  const p = getProfile();
  const displayName = p.name || s.studentName;

  studentLabel.textContent = displayName;

  const F = s.feedback || {};
  feedbackTitle.textContent = F.title || `${s.studentName} - let us build method.`;
  feedbackIntro.textContent = F.intro || "We train the method so pressure cannot steal your marks.";
  if(feedbackMeta){
    const sel = getSelectedFeedbackSource();
    const src = F.sourceLabel || sel?.label || "--";
    const file = F.sourceFile || sel?.file || "--";
    feedbackMeta.textContent = `Source: ${src} · File: ${file}`;
  }
  didRightBox.innerHTML = F.didRightHtml || "<strong>What you did right</strong><br>Effort + structure.";
  hesitatedBox.innerHTML = F.hesitatedHtml || "<strong>Where you hesitated</strong><br>Pressure leads to shortcuts. We fix that.";
  whyBox.innerHTML = F.whyHtml || "<strong>Wizard path</strong><br><span class='kbd'>Domain -> Rule -> Solve -> Check</span>";
  mantraLine.textContent = F.mantra || "Mantra: method > panic.";
}

async function loadRemoteFeedback(){
  try{
    const qs = new URLSearchParams({ student_code: studentId, cycle_id: cycleId || "" });
    const res = await fetch(`/api/feedback-get?${qs.toString()}`);
    if(!res.ok) return;
    const data = await res.json();
    if(data?.feedback){
      const s = getStudentById(studentId);
      if(s){
        s.feedback = {
          title: data.feedback.title || s.feedback?.title,
          intro: data.feedback.intro || s.feedback?.intro,
          didRightHtml: data.feedback.did_right_html || s.feedback?.didRightHtml,
          hesitatedHtml: data.feedback.hesitated_html || s.feedback?.hesitatedHtml,
          whyHtml: data.feedback.why_html || s.feedback?.whyHtml,
          sourceLabel: data.feedback.source_label || s.feedback?.sourceLabel,
          sourceFile: data.feedback.source_file || s.feedback?.sourceFile,
          mantra: s.feedback?.mantra || ""
        };
        renderStudentFeedback();
      }
    }
  } catch {}
}

// --------- Render: Organogram ----------
function buildOrganogramModel(){
  // Minimal, meaningful tree that proves “algebra is the spine”
  // Each node references a topic pack id.
  return [
    {
      branchTitle: "Algebra Core (Spine)",
      nodes: [
        {
          title: "Algebra Core Skills",
          topicId: "algebra_core_pack",
          desc: "Manipulation, factorisation, substitution, solving — the engine behind BOTH papers.",
          onCycle: false
        },
        {
          title: "K-method & Quadratics",
          topicId: "kmethod_pack_01",
          desc: "Factorisation & roots feed into functions, graphs, trig solving, and analytic geometry.",
          onCycle: false
        }
      ]
    },
    {
      branchTitle: "Paper 1 (Functions & Number)",
      nodes: [
        {
          title: "Exponents & Exponential Equations",
          topicId: "exponentials_pack_01",
          desc: "Same algebra moves: rewrite → isolate → solve → check domain.",
          onCycle: false
        },
        {
          title: "Logarithms",
          topicId: "logs_pack_01",
          desc: "Log laws are algebra laws in disguise. One log → exponent form → solve.",
          onCycle: false
        }
      ]
    },
    {
      branchTitle: "Paper 2 (Geometry & Trig)",
      nodes: [
        {
          title: "Algebra inside Trig",
          topicId: "algebra_core_pack",
          desc: "Rearranging, simplifying, factorising, solving — trig proofs & equations live here.",
          onCycle: false
        }
      ]
    }
  ];
}

function isTopicInCycle(topicId){
  const c = getCycleById(cycleId);
  if(!c) return false;
  return (c.packs || []).some(p=>p.topicId === topicId);
}

function renderTree(){
  treeEl.innerHTML = "";

  const model = buildOrganogramModel();
  model.forEach(branch=>{
    const b = document.createElement("div");
    b.className = "branch";

    const h = document.createElement("h4");
    h.textContent = branch.branchTitle;
    b.appendChild(h);

    branch.nodes.forEach(node=>{
      const t = getTopicById(node.topicId);
      if(!t) return;

      const badges = computeBadgesForTopic(node.topicId);

      const card = document.createElement("div");
      card.className = "node";
      card.onclick = ()=> {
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
      right.appendChild(renderBadge(badges.accuracy.label, badges.accuracy.level));
      right.appendChild(renderBadge(badges.stability.label, badges.stability.level));
      right.appendChild(renderBadge(badges.confidence.label, badges.confidence.level));

      top.appendChild(left);
      top.appendChild(right);

      const meta = document.createElement("div");
      meta.className = "nodeMeta";

      const pill = document.createElement("span");
      pill.className = "pillMini";
      pill.textContent = `Pack: ${t.topicTitle}`;

      const pill2 = document.createElement("span");
      pill2.className = "pillMini " + (isTopicInCycle(node.topicId) ? "on" : "");
      pill2.textContent = isTopicInCycle(node.topicId) ? "In current Cycle" : "Not in Cycle";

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
function computeCycleReadiness(){
  const c = getCycleById(cycleId);
  if(!c) return { score:null, label:"—", patterns:"—", advice:"Pick a cycle." };

  // Simple heuristic:
  // - Overall accuracy average across included topic packs
  // - Stability average
  // - Confidence lift average
  // Convert into readiness % and a short label.
  const packs = c.packs || [];
  if(!packs.length) return { score:null, label:"—", patterns:"—", advice:"Cycle has no packs." };

  let accSum=0, accCount=0;
  let stabSum=0, stabCount=0;
  let confSum=0, confCount=0;

  let patternCounts = {};
  const stats = getStats();

  packs.forEach(p=>{
    const b = computeBadgesForTopic(p.topicId);

    if(b.accuracy.pct !== null){ accSum += b.accuracy.pct; accCount++; }
    if(b.stability.score !== null){ stabSum += b.stability.score; stabCount++; }
    if(b.confidence.lift !== null){ confSum += b.confidence.lift; confCount++; }

    // gather patterns
    const t = stats.topics[p.topicId];
    if(t?.errors){
      for(const [k,v] of Object.entries(t.errors)){
        patternCounts[k] = (patternCounts[k] || 0) + v;
      }
    }
  });

  const accAvg = accCount ? (accSum/accCount) : null;
  const stabAvg = stabCount ? (stabSum/stabCount) : null;

  // confidence lift mapped into 0..100 influence: lift 0 = 50, lift 1.5 = 90
  const confAvg = confCount ? (confSum/confCount) : null;
  const confScore = (confAvg===null) ? null : Math.max(0, Math.min(100, Math.round(50 + (confAvg*26.7))));

  let score = null;
  if(accAvg!==null || stabAvg!==null || confScore!==null){
    const parts = [];
    if(accAvg!==null) parts.push(accAvg);
    if(stabAvg!==null) parts.push(stabAvg);
    if(confScore!==null) parts.push(confScore);
    score = Math.round(parts.reduce((a,b)=>a+b,0)/parts.length);
  }

  const label =
    (score===null) ? "—" :
    (score>=80) ? `High (${score}%)` :
    (score>=65) ? `Developing (${score}%)` :
    `Not ready yet (${score}%)`;

  const patternsArr = Object.entries(patternCounts).sort((a,b)=>b[1]-a[1]).slice(0,3);
  const patterns = patternsArr.length ? patternsArr.map(([k,v])=>`${k}:${v}`).join(" | ") : "—";

  const advice =
    (score===null) ? "Start practice inside the cycle packs." :
    (score>=80) ? "You’re close to exam-ready. Next cycle should be harder combos + time pressure." :
    (score>=65) ? "Build stability: repeat same pack until streak improves, then add combo questions." :
    "We go back to core method. Reduce patterns first. One clean method beats 10 rushed tries.";

  return { score, label, patterns, advice, accAvg, stabAvg, confScore };
}

// --------- Error map ----------
function findErrorPattern(key){
  return ERROR_MAP.find(e=>e.key === key);
}
function updateErrorMapVisibility(){
  if(!errorMapPanel) return;
  const prefs = getPrefs();
  const canSee = (MODE === "lecturer") || prefs.shareErrorMap;
  errorMapPanel.classList.toggle("hidden", !canSee);
}
function renderErrorMap(patternKey){
  if(!errorMapBody) return;
  const p = findErrorPattern(patternKey);
  if(!p){
    errorMapBody.textContent = "No error map for this pattern yet.";
    errorMapSteps.innerHTML = "";
    errorMapTools.innerHTML = "";
    return;
  }

  errorMapBody.innerHTML = `<b>${p.label}</b><br>${p.summary}`;
  errorMapSteps.innerHTML = "";
  (p.steps || []).forEach((s, i)=>{
    const div = document.createElement("div");
    div.className = "stepItem";
    div.innerHTML = `<b>Step ${i+1}:</b> ${s}`;
    errorMapSteps.appendChild(div);
  });

  errorMapTools.innerHTML = "";
  (p.toolbox || []).forEach((tKey)=>{
    const t = TOOLBOXES.find(tb=>tb.key===tKey);
    if(!t) return;
    const div = document.createElement("div");
    div.className = "toolItem";
    div.innerHTML = `<b>${t.name}</b><br>${t.use}<br><span class="mono">${t.formula}</span>`;
    errorMapTools.appendChild(div);
  });
}

// --------- Analysis ingest + display ----------
let analysisStaging = [];

function normalizeAnalysisItem(item){
  return {
    studentId: item.studentId || studentId,
    cycleId: item.cycleId || cycleId,
    questionId: item.questionId || "",
    analysis: item.analysis || "",
    score: (item.score ?? null),
    tags: item.tags || [],
    visible: (item.visible ?? false),
    ts: item.ts || new Date().toISOString()
  };
}

function renderAnalysisList(){
  if(!analysisList) return;
  const all = getAnalysisAll().filter(a=>a.studentId === studentId);
  if(!all.length){
    analysisList.innerHTML = "<div class=\"text-xs\">No analysis stored for this student yet. See AI_PIPELINE.md for prompt guidance and analysis standards.</div>";
    return;
  }
  analysisList.innerHTML = "";
  all.slice().reverse().forEach((a, idx)=>{
    const div = document.createElement("div");
    div.className = "panel rounded-xl p-3 mb-2";
    div.innerHTML = `<div class="text-xs text-amber-100/60">${a.ts} | Q: ${a.questionId || "--"} | Score: ${a.score ?? "--"}</div>` +
      `<div class="text-sm mt-1">${a.analysis}</div>` +
      `<div class="text-xs text-amber-100/60 mt-2">Tags: ${(a.tags || []).join(", ") || "--"}</div>`;
    analysisList.appendChild(div);
  });
}

function renderLatestAnalysis(){
  if(!analysisLatest) return;
  const all = getAnalysisAll().filter(a=>a.studentId === studentId);
  const visible = (MODE === "lecturer") ? all : all.filter(a=>a.visible);
  if(!visible.length){
    analysisLatest.textContent = "No analysis yet.";
    return;
  }
  const a = visible[visible.length - 1];
  analysisLatest.innerHTML = `<b>Latest:</b> ${a.analysis} <span class="text-xs text-amber-100/60">(Score: ${a.score ?? "--"})</span>`;
}

async function loadAnalysisFromLink(url){
  const res = await fetch(url, { cache: "no-store" });
  if(!res.ok) throw new Error("Failed to load analysis link.");
  const data = await res.json();
  return Array.isArray(data) ? data : [data];
}

function parseAnalysisText(text){
  const data = safeJSONParse(text, null);
  if(!data) throw new Error("Invalid JSON.");
  return Array.isArray(data) ? data : [data];
}

function getTopPatternsForCycle(cycle, limit=3){
  const stats = getStats();
  const counts = {};
  (cycle?.packs || []).forEach(p=>{
    const t = stats.topics[p.topicId];
    if(!t?.errors) return;
    for(const [k,v] of Object.entries(t.errors)){
      counts[k] = (counts[k] || 0) + v;
    }
  });
  return Object.entries(counts)
    .sort((a,b)=>b[1]-a[1])
    .slice(0, limit);
}

function generateNextCyclePreview(){
  const c = getCycleById(cycleId);
  if(!c){
    nextCycleBox.innerHTML = "<strong>Next cycle draft:</strong><br>Pick a cycle first.";
    return;
  }

  const readiness = computeCycleReadiness();
  const top = getTopPatternsForCycle(c, 3);
  const focus = top.length ? top.map(([k,v])=>`${k} (${v})`).join(", ") : "No pattern data yet";

  let difficulty = "Hold level and repeat clean method.";
  if(readiness.score !== null){
    if(readiness.score >= 80) difficulty = "Increase difficulty: add combos + time pressure.";
    else if(readiness.score >= 65) difficulty = "Slight increase: add 1 mixed-step question per pack.";
  }

  nextCycleBox.innerHTML =
    `<strong>Next cycle draft</strong><br>` +
    `Focus patterns: <span class="mono">${focus}</span><br>` +
    `Difficulty: ${difficulty}<br>` +
    `Packs: ${(c.packs || []).map(p=>p.topicId).join(", ") || "—"}`;
}

function renderCycleClosure(){
  if(!cycleClosureBox) return;
  const closure = getTopicById("cycle_closure_100");
  if(!closure){
    cycleClosureBox.innerHTML = "Cycle closure pack not found.";
    return;
  }
  cycleClosureBox.innerHTML = "";
  (closure.questions || []).forEach((q, idx)=>{
    const div = document.createElement("div");
    div.className = "qCard";
    const order = (q.defaultOrder || []).join(" -> ");
    div.innerHTML = `<div class="qTitle">Q${idx+1} (${q.marks} marks): ${q.problem}</div>` +
      `<div class="mono">Order: ${order}</div>`;
    cycleClosureBox.appendChild(div);
  });
}
function renderCycle(){
  cycleGrid.innerHTML = "";
  if(nextCycleBox) nextCycleBox.innerHTML = "";
  const c = getCycleById(cycleId);
  if(!c){
    cycleGrid.innerHTML = `<div class="mono">No cycle loaded.</div>`;
    return;
  }

  (c.packs || []).forEach(p=>{
    const t = getTopicById(p.topicId);
    if(!t) return;

    const b = computeBadgesForTopic(p.topicId);

    const card = document.createElement("div");
    card.className = "cycleCard";

    const h = document.createElement("h4");
    h.textContent = `${t.topicTitle}`;

    const desc = document.createElement("div");
    desc.className = "mono";
    desc.textContent = p.goal || "Goal: accuracy + stability + confidence lift";

    const badgeRow = document.createElement("div");
    badgeRow.className = "badgeRow";
    badgeRow.appendChild(renderBadge(b.accuracy.label, b.accuracy.level));
    badgeRow.appendChild(renderBadge(b.stability.label, b.stability.level));
    badgeRow.appendChild(renderBadge(b.confidence.label, b.confidence.level));

    const open = document.createElement("button");
    open.type="button";
    open.className="btn";
    open.textContent="Open pack";
    open.onclick = ()=>{
      openPack(p.topicId);
      setView("pack");
    };

    card.appendChild(h);
    card.appendChild(desc);
    card.appendChild(badgeRow);
    card.appendChild(open);

    cycleGrid.appendChild(card);
  });

  const r = computeCycleReadiness();
  readinessLabel.textContent = r.label;
  patternLabel.textContent = r.patterns;
  if(readinessBig) readinessBig.textContent = r.label;
  cycleAdvice.innerHTML = `<strong>Cycle advice:</strong><br>${r.advice}`;
  renderDashboard();
  renderCycleClosure();
}

// --------- Pack/Wizard load ----------
function renderStepbar(topic){
  stepbar.innerHTML = "";
  topic.questions.forEach((q, idx)=>{
    const b = document.createElement("button");
    b.type="button";
    b.className = "pill" + (idx===currentQuestionIndex ? " active" : "");
    b.textContent = q.id;
    b.onclick = ()=>{
      currentQuestionIndex = idx;
      loadQuestion();
    };
    stepbar.appendChild(b);
  });
}

function loadConfidence(topicId, qid){
  const stats = getStats();
  const t = stats.topics[topicId];
  const item = t?.conf?.[qid];
  const arrB = item?.before || [];
  const arrA = item?.after || [];

  const draft = loadConfDraft(topicId, qid);
  const lastB = (draft?.before ?? (arrB.length ? arrB[arrB.length-1] : 5));
  const lastA = (draft?.after ?? (arrA.length ? arrA[arrA.length-1] : 5));

  confBefore.value = lastB;
  confAfter.value = lastA;
  confBeforeVal.textContent = String(lastB);
  confAfterVal.textContent = String(lastA);
}

function loadCbtToUI(topicId, qid){
  const note = loadCbt(topicId, qid);
  cbtThought.value = note.thought || "";
  cbtEvidence.value = note.evidence || "";
  cbtReframe.value = note.reframe || "";
  cbtNext.value = note.next || "";
}

function openPack(topicId){
  currentPackId = topicId;
  currentQuestionIndex = 0;

  const topic = getTopicById(currentPackId);
  if(!topic) return;

  packLabel.textContent = topic.topicTitle;
  renderPackBadges();
  renderStreak();
  renderDashboard();
  renderStepbar(topic);
  loadQuestion();

  globalHint.innerHTML =
    `<span class="kbd">Algebra is the spine</span> - this pack is one branch. Master it and other branches get easier.`;
}

function renderPackBadges(){
  packBadges.innerHTML = "";
  if(!currentPackId){
    packBadges.innerHTML = `<span class="mono">--</span>`;
    return;
  }

  const b = computeBadgesForTopic(currentPackId);
  packBadges.appendChild(renderBadge(b.accuracy.label, b.accuracy.level));
  packBadges.appendChild(renderBadge(b.stability.label, b.stability.level));
  packBadges.appendChild(renderBadge(b.confidence.label, b.confidence.level));

  packPattern.textContent = mostCommonPattern(currentPackId);
}

function renderStreak(){
  const stats = getStats();
  streakLabel.textContent = (stats.streak === null || typeof stats.streak === "undefined") ? "--" : String(stats.streak);
}

function loadQuestion(){
  const topic = getTopicById(currentPackId);
  if(!topic) {
    statusBox.className="status";
    statusBox.textContent = "Pick a pack from Dashboard or Cycle first.";
    return;
  }

  updateInputUI();
  setupDropZonesOnce();

  bankEl.innerHTML = "";
  pathEl.innerHTML = "";

  const q = topic.questions[currentQuestionIndex];

  problemEl.innerHTML = q.problem;
  domainHintEl.innerHTML = `<span class="mono">Domain hint:</span> ${q.domain}`;

  // shuffle steps in bank
  seededShuffle([...q.steps], `${topic.topicId}_${q.id}`).forEach(s => bankEl.appendChild(makeCard(s)));

  loadConfidence(topic.topicId, q.id);
  loadCbtToUI(topic.topicId, q.id);
  renderErrorMap(q.patternKey);

  statusBox.className="status";
  statusBox.textContent = `Question ${q.id} loaded. Build your order. ✅`;

  renderStepbar(topic);
  refreshIndices();
}

// --------- Check / Reveal / Save lecturer order ----------
function autoCbtNudge(){
  if(!cbtThought.value.trim()) cbtThought.value = "I feel pressure and want to rush.";
  if(!cbtEvidence.value.trim()) cbtEvidence.value = "FOR: I’ve made mistakes under stress. AGAINST: I improve with steps.";
  if(!cbtReframe.value.trim()) cbtReframe.value = "This is method-order, not intelligence. Follow the path.";
  if(!cbtNext.value.trim()) cbtNext.value = "Domain → One rule → Solve → Check.";
}

function explainOrder(q, order){
  const map = {}; q.steps.forEach(s => map[s.k] = s.t);
  return order.map((k,i)=>`${i+1}. ${map[k] || `[${k}]`}`).join("\n");
}

function checkOrder(){
  const topic = getTopicById(currentPackId);
  if(!topic) return;

  const q = topic.questions[currentQuestionIndex];
  const user = currentPathKeys();
  const correct = getCorrectOrder(topic.topicId, q);

  const confB = parseInt(confBefore.value,10);
  const confA = parseInt(confAfter.value,10);

  if(user.length === 0){
    statusBox.className="status bad";
    statusBox.textContent="Put at least one step in Answer Path 🙂";
    return;
  }

  const exact = (user.length === correct.length) && user.every((k,i)=>k===correct[i]);

  if(exact){
    statusBox.className="status good";
    statusBox.innerHTML = `<strong style="color:var(--leaf)">Perfect ✅</strong> Answer: <span class="mono">${q.answer}</span>`;
    recordAttempt(topic.topicId, q.id, true, confB, confA, null);
    renderPackBadges();
    renderStreak();
  renderDashboard();
    renderTree();
    renderCycle();
    return;
  }

  // wrong: record most likely pattern for this question (from JSON)
  const pat = q.patternKey || "method_rush";
  statusBox.className="status bad";
  statusBox.innerHTML = `<strong style="color:var(--gold)">Not exact yet.</strong> CBT reset + rebuild.`;
  autoCbtNudge();
  recordAttempt(topic.topicId, q.id, false, confB, confA, pat);
  renderErrorMap(pat);

  renderPackBadges();
    renderStreak();
  renderDashboard();
  renderTree();
  renderCycle();
}

function reveal(){
  const topic = getTopicById(currentPackId);
  if(!topic) return;

  const q = topic.questions[currentQuestionIndex];
  const correct = getCorrectOrder(topic.topicId, q);
  const text = explainOrder(q, correct);

  statusBox.className="status";
  statusBox.innerHTML =
    `<strong>Correct order:</strong>` +
    `<pre class="problem" style="margin-top:10px;">${text.replace(/</g,"&lt;")}</pre>` +
    `<div class="mono" style="margin-top:8px;">Final answer: ${q.answer}</div>`;
}

function saveLecturerOrder(){
  const topic = getTopicById(currentPackId);
  if(!topic) return;

  const q = topic.questions[currentQuestionIndex];
  const keys = currentPathKeys();
  const allKeys = q.steps.map(s=>s.k);
  const set = new Set(keys);

  const ok = (keys.length===allKeys.length) && (set.size===keys.length) && allKeys.every(k=>set.has(k));
  if(!ok){
    statusBox.className="status bad";
    statusBox.innerHTML="Save failed. Path must contain <strong>all</strong> steps exactly once.";
    return;
  }

  saveCorrectOrder(topic.topicId, q, keys);
  statusBox.className="status good";
  statusBox.innerHTML=`<strong style="color:var(--leaf)">Saved ✅</strong> Lecturer order stored.`;
}

// --------- CBT actions ----------
function cbtReset(){
  statusBox.className="status";
  statusBox.innerHTML = `<strong>CBT reset ✅</strong> Next step only: <span class="kbd">DOMAIN</span>.`;
  autoCbtNudge();
}
function saveCbtNow(){
  const topic = getTopicById(currentPackId);
  if(!topic) return;

  const q = topic.questions[currentQuestionIndex];
  saveCbt(topic.topicId, q.id, {
    thought: cbtThought.value.trim(),
    evidence: cbtEvidence.value.trim(),
    reframe: cbtReframe.value.trim(),
    next: cbtNext.value.trim(),
    ts: new Date().toISOString()
  });

  statusBox.className="status good";
  statusBox.innerHTML = `<strong style="color:var(--leaf)">CBT saved ✅</strong>`;
}
function clearCbt(){
  cbtThought.value=""; cbtEvidence.value=""; cbtReframe.value=""; cbtNext.value="";
}

// --------- Export ----------
function exportProgress(){
  const s = getStudentById(studentId);
  const stats = getStats();

  const lines = [];
  lines.push(`${s?.studentName || "Student"} — NSC Wizard Export`);
  lines.push(`Date: ${new Date().toLocaleString()}`);
  lines.push(`Cycle: ${cycleId || "—"} | Mode: ${MODE} | Input: ${INPUT}`);
  lines.push("");

  // Export per topic in current cycle first
  const c = getCycleById(cycleId);
  const topicIds = c?.packs?.map(p=>p.topicId) || TOPICS.map(t=>t.topicId);

  topicIds.forEach(tid=>{
    const t = getTopicById(tid);
    if(!t) return;
    const b = computeBadgesForTopic(tid);
    lines.push(`== ${t.topicTitle} ==`);
    lines.push(`${b.accuracy.label} | ${b.stability.label} | ${b.confidence.label}`);
    lines.push(`Top pattern: ${mostCommonPattern(tid)}`);

    const topicStats = stats.topics[tid];
    if(topicStats){
      Object.keys(topicStats.attempts).forEach(qid=>{
        const a = topicStats.attempts[qid] || 0;
        const c = topicStats.correct[qid] || 0;
        const acc = a ? Math.round((c/a)*100) : 0;
        lines.push(`- ${qid}: attempts ${a}, correct ${c}, acc ${a?acc+"%":"—"}`);
      });
    } else {
      lines.push("- (no attempts yet)");
    }
    lines.push("");
  });

  const out = lines.join("\n");
  if(navigator.clipboard?.writeText){
    navigator.clipboard.writeText(out)
      .then(()=>alert("Export copied to clipboard ✅"))
      .catch(()=>prompt("Copy export:", out));
  } else {
    prompt("Copy export:", out);
  }
}

// --------- Populate selects ----------
function fillStudentSelect(){
  studentSelect.innerHTML = "";
  STUDENTS.forEach(s=>{
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = s.studentName;
    studentSelect.appendChild(opt);
  });
  studentSelect.value = studentId;
}

function fillCycleSelect(){
  cycleSelect.innerHTML = "";
  CYCLES.forEach(c=>{
    const opt = document.createElement("option");
    opt.value = c.cycleId;
    opt.textContent = c.name;
    cycleSelect.appendChild(opt);
  });
  cycleSelect.value = cycleId;
}

// --------- Load all data ----------
async function loadAllData(){
  const studentFiles = ["rorisang_chaka","mamello","neo_modise","neo_magadlela","boitumelo","eric","katlego_dlamini","katleho_lebeko","keletso_thulo","picachu","rea","rethabile_betha","sibusiso","siya"];
  const topicFiles = ["algebra_core_pack","logs_pack_01","kmethod_pack_01","exponentials_pack_01","cycle_closure_100"];
  const cycleFiles = ["cycle_demo_v1"];

  async function loadList(kind, files, basePath){
    const out = [];
    for(const f of files){
      const path = `${basePath}${f}.json`;
      try{
        out.push(await fetchJSON(path));
      } catch(e){
        console.error(`❌ ${kind} load failed:`, path, e);
        throw e;
      }
    }
    return out;
  }

  STUDENTS = await loadList("Student", studentFiles, "./data/students/");
  TOPICS = await loadList("Topic", topicFiles, "./data/topics/algebraic_equations/");
  CYCLES = await loadList("Cycle", cycleFiles, "./data/cycles/");
  ERROR_MAP = await fetchJSON("./data/error_map.json");
  TOOLBOXES = await fetchJSON("./data/toolbox_library.json");
  LESSONS = await fetchJSON("./data/lesson_bank.json");
  TASKS = await fetchJSON("./data/tasks_bank.json");
  FEEDBACK_SOURCES = await fetchJSON("./data/feedback_sources.json");
}


// --------- URL init ----------
function initFromURL(){
  studentId = qparam("student") || getActiveStudent() || "";
  cycleId = qparam("cycle") || "cycle_demo_v1";

  // lecturer view: same url + &lecturer=1
  if(qparam("lecturer") === "1"){
    // don’t force prompt on load (annoying). Let them click Lecturer button.
    // but we can hint:
    globalHint.innerHTML = `Lecturer flag detected in URL. Click <span class="kbd">Lecturer</span> to unlock.`;
  }

  // pack direct open
  const topic = qparam("topic");
  if(topic){
    currentPackId = topic;
    setView("practice");
  } else {
    setView("dashboard");
  }
}

function ensureAccess(){
  if(studentId){
    setActiveStudent(studentId);
    return Promise.resolve();
  }

  return new Promise((resolve)=>{
    if(splash) splash.style.display = "none";
    MODAL_LOCKED = true;
    if(modalCloseBtn) modalCloseBtn.classList.add("hidden");
    const studentOptions = STUDENTS.map(s=>`<option value="${s.id}">${s.studentName}</option>`).join("");
    openModal("Welcome", `
      <div class="panel rounded-xl p-3">
        <div class="text-sm font-semibold">Choose your role</div>
        <div class="text-xs text-amber-100/70 mt-2">This keeps student data private. Select your name to continue.</div>
        <div class="text-xs text-amber-100/60 mt-2">If you want an explicit login screen instead of the modal, say the word and I’ll convert it.</div>
      </div>
      <div class="panel rounded-xl p-3 mt-3">
        <div class="text-xs text-amber-100/60">Student</div>
        <select id="accessStudentSelect" class="w-full rounded-xl bg-black/40 border border-amber-200/20 text-xs px-3 py-2 mt-2">
          <option value="">Select your name...</option>
          ${studentOptions}
        </select>
        <label class="text-xs text-amber-100/60 mt-2 flex items-center gap-2">
          <input id="accessRemember" type="checkbox" ${getRememberChoice() ? "checked" : ""}> Remember me
        </label>
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs mt-2" id="accessStudentBtn" type="button">Continue as Student</button>
      </div>
      <div class="panel rounded-xl p-3 mt-3">
        <div class="text-xs text-amber-100/60">Lecturer</div>
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs mt-2" id="accessLecturerBtn" type="button">Lecturer Sign In</button>
      </div>
    `);

    setTimeout(()=>{
      const studentSelect = document.getElementById("accessStudentSelect");
      const rememberChk = document.getElementById("accessRemember");
      document.getElementById("accessStudentBtn")?.addEventListener("click", ()=>{
        const chosen = studentSelect?.value || "";
        if(!chosen) return;
        setRememberChoice(rememberChk?.checked !== false);
        studentId = chosen;
        setActiveStudent(studentId);
        setMode("student");
        MODAL_LOCKED = false;
        if(modalCloseBtn) modalCloseBtn.classList.remove("hidden");
        closeModal();
        resolve();
      });

      document.getElementById("accessLecturerBtn")?.addEventListener("click", async ()=>{
        const ok = await requestLecturerAccess();
        if(!ok) return;
        setMode("lecturer");
        if(!studentSelect?.value){
          studentSelect.value = STUDENTS[0]?.id || "";
        }
        setRememberChoice(rememberChk?.checked !== false);
        studentId = studentSelect.value;
        if(studentId) setActiveStudent(studentId);
        MODAL_LOCKED = false;
        if(modalCloseBtn) modalCloseBtn.classList.remove("hidden");
        closeModal();
        resolve();
      });
    }, 0);
  });
}

// --------- Global header labels ----------
function renderTopLabels(){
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
function renderDashboard(){
  const r = computeCycleReadiness();
  if(dashAccuracy) dashAccuracy.textContent = (r.accAvg===null) ? "--" : `${Math.round(r.accAvg)}%`;
  if(dashStability) dashStability.textContent = (r.stabAvg===null) ? "--" : `${Math.round(r.stabAvg)}`;
  if(dashConfidence) dashConfidence.textContent = (r.confScore===null) ? "--" : `${Math.round(r.confScore)}`;
}


// --------- Splash ----------
async function runSplash(){
  if(!splash) return;
  splash.style.display = "flex";
  const seconds = 3;
  const totalMs = seconds * 1000;
  const messages = [
    "Loading calm steps...",
    "Warming up your method...",
    "Aligning order and focus..."
  ];

  const splashMessage = $("splashMessage");
  const splashBarFill = $("splashBarFill");
  const start = Date.now();
  let idx = 0;

  if(splashSecondsEl) splashSecondsEl.textContent = `${seconds}s`;
  if(splashMessage) splashMessage.textContent = messages[0];

  const interval = setInterval(()=>{
    idx = (idx + 1) % messages.length;
    if(splashMessage) splashMessage.textContent = messages[idx];
    const elapsed = Date.now() - start;
    const pct = Math.min(100, Math.round((elapsed / totalMs) * 100));
    if(splashBarFill) splashBarFill.style.width = `${pct}%`;
    if(splashSecondsEl){
      const remain = Math.max(0, seconds - Math.floor(elapsed / 1000));
      splashSecondsEl.textContent = `${remain}s`;
    }
  }, 900);

  await sleep(totalMs);
  clearInterval(interval);
  splash.classList.add("splashFade");
  await sleep(600);
  splash.style.display = "none";
}

// --------- Wire events ----------
function wireUI(){
  if(menuBtn) menuBtn.addEventListener("click", openMenu);
  if(menuCloseBtn) menuCloseBtn.addEventListener("click", ()=>animateClose(menuCloseBtn, closeMenu));
  if(menuScrim) menuScrim.addEventListener("click", closeMenu);

  if(navStartBtn) navStartBtn.addEventListener("click", ()=>{ setView("dashboard"); closeMenu(); });
  if(navPracticeBtn) navPracticeBtn.addEventListener("click", ()=>{ setView("practice"); closeMenu(); });
  if(navReviewBtn) navReviewBtn.addEventListener("click", ()=>{ setView("review"); closeMenu(); });
  if(navOrgBtn) navOrgBtn.addEventListener("click", ()=>{ setView("org"); closeMenu(); });
  if(navCycleBtn) navCycleBtn.addEventListener("click", ()=>{ setView("cycle"); closeMenu(); });

  if(startPracticeBtn) startPracticeBtn.addEventListener("click", ()=>{
if(!currentPackId){
      const c = getCycleById(cycleId);
      const first = c?.packs?.[0]?.topicId;
      if(first) openPack(first);
    }
    setView("practice");
  });
  if(startClosureBtn) startClosureBtn.addEventListener("click", ()=>{
    openPack("cycle_closure_100");
    setView("practice");
  });

  if(focusExitBtn){
    focusExitBtn.addEventListener("click", ()=>{
      const prefs = getPrefs();
      prefs.focus = false;
      setPrefs(prefs);
      document.body.classList.remove("focus-on");
      document.body.classList.add("focus-off");
    });
  }

  if(focusReviewBtn){
    focusReviewBtn.addEventListener("click", ()=> setView("review"));
  }

  if(focusToggleBtn){
    focusToggleBtn.addEventListener("click", ()=>{
      const prefs = getPrefs();
      prefs.focus = !prefs.focus;
      setPrefs(prefs);
      document.body.classList.toggle("focus-on", prefs.focus);
      document.body.classList.toggle("focus-off", !prefs.focus);
      if(prefs.focus) setView("practice");
      closeMenu();
    });
  }

  if(errorMapShare){
    errorMapShare.addEventListener("change", ()=>{
      const prefs = getPrefs();
      prefs.shareErrorMap = !!errorMapShare.checked;
      setPrefs(prefs);
      updateErrorMapVisibility();
    });
  }

  if(analysisLoadBtn){
    analysisLoadBtn.addEventListener("click", async ()=>{
      try{
        if(analysisLink?.value){
          analysisStaging = (await loadAnalysisFromLink(analysisLink.value.trim())).map(normalizeAnalysisItem);
        } else if(analysisFile?.files?.length){
          const text = await analysisFile.files[0].text();
          analysisStaging = parseAnalysisText(text).map(normalizeAnalysisItem);
        } else if(analysisText?.value?.trim()){
          analysisStaging = parseAnalysisText(analysisText.value.trim()).map(normalizeAnalysisItem);
        } else {
          alert("Provide analysis JSON, file, or link.");
          return;
        }
        analysisList.innerHTML = `<div class="text-xs">Loaded ${analysisStaging.length} analysis item(s). Click Save analysis to store.</div>`;
      } catch(e){
        alert("Failed to load analysis: " + e.message);
      }
    });
  }

  if(analysisSaveBtn){
    analysisSaveBtn.addEventListener("click", ()=>{
      if(!analysisStaging.length){
        alert("Nothing loaded yet.");
        return;
      }
      addAnalysisItems(analysisStaging);
      const token = getLecturerToken();
      if(token){
        fetch("/api/analysis-ingest", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-lecturer-token": token
          },
          body: JSON.stringify({ items: analysisStaging })
        }).catch(()=>{});
      }
      analysisStaging = [];
      renderAnalysisList();
      renderLatestAnalysis();
  renderSuggestedTasks();
  renderLessonBank();
    });
  }

  toggleModeBtn.addEventListener("click", async ()=>{
    if(MODE==="student"){
      const ok = await requestLecturerAccess();
      if(ok) setMode("lecturer");
    } else {
      setMode("student");
    }
  });

  exportBtn.addEventListener("click", exportProgress);

  if(archiveFeedbackBtn){
    archiveFeedbackBtn.addEventListener("click", async ()=>{
      const s = getStudentById(studentId);
      const F = s?.feedback || {};
      try{
        await saveFeedbackArchiveRemote({
          ts: new Date().toISOString(),
          studentId,
          title: F.title || "",
          intro: F.intro || "",
          didRightHtml: F.didRightHtml || "",
          hesitatedHtml: F.hesitatedHtml || "",
          whyHtml: F.whyHtml || "",
          sourceLabel: F.sourceLabel || "",
          sourceFile: F.sourceFile || ""
        });
        alert("Feedback archived.");
      } catch {
        alert("Archive failed. Check server connection.");
      }
    });
  }

  if(viewArchiveBtn){
    viewArchiveBtn.addEventListener("click", async ()=>{
      try{
        const list = await loadFeedbackArchiveRemote(studentId);
        if(!list.length){
          openModal("Feedback archive", "No archived feedback yet.");
          return;
        }
        const html = list.map(item=>{
          const ts = item.created_at || item.ts || "";
          const title = item.title || "";
          const intro = item.intro || "";
          return `<div class="panel rounded-xl p-3"><div class="text-xs text-amber-100/60">${ts}</div><div class="text-sm font-semibold">${title}</div><div class="text-xs text-amber-100/70">${intro}</div></div>`;
        }).join("");
        openModal("Feedback archive", html);
      } catch {
        openModal("Feedback archive", "Archive load failed.");
      }
    });
  }

  if(quoteInfoBtn) quoteInfoBtn.addEventListener('click', openTeacherDesk);
  if(menuTeacherBtn) menuTeacherBtn.addEventListener('click', ()=>{ openTeacherDesk(); closeMenu(); });
  if(menuProfileBtn) menuProfileBtn.addEventListener('click', ()=>{ openProfile(); closeMenu(); });
  if(profileBtn) profileBtn.addEventListener('click', openProfile);
  if(menuTutorialBtn) menuTutorialBtn.addEventListener('click', ()=>{ openTutorial(); closeMenu(); });
  if(modalCloseBtn) modalCloseBtn.addEventListener('click', ()=>animateClose(modalCloseBtn, closeModal));
  if(modalOverlay) modalOverlay.addEventListener('click', (e)=>{ if(e.target?.classList.contains('modalScrim')) closeModal(); });


  studentSelect.addEventListener("change", ()=>{
    studentId = studentSelect.value;
    INPUT = getInputMode();
    updateInputUI();
    renderStudentFeedback();
    updateAttendanceLock();
    renderTree();
    renderCycle();
    renderTopLabels();
    renderAnalysisList();
    renderFeedbackSourceSelect();
    loadRemoteFeedback();
    renderImportList();
    renderAssessmentBank();
    if(currentPackId) openPack(currentPackId);
  });

  cycleSelect.addEventListener("change", ()=>{
    cycleId = cycleSelect.value;
    renderTree();
    renderCycle();
    renderTopLabels();
  });

  if(createCycleBtn){
    createCycleBtn.addEventListener("click", generateNextCyclePreview);
  }

  if(lessonFilter){
    lessonFilter.addEventListener("change", renderLessonBank);
  }


  confBefore.addEventListener("input", ()=>{
    confBeforeVal.textContent = confBefore.value;
    if(currentPackId){
      const topic = getTopicById(currentPackId);
      const q = topic?.questions?.[currentQuestionIndex];
      if(q) saveConfDraft(topic.topicId, q.id, parseInt(confBefore.value,10), parseInt(confAfter.value,10));
    }
  });
  confAfter.addEventListener("input", ()=>{
    confAfterVal.textContent = confAfter.value;
    if(currentPackId){
      const topic = getTopicById(currentPackId);
      const q = topic?.questions?.[currentQuestionIndex];
      if(q) saveConfDraft(topic.topicId, q.id, parseInt(confBefore.value,10), parseInt(confAfter.value,10));
    }
  });

  checkBtn.addEventListener("click", checkOrder);
  revealBtn.addEventListener("click", reveal);
  saveOrderBtn.addEventListener("click", saveLecturerOrder);
  resetQBtn.addEventListener("click", loadQuestion);
  cbtResetBtn.addEventListener("click", cbtReset);

  saveCbtBtn.addEventListener("click", saveCbtNow);
  clearCbtBtn.addEventListener("click", clearCbt);

  if(suggestedTasksList){
    suggestedTasksList.addEventListener("click", (e)=>{
      const assignId = e.target?.dataset?.taskAssign;
      const doneId = e.target?.dataset?.taskDone;
      if(assignId){
        setTaskAssigned(assignId, true);
        renderSuggestedTasks();
      }
      if(doneId){
        setTaskDone(doneId, true);
        renderSuggestedTasks();
      }
    });
  }

  if(attendanceDate){
    attendanceDate.addEventListener("change", renderAttendance);
  }
  if(attendanceAllPresentBtn){
    attendanceAllPresentBtn.addEventListener("click", ()=>{
      if(!attendanceDate?.value) return;
      const day = getAttendanceDay(attendanceDate.value);
      STUDENTS.forEach(s=>{ day[s.id] = { status:"present", note: day[s.id]?.note || "" }; });
      setAttendanceDay(attendanceDate.value, day);
      renderAttendance();
    });
  }
  if(attendanceClearBtn){
    attendanceClearBtn.addEventListener("click", ()=>{
      if(!attendanceDate?.value) return;
      setAttendanceDay(attendanceDate.value, {});
      renderAttendance();
    });
  }

  if(pdfImportSaveBtn){
    pdfImportSaveBtn.addEventListener("click", ()=>{
      const type = pdfType?.value || "lesson";
      const item = {
        id: `import_${Date.now()}`,
        type,
        title: pdfTitle?.value?.trim() || "Untitled",
        topic: pdfTopic?.value?.trim() || "General",
        source: pdfSource?.value?.trim() || (pdfFile?.files?.[0]?.name || "PDF"),
        pages: pdfPages?.value?.trim() || "--",
        extract: pdfExtract?.value?.trim() || "",
        fileName: pdfFile?.files?.[0]?.name || "",
        fileSize: pdfFile?.files?.[0]?.size || 0,
        ts: new Date().toISOString()
      };
      addImport(item);
      if(type === "lesson"){
        const locals = getLocalLessons();
        locals.unshift({
          id: item.id,
          category: item.topic,
          title: item.title,
          summary: item.source + " p." + item.pages,
          steps: item.extract ? [item.extract] : [],
          practice: []
        });
        setLocalLessons(locals);
        renderLessonBank();
      } else {
        const locals = getLocalAssessments();
        item.templates = generateAssessmentTemplates(item.extract);
        locals.unshift(item);
        setLocalAssessments(locals);
        renderAssessmentBank();
      }
      renderImportList();
    });
  }

  if(pdfImportClearBtn){
    pdfImportClearBtn.addEventListener("click", ()=>{
      if(pdfFile) pdfFile.value = "";
      if(pdfSource) pdfSource.value = "";
      if(pdfPages) pdfPages.value = "";
      if(pdfTitle) pdfTitle.value = "";
      if(pdfTopic) pdfTopic.value = "";
      if(pdfExtract) pdfExtract.value = "";
    });
  }

  if(attendanceList){
    attendanceList.addEventListener("click", (e)=>{
      if(e.target?.id === "attendanceCodeSaveBtn"){
        const val = document.getElementById("attendanceCodeInput")?.value?.trim() || "";
        setAttendanceCode(val);
        alert("Attendance code saved.");
      }
    });
    attendanceList.addEventListener("change", (e)=>{
      const statusId = e.target?.dataset?.attendanceStatus;
      const noteId = e.target?.dataset?.attendanceNote;
      if(!attendanceDate?.value) return;
      const day = getAttendanceDay(attendanceDate.value);
      if(statusId){
        day[statusId] = day[statusId] || { status:"absent", note:"" };
        day[statusId].status = e.target.value;
      }
      if(noteId){
        day[noteId] = day[noteId] || { status:"absent", note:"" };
        day[noteId].note = e.target.value;
      }
      setAttendanceDay(attendanceDate.value, day);
    });
  }

  if(applyFeedbackSourceBtn){
    applyFeedbackSourceBtn.addEventListener("click", ()=>{
      const idx = parseInt(feedbackSourceSelect?.value || "-1", 10);
      if(idx < 0 || !FEEDBACK_SOURCES[idx]) return;
      const src = { index: idx, label: FEEDBACK_SOURCES[idx].label, file: FEEDBACK_SOURCES[idx].file };
      setSelectedFeedbackSource(src);
      const s = getStudentById(studentId);
      if(s && s.feedback){
        s.feedback.sourceLabel = src.label;
        s.feedback.sourceFile = src.file;
      }
      renderStudentFeedback();
      alert("Feedback source applied.");
    });
  }

  if(manageFeedbackSourcesBtn){
    manageFeedbackSourcesBtn.addEventListener("click", openFeedbackSourcesManager);
  }

  if(attendanceLock){
    attendanceLock.addEventListener("click", (e)=>{
      if(e.target?.id === "attendanceEnterBtn"){
        openAttendancePrompt();
      }
    });
  }

  if(scrollTopBtn){
    const onScroll = ()=>{
      scrollTopBtn.classList.toggle("hidden", window.scrollY < 500);
    };
    window.addEventListener("scroll", onScroll);
    onScroll();
    scrollTopBtn.addEventListener("click", ()=>{
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  if(whatsappBtn){
    const digits = (WHATSAPP_NUMBER || "").replace(/\D/g, "");
    if(digits && digits !== "REPLACE_ME"){
      whatsappBtn.href = `https://wa.me/${digits}`;
    } else {
      whatsappBtn.href = "#";
      whatsappBtn.title = "Set WHATSAPP_NUMBER in app.js";
    }
  }
}


// --------- Boot ----------
async function boot(){
  setupErrorHandlers();
  initFromURL();
  try{
    await loadAllData();
  } catch (err){
    showError("Data load failed", err?.message || "One or more data files could not be loaded.", "loadAllData", err?.stack);
    if(splash) splash.style.display = "none";
    return;
  }
  await ensureAccess();

  if(!getStudentById(studentId)) studentId = STUDENTS[0].id;
  if(!getCycleById(cycleId)) cycleId = CYCLES[0].cycleId;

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
  renderFeedbackSourceSelect();
  loadRemoteFeedback();

  const prefs = getPrefs();
  document.body.classList.toggle("focus-on", prefs.focus);
  document.body.classList.toggle("focus-off", !prefs.focus);
  if(errorMapShare) errorMapShare.checked = !!prefs.shareErrorMap;
  updateErrorMapVisibility();

  if(currentPackId && getTopicById(currentPackId)){
    openPack(currentPackId);
    setView("practice");
  } else {
    setView("dashboard");
  }

  wireUI();
  if(splash){
    setTimeout(()=>{ splash.style.display = "none"; }, 6000);
  }
  try{
    await runSplash();
  } catch (err){
    showError("Splash error", err?.message || "Splash failed to load.");
    if(splash) splash.style.display = "none";
  }
  const prefs2 = getPrefs();
  if(prefs2.showTutorial !== false){
    openTutorial();
  }
  updateAttendanceLock();
}

boot().catch(err=>{
  console.error(err);
  alert("Failed to boot app. Open console for details.");
});


































