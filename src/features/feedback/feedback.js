export function getSelectedFeedbackSource(loadJSON, LS_BASE, studentId){
  return loadJSON(`${LS_BASE(studentId)}__feedback_source`, {});
}

export function setSelectedFeedbackSource(saveJSON, LS_BASE, studentId, src){
  saveJSON(`${LS_BASE(studentId)}__feedback_source`, src);
}

export function renderFeedbackSourceSelect(feedbackSourceSelect, FEEDBACK_SOURCES, loadJSON, LS_BASE, studentId){
  if(!feedbackSourceSelect) return;
  feedbackSourceSelect.innerHTML = "";
  const placeholder = document.createElement("option");
  placeholder.value = "-1";
  placeholder.textContent = "Select source...";
  feedbackSourceSelect.appendChild(placeholder);
  FEEDBACK_SOURCES.forEach((s, idx)=>{
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = s.label;
    feedbackSourceSelect.appendChild(opt);
  });
  const cur = getSelectedFeedbackSource(loadJSON, LS_BASE, studentId);
  if(cur?.index !== undefined) feedbackSourceSelect.value = String(cur.index);
}

export async function refreshFeedbackSources(FEEDBACK_SOURCES, renderCb, getToken){
  const token = getToken();
  if(!token) return;
  try{
    const resp = await fetch("/api/feedback-sources", {
      headers: { "x-lecturer-token": token }
    });
    if(!resp.ok) return;
    const data = await resp.json();
    if(Array.isArray(data.sources)){
      FEEDBACK_SOURCES.splice(0, FEEDBACK_SOURCES.length, ...data.sources.map(s=>({ label: s.label, file: s.file })));
      renderCb();
    }
  } catch {
    // keep local list
  }
}

export function bindFeedbackSourceApply(ctx){
  const { applyBtn, selectEl, FEEDBACK_SOURCES, renderStudentFeedback, loadJSON, saveJSON, LS_BASE, studentId, getStudentById } = ctx;
  if(!applyBtn) return;
  applyBtn.addEventListener("click", ()=>{
    const idx = parseInt(selectEl?.value || "-1", 10);
    if(idx < 0 || !FEEDBACK_SOURCES[idx]) return;
    const src = { index: idx, label: FEEDBACK_SOURCES[idx].label, file: FEEDBACK_SOURCES[idx].file };
    setSelectedFeedbackSource(saveJSON, LS_BASE, studentId(), src);
    const s = getStudentById(studentId());
    if(s && s.feedback){
      s.feedback.sourceLabel = src.label;
      s.feedback.sourceFile = src.file;
    }
    renderStudentFeedback();
    alert("Feedback source applied.");
  });
}

export function bindFeedbackSourceManager(btn, openManager){
  if(!btn) return;
  btn.addEventListener("click", openManager);
}
