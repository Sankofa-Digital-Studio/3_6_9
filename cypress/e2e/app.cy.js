describe("NSC Wizard v0.7.3", () => {
  const labeledControls = [
    "studentSelect",
    "cycleSelect",
    "confBefore",
    "confAfter",
    "analysisText",
    "analysisFile",
    "analysisLink",
    "pdfFile",
    "pdfSource",
    "pdfPages",
    "pdfType",
    "pdfTitle",
    "pdfTopic",
    "pdfExtract",
    "cbtThought",
    "cbtEvidence",
    "cbtReframe",
    "cbtNext"
  ];

  beforeEach(() => {
    cy.visit("/?student=rorisang_chaka&cycle=cycle_demo_v1", {
      onBeforeLoad(win) {
        win.localStorage.clear();
        win.localStorage.setItem("nscwiz_remember", "true");
        win.localStorage.setItem("nscwiz_active_student", "rorisang_chaka");
        win.localStorage.setItem("nscwiz_local__rorisang_chaka__prefs", JSON.stringify({ showTutorial: false }));
      }
    });
    cy.window().then((win) => {
      win.document.getElementById("splash")?.classList.add("hidden");
      const splash = win.document.getElementById("splash");
      if (splash) splash.style.display = "none";

      const modal = win.document.getElementById("modalOverlay");
      if (!modal || modal.classList.contains("hidden")) return;

      const studentSelect = win.document.getElementById("accessStudentSelect");
      if (studentSelect) {
        studentSelect.value = "rorisang_chaka";
        win.document.getElementById("accessStudentBtn")?.click();
      }

      modal.classList.add("hidden");
      win.document.body.classList.remove("modal-open");
    });
    cy.get("#dashboard", { timeout: 15000 }).should("exist");

    // Wait until boot has wired UI handlers (and installed window.__NSC_TEST__). 
    cy.get("body", { timeout: 15000 }).should("have.attr", "data-nsc-wired", "true");

    // Catch async boot errors that might fire after initial DOM appears.
    cy.wait(600);
    cy.window().then((win) => {
      const err = win.__NSC_LAST_ERROR__;
      if (err) {
        throw new Error(`App threw during boot: ${err.kind}: ${err.msg}\n${err.stack || ""}`);
      }
    });

    // Boot should proceed without an exception; no need to depend on a global ready flag.
  });

  it("lands on dashboard after access", () => {
    cy.get("#dashboard").should("be.visible");
    cy.contains("NSC Math Wizard");
  });

  it("shows practice entry points", () => {
    cy.get("#dashboardPracticeBtn").should("exist");
    cy.get("#navPracticeBtn").should("exist");
    cy.get("#practice").should("exist");
    cy.get("#problem").should("exist");
  });

  it("shows review entry points", () => {
    cy.get("#navReviewBtn").should("exist");
    cy.get("#review").should("exist");
    cy.get("#cycleClosureBox").should("exist");
  });

  it("segments review into lanes on mobile (no feature removal)", () => {
    cy.viewport(390, 844);

    cy.window().then((win) => {
      if (win.__NSC_TEST__?.setView) win.__NSC_TEST__.setView("review");
      else win.document.getElementById("navReviewBtn")?.click();
    });
    // Ensure the view state toggled to review (visibility can vary during transitions).
    cy.get("#review").should("not.have.class", "hidden");
    cy.get("#reviewSegBar").should("be.visible");

    // Default segment: readiness.
    cy.get("[data-review-seg-view='readiness']").should("be.visible");
    cy.get("[data-review-seg-view='closure']").should("not.be.visible");
    cy.get("[data-review-seg-view='analysis']").should("not.be.visible");

    cy.contains("#reviewSegBar button", "Closure").click();
    cy.get("[data-review-seg-view='closure']").should("be.visible");
    cy.get("#cycleClosureBox").should("be.visible");

    cy.contains("#reviewSegBar button", "Analysis").click();
    cy.get("[data-review-seg-view='analysis']").should("be.visible");
    cy.get("#analysisIngest").should("be.visible");
  });

  it("hides lecturer/import segments in student mode", () => {
    cy.window().then((win) => {
      if (win.__NSC_TEST__?.setView) win.__NSC_TEST__.setView("review");
      else win.document.getElementById("navReviewBtn")?.click();
    });
    cy.get("#review").should("not.have.class", "hidden");

    // Buttons exist in DOM but are hidden via CSS in student mode.
    cy.contains("#reviewSegBar button", "Lecturer").should("not.be.visible");
    cy.contains("#reviewSegBar button", "Imports").should("not.be.visible");
  });

  it("persists lecturer feedback draft workflow state locally (timeline updates)", () => {
    // Simulate lecturer UI without server auth (Cypress runs against static server).
    cy.window().then((win) => {
      win.__NSC_TEST__?.setMode?.("lecturer");
    });

    // Lecturer welcome modal can appear; ensure it does not block interactions.
    cy.get("#modalOverlay").then(($m) => {
      if (!$m.hasClass("hidden")) {
        cy.get("#modalCloseBtn").click({ force: true });
        cy.get("#modalOverlay").should("have.class", "hidden");
      }
    });

    cy.window().then((win) => {
      if (win.__NSC_TEST__?.setView) win.__NSC_TEST__.setView("review");
      else win.document.getElementById("navReviewBtn")?.click();
    });
    cy.get("#review").should("not.have.class", "hidden");
    cy.contains("#reviewSegBar button", "Lecturer").click();

    cy.get("#feedbackWorkflowPanel").should("be.visible");
    cy.get("#fbWfDraftTs").should("have.text", "--");

    cy.get("#fbWfTitle").clear().type("Cycle feedback draft");
    cy.get("#fbWfIntro").clear().type("Calm steps. One rule at a time.");
    cy.get("#fbWfSaveDraftBtn").click();

    cy.get("#fbWfDraftTs").should(($el) => {
      expect($el.text().trim()).not.to.equal("--");
    });

    cy.reload();
    cy.get("body", { timeout: 15000 }).should("have.attr", "data-nsc-wired", "true");
    cy.window().then((win) => {
      win.__NSC_TEST__?.setMode?.("lecturer");
    });

    cy.window().then((win) => {
      if (win.__NSC_TEST__?.setView) win.__NSC_TEST__.setView("review");
      else win.document.getElementById("navReviewBtn")?.click();
    });
    cy.get("#review").should("not.have.class", "hidden");
    cy.contains("#reviewSegBar button", "Lecturer").click();
    cy.get("#fbWfDraftTs").should(($el) => {
      expect($el.text().trim()).not.to.equal("--");
    });
  });

  it("uses correct form semantics for controls", () => {
    labeledControls.forEach((id) => {
      cy.get(`#${id}`).should("exist");
      cy.get(`label[for='${id}']`).should("exist");
    });

    cy.get("input, select, textarea").each(($el) => {
      const type = ($el.attr("type") || "").toLowerCase();
      if (type !== "hidden") {
        expect($el.attr("name"), `${$el.attr("id")} has name`).to.be.a("string").and.not.be.empty;
      }
    });

    cy.get("#analysisFile").should("have.attr", "accept", "application/json");
    cy.get("#pdfFile").should("have.attr", "accept", "application/pdf");
    cy.get("#analysisLink").should("have.attr", "type", "url");
    cy.get("#attendanceDate").should("have.attr", "type", "date");
    cy.get("#confBefore").should("have.attr", "min", "0").and("have.attr", "max", "10");
    cy.get("#confAfter").should("have.attr", "min", "0").and("have.attr", "max", "10");
  });

  it("keeps essential accessibility attributes on navigation and dialog", () => {
    cy.get(".skip-link").should("have.attr", "href", "#mainContent");
    cy.get("#menuBtn").should("have.attr", "aria-controls", "menuOverlay");
    cy.get("#menuOverlay").should("have.attr", "aria-hidden", "true");
    cy.get("#modalCloseBtn").should("have.attr", "aria-label", "Close dialog");
  });

  it("applies core design tokens from CSS variables", () => {
    cy.document().then((doc) => {
      const styles = getComputedStyle(doc.documentElement);
      expect(styles.getPropertyValue("--font-main").trim()).not.to.equal("");
      expect(styles.getPropertyValue("--font-display").trim()).not.to.equal("");
      expect(styles.getPropertyValue("--color-surface-1").trim()).not.to.equal("");
      expect(styles.getPropertyValue("--color-border-strong").trim()).not.to.equal("");
      expect(styles.getPropertyValue("--color-text-main").trim()).not.to.equal("");
      expect(styles.getPropertyValue("--focus-ring").trim()).not.to.equal("");
      expect(styles.getPropertyValue("--card-elevated").trim()).not.to.equal("");
    });
  });
});





