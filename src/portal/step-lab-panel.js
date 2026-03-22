import { createAccordionController } from "./accordion.js";

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

export function createStepLabPanel({ root }) {
  const accordion = createAccordionController({ root, allowMultiple: false });
  let bound = false;
  let currentOpenId = null;

  function bindAccordions() {
    accordion.destroy();
    const items = [
      "steplab-setup",
      "steplab-pack",
      "steplab-brief",
      "steplab-timer",
      "steplab-mapping",
      "steplab-review",
    ];

    for (const id of items) {
      const trigger = root?.querySelector(`[data-accordion-trigger="${id}"]`);
      const panel = root?.querySelector(`[data-accordion-panel="${id}"]`);
      accordion.register(trigger, panel, { id, expanded: trigger?.getAttribute("aria-expanded") === "true" });
    }

    const target = currentOpenId || items[0];
    accordion.open(target);
    currentOpenId = target;
  }

  function bindEvents() {
    if (bound || !root) return;
    root.addEventListener("click", (event) => {
      const trigger = event.target.closest("[data-accordion-trigger]");
      if (!trigger) return;
      const id = trigger.getAttribute("data-accordion-trigger");
      if (!id) return;
      window.requestAnimationFrame(() => {
        currentOpenId = accordion.isExpanded(id) ? id : null;
      });
    });
    bound = true;
  }

  function render(model) {
    if (!root) return;
    bindEvents();
    bindAccordions();

    setText("stepLabSetupSummary", model.setupSummary || "Select paper, topic, and pack type");
    setText("stepLabPackSummary", model.packSummary || "Choose the anchor question from the library");
    setText("stepLabBriefSummary", model.briefSummary || "Question brief will appear after a question is selected");
    setText("stepLabTimerSummary", model.timerSummary || "Whole-pack timer");
    setText("stepLabMappingSummary", model.mappingSummary || "Build the step order before submitting");
    setText("stepLabReviewSummary", model.reviewSummary || "Awaiting submission");

    if (model.openSection) {
      accordion.open(model.openSection);
      currentOpenId = model.openSection;
    }
  }

  return {
    render,
  };
}
