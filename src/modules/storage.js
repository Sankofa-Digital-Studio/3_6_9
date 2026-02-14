import { safeJSONParse } from "./core.js";

export function loadJSON(key, fallback){
  const raw = localStorage.getItem(key);
  return raw ? safeJSONParse(raw, fallback) : fallback;
}

export function saveJSON(key, value){
  localStorage.setItem(key, JSON.stringify(value));
}

export function LS_BASE(studentId){
  return `nscwiz_local__${studentId || "anon"}`;
}
export function LS_INPUT(studentId){ return `${LS_BASE(studentId)}__input`; }
export function LS_ORDERS(studentId){ return `${LS_BASE(studentId)}__orders`; }
export function LS_STATS(studentId){ return `${LS_BASE(studentId)}__stats`; }
export function LS_CBT(studentId){ return `${LS_BASE(studentId)}__cbt`; }
export function LS_CONF(studentId){ return `${LS_BASE(studentId)}__conf`; }
export function LS_PREFS(studentId){ return `${LS_BASE(studentId)}__prefs`; }
export function LS_ANALYSIS(studentId){ return `${LS_BASE(studentId)}__analysis`; }
export function LS_TASKS(studentId){ return `${LS_BASE(studentId)}__tasks`; }
export function LS_ATTENDANCE(studentId){ return `${LS_BASE(studentId)}__attendance`; }
export function LS_PROFILE(studentId){ return `${LS_BASE(studentId)}__profile`; }
export function LS_FEEDBACK_ARCHIVE(studentId){ return `${LS_BASE(studentId)}__feedback_archive`; }
export function LS_ATTENDANCE_CODE(){ return `nscwiz_attendance_code`; }
export function LS_LECTURER_TOKEN(){ return `nscwiz_lecturer_token`; }
export function LS_STUDENT_TOKEN(){ return `nscwiz_student_token`; }
export function LS_ACTIVE_STUDENT(){ return `nscwiz_active_student`; }
export function LS_REMEMBER(){ return `nscwiz_remember`; }
export function LS_IMPORTS(studentId){ return `${LS_BASE(studentId)}__imports`; }
export function LS_LESSONS_LOCAL(studentId){ return `${LS_BASE(studentId)}__lessons_local`; }
export function LS_ASSESSMENTS_LOCAL(studentId){ return `${LS_BASE(studentId)}__assessments_local`; }
