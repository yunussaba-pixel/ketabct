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
