import { qparam } from "../modules/core.js";
import { LS_ACTIVE_STUDENT, LS_REMEMBER } from "../modules/storage.js";
import { openModal, closeModal, setModalLocked } from "../ui/modal.js";

export const session = {
  studentId: "",
  cycleId: "",
  MODE: "student",
  INPUT: "tap",
  VIEW: "dashboard",
};

export function getRememberChoice() {
  return localStorage.getItem(LS_REMEMBER()) !== "false";
}

export function setRememberChoice(val) {
  localStorage.setItem(LS_REMEMBER(), val ? "true" : "false");
}

export function getActiveStudent() {
  return getRememberChoice()
    ? localStorage.getItem(LS_ACTIVE_STUDENT()) || ""
    : "";
}

export function setActiveStudent(id) {
  if (id && getRememberChoice()) localStorage.setItem(LS_ACTIVE_STUDENT(), id);
}

export function initFromURL() {
  // Production: do not accept student impersonation via URL params.
  // Only use the remembered student id to prefill login.
  session.studentId = getActiveStudent() || "";
  session.cycleId = qparam("cycle") || "cycle_demo_v1";
}

export function ensureAccess({
  dom,
  requestStudentAccess,
  requestLecturerAccess,
  getStudentToken,
  getLecturerToken,
  setMode,
}) {
  const studentToken =
    typeof getStudentToken === "function" ? getStudentToken() : "";
  const lecturerToken =
    typeof getLecturerToken === "function" ? getLecturerToken() : "";

  // If a token already exists, allow access without showing the gate.
  if (lecturerToken) {
    setMode("lecturer");
    return Promise.resolve();
  }
  if (studentToken && session.studentId) {
    setActiveStudent(session.studentId);
    setMode("student");
    return Promise.resolve();
  }

  // Cypress can drive the app without real secrets; allow tests to bypass auth.
  try {
    if (typeof window !== "undefined" && window.Cypress && session.studentId) {
      setActiveStudent(session.studentId);
      setMode("student");
      return Promise.resolve();
    }
  } catch {
    // ignore
  }

  return new Promise((resolve) => {
    if (dom.splash) dom.splash.style.display = "none";
    setModalLocked(true);
    if (dom.modalCloseBtn) dom.modalCloseBtn.classList.add("hidden");

    openModal(
      dom,
      "Welcome",
      `
      <div class="panel rounded-xl p-3">
        <div class="text-sm font-semibold">Sign in</div>
        <div class="text-xs text-amber-100/70 mt-2">Production access is password-protected.</div>
      </div>

      <div class="panel rounded-xl p-3 mt-3">
        <div class="text-xs text-amber-100/60">Student</div>
        <label class="text-xs text-amber-100/60 mt-2 block" for="accessStudentCode">Student code</label>
        <input id="accessStudentCode" name="student_code" autocomplete="username"
          class="w-full rounded-xl bg-black/40 border border-amber-200/20 text-xs px-3 py-2 mt-1"
          placeholder="e.g. rorisang_chaka" />
        <label class="text-xs text-amber-100/60 mt-3 block" for="accessStudentPassword">Password</label>
        <input id="accessStudentPassword" name="password" type="password" autocomplete="current-password"
          class="w-full rounded-xl bg-black/40 border border-amber-200/20 text-xs px-3 py-2 mt-1"
          placeholder="Password" />
        <label class="text-xs text-amber-100/60 mt-2 flex items-center gap-2">
          <input id="accessRemember" type="checkbox" ${
            getRememberChoice() ? "checked" : ""
          }> Remember me
        </label>
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs mt-2"
          id="accessStudentBtn" type="button">Sign in as Student</button>
      </div>

      <div class="panel rounded-xl p-3 mt-3">
        <div class="text-xs text-amber-100/60">Lecturer</div>
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs mt-2"
          id="accessLecturerBtn" type="button">Lecturer Sign In</button>
      </div>
    `
    );

    setTimeout(() => {
      const codeEl = document.getElementById("accessStudentCode");
      const passEl = document.getElementById("accessStudentPassword");
      const rememberChk = document.getElementById("accessRemember");

      // Prefill remembered student id for convenience.
      try {
        const remembered = getActiveStudent();
        if (codeEl && remembered) codeEl.value = remembered;
      } catch {
        // ignore
      }

      document
        .getElementById("accessStudentBtn")
        ?.addEventListener("click", () => {
          (async () => {
            const code = (codeEl?.value || "").trim();
            const password = (passEl?.value || "").trim();
            if (!code || !password) return;

            const remember = rememberChk?.checked !== false;
            setRememberChoice(remember);

            const ok = await requestStudentAccess({ student_code: code, password });
            if (!ok) return;

            session.studentId = code;
            setActiveStudent(session.studentId);
            setMode("student");
            setModalLocked(false);
            if (dom.modalCloseBtn) dom.modalCloseBtn.classList.remove("hidden");
            closeModal(dom);
            resolve();
          })();
        });

      document
        .getElementById("accessLecturerBtn")
        ?.addEventListener("click", async () => {
          const ok = await requestLecturerAccess();
          if (!ok) return;
          setMode("lecturer");
          setRememberChoice(rememberChk?.checked !== false);
          setModalLocked(false);
          if (dom.modalCloseBtn) dom.modalCloseBtn.classList.remove("hidden");
          closeModal(dom);
          resolve();
        });
    }, 0);
  });
}

