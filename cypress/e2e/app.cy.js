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
    cy.get("#overviewCommandCenter").should("be.visible");
    cy.contains("button", "Tier and Support Rule").should("be.visible");
  });

  it("shows lecturer premium overview controls after login", () => {
    loginLecturer();
    cy.get("#roleBadge").should("contain.text", "LECTURER");
    cy.get("#nextTaskChip").should("be.visible");
    cy.get("#expertModeToggle").should("be.visible");
    cy.get("#activeContextChecklist button").should("have.length", 5);
    cy.get("#workflowRail button").should("have.length", 5);
  });

  it("loads generated question-bank topics into Step Lab selectors", () => {
    cy.intercept("GET", "**/api/mastery-blueprint*", {
      statusCode: 200,
      body: {
        papers: [
          { id: "paper1", title: "Paper 1", exam_focus: "Core methods" },
          { id: "paper2", title: "Paper 2", exam_focus: "Advanced methods" },
        ],
        topics: blueprint.topics.map((topic) => ({
          ...topic,
          paper_id: "paper1",
        })),
      },
    }).as("masteryBlueprint");

    loginLecturer();
    cy.get("[data-tab='steplab']").click();
    cy.get("[data-tab-section='steplab']").should("be.visible");
    cy.get("#paperSelect").should("have.value", "paper1");
    cy.contains("#topicSelect option", "Inequalities [Expanded Bank]", { timeout: 15000 }).should("exist");
    cy.contains("#topicSelect option", "Inverses [Expanded Bank]", { timeout: 15000 }).should("exist");
    cy.get("#topicSelect").select("inequalities", { force: true });
    cy.get("#questionPrompt", { timeout: 15000 }).should("contain.text", "Solve: 2x - 6 > 0.");
    cy.get("#decoderBrief", { timeout: 15000 }).should("contain.text", "Solve as a linear equation");
    cy.get("#stepSlots select").should("have.length", 4);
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
    cy.contains("button", "Mastery Snapshot").click();
    cy.contains("Attempt -> Feedback").should("be.visible");
    cy.contains("First Intervention").should("be.visible");
    cy.contains("Handoff Completion").should("be.visible");
  });

  it("creates a lecturer-managed student invite", () => {
    loginLecturer();

    cy.intercept("POST", "**/api/student-create", {
      statusCode: 201,
      body: {
        ok: true,
        student: {
          student_code: "kagiso_mokoena",
          display_name: "Kagiso Mokoena",
          password: "Temp@123A",
          invite_status: "invited",
          share_message: "Welcome to NSC Maths Sankofa. Login with code kagiso_mokoena and temporary password Temp@123A.",
        },
      },
    }).as("studentCreate");

    cy.intercept("GET", "**/api/students-list*", {
      statusCode: 200,
      body: {
        ok: true,
        students: [
          { student_code: "kagiso_mokoena", display_name: "Kagiso Mokoena" },
        ],
      },
    }).as("studentsListAfterCreate");

    cy.intercept("GET", "**/api/portal-lecturer?student_code=kagiso_mokoena*", {
      statusCode: 200,
      body: {
        ...studentPortal,
        feedback_latest: null,
      },
    }).as("portalLecturerNew");

    cy.intercept("GET", "**/api/comfort-list?student_code=kagiso_mokoena*", {
      statusCode: 200,
      body: { ok: true, items: [] },
    }).as("comfortListNew");

    cy.intercept("GET", "**/api/roadmap?student_code=kagiso_mokoena*", {
      statusCode: 200,
      body: roadmap,
    }).as("roadmapNew");

    cy.intercept("GET", "**/api/step-attempts-list?student_code=kagiso_mokoena*&limit=60", {
      statusCode: 200,
      body: attempts,
    }).as("stepAttemptsNew");
    cy.get("[data-tab='support']").click();
    cy.get("#inviteDisplayName").type("Kagiso Mokoena");
    cy.get("#createStudentBtn").click();
    cy.wait("@studentCreate");
    cy.wait("@studentsListAfterCreate");
    cy.wait("@portalLecturerNew");
    cy.wait("@comfortListNew");
    cy.wait("@roadmapNew");
    cy.wait("@stepAttemptsNew");
    cy.get("#statusBar").should("contain.text", "Created student kagiso_mokoena");
    cy.contains("Latest Invite").should("be.visible");
    cy.contains("Kagiso Mokoena").should("be.visible");
    cy.contains("Temp@123A").should("be.visible");
    cy.get("#studentPicker").should("have.value", "kagiso_mokoena");
  });

  it("extracts uploaded lesson HTML into normalized review panel", () => {
    cy.intercept("POST", "**/api/library-publish", {
      statusCode: 200,
      body: {
        ok: true,
        lesson_count: 6,
        manifest_count: 2,
        published_count: 1,
        published_ids: ["functions_input_output_reset"],
      },
    }).as("libraryPublish");

    loginLecturer();
    cy.get("[data-tab='support']").click();
    cy.get("#lessonUploadInput").selectFile({
      contents: Cypress.Buffer.from('<!doctype html><html><head><title>Functions: Input Output Reset</title></head><body><h1>Functions: Input Output Reset</h1><p>This lesson teaches learners how to interpret function notation before substituting.</p><h2>Method Steps</h2><ol><li>State the given function clearly.</li><li>Substitute the input value carefully.</li><li>Simplify and present the output.</li></ol><h2>Decoder / Interpreter</h2><ul><li>Read the instruction word before doing any algebra.</li></ul><h2>Common Traps</h2><ul><li>Mixing the input with the output variable.</li></ul><h2>Mark Allocation</h2><ul><li>1 mark for correct substitution.</li></ul><h2>Practice Questions</h2><ul><li>If f(x)=2x+1, find f(3).</li></ul></body></html>'),
      fileName: "functions_reset.html",
      mimeType: "text/html",
    }, { force: true });
    cy.contains("Lesson Intake and Extraction").should("be.visible");
    cy.contains("Functions: Input Output Reset").should("be.visible");
    cy.contains("Read the instruction word before doing any algebra.").should("be.visible");
    cy.contains("1 mark for correct substitution.").should("be.visible");
    cy.contains("button", "Mark Reviewed").click();
    cy.get("#statusBar").should("contain.text", "Approve it before publishing");
    cy.contains("button", "Approve Selected").click();
    cy.get("#statusBar").should("contain.text", "eligible for publish");
    cy.get("[data-intake-action='publish-selected']").should("not.be.disabled").click();
    cy.wait("@libraryPublish");
    cy.get("#statusBar").should("contain.text", "Published 1 approved lessons to the local library.");
  });

  it("reviews a generated question, creates a variant, and publishes it to the curated bank", () => {
    let curatedQuestions = { items: [] };
    let savedPack = {
      version: 1,
      updated_at: "2026-03-22T00:00:00.000Z",
      packs: [],
    };

    cy.intercept("GET", "**/data/question_bank_curated.json*", (req) => {
      req.reply({
        statusCode: 200,
        body: curatedQuestions,
      });
    }).as("questionBankCurated");

    cy.intercept("GET", "**/data/question_packs_curated.json*", (req) => {
      req.reply({
        statusCode: 200,
        body: savedPack,
      });
    }).as("questionPacksCurated");

    cy.intercept("POST", "**/api/question-bank-publish", (req) => {
      curatedQuestions = {
        items: req.body.questions || [],
      };
      req.reply({
        statusCode: 200,
        body: {
          ok: true,
          count: 1,
          published_ids: ["inequalities_001_variant_123456"],
        },
      });
    }).as("questionBankPublish");

    cy.intercept("POST", "**/api/question-pack-save", (req) => {
      savedPack = {
        version: 1,
        updated_at: "2026-03-22T00:00:00.000Z",
        packs: [req.body.pack],
      };
      req.reply({
        statusCode: 200,
        body: {
          ok: true,
          count: 1,
          saved_id: req.body.pack.id,
        },
      });
    }).as("questionPackSave");

    cy.intercept("GET", "**/api/mastery-blueprint*", {
      statusCode: 200,
      body: {
        papers: [
          { id: "paper1", title: "Paper 1", exam_focus: "Core methods" },
          { id: "paper2", title: "Paper 2", exam_focus: "Advanced methods" },
        ],
        topics: blueprint.topics.map((topic) => ({
          ...topic,
          paper_id: "paper1",
        })),
      },
    }).as("masteryBlueprint");

    loginLecturer();
    cy.get("[data-tab='support']").click();
    cy.contains("Question Bank Review and Publish").should("be.visible");
    cy.get("#questionBankTopicSelect").select("inequalities");
    cy.contains("#questionBankQuestionSelect option", "inequalities_001", { timeout: 20000 }).should("exist");
    cy.get("#questionBankQuestionSelect").select("inequalities_001");
    cy.get("#questionBankPrompt").should("contain.value", "Solve: 2x - 6 > 0.");
    cy.get("[data-question-bank-action='create-variant']").click();
    cy.get("#questionBankPrompt").clear().type("Solve: 2x - 6 > 0. State the interval carefully.");
    cy.get("[data-question-bank-action='mark-reviewed']").click();
    cy.get("#statusBar").should("contain.text", "Approve it before publishing");
    cy.get("[data-question-bank-action='approve']").click();
    cy.get("[data-question-bank-action='auto-assemble-pack']").click();
    cy.get("[data-question-bank-action='save-pack']").click();
    cy.wait("@questionPackSave").its("request.body.pack").then((pack) => {
      expect(pack.topicId).to.eq("inequalities");
      expect(pack.packType).to.eq("baseline");
      expect(pack.questionIds).to.have.length.greaterThan(0);
    });
    cy.get("[data-question-bank-action='publish-current']").should("not.be.disabled").click();
    cy.wait("@questionBankPublish").its("request.body.questions.0").then((question) => {
      expect(question.topicId).to.eq("inequalities");
      expect(question.reviewState).to.eq("approved");
      expect(question.prompt).to.contain("State the interval carefully.");
    });
    cy.get("[data-tab='steplab']").click();
    cy.get("#paperSelect").select("Paper 1", { force: true });
    cy.contains("#topicSelect option", "Inequalities [Expanded Bank]", { timeout: 15000 }).should("exist");
    cy.get("#topicSelect").select("inequalities", { force: true });
    cy.get("#questionPackSummary").should("contain.text", "saved pack");
  });
});


