export function createPortalAuthShell({
  $,
  state,
  diagnosticsAccordion,
  normalizeStudentCode,
  getSavedStudentPassword,
  getSavedLecturerPassword,
  resolveLockedStudentCode,
  evaluatePasswordPolicy,
  isPasswordPolicyValid,
  createSignupSuffix,
  buildSignupCode,
  isLecturerSession,
} = {}) {
  function togglePasswordInputVisibility(inputId, btn) {
    const input = $(inputId);
    if (!input || !btn) return;
    const nextVisible = input.type === "password";
    input.type = nextVisible ? "text" : "password";
    btn.setAttribute("aria-label", nextVisible ? "Hide password" : "Show password");
    btn.dataset.visible = nextVisible ? "true" : "false";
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
      const isLocal = ["127.0.0.1", "localhost"].includes(window.location.hostname);
      const code = resolveLockedStudentCode() || (isLocal ? "01ab" : "");
      if (code) {
        studentCodeInput.value = code;
        studentCodeInput.readOnly = false;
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

  function unlockStudentCode() {
    const input = $("studentCodeInput");
    if (!input) return;
    input.readOnly = false;
    input.value = "";
    input.placeholder = "Enter another student code";
    $("studentCodeHint")?.classList.add("hidden");
    input.focus();
    updateAutofillButtons();
    updateAuthSubmitButtons();
  }
  function setMode(mode) {
    state.mode = mode === "lecturer" ? "lecturer" : "student";
    const isStudentMode = state.mode === "student";
    const canUseSignup = isStudentMode && state.signupEnabled;
    const lecturerToolsVisible = isLecturerSession();
    const lecturerTabLocked = !!state.studentToken && !state.lecturerToken;
    $("modeStudentBtn")?.classList.toggle("active", isStudentMode);
    $("modeLecturerBtn")?.classList.toggle("active", !isStudentMode);
    $("authCard")?.classList.toggle("student-entry", isStudentMode);
    if ($("modeStudentBtn")) $("modeStudentBtn").textContent = "Back to student login";
    if ($("modeLecturerBtn")) $("modeLecturerBtn").textContent = isStudentMode ? "Lecturer access" : "Lecturer";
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
        ? "Sign in to continue your next maths task."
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

  return {
    togglePasswordInputVisibility,
    setMode,
    setSignupExpanded,
    updateAutofillButtons,
    renderSignupPasswordRules,
    refreshGeneratedSignupCode,
    hydrateSavedCredentials,
    unlockStudentCode,
    updateAuthSubmitButtons,
  };
}
