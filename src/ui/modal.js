import { logErrorRemote } from "../modules/api.js";

let MODAL_LOCKED = false;

export function setModalLocked(val){
  MODAL_LOCKED = !!val;
}

export function openModal(dom, title, html){
  const { modalOverlay, modalTitle, modalBody } = dom || {};
  if(!modalOverlay || !modalTitle || !modalBody) return;
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modalOverlay.classList.remove("hidden");
  document.body.classList.add("modal-open");
}

export function closeModal(dom){
  if(MODAL_LOCKED) return;
  const { modalOverlay } = dom || {};
  if(!modalOverlay) return;
  modalOverlay.classList.add("hidden");
  document.body.classList.remove("modal-open");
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
