const authBase = {
  studentCode: "01ab",
  studentName: "Student One",
  lecturerName: "Lecturer",
};

const blueprint = {
  papers: [
    { id: "paper_1", title: "Paper 1", exam_focus: "Core methods" },
  ],
  topics: [
    {
      paper_id: "paper_1",
      topic_id: "alg_linear",
      title: "Linear Equations",
      exam_weight: "High",
      questions: [
        {
          id: "q1",
          prompt: "Solve 2x + 3 = 11",
          step_pool: ["Subtract 3", "Divide by 2"],
          correct_order: ["Subtract 3", "Divide by 2"],
        },
      ],
    },
  ],
};

const roadmap = {
  overall_score: 62,
  repeat_rule: "System pass is 80%. Repeat sections below 80%.",
  tier: { label: "Recovery", intent: "Lock the method, then raise speed." },
  warnings: [],
  rescue_quick_wins: [{ title: "Linear Equations", action: "Repeat step order twice." }],
  distinction_boosters: [{ title: "Timed Accuracy", action: "Run one timed set at 80%+." }],
  paper_roadmaps: [
    {
      paper_title: "Paper 1",
      exam_focus: "Core methods",
      topics: [
        {
          title: "Linear Equations",
          state: "repeat_to_80",
          next_action: "Retry with corrected order.",
          latest_score: 62,
        },
      ],
    },
  ],
};

const studentPortal = {
  ok: true,
  warnings: [],
  feedback_latest: {
    title: "Latest feedback",
    intro: "Keep your steps explicit.",
    created_at: "2026-03-05T00:00:00.000Z",
  },
  feedback: [
    {
      title: "Latest feedback",
      intro: "Keep your steps explicit.",
      created_at: "2026-03-05T00:00:00.000Z",
    },
  ],
  resources: [
    { title: "Linear practice", kind: "worksheet", tags: ["algebra"], url_path: "#" },
  ],
};

const attempts = {
  items: [
    {
      topic_id: "alg_linear",
      question_id: "q1",
      score: 62,
      passed: false,
      mode: "practice",
      created_at: "2026-03-05T00:00:00.000Z",
    },
  ],
};

function installAuthStubs() {
  const target = Cypress.env("TARGET") || "live";
  const signupEnabled = target !== "live";

  cy.intercept("GET", "**/api/dev-health?deep=1*", {
    statusCode: 200,
    body: {
      ok: true,
      features: { student_signup_enabled: signupEnabled },
      missing_env: [],
      invalid_json_env: [],
      placeholder_env: [],
    },
  }).as("devHealthDeep");

  cy.intercept("GET", "**/api/dev-health*", {
    statusCode: 200,
    body: {
      ok: true,
      features: { student_signup_enabled: signupEnabled },
      missing_env: [],
      invalid_json_env: [],
      placeholder_env: [],
    },
  }).as("devHealth");

  cy.intercept("POST", "**/api/student-auth", {
    statusCode: 200,
    body: { token: "student-token" },
  }).as("studentAuth");

  cy.intercept("POST", "**/api/student-signup", (req) => {
    const requestedCode = String(req.body?.student_code || "new_student").trim() || "new_student";
    req.reply({
      statusCode: 200,
      body: {
        ok: true,
        student: {
          student_code: requestedCode,
          display_name: req.body?.display_name || "New Student",
        },
      },
    });
  }).as("studentSignup");

  cy.intercept("POST", "**/api/lecturer-auth", {
    statusCode: 200,
    body: { token: "lecturer-token" },
  }).as("lecturerAuth");

  cy.intercept("GET", "**/api/students-me*", {
    statusCode: 200,
    body: {
      ok: true,
      student: {
        student_code: authBase.studentCode,
        display_name: authBase.studentName,
      },
    },
  }).as("studentsMe");

  cy.intercept("GET", "**/api/students-list*", {
    statusCode: 200,
    body: {
      ok: true,
      students: [
        { student_code: authBase.studentCode, display_name: authBase.studentName },
      ],
    },
  }).as("studentsList");

  cy.intercept("GET", "**/api/mastery-blueprint*", {
    statusCode: 200,
    body: blueprint,
  }).as("masteryBlueprint");

  cy.intercept("GET", "**/api/portal-student*", {
    statusCode: 200,
    body: studentPortal,
  }).as("portalStudent");

  cy.intercept("GET", "**/api/portal-lecturer*", {
    statusCode: 200,
    body: {
      ...studentPortal,
      feedback_latest: null,
    },
  }).as("portalLecturer");

  cy.intercept("GET", "**/api/comfort-list*", {
    statusCode: 200,
    body: { ok: true, items: [] },
  }).as("comfortList");

  cy.intercept("GET", "**/api/roadmap*", {
    statusCode: 200,
    body: roadmap,
  }).as("roadmap");

  cy.intercept("GET", "**/api/step-attempts-list*", {
    statusCode: 200,
    body: attempts,
  }).as("stepAttempts");

  cy.intercept("POST", "**/api/feedback-save", {
    statusCode: 200,
    body: { ok: true },
  }).as("feedbackSave");

  cy.intercept("POST", "**/api/comfort-save", {
    statusCode: 200,
    body: { ok: true },
  }).as("comfortSave");

  cy.intercept("POST", "**/api/step-assessment-submit", {
    statusCode: 200,
    body: {
      ok: true,
      feedback: {
        score: 82,
        pass_threshold: 80,
        passed: true,
        encouragement: "Clean method. Keep this structure.",
        what_you_did_right: ["Step order was correct"],
        where_doubt_crept_in: [],
        corrective_order: ["Subtract 3", "Divide by 2"],
        toolbox: ["Keep equation balanced"],
        mini_drills: ["Solve 3 linear questions"],
        cbt_frame: {
          thought: "I can do this",
          evidence: "Correct sequence",
          reframe: "Focus on one step at a time",
          next_action: "Repeat with speed",
        },
        leakage_impact: [],
      },
    },
  }).as("stepSubmit");
}

function visitAuth() {
  cy.visit("/?student=01ab", {
    onBeforeLoad(win) {
      win.localStorage.clear();
    },
  });
  cy.get("#authCard", { timeout: 20000 }).should("be.visible");
}

describe("Auth UX + Flow", () => {
  beforeEach(() => {
    installAuthStubs();
  });

  it("captures desktop and mobile auth screenshots", () => {
    const target = Cypress.env("TARGET") || "live";

    cy.viewport(1366, 768);
    visitAuth();
    cy.get("#authCard").should("be.visible");
    cy.screenshot(`auth-${target}-desktop`, { capture: "viewport" });

    cy.viewport(430, 932);
    visitAuth();
    cy.get("#authCard").should("be.visible");
    cy.screenshot(`auth-${target}-mobile`, { capture: "viewport" });
  });

  it("completes student login and logout", () => {
    visitAuth();

    cy.get("#modeStudentBtn").click();
    cy.get("#studentLoginForm").should("be.visible");
    cy.get("#studentCodeInput").should("have.value", authBase.studentCode);
    cy.get("#studentLoginSubmitBtn").should("be.disabled");
    cy.get("#studentPasswordInput").type("Strong@123");
    cy.get("#studentLoginSubmitBtn").should("not.be.disabled").click();

    cy.wait("@studentAuth");
    cy.wait("@studentsMe");
    cy.wait("@masteryBlueprint");
    cy.wait("@portalStudent");
    cy.wait("@roadmap");

    cy.get("#portalShell").should("be.visible");
    cy.get("#roleBadge").should("contain.text", "STUDENT");
    cy.get("#statusBar").should("contain.text", "Student portal loaded");

    cy.get("#logoutBtn").click();
    cy.get("#portalShell").should("have.class", "hidden");
    cy.get("#authCard").should("not.have.class", "collapsed");
  });

  it("respects student signup capability for the current target", () => {
    visitAuth();

    cy.get("#modeStudentBtn").click();
    cy.get("#studentLoginForm").should("be.visible");

    if ((Cypress.env("TARGET") || "live") === "live") {
      cy.get("#studentLoginForm").should("be.visible");
      cy.get("#signupToggleWrap").should("have.class", "hidden");
      cy.get("#studentSignupForm").should("have.class", "hidden");
      cy.get("#authModeHint").should("contain.text", "Student mode");
      return;
    }

    cy.get("#signupToggleWrap").should("not.have.class", "hidden");
    cy.get("#signupToggleBtn").click();
    cy.get("#studentSignupForm").should("be.visible");

    cy.get("#signupNameInput").type("Learner QA");
    cy.get("#signupPasswordInput").type("Strong@123");
    cy.get("#studentSignupSubmitBtn").should("not.be.disabled").click();

    cy.wait("@studentSignup");
    cy.wait("@studentAuth");
    cy.wait("@studentsMe");

    cy.get("#portalShell").should("be.visible");
    cy.get("#roleBadge").should("contain.text", "STUDENT");
  });

  it("completes lecturer login and student context load", () => {
    visitAuth();

    cy.get("#modeLecturerBtn").click();
    cy.get("#lecturerLoginForm").should("be.visible");
    cy.get("#lecturerLoginSubmitBtn").should("be.disabled");

    cy.get("#lecturerPasswordInput").type("Lecturer@123");
    cy.get("#lecturerLoginSubmitBtn").should("not.be.disabled").click();

    cy.wait("@lecturerAuth");
    cy.wait("@studentsList");
    cy.wait("@masteryBlueprint");
    cy.wait("@portalLecturer");

    cy.get("#portalShell").should("be.visible");
    cy.get("#roleBadge").should("contain.text", "LECTURER");
    cy.get("#studentPicker").should("be.visible");
    cy.get("#healthBtn").should("be.visible");
  });
});
