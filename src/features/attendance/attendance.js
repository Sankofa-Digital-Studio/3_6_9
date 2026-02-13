export function getAttendanceAll(loadJSON, LS_ATTENDANCE, studentId){
  return loadJSON(LS_ATTENDANCE(studentId), {});
}
export function setAttendanceAll(saveJSON, LS_ATTENDANCE, studentId, obj){
  saveJSON(LS_ATTENDANCE(studentId), obj);
}
export function getAttendanceDay(loadJSON, LS_ATTENDANCE, studentId, dateStr){
  const all = getAttendanceAll(loadJSON, LS_ATTENDANCE, studentId);
  return all[dateStr] || {};
}
export function setAttendanceDay(saveJSON, LS_ATTENDANCE, studentId, dateStr, day){
  const all = getAttendanceAll(loadJSON, LS_ATTENDANCE, studentId);
  all[dateStr] = day;
  setAttendanceAll(saveJSON, LS_ATTENDANCE, studentId, all);
}

export function getTodayKey(){
  return new Date().toISOString().slice(0,10);
}

export function getAttendanceCode(loadJSON, LS_ATTENDANCE_CODE){
  return loadJSON(LS_ATTENDANCE_CODE(), { code:"", date:getTodayKey() });
}
export function setAttendanceCode(saveJSON, LS_ATTENDANCE_CODE, code){
  saveJSON(LS_ATTENDANCE_CODE(), { code, date:getTodayKey() });
}

export function updateAttendanceLock(ctx){
  const { MODE, attendanceLock, startPracticeBtn, startClosureBtn, getAttendanceDay, studentId } = ctx;
  if(!attendanceLock) return;
  if(MODE === "lecturer"){
    attendanceLock.style.display = "none";
    if(startPracticeBtn) startPracticeBtn.disabled = false;
    if(startClosureBtn) startClosureBtn.disabled = false;
    return;
  }

  const today = getTodayKey();
  const day = getAttendanceDay(today);
  const hasMarked = day && day[studentId] && day[studentId].status === "present";
  if(hasMarked){
    attendanceLock.style.display = "none";
    if(startPracticeBtn) startPracticeBtn.disabled = false;
    if(startClosureBtn) startClosureBtn.disabled = false;
    return;
  }
  attendanceLock.style.display = "block";
  attendanceLock.innerHTML = `<strong>Attendance required:</strong> Ask your lecturer for today’s code 
and mark attendance before practice.
  <div class="flex gap-2 mt-2"><button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" 
id="attendanceEnterBtn" type="button">Enter code</button></div>`;
  if(startPracticeBtn) startPracticeBtn.disabled = true;
  if(startClosureBtn) startClosureBtn.disabled = true;
}

export function openAttendancePrompt(ctx){
  const { openModal, closeModal, modalDom, loadJSON, saveJSON, LS_ATTENDANCE, LS_ATTENDANCE_CODE, studentId } = ctx;
  openModal(modalDom, "Attendance check", `
    <div class="panel rounded-xl p-3">
      <div class="text-xs text-amber-100/70">Enter the code shown by your lecturer. This is a local check (no backend).</div>
      <input id="attendanceCodeEntry" class="w-full mt-2 rounded-xl bg-black/40 border border-amber-200/20 text-sm px-3 py-2" placeholder="Code" />
      <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs mt-2" id="attendanceSubmitBtn" type="button">Confirm</button>
    </div>
  `);

  setTimeout(()=>{
    document.getElementById("attendanceSubmitBtn")?.addEventListener("click", ()=>{
      const input = document.getElementById("attendanceCodeEntry")?.value?.trim() || "";
      const codeObj = getAttendanceCode(loadJSON, LS_ATTENDANCE_CODE);
      if(!input || !codeObj?.code || input !== codeObj.code){
        alert("Incorrect code. Ask your lecturer.");
        return;
      }
      const all = getAttendanceAll(loadJSON, LS_ATTENDANCE, studentId);
      const day = all[getTodayKey()] || {};
      day[studentId] = { status:"present", note:"" };
      all[getTodayKey()] = day;
      setAttendanceAll(saveJSON, LS_ATTENDANCE, studentId, all);
      closeModal(modalDom);
    });
  }, 0);
}

export function renderAttendance(ctx){
  const {
    MODE,
    attendanceDate,
    attendanceList,
    STUDENTS,
    getAttendanceDay,
    getTodayKey
  } = ctx;
  if(!attendanceDate || !attendanceList) return;
  const dateStr = attendanceDate.value || getTodayKey();
  const day = getAttendanceDay(dateStr);

  if(MODE === "lecturer"){
    attendanceList.innerHTML = `
      <div class="panel rounded-xl p-3">
        <div class="text-xs text-amber-100/60">Set daily code (lecturer)</div>
        <input id="attendanceCodeInput" class="w-full mt-2 rounded-xl bg-black/40 border border-amber-200/20 text-sm px-3 py-2" placeholder="Code" />
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs mt-2" id="attendanceCodeSaveBtn" type="button">Save code</button>
      </div>
      <div class="grid gap-2 mt-3">
        ${STUDENTS.map(s=>{
          const st = day[s.id] || { status:"absent", note:"" };
          return `
            <div class="panel rounded-xl p-3">
              <div class="text-sm font-semibold">${s.studentName}</div>
              <div class="flex gap-2 mt-2 text-xs">
                <select data-attendance-status="${s.id}" class="rounded-xl bg-black/40 border border-amber-200/20 px-2 py-1">
                  <option value="present" ${st.status==="present" ? "selected" : ""}>present</option>
                  <option value="late" ${st.status==="late" ? "selected" : ""}>late</option>
                  <option value="absent" ${st.status==="absent" ? "selected" : ""}>absent</option>
                </select>
                <input data-attendance-note="${s.id}" class="flex-1 rounded-xl bg-black/40 border border-amber-200/20 px-2 py-1" placeholder="note" value="${st.note || ""}" />
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
    return;
  }

  attendanceList.innerHTML = `
    <div class="panel rounded-xl p-3">
      <div class="text-xs text-amber-100/60">Your attendance</div>
      <div class="text-xs text-amber-100/70 mt-2">Marked: ${day?.[ctx.studentId]?.status || "not yet"}</div>
    </div>
  `;
}

export function bindAttendanceEvents(ctx){
  const {
    attendanceDate,
    attendanceAllPresentBtn,
    attendanceClearBtn,
    attendanceList,
    STUDENTS,
    loadJSON,
    saveJSON,
    LS_ATTENDANCE,
    LS_ATTENDANCE_CODE,
    studentId,
    getAttendanceDay,
    setAttendanceDay
  } = ctx;

  if(attendanceDate){
    attendanceDate.addEventListener("change", ctx.renderAttendance);
  }
  if(attendanceAllPresentBtn){
    attendanceAllPresentBtn.addEventListener("click", ()=>{
      if(!attendanceDate?.value) return;
      const day = getAttendanceDay(attendanceDate.value);
      STUDENTS.forEach(s=>{ day[s.id] = { status:"present", note: day[s.id]?.note || "" }; });
      setAttendanceDay(attendanceDate.value, day);
      ctx.renderAttendance();
    });
  }
  if(attendanceClearBtn){
    attendanceClearBtn.addEventListener("click", ()=>{
      if(!attendanceDate?.value) return;
      const all = getAttendanceAll(loadJSON, LS_ATTENDANCE, studentId());
      delete all[attendanceDate.value];
      setAttendanceAll(saveJSON, LS_ATTENDANCE, studentId(), all);
      ctx.renderAttendance();
    });
  }
  if(attendanceList){
    attendanceList.addEventListener("click", (e)=>{
      if(e.target?.id === "attendanceCodeSaveBtn"){
        const val = document.getElementById("attendanceCodeInput")?.value?.trim() || "";
        setAttendanceCode(saveJSON, LS_ATTENDANCE_CODE, val);
        alert("Attendance code saved.");
      }
    });
    attendanceList.addEventListener("change", (e)=>{
      const statusId = e.target?.dataset?.attendanceStatus;
      const noteId = e.target?.dataset?.attendanceNote;
      if(!attendanceDate?.value) return;
      const day = getAttendanceDay(attendanceDate.value);
      if(statusId){
        day[statusId] = day[statusId] || { status:"absent", note:"" };
        day[statusId].status = e.target.value;
      }
      if(noteId){
        day[noteId] = day[noteId] || { status:"absent", note:"" };
        day[noteId].note = e.target.value;
      }
      setAttendanceDay(attendanceDate.value, day);
    });
  }
}
