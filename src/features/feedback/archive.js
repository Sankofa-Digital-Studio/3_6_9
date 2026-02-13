export async function saveFeedbackArchiveRemote(item, token){
  if(!token){
    throw new Error("Lecturer access required");
  }
  const resp = await fetch("/api/feedback-archive-save", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-lecturer-token": token
    },
    body: JSON.stringify({
      student_code: item.studentId,
      title: item.title,
      intro: item.intro,
      did_right_html: item.didRightHtml,
      hesitated_html: item.hesitatedHtml,
      why_html: item.whyHtml,
      source_label: item.sourceLabel,
      source_file: item.sourceFile
    })
  });
  if(!resp.ok) throw new Error("Archive save failed");
  const data = await resp.json();
  return data.archive || null;
}

export async function loadFeedbackArchiveRemote(studentCode, token){
  const qs = new URLSearchParams({ student_code: studentCode });
  const headers = { "x-student-code": studentCode };
  if(token) headers["x-lecturer-token"] = token;
  const resp = await fetch(`/api/feedback-archive-list?${qs.toString()}`, {
    headers
  });
  if(!resp.ok) throw new Error("Archive load failed");
  const data = await resp.json();
  return Array.isArray(data.archive) ? data.archive : [];
}

export function bindArchiveHandlers(ctx){
  const { archiveFeedbackBtn, viewArchiveBtn, getStudentById, getStudentId, getToken, modalDom, openModal } = ctx;

  if(archiveFeedbackBtn){
    archiveFeedbackBtn.addEventListener("click", async ()=>{
      const studentId = getStudentId();
      const s = getStudentById(studentId);
      const F = s?.feedback || {};
      try{
        await saveFeedbackArchiveRemote({
          ts: new Date().toISOString(),
          studentId,
          title: F.title || "",
          intro: F.intro || "",
          didRightHtml: F.didRightHtml || "",
          hesitatedHtml: F.hesitatedHtml || "",
          whyHtml: F.whyHtml || "",
          sourceLabel: F.sourceLabel || "",
          sourceFile: F.sourceFile || ""
        }, getToken());
        alert("Feedback archived.");
      } catch {
        alert("Archive failed. Check server connection.");
      }
    });
  }

  if(viewArchiveBtn){
    viewArchiveBtn.addEventListener("click", async ()=>{
      try{
        const list = await loadFeedbackArchiveRemote(getStudentId(), getToken());
        if(!list.length){
          openModal(modalDom, "Feedback archive", "No archived feedback yet.");
          return;
        }
        const html = list.map(item=>{
          const ts = item.created_at || item.ts || "";
          const title = item.title || "";
          const intro = item.intro || "";
          return `<div class="panel rounded-xl p-3"><div class="text-xs text-amber-100/60">${ts}</div><div class="text-sm font-semibold">${title}</div><div class="text-xs text-amber-100/70">${intro}</div></div>`;
        }).join("");
        openModal(modalDom, "Feedback archive", html);
      } catch {
        openModal(modalDom, "Feedback archive", "Archive load failed.");
      }
    });
  }
}
