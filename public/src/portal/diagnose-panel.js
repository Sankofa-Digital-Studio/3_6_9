import { createAccordionController } from "./accordion.js";
import { escapeHtml } from "./utils.js";

function renderPill(pill) {
  if (!pill?.label) return "";
  const tone = pill.tone ? ` ${pill.tone}` : "";
  return `<span class="pill${tone}">${escapeHtml(String(pill.label))}</span>`;
}

function renderSummaryCards(cards = []) {
  if (!Array.isArray(cards) || !cards.length) return '<div class="empty">No diagnose summary yet.</div>';
  return `
    <div class="roadmap-summary diagnose-summary-grid">
      ${cards.map((card) => `
        <article class="roadmap-stat">
          <div class="label">${escapeHtml(String(card.label || "--"))}</div>
          <div class="value">${escapeHtml(String(card.value || "--"))}</div>
        </article>
      `).join("")}
    </div>
  `;
}

function renderTopic(topic) {
  return `
    <section class="diagnose-topic-item">
      <button
        class="diagnose-topic-trigger"
        type="button"
        data-diagnose-topic-trigger="${escapeHtml(String(topic.id))}"
        aria-expanded="${topic.expanded ? "true" : "false"}"
      >
        <span class="diagnose-trigger-copy">
          <span class="diagnose-trigger-title">${escapeHtml(String(topic.title || "Topic"))}</span>
          <span class="diagnose-trigger-summary">${escapeHtml(String(topic.summary || ""))}</span>
        </span>
        <span class="diagnose-trigger-meta">
          ${renderPill(topic.badge)}
          <span class="diagnose-trigger-chevron" aria-hidden="true">+</span>
        </span>
      </button>
      <div class="diagnose-topic-panel hidden" data-diagnose-topic-panel="${escapeHtml(String(topic.id))}">
        <div class="card diagnose-topic-card">
          <div class="diagnose-topic-meta-row">
            <span class="pill">${escapeHtml(String(topic.weight || "Medium"))} weight</span>
            ${renderPill(topic.evidencePill)}
          </div>
          <div class="grid two diagnose-topic-form">
            <div>
              <label>Comfortable?</label>
              <select data-comfortable="${escapeHtml(String(topic.topicId))}">
                <option value="false"${topic.comfortable ? "" : " selected"}>Not yet</option>
                <option value="true"${topic.comfortable ? " selected" : ""}>Yes</option>
              </select>
            </div>
            <div>
              <label>Confidence (0-100)</label>
              <input data-confidence="${escapeHtml(String(topic.topicId))}" type="number" min="0" max="100" value="${escapeHtml(String(topic.confidence))}" />
            </div>
          </div>
          <label style="margin-top:8px;">Lecturer note</label>
          <textarea data-note="${escapeHtml(String(topic.topicId))}">${escapeHtml(String(topic.note || ""))}</textarea>
        </div>
      </div>
    </section>
  `;
}

function renderPaper(paper) {
  return `
    <section class="diagnose-paper-item">
      <button
        class="diagnose-paper-trigger"
        type="button"
        data-diagnose-paper-trigger="${escapeHtml(String(paper.id))}"
        aria-expanded="${paper.expanded ? "true" : "false"}"
      >
        <span class="diagnose-trigger-copy">
          <span class="diagnose-trigger-title">${escapeHtml(String(paper.title || "Paper"))}</span>
          <span class="diagnose-trigger-summary">${escapeHtml(String(paper.summary || ""))}</span>
        </span>
        <span class="diagnose-trigger-meta">
          ${renderPill(paper.badge)}
          <span class="diagnose-trigger-chevron" aria-hidden="true">+</span>
        </span>
      </button>
      <div class="diagnose-paper-panel hidden" data-diagnose-paper-panel="${escapeHtml(String(paper.id))}">
        <div class="diagnose-paper-body" data-diagnose-topic-root="${escapeHtml(String(paper.id))}">
          <div class="diagnose-paper-meta">
            ${renderPill({ label: paper.focus || "Focus pending" })}
            ${renderPill({ label: paper.supportLabel || "Needs mapping", tone: paper.badge?.tone || "warn" })}
          </div>
          <div class="diagnose-topic-stack">
            ${(paper.topics || []).map((topic) => renderTopic(topic)).join("")}
          </div>
        </div>
      </div>
    </section>
  `;
}

export function createDiagnosePanel({ root, onSave, onDraftChange }) {
  const paperAccordion = createAccordionController({ root, allowMultiple: false });
  let topicAccordions = [];
  let eventsBound = false;
  let currentPaperId = null;
  const currentTopicIds = new Map();

  function destroyTopicAccordions() {
    for (const entry of topicAccordions) entry?.controller?.destroy?.();
    topicAccordions = [];
  }

  function bindEvents() {
    if (eventsBound || !root) return;
    root.addEventListener("click", (event) => {
      const saveBtn = event.target.closest('[data-diagnose-action="save"]');
      if (saveBtn) {
        onSave?.();
        return;
      }

      const paperTrigger = event.target.closest("[data-diagnose-paper-trigger]");
      if (paperTrigger) {
        const id = paperTrigger.getAttribute("data-diagnose-paper-trigger");
        if (id) {
          window.requestAnimationFrame(() => {
            currentPaperId = paperAccordion.isExpanded(id) ? id : null;
          });
        }
        return;
      }

      const topicTrigger = event.target.closest("[data-diagnose-topic-trigger]");
      if (!topicTrigger) return;
      const id = topicTrigger.getAttribute("data-diagnose-topic-trigger");
      const paperRoot = topicTrigger.closest("[data-diagnose-topic-root]");
      const paperId = paperRoot?.getAttribute("data-diagnose-topic-root");
      if (!id || !paperId) return;
      const controller = topicAccordions.find((item) => item.paperId === paperId)?.controller;
      if (!controller) return;
      window.requestAnimationFrame(() => {
        currentTopicIds.set(paperId, controller.isExpanded(id) ? id : null);
      });
    });

    const onDraftEvent = (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (!target.matches("[data-comfortable], [data-confidence], [data-note]")) return;
      onDraftChange?.();
    };

    root.addEventListener("input", onDraftEvent);
    root.addEventListener("change", onDraftEvent);
    eventsBound = true;
  }

  function bindPaperAccordions() {
    paperAccordion.destroy();
    const triggers = root.querySelectorAll("[data-diagnose-paper-trigger]");
    for (const trigger of triggers) {
      const id = trigger.getAttribute("data-diagnose-paper-trigger");
      if (!id) continue;
      const panel = root.querySelector(`[data-diagnose-paper-panel="${id}"]`);
      paperAccordion.register(trigger, panel, { id, expanded: trigger.getAttribute("aria-expanded") === "true" });
    }
    const defaultPaperId = currentPaperId || triggers[0]?.getAttribute("data-diagnose-paper-trigger");
    if (defaultPaperId) {
      paperAccordion.open(defaultPaperId);
      currentPaperId = defaultPaperId;
    }
  }

  function bindTopicAccordions() {
    destroyTopicAccordions();
    const paperRoots = root.querySelectorAll("[data-diagnose-topic-root]");
    for (const paperRoot of paperRoots) {
      const paperId = paperRoot.getAttribute("data-diagnose-topic-root");
      if (!paperId) continue;
      const controller = createAccordionController({ root: paperRoot, allowMultiple: false });
      const triggers = paperRoot.querySelectorAll("[data-diagnose-topic-trigger]");
      for (const trigger of triggers) {
        const id = trigger.getAttribute("data-diagnose-topic-trigger");
        if (!id) continue;
        const panel = paperRoot.querySelector(`[data-diagnose-topic-panel="${id}"]`);
        controller.register(trigger, panel, { id, expanded: trigger.getAttribute("aria-expanded") === "true" });
      }
      const defaultTopicId = currentTopicIds.get(paperId) || triggers[0]?.getAttribute("data-diagnose-topic-trigger");
      if (defaultTopicId) {
        controller.open(defaultTopicId);
        currentTopicIds.set(paperId, defaultTopicId);
      }
      topicAccordions.push({ paperId, controller });
    }
  }

  function render(model) {
    if (!root) return;
    bindEvents();

    if (model.empty) {
      root.innerHTML = `<div class="empty">${escapeHtml(String(model.empty))}</div>`;
      destroyTopicAccordions();
      paperAccordion.destroy();
      return;
    }

    root.innerHTML = `
      <div class="diagnose-panel">
        <section class="card diagnose-head">
          <div class="section-head">
            <div>
              <h2>${escapeHtml(String(model.title || "Diagnose"))}</h2>
              <p class="helper-copy">${escapeHtml(String(model.helper || ""))}</p>
            </div>
            <button class="btn primary" type="button" data-diagnose-action="save" ${model.saveDisabled ? "disabled" : ""}>Save Comfort Map</button>
          </div>
          <div data-diagnose-summary>${renderSummaryCards(model.summaryCards)}</div>
        </section>

        <div class="diagnose-paper-stack">
          ${(model.papers || []).map((paper) => renderPaper(paper)).join("")}
        </div>
      </div>
    `;

    bindPaperAccordions();
    bindTopicAccordions();
  }

  function updateSummary({ cards = [], saveDisabled = false } = {}) {
    if (!root) return;
    const summaryEl = root.querySelector("[data-diagnose-summary]");
    const saveBtn = root.querySelector('[data-diagnose-action="save"]');
    if (summaryEl) summaryEl.innerHTML = renderSummaryCards(cards);
    if (saveBtn) saveBtn.disabled = !!saveDisabled;
  }

  return {
    render,
    updateSummary,
  };
}


