"use strict";
/* صفحهٔ راهنمای جهش — لایهٔ تعامل (پیش‌رونده):
   نوار پیشرفت خواندن، ظاهر شدن پله‌ای بخش‌ها، گام‌های آموزش و چک‌لیست با یادآوری. */
(() => {
  const doc = document;
  const root = doc.documentElement;
  root.classList.add("guide-js");

  /* ---------- نوار پیشرفت خواندن ---------- */
  const progressBar = doc.getElementById("guide-progress-bar");
  let progressTick = 0;
  const paintProgress = () => {
    progressTick = 0;
    if (!progressBar) return;
    const max = root.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    progressBar.style.width = (ratio * 100).toFixed(1) + "%";
  };
  const queueProgress = () => {
    if (!progressTick) progressTick = requestAnimationFrame(paintProgress);
  };
  window.addEventListener("scroll", queueProgress, { passive: true });
  window.addEventListener("resize", queueProgress);
  paintProgress();

  /* ---------- ظاهر شدن پله‌ای بخش‌ها ---------- */
  const revealNodes = Array.from(doc.querySelectorAll("[data-guide-reveal]"));
  if (revealNodes.length) {
    if (typeof IntersectionObserver === "function") {
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            observer.unobserve(entry.target);
          }
        }
      }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });
      revealNodes.forEach(node => observer.observe(node));
    } else {
      revealNodes.forEach(node => node.classList.add("is-in"));
    }
  }

  /* ---------- گام‌های آموزش ---------- */
  const tour = doc.getElementById("guide-tour");
  const track = doc.getElementById("guide-tour-track");
  const dotsHost = doc.getElementById("guide-tour-dots");
  if (tour && track && dotsHost && track.children.length) {
    const cards = Array.from(track.children);
    const prevButton = tour.querySelector("[data-guide-prev]");
    const nextButton = tour.querySelector("[data-guide-next]");
    let active = 0;

    const paint = () => {
      dots.forEach((dot, index) => {
        if (index === active) dot.setAttribute("aria-current", "true");
        else dot.removeAttribute("aria-current");
      });
      if (prevButton) prevButton.disabled = active === 0;
      if (nextButton) nextButton.disabled = active === cards.length - 1;
    };

    const go = target => {
      const index = Math.min(cards.length - 1, Math.max(0, target));
      active = index;
      paint();
      try { cards[index].scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" }); }
      catch { cards[index].scrollIntoView(); }
    };

    const dots = cards.map((card, index) => {
      const dot = doc.createElement("button");
      dot.type = "button";
      dot.className = "guide-tour-dot";
      dot.setAttribute("aria-label", "قدم " + (index + 1) + " از " + cards.length);
      dot.addEventListener("click", () => go(index));
      dotsHost.append(dot);
      return dot;
    });

    let syncTick = 0;
    const sync = () => {
      syncTick = 0;
      const trackBox = track.getBoundingClientRect();
      const center = trackBox.left + trackBox.width / 2;
      let best = active;
      let bestDistance = Infinity;
      cards.forEach((card, index) => {
        const box = card.getBoundingClientRect();
        const distance = Math.abs(box.left + box.width / 2 - center);
        if (distance < bestDistance) { bestDistance = distance; best = index; }
      });
      if (best !== active) { active = best; paint(); }
    };
    track.addEventListener("scroll", () => {
      if (!syncTick) syncTick = requestAnimationFrame(sync);
    }, { passive: true });

    if (prevButton) prevButton.addEventListener("click", () => go(active - 1));
    if (nextButton) nextButton.addEventListener("click", () => go(active + 1));
    tour.addEventListener("keydown", event => {
      if (event.key === "ArrowLeft") go(active + 1);
      else if (event.key === "ArrowRight") go(active - 1);
    });

    tour.classList.add("is-enhanced");
    paint();
  }

  /* ---------- چک‌لیست شروع با یادآوری ---------- */
  const CHECK_KEY = "jahesh-guide-checklist";
  const checks = Array.from(doc.querySelectorAll("[data-guide-check]"));
  const checkNote = doc.getElementById("guide-check-note");
  if (checks.length) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(CHECK_KEY) || "{}") || {}; }
    catch { saved = {}; }

    const paintNote = () => {
      if (!checkNote) return;
      const done = checks.filter(box => box.checked).length;
      if (done === checks.length) {
        checkNote.textContent = "آفرین! همهٔ قدم‌ها آماده است؛ حالا جهش را باز کن.";
      } else if (done === 0) {
        checkNote.textContent = "هر کدام را که آماده کردی، تیک بزن.";
      } else {
        checkNote.textContent = done.toLocaleString("fa-IR") + " از " +
          checks.length.toLocaleString("fa-IR") + " انجام شد";
      }
    };

    checks.forEach(box => {
      const key = box.dataset.guideCheck || "";
      if (key && saved[key]) box.checked = true;
      box.addEventListener("change", () => {
        if (key) saved[key] = box.checked;
        try { localStorage.setItem(CHECK_KEY, JSON.stringify(saved)); } catch {}
        paintNote();
      });
    });
    paintNote();
  }

  /* ---------- اشتراک‌گذاری و کپی پیوندهای راهنما ---------- */
  const shareStatus = doc.getElementById("guide-share-status");
  const copyLink = async url => {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); return true; }
    } catch {}
    try {
      const field = doc.createElement("textarea");
      field.value = url;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      doc.body.append(field);
      field.select();
      const copied = doc.execCommand?.("copy");
      field.remove();
      return copied !== false;
    } catch { return false; }
  };
  const flashLabel = (button, label, message, nextLabel) => {
    if (shareStatus) shareStatus.textContent = message;
    if (nextLabel) button.textContent = nextLabel;
    clearTimeout(button.guideReset);
    button.guideReset = setTimeout(() => {
      button.textContent = label;
      if (shareStatus) shareStatus.textContent = "";
    }, 2600);
  };

  const shareButton = doc.querySelector("[data-guide-share]");
  if (shareButton) {
    const SHARE_LABEL = "اشتراک‌گذاری راهنما";
    const shareTitle = "راهنمای جهش — معرفی خدمات و آموزش";
    const shareText = "راهنمای کوتاه جهش: خدمات مرکز، آموزش رزرو و پاسخ پرسش‌های پرتکرار.";
    shareButton.addEventListener("click", async () => {
      const url = location.href;
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ title: shareTitle, text: shareText, url });
          flashLabel(shareButton, SHARE_LABEL, "راهنما به اشتراک گذاشته شد.", null);
          return;
        } catch (error) {
          if (error?.name === "AbortError") return;
        }
      }
      const copied = await copyLink(url);
      if (copied) flashLabel(shareButton, SHARE_LABEL, "لینک راهنما در حافظه کپی شد.", "کپی شد ✓");
      else flashLabel(shareButton, SHARE_LABEL, "کپی خودکار ممکن نشد؛ نشانی صفحه را از نوار مرورگر بردارید.", null);
    });
  }

  const tourButton = doc.querySelector("[data-guide-copy-tour]");
  if (tourButton) {
    const TOUR_LABEL = "کپی لینک تور سریع";
    tourButton.addEventListener("click", async () => {
      let url = "./connect.html?tour=1";
      try { url = new URL(url, location.href).href; } catch {}
      const copied = await copyLink(url);
      if (copied) flashLabel(tourButton, TOUR_LABEL, "لینک تور سریع کپی شد؛ برای عضو بفرست.", "کپی شد ✓");
      else flashLabel(tourButton, TOUR_LABEL, "کپی خودکار ممکن نشد؛ نشانی connect.html?tour=1 را دستی بفرست.", null);
    });
  }

  const printButton = doc.querySelector("[data-guide-print]");
  if (printButton) {
    printButton.addEventListener("click", () => {
      try { window.print(); } catch {}
    });
  }

  const sheetButton = doc.querySelector("[data-guide-print-sheet]");
  if (sheetButton) {
    sheetButton.addEventListener("click", () => {
      const rootNode = doc.documentElement;
      const clearSheet = () => rootNode.classList.remove("guide-sheet-mode");
      rootNode.classList.add("guide-sheet-mode");
      try { window.addEventListener("afterprint", clearSheet, { once: true }); } catch {}
      try { window.print(); } catch { clearSheet(); return; }
      setTimeout(clearSheet, 30000);
    });
  }
})();
