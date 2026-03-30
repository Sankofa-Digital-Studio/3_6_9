export function createPortalSessionShell({
  $,
  state,
  noteCriticIntervention,
  renderWorkflowRail,
  renderActiveContextChecklist,
} = {}) {
  function setStatus(message, kind = "info") {
    const box = $("statusBar");
    if (!box) return;
    box.className = `status ${kind}`;
    box.textContent = message;
  }

  function currentAuthMode() {
    return state.mode === "student" ? "student" : "lecturer";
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
    noteCriticIntervention?.(tab);
    renderWorkflowRail?.();
    renderActiveContextChecklist?.();
  }

  return {
    setStatus,
    currentAuthMode,
    hasSession,
    isLecturerSession,
    syncSessionChrome,
    switchTab,
  };
}
