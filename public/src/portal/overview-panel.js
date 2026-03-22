import { createAccordionController } from "./accordion.js";
import { escapeHtml } from "./utils.js";

function renderPill(pill) {
  if (!pill?.label) return "";
  const tone = pill.tone ? ` ${pill.tone}` : "";
  return `<span class="pill${tone}">${escapeHtml(String(pill.label))}</span>`;
}

function renderMetaList(items = []) {
  if (!Array.isArray(items) || !items.length) return "";
  return `
    <div class="overview-meta-list">
      ${items.map((item) => `<span class="overview-meta-item">${escapeHtml(String(item))}</span>`).join("")}
    </div>
  `;
}

function renderActionRail(primaryAction, actions = []) {
  if (!primaryAction && (!Array.isArray(actions) || !actions.length)) return "";
  const lead = primaryAction
    ? `
      <div class="overview-command-rail">
        <div class="overview-primary-action">
          <button
            class="btn primary guided-cta-btn"
            type="button"
            data-overview-nav="${escapeHtml(String(primaryAction.tab || ""))}"
            ${primaryAction.disabled ? "disabled" : ""}
          >${escapeHtml(String(primaryAction.label || "Open"))}</button>
          ${primaryAction.detail ? `<p class="meta">${escapeHtml(String(primaryAction.detail))}</p>` : ""}
        </div>
        ${Array.isArray(actions) && actions.length ? `
          <div class="overview-action-row">
            ${actions.map((action) => `
              <button class="btn quick small" type="button" data-overview-nav="${escapeHtml(String(action.tab || ""))}">
                ${escapeHtml(String(action.label || "Open"))}
              </button>
            `).join("")}
          </div>
        ` : ""}
      </div>
    `
    : "";
  return lead;
}

function renderDataCards(cards = []) {
  if (!Array.isArray(cards) || !cards.length) {
    return '<div class="empty">No evidence loaded yet.</div>';
  }
  return `
    <div class="overview-data-grid">
      ${cards.map((card) => `
        <article class="overview-data-card">
          <div class="overview-data-label">${escapeHtml(String(card.label || "--"))}</div>
          <div class="overview-data-value-row">
            <div class="overview-data-value">${escapeHtml(String(card.value || "--"))}</div>
            ${card.deltaHtml || ""}
          </div>
          ${card.detail ? `<p class="meta">${escapeHtml(String(card.detail))}</p>` : ""}
        </article>
      `).join("")}
    </div>
  `;
}

function renderSection(section) {
  const badge = renderPill(section.badge);
  const body = section.bodyHtml || renderDataCards(section.cards);

  return `
    <section class="overview-accordion-item">
      <button
        class="overview-accordion-trigger"
        type="button"
        data-accordion-trigger="${escapeHtml(String(section.id))}"
        aria-expanded="${section.expanded ? "true" : "false"}"
      >
        <span class="overview-accordion-copy">
          <span class="overview-accordion-title">${escapeHtml(String(section.title || "Section"))}</span>
          <span class="overview-accordion-summary">${escapeHtml(String(section.summary || ""))}</span>
        </span>
        <span class="overview-accordion-meta">
          ${badge}
          <span class="overview-accordion-chevron" aria-hidden="true">+</span>
        </span>
      </button>
      <div class="overview-accordion-panel hidden" data-accordion-panel="${escapeHtml(String(section.id))}">
        <div class="card overview-accordion-card">
          ${section.intro ? `<p class="helper-copy">${escapeHtml(String(section.intro))}</p>` : ""}
          ${renderActionRail(section.primaryAction, section.actions)}
          ${body}
        </div>
      </div>
    </section>
  `;
}

export function createOverviewPanel({ root, onNavigate }) {
  const accordion = createAccordionController({ root, allowMultiple: false });
  let currentOpenId = null;
  let eventsBound = false;

  function bindEvents() {
    if (eventsBound || !root) return;
    root.addEventListener("click", (event) => {
      const navTarget = event.target.closest("[data-overview-nav]");
      if (navTarget) {
        const tab = navTarget.getAttribute("data-overview-nav");
        if (tab) onNavigate?.(tab);
        return;
      }

      const trigger = event.target.closest("[data-accordion-trigger]");
      if (!trigger) return;
      const id = trigger.getAttribute("data-accordion-trigger");
      if (!id) return;
      window.requestAnimationFrame(() => {
        currentOpenId = accordion.isExpanded(id) ? id : null;
      });
    });
    eventsBound = true;
  }

  function render(model) {
    if (!root) return;
    bindEvents();

    const sections = model.sections || [];
    const defaultOpenId = currentOpenId || sections.find((section) => section.expanded)?.id || sections[0]?.id || null;
    root.innerHTML = `
      <div class="overview-command-center">
        <section class="overview-command-hero">
          <div class="overview-command-head">
            <div>
              <p class="eyebrow">${escapeHtml(String(model.kicker || "Overview"))}</p>
              <h2>${escapeHtml(String(model.title || "Overview"))}</h2>
              <p class="overview-command-sub">${escapeHtml(String(model.subtitle || ""))}</p>
            </div>
            ${renderPill(model.identityPill)}
          </div>
          ${renderActionRail(model.heroPrimaryAction, model.heroActions)}
          ${renderDataCards(model.heroCards)}
          ${renderMetaList(model.heroMeta)}
        </section>

        <div class="overview-accordion-stack">
          ${sections.map((section) => renderSection(section)).join("")}
        </div>
      </div>
    `;

    accordion.destroy();
    accordion.bindFromDom();
    if (defaultOpenId) {
      accordion.open(defaultOpenId);
      currentOpenId = defaultOpenId;
    }
  }

  return {
    render,
  };
}
