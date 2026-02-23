let analysisStaging = [];

function resolveVal(val){
  return (typeof val === "function") ? val() : val;
}

export function getAnalysisAll(loadJSON, LS_ANALYSIS, studentId){
  return loadJSON(LS_ANALYSIS(resolveVal(studentId)), []);
}

export function setAnalysisAll(saveJSON, LS_ANALYSIS, studentId, list){
  saveJSON(LS_ANALYSIS(resolveVal(studentId)), list);
}

export function addAnalysisItems(loadJSON, saveJSON, LS_ANALYSIS, studentId, items){
  const cur = getAnalysisAll(loadJSON, LS_ANALYSIS, studentId);
  const next = cur.concat(items || []);
  setAnalysisAll(saveJSON, LS_ANALYSIS, studentId, next);
}

export function normalizeAnalysisItem(item, ctx){
  const sid = resolveVal(ctx.studentId);
  const cid = resolveVal(ctx.cycleId);
  return {
    studentId: item.studentId || sid,
    cycleId: item.cycleId || cid,
    questionId: item.questionId || "",
    analysis: item.analysis || "",
    score: (item.score ?? null),
    tags: item.tags || [],
    visible: (item.visible ?? false),
    ts: item.ts || new Date().toISOString()
  };
}

export function renderAnalysisList(ctx){
  const { analysisList, loadJSON, LS_ANALYSIS, studentId } = ctx;
  if(!analysisList) return;
  const sid = resolveVal(studentId);
  const all = getAnalysisAll(loadJSON, LS_ANALYSIS, sid).filter(a=>a.studentId === sid);
  if(!all.length){
    analysisList.innerHTML = "<div class=\"text-xs\">No analysis stored for this student yet. See AI_PIPELINE.md for prompt guidance and analysis standards.</div>";
    return;
  }
  analysisList.innerHTML = "";
  all.slice().reverse().forEach((a)=>{
    const div = document.createElement("div");
    div.className = "panel rounded-xl p-3 mb-2";
    div.innerHTML = `<div class="text-xs text-amber-100/60">${a.ts} | Q: ${a.questionId || "--"} | Score: ${a.score ?? "--"}</div>` +
      `<div class="text-sm mt-1">${a.analysis}</div>` +
      `<div class="text-xs text-amber-100/60 mt-2">Tags: ${(a.tags || []).join(", ") || "--"}</div>`;
    analysisList.appendChild(div);
  });
}

export function renderLatestAnalysis(ctx){
  const { analysisLatest, loadJSON, LS_ANALYSIS, studentId, MODE } = ctx;
  if(!analysisLatest) return;
  const sid = resolveVal(studentId);
  const modeVal = resolveVal(MODE);
  const all = getAnalysisAll(loadJSON, LS_ANALYSIS, sid).filter(a=>a.studentId === sid);
  const visible = (modeVal === "lecturer") ? all : all.filter(a=>a.visible);
  if(!visible.length){
    analysisLatest.textContent = "No analysis yet.";
    return;
  }
  const a = visible[visible.length - 1];
  analysisLatest.innerHTML = `<b>Latest:</b> ${a.analysis} <span class="text-xs text-amber-100/60">(Score: ${a.score ?? "--"})</span>`;
}

export async function loadAnalysisFromLink(url){
  const res = await fetch(url, { cache: "no-store" });
  if(!res.ok) throw new Error("Failed to load analysis link.");
  const data = await res.json();
  return Array.isArray(data) ? data : [data];
}

export function parseAnalysisText(text, safeJSONParse){
  const data = safeJSONParse(text, null);
  if(!data) throw new Error("Invalid JSON.");
  return Array.isArray(data) ? data : [data];
}

export function bindAnalysisEvents(ctx){
  const {
    analysisText,
    analysisFile,
    analysisLink,
    analysisLoadBtn,
    analysisSaveBtn,
    analysisList,
    analysisLatest,
    loadJSON,
    saveJSON,
    LS_ANALYSIS,
    safeJSONParse,
    studentId,
    cycleId
  } = ctx;

  if(analysisLoadBtn){
    analysisLoadBtn.addEventListener("click", async ()=>{
      try {
        if(analysisLink?.value){
          analysisStaging = (await loadAnalysisFromLink(analysisLink.value.trim()))
            .map(item=>normalizeAnalysisItem(item, { studentId, cycleId }));
        } else if(analysisFile?.files?.length){
          const text = await analysisFile.files[0].text();
          analysisStaging = parseAnalysisText(text, safeJSONParse)
            .map(item=>normalizeAnalysisItem(item, { studentId, cycleId }));
        } else if(analysisText?.value?.trim()){
          analysisStaging = parseAnalysisText(analysisText.value.trim(), safeJSONParse)
            .map(item=>normalizeAnalysisItem(item, { studentId, cycleId }));
        } else {
          alert("Provide analysis JSON, file, or link.");
          return;
        }
        if(analysisList){
          analysisList.innerHTML = `<div class="text-xs">Loaded ${analysisStaging.length} analysis item(s). Click Save analysis to store.</div>`;
        }
      } catch(e){
        alert("Failed to load analysis: " + e.message);
      }
    });
  }

  if(analysisSaveBtn){
    analysisSaveBtn.addEventListener("click", async ()=>{
      if(!analysisStaging.length){
        alert("No analysis loaded.");
        return;
      }
      const stagedItems = analysisStaging.slice();
      addAnalysisItems(loadJSON, saveJSON, LS_ANALYSIS, studentId, stagedItems);
      analysisStaging = [];
      renderAnalysisList({
        analysisList,
        loadJSON,
        LS_ANALYSIS,
        studentId
      });
      renderLatestAnalysis({
        analysisLatest,
        loadJSON,
        LS_ANALYSIS,
        studentId,
        MODE: ctx.MODE
      });
      if(typeof ctx.onSaved === "function") ctx.onSaved();
      const token = (typeof ctx.getToken === "function") ? ctx.getToken() : "";
      if(!token){
        if(typeof ctx.onRemoteStatus === "function"){
          ctx.onRemoteStatus(false, "Saved locally. Cloud sync skipped (lecturer token required).");
        }
        return;
      }

      try{
        // Backend expects snake_case keys. Keep local storage in camelCase.
        const apiItems = stagedItems.map((i) => ({
          student_code: i.studentId,
          cycle_id: i.cycleId || null,
          question_id: i.questionId || null,
          analysis: i.analysis || "",
          score: i.score ?? null,
          tags: i.tags || [],
          visible: typeof i.visible === "boolean" ? i.visible : false,
        }));
        const resp = await fetch("/api/analysis-ingest", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-lecturer-token": token
          },
          body: JSON.stringify({ items: apiItems })
        });
        if(!resp.ok){
          const detail = await resp.text().catch(()=>"");
          throw new Error(detail || `HTTP ${resp.status}`);
        }
        if(typeof ctx.onRemoteStatus === "function"){
          ctx.onRemoteStatus(true, "Saved locally and synced to cloud.");
        }
      } catch(err){
        if(typeof ctx.onRemoteStatus === "function"){
          ctx.onRemoteStatus(false, `Saved locally. Cloud sync failed: ${err?.message || "unknown error"}`);
        }
      }
    });
  }
}
