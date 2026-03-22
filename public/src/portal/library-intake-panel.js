import { escapeHtml } from "./utils.js";

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\.html?$/i, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 72) || "lesson_item";
}

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function normaliseWhitespace(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function inferPaper(text) {
  const haystack = String(text || "").toLowerCase();
  if (/(paper\s*2|trig|geometry|probability|data handling|euclidean)/.test(haystack)) return "paper_2";
  return "paper_1";
}

function inferCategory(text) {
  const haystack = String(text || "").toLowerCase();
  const pairs = [
    ["Number Patterns", /number pattern|sequence|series/],
    ["Functions", /function|graph|inverse|domain|range/],
    ["Algebraic Equations", /equation|factor|quadratic|linear|algebra/],
    ["Logarithms and Exponentials", /logarithm|log law|exponential/],
    ["Trigonometry", /trig|sine|cosine|tangent|identity/],
    ["Analytical Geometry", /analytical geometry|gradient|straight line|circle/],
    ["Euclidean Geometry", /euclidean|theorem|angle|proof/],
    ["Probability and Data Handling", /probability|data handling|statistics|box and whisker/],
    ["Finance", /finance|interest|annuit/],
  ];

  for (const [label, pattern] of pairs) {
    if (pattern.test(haystack)) return label;
  }
  return "General Lesson";
}

function inferTags(text) {
  const haystack = String(text || "").toLowerCase();
  const tags = [];
  if (/(lesson|teach|worked example|method)/.test(haystack)) tags.push("lesson");
  if (/decoder|interpret|what are they asking/.test(haystack)) tags.push("decoder");
  if (/trap|mistake|leak|common error/.test(haystack)) tags.push("common_traps");
  if (/examiner|mark allocation|memo|marking guideline/.test(haystack)) tags.push("marking");
  if (/confidence|cbt|mindset|panic/.test(haystack)) tags.push("confidence_support");
  if (/paper 1/.test(haystack)) tags.push("paper_1");
  if (/paper 2/.test(haystack)) tags.push("paper_2");
  return unique(tags);
}

function buildSummary(paragraphs, bodyText) {
  const preferred = paragraphs.find((text) => text.length > 60) || paragraphs[0] || bodyText;
  return normaliseWhitespace(preferred).slice(0, 220);
}

function classifyListItems(items) {
  if (!items.length) {
    return {
      steps: [],
      practice: [],
      traps: [],
      decoder: [],
      marks: [],
      fallback: [],
    };
  }

  const filtered = items
    .filter((item) => item.text.length > 3)
    .filter((item) => !/copyright|all rights reserved/i.test(item.text));

  const stepItems = filtered.filter((item) => /(step|method|process|working|solution)/i.test(item.context));
  const practiceItems = filtered.filter((item) => /(practice|question|drill|activity|exercise|try)/i.test(item.context));
  const trapItems = filtered.filter((item) => /(trap|mistake|error|watch|leak|avoid)/i.test(item.context));
  const decoderItems = filtered.filter((item) => /(decoder|interpret|understand|what are they asking|read the question)/i.test(item.context));
  const markItems = filtered.filter((item) => /(mark|allocation|memo|examiner|award)/i.test(item.context));

  const fallback = filtered.map((item) => item.text);
  return {
    steps: unique((stepItems.length ? stepItems : filtered.slice(0, 6)).map((item) => item.text)).slice(0, 6),
    practice: unique((practiceItems.length ? practiceItems : filtered.filter((item) => /\?/.test(item.text))).map((item) => item.text)).slice(0, 6),
    traps: unique(trapItems.map((item) => item.text)).slice(0, 6),
    decoder: unique(decoderItems.map((item) => item.text)).slice(0, 5),
    marks: unique(markItems.map((item) => item.text)).slice(0, 6),
    fallback: fallback.slice(0, 6),
  };
}

function parseHtmlFile(fileName, html) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(html || ""), "text/html");
  const bodyText = normaliseWhitespace(doc.body?.textContent || "");
  const title =
    normaliseWhitespace(doc.querySelector("title")?.textContent)
    || normaliseWhitespace(doc.querySelector("h1")?.textContent)
    || fileName.replace(/\.html?$/i, "");

  const paragraphs = unique(
    Array.from(doc.querySelectorAll("p"))
      .map((node) => normaliseWhitespace(node.textContent))
      .filter((text) => text.length > 25)
  );

  const headingMap = Array.from(doc.querySelectorAll("h1, h2, h3, h4"))
    .map((node) => normaliseWhitespace(node.textContent))
    .filter(Boolean);

  const listItems = Array.from(doc.querySelectorAll("li")).map((node) => {
    const context = normaliseWhitespace(
      node.closest("section, article, div")?.querySelector("h1, h2, h3, h4")?.textContent
      || node.parentElement?.previousElementSibling?.textContent
      || ""
    );
    return {
      text: normaliseWhitespace(node.textContent),
      context,
    };
  });

  const extracted = classifyListItems(listItems);
  const combinedText = [title, bodyText, headingMap.join(" "), extracted.fallback.join(" ")].join(" ");
  const category = inferCategory(combinedText);
  const paperId = inferPaper(combinedText);
  const tags = inferTags(combinedText);
  const summary = buildSummary(paragraphs, bodyText);

  const decoder =
    extracted.decoder.length
      ? extracted.decoder
      : paragraphs.filter((text) => /(understand|interpret|what the question wants|read carefully)/i.test(text)).slice(0, 3);
  const commonTraps =
    extracted.traps.length
      ? extracted.traps
      : paragraphs.filter((text) => /(mistake|trap|avoid|watch out|common error)/i.test(text)).slice(0, 4);
  const markAllocation =
    extracted.marks.length
      ? extracted.marks
      : extracted.steps.map((step, index) => `Mark-bearing step ${index + 1}: ${step}`).slice(0, 5);
  const practice = extracted.practice.length ? extracted.practice : paragraphs.filter((text) => /\?/.test(text)).slice(0, 5);
  const steps = extracted.steps.length ? extracted.steps : extracted.fallback;

  const lessonRecord = {
    id: slugify(title || fileName),
    category,
    title,
    summary,
    steps,
    practice,
    paper_id: paperId,
    decoder,
    common_traps: commonTraps,
    mark_allocation_steps: markAllocation,
    source_name: fileName,
    extraction_notes: unique(headingMap).slice(0, 8),
  };

  const manifestRecord = {
    id: slugify(`${paperId}_${category}_${fileName}`),
    title,
    kind: "lesson_record",
    tags: unique([category.toLowerCase().replace(/\s+/g, "_"), ...tags]),
    source_name: fileName,
    paper_id: paperId,
    status: "extracted",
    path: "",
    updated_at: new Date().toISOString(),
  };

  return {
    fileName,
    lessonRecord,
    manifestRecord,
    preview: {
      title,
      summary,
      category,
      paperId,
      stepCount: steps.length,
      practiceCount: practice.length,
      decoderCount: decoder.length,
      trapCount: commonTraps.length,
    },
  };
}

function buildDownload(name, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 400);
}

function statusTone(status) {
  if (status === "approved" || status === "published") return "ok";
  if (status === "reviewed" || status === "publishing") return "warn";
  if (status === "error") return "err";
  return "";
}

function statusLabel(status) {
  return {
    parsed: "Parsed",
    reviewed: "Reviewed",
    approved: "Approved",
    publishing: "Publishing",
    published: "Published",
    error: "Error",
  }[status] || "Parsed";
}

export function createLibraryIntakePanel({ root, onStatus, onPublish }) {
  const state = {
    items: [],
    selectedId: "",
    bound: false,
    publishing: false,
  };

  let currentModel = {
    libraryCount: 0,
    lessonCount: 0,
    visible: false,
    publishHint: "Publish writes through the local API when available.",
  };

  function selectedItem() {
    return state.items.find((item) => item.id === state.selectedId) || state.items[0] || null;
  }

  function notify(message) {
    if (typeof onStatus === "function") onStatus(message);
  }

  function reviewedCount() {
    return state.items.filter((item) => item.status === "reviewed").length;
  }

  function approvedItems() {
    return state.items.filter((item) => item.status === "approved");
  }

  function render(model) {
    currentModel = model || currentModel;
    if (!root) return;
    bindEvents();

    const visible = !!currentModel.visible;
    root.classList.toggle("hidden", !visible);
    if (!visible) {
      root.innerHTML = "";
      return;
    }

    const selected = selectedItem();
    const hasItems = state.items.length > 0;
    const canReviewSelected = !!selected && ["parsed", "error"].includes(selected.status);
    const canApproveSelected = !!selected && ["reviewed", "error"].includes(selected.status);
    const canPublishSelected = !!selected && selected.status === "approved" && !state.publishing && typeof onPublish === "function";
    const canPublishBatch = approvedItems().length > 0 && !state.publishing && typeof onPublish === "function";

    root.innerHTML = `
      <section class="card lesson-intake-shell">
        <div class="lesson-intake-head">
          <div>
            <h2>Lesson Intake and Extraction</h2>
            <p class="desk-helper">Upload raw lesson HTML, review the extraction, approve it, then publish normalized JSON into the Paper 1 library.</p>
          </div>
          <div class="lesson-intake-stats">
            <span class="pill">Indexed resources: ${escapeHtml(currentModel.libraryCount || 0)}</span>
            <span class="pill">Lesson records: ${escapeHtml(currentModel.lessonCount || 0)}</span>
            <span class="pill ${hasItems ? "warn" : ""}">Intake queue: ${escapeHtml(state.items.length)}</span>
            <span class="pill">Reviewed: ${escapeHtml(reviewedCount())}</span>
            <span class="pill ok">Approved: ${escapeHtml(approvedItems().length)}</span>
          </div>
        </div>

        <div class="lesson-intake-dropzone">
          <input id="lessonUploadInput" type="file" accept=".html,.htm,text/html" multiple class="hidden" />
          <div>
            <strong>Workflow:</strong> Parse -> Review -> Approve -> Publish
            <p class="desk-helper">${escapeHtml(currentModel.publishHint || "Publish writes through the local API when available.")}</p>
          </div>
          <div class="lesson-intake-actions">
            <button class="btn" type="button" data-intake-action="choose">Choose HTML Files</button>
            <button class="btn" type="button" data-intake-action="review-selected" ${canReviewSelected ? "" : "disabled"}>Mark Reviewed</button>
            <button class="btn" type="button" data-intake-action="approve-selected" ${canApproveSelected ? "" : "disabled"}>Approve Selected</button>
            <button class="btn" type="button" data-intake-action="publish-selected" ${canPublishSelected ? "" : "disabled"}>Publish Selected</button>
            <button class="btn" type="button" data-intake-action="publish-batch" ${canPublishBatch ? "" : "disabled"}>Publish Approved Batch</button>
            <button class="btn" type="button" data-intake-action="export-selected" ${hasItems ? "" : "disabled"}>Export Selected JSON</button>
            <button class="btn" type="button" data-intake-action="export-batch" ${hasItems ? "" : "disabled"}>Export Batch JSON</button>
            <button class="btn" type="button" data-intake-action="clear" ${hasItems ? "" : "disabled"}>Clear Queue</button>
          </div>
        </div>

        <div class="grid two lesson-intake-layout">
          <div class="lesson-intake-list">
            <h3>Extracted Files</h3>
            ${hasItems
              ? state.items.map((item) => `
                <button class="lesson-intake-item ${item.id === state.selectedId ? "active" : ""}" type="button" data-intake-item="${escapeHtml(item.id)}">
                  <span class="lesson-intake-item-title">${escapeHtml(item.extracted.preview.title || item.fileName)}</span>
                  <span class="lesson-intake-item-meta">${escapeHtml(item.extracted.preview.category)} | ${escapeHtml(item.extracted.preview.paperId.toUpperCase().replace("_", " "))}</span>
                  <span class="lesson-intake-item-meta">${escapeHtml(item.fileName)} | ${escapeHtml(Math.max(1, Math.round(item.fileSize / 1024)))} KB</span>
                  <span class="pill small ${statusTone(item.status)}">${escapeHtml(statusLabel(item.status))}</span>
                </button>
              `).join("")
              : `<div class="empty">No lesson files extracted yet.</div>`}
          </div>

          <div class="lesson-intake-preview">
            ${selected ? `
              <div class="card lesson-preview-card">
                <div class="section-head">
                  <h3>${escapeHtml(selected.extracted.preview.title)}</h3>
                  <span class="pill ${statusTone(selected.status)}">${escapeHtml(statusLabel(selected.status))}</span>
                </div>
                <p>${escapeHtml(selected.extracted.preview.summary || "No summary extracted.")}</p>
                <div class="lesson-preview-metrics">
                  <span class="pill">Paper: ${escapeHtml(selected.extracted.preview.paperId.toUpperCase().replace("_", " "))}</span>
                  <span class="pill">Steps: ${escapeHtml(selected.extracted.preview.stepCount)}</span>
                  <span class="pill">Practice: ${escapeHtml(selected.extracted.preview.practiceCount)}</span>
                  <span class="pill">Decoder: ${escapeHtml(selected.extracted.preview.decoderCount)}</span>
                  <span class="pill">Traps: ${escapeHtml(selected.extracted.preview.trapCount)}</span>
                </div>
                <p class="desk-helper">Current state: ${escapeHtml(statusLabel(selected.status))}. Approval is required before publish.</p>
              </div>

              <div class="grid lesson-preview-sections">
                <article class="card">
                  <h3>Teaching Steps</h3>
                  ${selected.extracted.lessonRecord.steps.length
                    ? `<ul>${selected.extracted.lessonRecord.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ul>`
                    : `<div class="empty">No step structure extracted.</div>`}
                </article>
                <article class="card">
                  <h3>Practice / Exam Prompts</h3>
                  ${selected.extracted.lessonRecord.practice.length
                    ? `<ul>${selected.extracted.lessonRecord.practice.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ul>`
                    : `<div class="empty">No practice prompts extracted.</div>`}
                </article>
                <article class="card">
                  <h3>Decoder / Interpreter</h3>
                  ${selected.extracted.lessonRecord.decoder.length
                    ? `<ul>${selected.extracted.lessonRecord.decoder.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ul>`
                    : `<div class="empty">No decoder guidance extracted.</div>`}
                </article>
                <article class="card">
                  <h3>Common Traps and Leaks</h3>
                  ${selected.extracted.lessonRecord.common_traps.length
                    ? `<ul>${selected.extracted.lessonRecord.common_traps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ul>`
                    : `<div class="empty">No common traps extracted.</div>`}
                </article>
                <article class="card">
                  <h3>Mark Allocation and Step Language</h3>
                  ${selected.extracted.lessonRecord.mark_allocation_steps.length
                    ? `<ul>${selected.extracted.lessonRecord.mark_allocation_steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ul>`
                    : `<div class="empty">No mark-bearing steps inferred.</div>`}
                </article>
                <article class="card">
                  <h3>Normalized Output</h3>
                  <pre class="lesson-intake-json">${escapeHtml(JSON.stringify({
                    lesson: selected.extracted.lessonRecord,
                    manifest: selected.extracted.manifestRecord,
                  }, null, 2))}</pre>
                </article>
              </div>
            ` : `<div class="empty">Choose lesson HTML files to preview extracted structure.</div>`}
          </div>
        </div>
      </section>
    `;
  }

  async function parseFiles(files) {
    const htmlFiles = Array.from(files || []).filter((file) => /\.html?$/i.test(file.name));
    const nextItems = [];
    for (const file of htmlFiles) {
      const html = await file.text();
      nextItems.push({
        id: slugify(`${Date.now()}_${file.name}`),
        fileName: file.name,
        fileSize: file.size,
        status: "parsed",
        extracted: parseHtmlFile(file.name, html),
      });
    }
    state.items = nextItems;
    state.selectedId = nextItems[0]?.id || "";
    render(currentModel);
    notify(nextItems.length ? `Extracted ${nextItems.length} HTML lesson files for review.` : "No HTML files were added to the lesson intake.");
  }

  function reviewSelected() {
    const item = selectedItem();
    if (!item) return;
    item.status = "reviewed";
    render(currentModel);
    notify(`Reviewed ${item.fileName}. Approve it before publishing.`);
  }

  function approveSelected() {
    const item = selectedItem();
    if (!item) return;
    item.status = "approved";
    render(currentModel);
    notify(`Approved ${item.fileName}. It is now eligible for publish.`);
  }

  function exportSelected() {
    const item = selectedItem();
    if (!item) return;
    buildDownload(`${slugify(item.extracted.lessonRecord.title || item.fileName)}.json`, {
      lesson: item.extracted.lessonRecord,
      manifest: item.extracted.manifestRecord,
    });
    notify(`Exported extracted JSON for ${item.fileName}.`);
  }

  function exportBatch() {
    if (!state.items.length) return;
    buildDownload("paper1_lesson_intake_batch.json", {
      generated_at: new Date().toISOString(),
      count: state.items.length,
      lessons: state.items.map((item) => item.extracted.lessonRecord),
      manifest_items: state.items.map((item) => item.extracted.manifestRecord),
    });
    notify(`Exported ${state.items.length} extracted lesson records.`);
  }

  async function publish(mode) {
    if (typeof onPublish !== "function" || state.publishing) return;
    const payloadItems = mode === "batch"
      ? approvedItems()
      : [selectedItem()].filter((item) => item?.status === "approved");
    if (!payloadItems.length) return;

    state.publishing = true;
    for (const item of payloadItems) item.status = "publishing";
    render(currentModel);

    try {
      const result = await onPublish({
        scope: mode,
        lessons: payloadItems.map((item) => item.extracted.lessonRecord),
        manifestItems: payloadItems.map((item) => item.extracted.manifestRecord),
      });
      for (const item of payloadItems) item.status = "published";
      render(currentModel);
      notify(`Published ${payloadItems.length} approved lessons to the local library. Lesson bank now has ${result?.lesson_count || currentModel.lessonCount} records.`);
    } catch (err) {
      for (const item of payloadItems) item.status = "approved";
      render(currentModel);
      notify(`Library publish failed: ${err.message}`);
    } finally {
      state.publishing = false;
      render(currentModel);
    }
  }

  function clearIntake() {
    state.items = [];
    state.selectedId = "";
    const input = root?.querySelector("#lessonUploadInput");
    if (input) input.value = "";
    render(currentModel);
    notify("Cleared the lesson intake queue.");
  }

  function bindEvents() {
    if (state.bound || !root) return;
    root.addEventListener("change", (event) => {
      const input = event.target.closest("#lessonUploadInput");
      if (!input?.files) return;
      parseFiles(input.files);
    });

    root.addEventListener("click", (event) => {
      const choose = event.target.closest("[data-intake-action='choose']");
      if (choose) {
        root.querySelector("#lessonUploadInput")?.click();
        return;
      }
      const review = event.target.closest("[data-intake-action='review-selected']");
      if (review) {
        reviewSelected();
        return;
      }
      const approve = event.target.closest("[data-intake-action='approve-selected']");
      if (approve) {
        approveSelected();
        return;
      }
      const publishSelected = event.target.closest("[data-intake-action='publish-selected']");
      if (publishSelected) {
        publish("selected");
        return;
      }
      const publishBatch = event.target.closest("[data-intake-action='publish-batch']");
      if (publishBatch) {
        publish("batch");
        return;
      }
      const exportOne = event.target.closest("[data-intake-action='export-selected']");
      if (exportOne) {
        exportSelected();
        return;
      }
      const exportAll = event.target.closest("[data-intake-action='export-batch']");
      if (exportAll) {
        exportBatch();
        return;
      }
      const clear = event.target.closest("[data-intake-action='clear']");
      if (clear) {
        clearIntake();
        return;
      }
      const item = event.target.closest("[data-intake-item]");
      if (item) {
        state.selectedId = item.getAttribute("data-intake-item") || "";
        render(currentModel);
      }
    });
    state.bound = true;
  }

  return {
    render,
  };
}
