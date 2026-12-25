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

  /* کپی نشانی مطلق هر بخش برای فرستادن در پیام یا کانال */
  const status = document.getElementById("qr-status");
  const flashStatus = message => { if (status) status.textContent = message; };

  const copyText = async text => {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try { await navigator.clipboard.writeText(text); return true; } catch {}
    }
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = typeof document.execCommand === "function" && document.execCommand("copy");
      document.body.removeChild(area);
      return !!ok;
    } catch { return false; }
  };

  document.querySelectorAll("[data-qr-copy-link]").forEach(button => {
    button.addEventListener("click", async () => {
      const card = button.closest(".qr-card");
      const code = card && card.querySelector("code");
      const raw = code ? (code.textContent || "").trim() : "";
      if (!raw) return;
      let url = raw;
      try { url = new URL(raw, location.href).href; } catch {}
      const ok = await copyText(url);
      if (!button.dataset.label) button.dataset.label = button.textContent;
      button.textContent = ok ? "کپی شد ✓" : "کپی ناموفق";
      flashStatus(ok ? "نشانی این بخش کپی شد؛ برای عضو بفرست." : "کپی نشد؛ نشانی را دستی بردار: " + url);
      setTimeout(() => { button.textContent = button.dataset.label; }, 2200);
    });
  });
})();
