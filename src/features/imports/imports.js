export function renderImportList(ctx){
  const { pdfImportList, getImports } = ctx;
  if(!pdfImportList) return;
  const items = getImports();
  if(!items.length){
    pdfImportList.innerHTML = '<div class="text-xs text-amber-100/60">No imports yet.</div>';
    return;
  }
  pdfImportList.innerHTML = '';
  items.slice(0,8).forEach(item=>{
    const row = document.createElement('div');
    row.className = 'panel rounded-xl p-3';
    row.innerHTML = `
      <div class="text-sm font-semibold">${item.title || 'Untitled'} <span class="chip text-xs px-2 py-1 rounded-full">${item.type}</span></div>
      <div class="text-xs text-amber-100/60">${item.source || 'PDF'} | pages ${item.pages || '--'} | ${item.topic || 'General'}</div>
      <div class="text-xs text-amber-100/70 mt-2">${(item.extract || '').slice(0,160)}${(item.extract || '').length>160?'...':''}</div>
    `;
    pdfImportList.appendChild(row);
  });
}

export function renderAssessmentBank(ctx){
  const { assessmentList, getLocalAssessments } = ctx;
  if(!assessmentList) return;
  const list = getLocalAssessments();
  if(!list.length){
    assessmentList.innerHTML = '<div class="text-xs text-amber-100/60">No assessments yet.</div>';
    return;
  }
  assessmentList.innerHTML = '';
  list.forEach(item=>{
    const row = document.createElement('div');
    row.className = 'panel rounded-xl p-3';
    const templates = (item.templates || []).map(t=>`<div class="text-xs text-amber-100/70">- ${t.prompt}</div>`).join("");
    row.innerHTML = `
      <div class="text-sm font-semibold">${item.title || 'Assessment'}</div>
      <div class="text-xs text-amber-100/60">${item.source || 'PDF'} | pages ${item.pages || '--'} | ${item.topic || 'General'}</div>
      <div class="text-xs text-amber-100/70 mt-2">${(item.extract || '').slice(0,160)}${(item.extract || '').length>160?'...':''}</div>
      ${templates ? `<div class="text-xs text-amber-100/60 mt-2">Templates:</div><div class="grid gap-1 mt-1">${templates}</div>` : ``}
    `;
    assessmentList.appendChild(row);
  });
}
