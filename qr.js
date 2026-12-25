"use strict";
/* صفحهٔ QR بخش‌ها — چاپ همه یا چاپ یک کارت */
(() => {
  const root = document.documentElement;
  let cleanupTimer = 0;

  const clearSingle = () => {
    root.classList.remove("qr-single-mode");
    document.querySelectorAll(".qr-card.is-print-target")
      .forEach(card => card.classList.remove("is-print-target"));
    if (cleanupTimer) { clearTimeout(cleanupTimer); cleanupTimer = 0; }
  };

  const printAll = document.querySelector("[data-qr-print]");
  if (printAll) {
    printAll.addEventListener("click", () => {
      clearSingle();
      try { window.print(); } catch {}
    });
  }

  /* پیوند مستقیم به یک کارت: qr.html#qr-cinema */
  const highlightFromHash = () => {
    const raw = (location.hash || "").slice(1);
    if (!raw) return;
    let id = raw;
    try { id = decodeURIComponent(raw); } catch {}
    const target = document.getElementById(id);
    if (!target || !target.classList || !target.classList.contains("qr-card")) return;
    document.querySelectorAll(".qr-card.is-highlight")
      .forEach(card => card.classList.remove("is-highlight"));
    target.classList.add("is-highlight");
    if (typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ block: "center" });
    }
  };
  highlightFromHash();
  if (typeof window.addEventListener === "function") {
    window.addEventListener("hashchange", highlightFromHash);
  }

  document.querySelectorAll("[data-qr-print-card]").forEach(button => {
    button.addEventListener("click", () => {
      const card = button.closest(".qr-card");
      if (!card) return;
      clearSingle();
      card.classList.add("is-print-target");
      root.classList.add("qr-single-mode");
      try { window.print(); } catch {}
      if (typeof window.addEventListener === "function") {
        window.addEventListener("afterprint", clearSingle, { once: true });
      }
      cleanupTimer = setTimeout(clearSingle, 30000);
    });
  });
})();
