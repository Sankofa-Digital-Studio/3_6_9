import { logErrorRemote } from "../modules/api.js";

let MODAL_LOCKED = false;
let LAST_FOCUS = null;
let MODAL_KEYDOWN_HANDLER = null;

export function setModalLocked(val){
  MODAL_LOCKED = !!val;
}

function getFocusable(root){
  if(!root) return [];
  const nodes = root.querySelectorAll(
    'button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])'
  );
  return Array.from(nodes).filter((el)=>{
    if(!el) return false;
    if(el.hasAttribute("disabled")) return false;
    if(el.getAttribute("aria-disabled") === "true") return false;
    const style = window.getComputedStyle(el);
    if(style.display === "none" || style.visibility === "hidden") return false;
    // offsetParent is null for fixed elements sometimes; rely on rect as well.
    const r = el.getBoundingClientRect();
    if(!r || (r.width === 0 && r.height === 0)) return false;
    return true;
  });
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

  // Keyboard: ESC closes; TAB stays inside modal while open.
  if(MODAL_KEYDOWN_HANDLER) modalOverlay.removeEventListener("keydown", MODAL_KEYDOWN_HANDLER);
  MODAL_KEYDOWN_HANDLER = (e)=>{
    if(e.key === "Escape"){
      e.preventDefault();
      closeModal(dom);
      return;
    }
    if(e.key !== "Tab") return;

    const panel = modalOverlay.querySelector(".modalPanel") || modalOverlay;
    const focusables = getFocusable(panel);
    if(!focusables.length) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;

    if(e.shiftKey && active === first){
      e.preventDefault();
      last.focus();
      return;
    }
    if(!e.shiftKey && active === last){
      e.preventDefault();
      first.focus();
    }
  };
  modalOverlay.addEventListener("keydown", MODAL_KEYDOWN_HANDLER);

  // Move focus inside the dialog (avoid focus on background or aria-hidden trees).
  setTimeout(()=>{
    const preferred = (modalCloseBtn && !modalCloseBtn.classList.contains("hidden")) ? modalCloseBtn : null;
    const panel = modalOverlay.querySelector(".modalPanel") || modalOverlay;
    const focusable = preferred || getFocusable(panel)[0];
    focusable?.focus?.();
  }, 0);
}

export function closeModal(dom){
  if(MODAL_LOCKED) return;
  const { modalOverlay } = dom || {};
  if(!modalOverlay) return;
  if(MODAL_KEYDOWN_HANDLER){
    modalOverlay.removeEventListener("keydown", MODAL_KEYDOWN_HANDLER);
    MODAL_KEYDOWN_HANDLER = null;
  }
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
  const report = {
    ts: new Date().toISOString(),
    student_code: studentId || null,
    title: title || "Client error",
    detail: detail || null,
    context: context || null,
    stack: stack || null,
    url: location.href,
    ua: navigator.userAgent
  };

  const isLecturer = /\blecturer=1\b/.test(location.search || "");
  const reportText = JSON.stringify(report, null, 2);

  openModal(dom, "Something went wrong", `
    <div class="panel rounded-xl p-3">
      <div class="text-xs text-amber-100/60">Quick fix</div>
      <div class="text-xs text-amber-100/70 mt-2">Reload the page. If it keeps happening, copy the report and send it to your lecturer.</div>
      <div class="flex flex-wrap gap-2 mt-3">
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" id="errReloadBtn" type="button">Reload</button>
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" id="errCopyBtn" type="button">Copy report</button>
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs ghost" id="errCloseBtn" type="button">Close</button>
      </div>
    </div>

    <details class="panel rounded-xl p-3 mt-3" ${isLecturer ? "open" : ""}>
      <summary class="text-xs text-amber-100/60">Report details</summary>
      <pre class="mt-2 text-xs overflow-auto" style="white-space:pre-wrap;word-break:break-word;">${reportText}</pre>
    </details>
  `);

  setTimeout(()=>{
    document.getElementById("errReloadBtn")?.addEventListener("click", ()=> location.reload());
    document.getElementById("errCloseBtn")?.addEventListener("click", ()=> {
      // If the close button is hidden by some modal variant, ESC still works.
      const { modalCloseBtn } = dom || {};
      modalCloseBtn?.click?.();
    });
    document.getElementById("errCopyBtn")?.addEventListener("click", async ()=>{
      try{
        if(navigator.clipboard?.writeText){
          await navigator.clipboard.writeText(reportText);
        } else {
          const ta = document.createElement("textarea");
          ta.value = reportText;
          ta.setAttribute("readonly", "true");
          ta.style.position = "fixed";
          ta.style.left = "-9999px";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        alert("Copied.");
      } catch {
        alert("Copy failed. Open Report details and copy manually.");
      }
    });
  }, 0);

  logErrorRemote(report);
}
