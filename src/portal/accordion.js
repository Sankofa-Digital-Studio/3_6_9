function setPanelState(trigger, panel, expanded) {
  if (trigger) trigger.setAttribute("aria-expanded", expanded ? "true" : "false");
  if (panel) panel.classList.toggle("hidden", !expanded);
}

export function createAccordionController({ root = document, allowMultiple = false } = {}) {
  const items = new Map();

  function register(trigger, panel, options = {}) {
    if (!trigger || !panel) return null;
    const id = options.id || trigger.getAttribute("data-accordion-trigger") || panel.getAttribute("data-accordion-panel");
    if (!id) return null;

    const item = {
      id,
      trigger,
      panel,
      expanded: !!options.expanded,
      disabled: !!options.disabled,
      bindEvents: options.bindEvents !== false,
    };

    trigger.setAttribute("aria-controls", panel.id || `${id}Panel`);
    if (!panel.id) panel.id = trigger.getAttribute("aria-controls");
    trigger.setAttribute("aria-expanded", item.expanded ? "true" : "false");
    setPanelState(trigger, panel, item.expanded && !item.disabled);

    if (item.bindEvents) {
      const onClick = () => toggle(id);
      trigger.addEventListener("click", onClick);
      item.destroy = () => trigger.removeEventListener("click", onClick);
    } else {
      item.destroy = () => {};
    }

    items.set(id, item);
    return item;
  }

  function close(id) {
    const item = items.get(id);
    if (!item) return;
    item.expanded = false;
    setPanelState(item.trigger, item.panel, false);
  }

  function open(id) {
    const item = items.get(id);
    if (!item || item.disabled) return;
    if (!allowMultiple) {
      for (const key of items.keys()) {
        if (key !== id) close(key);
      }
    }
    item.expanded = true;
    setPanelState(item.trigger, item.panel, true);
  }

  function toggle(id) {
    const item = items.get(id);
    if (!item || item.disabled) return;
    if (item.expanded) close(id);
    else open(id);
  }

  function setDisabled(id, disabled) {
    const item = items.get(id);
    if (!item) return;
    item.disabled = !!disabled;
    item.trigger.disabled = item.disabled;
    if (item.disabled) {
      close(id);
    } else {
      setPanelState(item.trigger, item.panel, item.expanded);
    }
  }

  function isExpanded(id) {
    return !!items.get(id)?.expanded;
  }

  function bindFromDom() {
    const triggers = root.querySelectorAll("[data-accordion-trigger]");
    for (const trigger of triggers) {
      const id = trigger.getAttribute("data-accordion-trigger");
      if (!id || items.has(id)) continue;
      const panel = root.querySelector(`[data-accordion-panel="${id}"]`);
      register(trigger, panel, { id, expanded: trigger.getAttribute("aria-expanded") === "true" });
    }
  }

  function destroy() {
    for (const item of items.values()) {
      item.destroy?.();
    }
    items.clear();
  }

  return {
    register,
    bindFromDom,
    open,
    close,
    toggle,
    setDisabled,
    isExpanded,
    destroy,
  };
}
