import { qparam } from "../modules/core.js";
import { LS_ACTIVE_STUDENT, LS_REMEMBER } from "../modules/storage.js";
import { openModal, closeModal, setModalLocked } from "../ui/modal.js";

export const session = {
  studentId: "",
  cycleId: "",
  MODE: "student",
  INPUT: "tap",
  VIEW: "dashboard"
};

export function getRememberChoice(){
  return localStorage.getItem(LS_REMEMBER()) !== "false";
}

export function setRememberChoice(val){
  localStorage.setItem(LS_REMEMBER(), val ? "true" : "false");
}

export function getActiveStudent(){
  return getRememberChoice() ? (localStorage.getItem(LS_ACTIVE_STUDENT()) || "") : "";
}

export function setActiveStudent(id){
  if(id && getRememberChoice()) localStorage.setItem(LS_ACTIVE_STUDENT(), id);
}

export function initFromURL(){
  session.studentId = qparam("student") || getActiveStudent() || "";
  session.cycleId = qparam("cycle") || "cycle_demo_v1";
}

export function ensureAccess({ dom, students, requestLecturerAccess, setMode }){
  if(session.studentId){
    setActiveStudent(session.studentId);
    return Promise.resolve();
  }

  return new Promise((resolve)=>{
    if(dom.splash) dom.splash.style.display = "none";
    setModalLocked(true);
    if(dom.modalCloseBtn) dom.modalCloseBtn.classList.add("hidden");
    const studentOptions = students.map(s=>`<option value="${s.id}">${s.studentName}</option>`).join("");
    openModal(dom, "Welcome", `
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
      // If the learner previously used "Remember me", preselect their name to reduce friction.
      try {
        const remembered = getActiveStudent();
        if (studentSelect && remembered) studentSelect.value = remembered;
      } catch {
        // ignore
      }
      document.getElementById("accessStudentBtn")?.addEventListener("click", ()=>{
        const chosen = studentSelect?.value || "";
        if(!chosen) return;
        setRememberChoice(rememberChk?.checked !== false);
        session.studentId = chosen;
        setActiveStudent(session.studentId);
        setMode("student");
        setModalLocked(false);
        if(dom.modalCloseBtn) dom.modalCloseBtn.classList.remove("hidden");
        closeModal(dom);
        resolve();
      });

      document.getElementById("accessLecturerBtn")?.addEventListener("click", async ()=>{
        const ok = await requestLecturerAccess();
        if(!ok) return;
        setMode("lecturer");
        if(!studentSelect?.value){
          studentSelect.value = students[0]?.id || "";
        }
        setRememberChoice(rememberChk?.checked !== false);
        session.studentId = studentSelect.value;
        if(session.studentId) setActiveStudent(session.studentId);
        setModalLocked(false);
        if(dom.modalCloseBtn) dom.modalCloseBtn.classList.remove("hidden");
        closeModal(dom);
        resolve();
      });
    }, 0);
  });
}
