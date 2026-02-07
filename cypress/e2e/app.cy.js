describe("NSC Wizard v0.2", () => {
  it("loads start view", () => {
    cy.visit("/");
    cy.contains("NSC Wizard");
    cy.get("#start").should("be.visible");
  });

  it("can start practice", () => {
    cy.visit("/");
    cy.get("#startPracticeBtn").click();
    cy.get("#practice").should("be.visible");
    cy.get("#problem").should("not.be.empty");
  });

  it("can switch to review", () => {
    cy.visit("/");
    cy.get("#navReviewBtn").click();
    cy.get("#review").should("be.visible");
    cy.get("#cycleClosureBox").should("exist");
  });
});
