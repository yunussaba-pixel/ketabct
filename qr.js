"use strict";
/* صفحهٔ QR بخش‌ها — فقط دکمهٔ چاپ */
(() => {
  const button = document.querySelector("[data-qr-print]");
  if (!button) return;
  button.addEventListener("click", () => {
    try { window.print(); } catch {}
  });
})();
