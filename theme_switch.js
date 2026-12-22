"use strict";
/* انتخابگر پوستهٔ وب‌اپ جهش: هفت پوستهٔ آماده، ذخیرهٔ انتخاب و بازگشت امن در هر شرایط. */
(() => {
  const KEY = "jahesh-theme";
  const THEMES = [
    {key:"rose", name:"جهش", note:"رز و طلایی", colors:["#a5264d","#fff0f4","#2b1421"], meta:"#2b1421"},
    {key:"midnight", name:"شبانه", note:"تیره و آرام", colors:["#ff7fb0","#1e1529","#0d0812"], meta:"#0d0812"},
    {key:"neon", name:"نئون", note:"بازی و انرژی", colors:["#35e0c8","#16223a","#070b14"], meta:"#070b14"},
    {key:"noir", name:"سینما", note:"نوار و طلایی", colors:["#e6bb5c","#1b1622","#0b090e"], meta:"#0b090e"},
    {key:"emerald", name:"کتابخانه", note:"سبز آرام", colors:["#0f766e","#e8f3ef","#fbfdfb"], meta:"#e8f3ef"},
    {key:"latte", name:"کافه", note:"گرم و دنج", colors:["#a4552a","#f9efe4","#fffaf4"], meta:"#f4ece2"},
    {key:"ocean", name:"دریا", note:"آبی خنک", colors:["#0e7490","#e6f2f8","#fbfdff"], meta:"#eaf2f8"}
  ];
  const byKey = key => THEMES.find(item => item.key === key) || THEMES[0];
  const store = () => { try { return window.localStorage; } catch { return null; } };
  const saved = () => { const storage = store(); try { return storage ? storage.getItem(KEY) : null; } catch { return null; } };
  const remember = key => { const storage = store(); try { if (storage) storage.setItem(KEY, key); } catch {} };
  const CONTRAST_KEY = "jahesh-contrast";
  const contrastOn = () => { const storage = store(); try { return Boolean(storage && storage.getItem(CONTRAST_KEY) === "1"); } catch { return false; } };
  let contrastButton = null;
  function paintContrast() {
    if (!contrastButton) return;
    const on = document.documentElement.dataset.contrast === "high";
    contrastButton.textContent = on ? "کنتراست بالا: روشن" : "کنتراست بالا: خاموش";
    contrastButton.setAttribute("aria-pressed", String(on));
  }
  function applyContrast(on, options) {
    if (on) document.documentElement.dataset.contrast = "high";
    else delete document.documentElement.dataset.contrast;
    if (options && options.persist) {
      const storage = store();
      try { if (storage) { if (on) storage.setItem(CONTRAST_KEY, "1"); else storage.removeItem(CONTRAST_KEY); } } catch {}
    }
    paintContrast();
  }

  function apply(key, options) {
    const theme = byKey(key);
    document.documentElement.dataset.theme = theme.key;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme.meta);
    document.dispatchEvent(new CustomEvent("jahesh-theme-changed", {detail:{key:theme.key}}));
    if (options && options.persist) remember(theme.key);
    paint();
    return theme.key;
  }

  let fab = null, sheet = null, grid = null;
  function paint() {
    if (!grid) return;
    const current = document.documentElement.dataset.theme || "rose";
    for (const button of grid.querySelectorAll("[data-theme-key]")) {
      button.setAttribute("aria-pressed", String(button.dataset.themeKey === current));
    }
  }

  function close() {
    if (!sheet) return;
    sheet.hidden = true;
    if (fab) fab.focus();
  }

  function open() {
    if (!sheet) return;
    sheet.hidden = false;
    paint();
    const active = grid && grid.querySelector('[aria-pressed="true"]');
    (active || grid)?.focus?.();
  }

  function build() {
    if (document.querySelector(".theme-fab")) return;
    fab = document.createElement("button");
    fab.type = "button";
    fab.className = "theme-fab";
    fab.setAttribute("aria-label", "تغییر پوستهٔ وب‌اپ");
    fab.setAttribute("aria-haspopup", "dialog");
    fab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/>'
      + '<circle cx="9" cy="9.5" r="1.3"/><circle cx="15" cy="9.5" r="1.3"/><circle cx="9.5" cy="15" r="1.3"/>'
      + '<path d="M15 14.2c1.4.6 2.2 1.7 2.2 3"/></svg>';
    fab.onclick = open;

    sheet = document.createElement("div");
    sheet.className = "theme-sheet";
    sheet.hidden = true;
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-label", "انتخاب پوسته");
    const card = document.createElement("section");
    card.className = "theme-sheet-card";
    const head = document.createElement("div");
    head.className = "theme-sheet-head";
    const titles = document.createElement("div");
    const title = document.createElement("h2");
    title.textContent = "پوستهٔ دلخواهت را انتخاب کن";
    const note = document.createElement("p");
    note.textContent = "هر پوسته همهٔ بخش‌ها را هم‌رنگ می‌کند و انتخاب تو همین‌جا می‌ماند.";
    titles.append(title, note);
    const done = document.createElement("button");
    done.type = "button";
    done.className = "secondary";
    done.textContent = "بستن";
    done.onclick = close;
    head.append(titles, done);

    grid = document.createElement("div");
    grid.className = "theme-grid";
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "پوسته‌های آماده");
    for (const theme of THEMES) {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "theme-option";
      option.dataset.themeKey = theme.key;
      option.setAttribute("aria-pressed", "false");
      const swatch = document.createElement("span");
      swatch.className = "theme-swatch";
      swatch.setAttribute("aria-hidden", "true");
      for (const color of theme.colors) {
        const chip = document.createElement("i");
        chip.style.background = color;
        swatch.append(chip);
      }
      const name = document.createElement("strong");
      name.textContent = theme.name;
      const sub = document.createElement("small");
      sub.textContent = theme.note;
      option.append(swatch, name, sub);
      option.onclick = () => { apply(theme.key, {persist:true}); close(); };
      grid.append(option);
    }
    card.append(head, grid);
    contrastButton = document.createElement("button");
    contrastButton.type = "button";
    contrastButton.className = "secondary theme-contrast";
    contrastButton.onclick = () => applyContrast(document.documentElement.dataset.contrast !== "high", {persist:true});
    card.append(contrastButton);
    paintContrast();
    sheet.append(card);
    sheet.addEventListener("click", event => { if (event.target === sheet) close(); });
    document.addEventListener("keydown", event => { if (event.key === "Escape" && sheet && !sheet.hidden) close(); });
    document.body.append(fab, sheet);
  }

  const fromUrl = () => { try { return new URLSearchParams(location.search).get("theme"); } catch { return null; } };
  const initial = saved() || fromUrl();
  apply(initial || "rose");
  applyContrast(contrastOn());
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();

  window.JaheshTheme = Object.freeze({
    apply: key => apply(key, {persist:true}),
    current: () => document.documentElement.dataset.theme || "rose",
    list: () => THEMES.map(theme => ({...theme})),
    contrast: on => applyContrast(Boolean(on), {persist:true}),
    contrastOn: () => document.documentElement.dataset.contrast === "high",
    open: () => open(),
    close: () => close()
  });
})();
