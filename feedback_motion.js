"use strict";
(() => {
  let lastButton = null;
  const floating = target => {
    try { return typeof getComputedStyle === "function" && getComputedStyle(target).position === "fixed"; } catch { return false; }
  };
  document.addEventListener("click", event => {
    const button = event.target?.closest?.("button, a.primary, a.secondary, .link-button");
    if (button && !button.disabled && !floating(button)) lastButton = button;
  }, true);
  const original = window.fetch;
  if (typeof original !== "function") return;
  window.fetch = function (...args) {
    const button = lastButton;
    if (button && !button.classList.contains("is-busy")) {
      button.classList.add("is-busy");
      button.setAttribute("aria-busy", "true");
    }
    return original.apply(this, args).finally(() => {
      if (button) {
        button.classList.remove("is-busy");
        button.removeAttribute("aria-busy");
      }
    });
  };
})();
