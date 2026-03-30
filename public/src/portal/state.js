import { createAuthStorage } from "./auth-storage.js";

export const PASS_THRESHOLD = 80;
export const WHATSAPP_NUMBER = "27680101289";

const LS_STUDENT_PASSWORDS = "nsc_portal_saved_student_passwords";
const LS_LECTURER_PASSWORD = "nsc_portal_saved_lecturer_password";
const LS_STUDENT_CODE = "nsc_portal_student_code";

export function createPortalStorage() {
  return createAuthStorage({
    studentPasswordsKey: LS_STUDENT_PASSWORDS,
    lecturerPasswordKey: LS_LECTURER_PASSWORD,
    studentCodeKey: LS_STUDENT_CODE,
  });
}

export function createDefaultStepConfig() {
  return {
    paperId: "",
    topicId: "",
    questionId: "",
    mode: "practice",
    testLevel: "level4",
    taskType: "baseline_pack",
    selections: [],
  };
}

export function createDefaultCriticMetrics() {
  return {
    learnerCode: "",
    sessionStartedAt: null,
    firstInterventionAt: null,
    handoffOffered: 0,
    handoffCompleted: 0,
    attemptToFeedbackMinutes: [],
    baselinePassRate: null,
    lastAttemptAt: null,
    lastHandoffKey: "",
  };
}

export function createPortalState() {
  return {
    mode: "student", // student | lecturer
    activeTab: "overview",
    expertMode: false,
    studentToken: "",
    lecturerToken: "",
    healthPanelOpen: false,
    signupEnabled: true,
    signupExpanded: false,
    signupCodeSuffix: "",
    studentProfile: null,
    students: [],
    selectedStudentCode: "",
    blueprint: null,
    portalData: null,
    comfortItems: [],
    comfortDraft: new Map(),
    roadmap: null,
    attempts: [],
    stepConfig: createDefaultStepConfig(),
    timerStartAt: null,
    timerInterval: null,
    latestFeedback: null,
    resourceQuery: "",
    resourceKind: "",
    latestHealth: null,
    lastHealthWarningKey: "",
    lessonBank: [],
    questionPacks: [],
    questionBankReady: false,
    criticMetrics: createDefaultCriticMetrics(),
  };
}
