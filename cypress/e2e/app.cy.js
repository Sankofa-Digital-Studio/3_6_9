const authBase = {
  studentCode: "01ab",
  studentName: "Student One",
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
          topic_id: "alg_linear",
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
      paper_id: "paper_1",
      topic_id: "alg_linear",
      question_id: "q1",
      score: 62,
      passed: false,
      mode: "practice",
      test_level: "level4",
      created_at: "2026-03-05T00:00:00.000Z",
    },
  ],
};

function installPortalStubs() {
  cy.intercept("GET", "**/api/dev-health?deep=1*", {
    statusCode: 200,
    body: {
      ok: true,
      features: { student_signup_enabled: true },
      missing_env: [],
      invalid_json_env: [],
      placeholder_env: [],
    },
  }).as("devHealthDeep");

  cy.intercept("GET", "**/api/dev-health*", {
    statusCode: 200,
    body: {
      ok: true,
      features: { student_signup_enabled: true },
      missing_env: [],
      invalid_json_env: [],
      placeholder_env: [],
    },
  }).as("devHealth");

  cy.intercept("POST", "**/api/student-auth", {
    statusCode: 200,
    body: { token: "student-token" },
  }).as("studentAuth");

  cy.intercept("POST", "**/api/student-signup", {
    statusCode: 200,
    body: {
      ok: true,
      student: {
        student_code: authBase.studentCode,
        display_name: authBase.studentName,
      },
    },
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

function visitPortal() {
  cy.visit("/?student=01ab", {
    onBeforeLoad(win) {
      win.localStorage.clear();
    },
  });
  cy.get("#authCard", { timeout: 20000 }).should("be.visible");
}

function loginStudent() {
  visitPortal();
  cy.get("#studentPasswordInput").type("Strong@123");
  cy.get("#studentLoginSubmitBtn").click();
  cy.wait("@studentAuth");
  cy.wait("@studentsMe");
  cy.wait("@masteryBlueprint");
  cy.wait("@portalStudent");
  cy.wait("@roadmap");
  cy.wait("@stepAttempts");
  cy.get("#portalShell").should("be.visible");
}

function loginLecturer() {
  visitPortal();
  cy.get("#modeLecturerBtn").click();
  cy.get("#lecturerPasswordInput").type("Lecturer@123");
  cy.get("#lecturerLoginSubmitBtn").click();
  cy.wait("@lecturerAuth");
  cy.wait("@studentsList");
  cy.wait("@masteryBlueprint");
  cy.wait("@portalLecturer");
  cy.wait("@roadmap");
  cy.wait("@stepAttempts");
  cy.get("#portalShell").should("be.visible");
}

describe("Portal UI scope", () => {
  beforeEach(() => {
    installPortalStubs();
  });

  it("renders the auth shell and current access controls", () => {
    visitPortal();
    cy.get("#modeStudentBtn").should("be.visible");
    cy.get("#modeLecturerBtn").should("be.visible");
    cy.get("#studentLoginSubmitBtn").should("be.disabled");
    cy.get("#signupToggleBtn").should("be.visible");
  });

  it("opens the student overview loop after login", () => {
    loginStudent();
    cy.get("#roleBadge").should("contain.text", "STUDENT");
    cy.get("#workflowRail button").should("have.length", 5);
    cy.get("#overviewTierTitle").should("contain.text", "Tier and Pass Rule");
    cy.get("#tierHelperCopy").should("be.visible");
  });

  it("shows lecturer premium overview controls after login", () => {
    loginLecturer();
    cy.get("#roleBadge").should("contain.text", "LECTURER");
    cy.get("#nextTaskChip").should("be.visible");
    cy.get("#expertModeToggle").should("be.visible");
    cy.get("#activeContextChecklist button").should("have.length", 5);
    cy.get("#workflowRail button").should("have.length", 5);
  });

  it("deep-links roadmap topic cards into exact Step Lab targets", () => {
    loginLecturer();
    cy.get("[data-tab='roadmap']").click();
    cy.get("[data-tab-section='roadmap']").should("be.visible");
    cy.get("[data-roadmap-topic='alg_linear']").first().click();
    cy.get("[data-tab-section='steplab']").should("be.visible");
    cy.get("#questionPrompt").should("contain.text", "Solve 2x + 3 = 11");
  });

  it("reopens the latest support handoff into Step Lab", () => {
    loginLecturer();
    cy.get("[data-tab='support']").click();
    cy.get("[data-support-action='open-latest-attempt']").click();
    cy.get("[data-tab-section='steplab']").should("be.visible");
    cy.get("#questionPrompt").should("contain.text", "Solve 2x + 3 = 11");
  });

  it("reveals expert metrics when expert mode is enabled", () => {
    loginLecturer();
    cy.get("#expertModeToggle").click();
    cy.get("body").should("have.class", "expert-mode");
    cy.contains("Attempt -> Feedback").should("be.visible");
    cy.contains("First Intervention").should("be.visible");
    cy.contains("Handoff Completion").should("be.visible");
  });
});
