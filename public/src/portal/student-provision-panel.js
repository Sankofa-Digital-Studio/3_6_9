import { escapeHtml } from "./utils.js";

export function createStudentProvisionPanel({ root, onCreate, onSelectStudent, onStatus }) {
  const state = {
    createdStudent: null,
    busy: false,
    bound: false,
  };

  let currentModel = {
    visible: false,
    students: [],
    selectedStudentCode: "",
  };

  function notify(message) {
    if (typeof onStatus === "function") onStatus(message);
  }

  function render(model) {
    currentModel = model || currentModel;
    if (!root) return;
    bindEvents();

    root.classList.toggle("hidden", !currentModel.visible);
    if (!currentModel.visible) {
      root.innerHTML = "";
      return;
    }

    const students = Array.isArray(currentModel.students) ? currentModel.students : [];
    root.innerHTML = `
      <section class="card student-provision-shell">
        <div class="lecturer-desk-head">
          <div>
            <h2>Create / Invite Student</h2>
            <p class="desk-helper">Self-signup is disabled. Create the learner here, share the generated credentials, then load the learner context.</p>
          </div>
          <span class="pill">Roster: ${escapeHtml(students.length)}</span>
        </div>

        <form id="studentProvisionForm" class="grid two desk-fields">
          <div>
            <label for="inviteDisplayName">Display name</label>
            <input id="inviteDisplayName" name="display_name" type="text" placeholder="Example: Kagiso Mokoena" required />
          </div>
          <div>
            <label for="inviteStudentCode">Student code (optional)</label>
            <input id="inviteStudentCode" name="student_code" type="text" placeholder="Auto-generated if blank" />
          </div>
          <div>
            <label for="invitePassword">Temporary password (optional)</label>
            <input id="invitePassword" name="password" type="text" placeholder="Auto-generated if blank" />
          </div>
          <div class="desk-actions" style="border-top:0; padding-top:22px; margin-top:0;">
            <button class="btn primary" id="createStudentBtn" type="submit" ${state.busy ? "disabled" : ""}>${state.busy ? "Creating..." : "Create Student"}</button>
          </div>
        </form>

        <div class="grid two desk-sections">
          <div class="card">
            <h3>Current Roster</h3>
            ${students.length
              ? students.map((student) => `
                <button class="lesson-intake-item ${student.student_code === currentModel.selectedStudentCode ? "active" : ""}" type="button" data-student-select="${escapeHtml(student.student_code)}">
                  <span class="lesson-intake-item-title">${escapeHtml(student.display_name || student.student_code)}</span>
                  <span class="lesson-intake-item-meta">${escapeHtml(student.student_code)}</span>
                </button>
              `).join("")
              : `<div class="empty">No students provisioned. Create the first invite here.</div>`}
          </div>
          <div class="card">
            <h3>Latest Invite</h3>
            ${state.createdStudent ? `
              <p><strong>${escapeHtml(state.createdStudent.display_name)}</strong></p>
              <p>Code: <strong>${escapeHtml(state.createdStudent.student_code)}</strong></p>
              <p>Temporary password: <strong>${escapeHtml(state.createdStudent.password)}</strong></p>
              <p class="desk-helper">${escapeHtml(state.createdStudent.share_message || "")}</p>
              <div class="desk-actions" style="border-top:0; padding-top:0; margin-top:8px;">
                <button class="btn" type="button" data-student-select="${escapeHtml(state.createdStudent.student_code)}">Load This Student</button>
              </div>
            ` : `<div class="empty">No invite created yet.</div>`}
          </div>
        </div>
      </section>
    `;
  }

  function bindEvents() {
    if (state.bound || !root) return;
    root.addEventListener("submit", async (event) => {
      const form = event.target.closest("#studentProvisionForm");
      if (!form) return;
      event.preventDefault();
      if (typeof onCreate !== "function" || state.busy) return;
      const formData = new FormData(form);
      state.busy = true;
      render(currentModel);
      try {
        const result = await onCreate({
          display_name: String(formData.get("display_name") || "").trim(),
          student_code: String(formData.get("student_code") || "").trim(),
          password: String(formData.get("password") || "").trim(),
        });
        state.createdStudent = result?.student || null;
        form.reset();
        notify(`Created student ${result?.student?.student_code || ""}. Share the generated credentials with the learner.`);
      } catch (err) {
        notify(`Student create failed: ${err.message}`);
      } finally {
        state.busy = false;
        render(currentModel);
      }
    });

    root.addEventListener("click", (event) => {
      const target = event.target.closest("[data-student-select]");
      if (!target) return;
      const code = target.getAttribute("data-student-select") || "";
      if (!code || typeof onSelectStudent !== "function") return;
      onSelectStudent(code);
    });

    state.bound = true;
  }

  return {
    render,
  };
}
