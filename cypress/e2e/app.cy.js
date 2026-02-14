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
