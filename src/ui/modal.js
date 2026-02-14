import { logErrorRemote } from "../modules/api.js";

let MODAL_LOCKED = false;
let LAST_FOCUS = null;

export function setModalLocked(val){
  MODAL_LOCKED = !!val;
}

export function openModal(dom, title, html){
  const { modalOverlay, modalTitle, modalBody, modalCloseBtn } = dom || {};
  if(!modalOverlay || !modalTitle || !modalBody) return;
  LAST_FOCUS = document.activeElement;
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modalOverlay.classList.remove("hidden");
  modalOverlay.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");

  // Move focus inside the dialog (avoid focus on background or aria-hidden trees).
  setTimeout(()=>{
    const preferred = (modalCloseBtn && !modalCloseBtn.classList.contains("hidden")) ? modalCloseBtn : null;
    const focusable = preferred || modalOverlay.querySelector(
      'button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])'
    );
    focusable?.focus?.();
  }, 0);
}

export function closeModal(dom){
  if(MODAL_LOCKED) return;
  const { modalOverlay } = dom || {};
  if(!modalOverlay) return;
  modalOverlay.classList.add("hidden");
  modalOverlay.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");

  // Restore focus to the element that opened the dialog if possible.
  const el = LAST_FOCUS;
  LAST_FOCUS = null;
  setTimeout(()=>{
    el?.focus?.();
  }, 0);
}

export function showError(dom, title, detail, context, stack, studentId){
  openModal(dom, "Something went wrong", `
    <div class="panel rounded-xl p-3">
      <div class="text-xs text-amber-100/60">What you can do</div>
      <div class="text-xs text-amber-100/70 mt-2">Reload the page. If it keeps happening, tell your lecturer the time and the action you took.</div>
    </div>
  `);
  logErrorRemote({
    student_code: studentId || null,
    title: title || "Client error",
    detail: detail || null,
    context: context || null,
    stack: stack || null,
    url: location.href
  });
}
