"use strict";
/* انتخابگر پوستهٔ وب‌اپ جهش: هفت پوستهٔ آماده، تم خودکار سیستم، اندازهٔ نوشته‌ها،
   کاهش انیمیشن و بازگشت امن در هر شرایط. */
(() => {
  const KEY = "jahesh-theme";
  const AUTO_KEY = "jahesh-theme-auto";
  const FONT_KEY = "jahesh-font-scale";
  const MOTION_KEY = "jahesh-motion";
  const CONTRAST_KEY = "jahesh-contrast";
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
  const readRaw = key => { const storage = store(); try { return storage ? storage.getItem(key) : null; } catch { return null; } };
  const writeRaw = (key, value) => { const storage = store(); try { if (storage) { if (value === null) storage.removeItem(key); else storage.setItem(key, value); } } catch {} };
  const saved = () => readRaw(KEY);
  const remember = key => writeRaw(KEY, key);
  const systemDark = () => { try { return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches; } catch { return false; } };
  const autoTheme = () => systemDark() ? "midnight" : "rose";
  const autoOn = () => readRaw(AUTO_KEY) === "1";
  const fromUrl = () => { try { return new URLSearchParams(location.search).get("theme"); } catch { return null; } };

  const contrastOn = () => readRaw(CONTRAST_KEY) === "1";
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
    if (options && options.persist) writeRaw(CONTRAST_KEY, on ? "1" : null);
    paintContrast();
  }

  /* --- اندازهٔ نوشته‌ها: مقیاس --font-scale روی ریشه --- */
  const FONT_MIN = 0.9, FONT_MAX = 1.35, FONT_STEP = 0.05;
  const clampFont = value => Math.min(FONT_MAX, Math.max(FONT_MIN, Math.round(value * 100) / 100));
  const savedFont = () => { const raw = parseFloat(readRaw(FONT_KEY)); return Number.isFinite(raw) ? clampFont(raw) : 1; };
  let fontScale = savedFont();
  let fontLabel = null;
  function paintFont() {
    if (!fontLabel) return;
    fontLabel.textContent = Math.round(fontScale * 100) + "٪";
  }
  function applyFont(value, options) {
    fontScale = clampFont(Number(value) || 1);
    try { document.documentElement.style.setProperty("--font-scale", String(fontScale)); } catch {}
    if (options && options.persist) writeRaw(FONT_KEY, String(fontScale));
    paintFont();
    return fontScale;
  }

  /* --- کاهش انیمیشن: داده‌نمای data-motion روی ریشه --- */
  const motionOn = () => readRaw(MOTION_KEY) === "1";
  let motionButton = null;
  let simpleButton = null;
  function paintMotion() {
    if (!motionButton) return;
    const on = document.documentElement.dataset.motion === "reduce";
    motionButton.textContent = on ? "کاهش انیمیشن: روشن" : "کاهش انیمیشن: خاموش";
    motionButton.setAttribute("aria-pressed", String(on));
  }
  function applyMotion(on, options) {
    if (on) document.documentElement.dataset.motion = "reduce";
    else delete document.documentElement.dataset.motion;
    if (options && options.persist) writeRaw(MOTION_KEY, on ? "1" : null);
    paintMotion();
  }

  let autoMode = autoOn() || (!saved() && !fromUrl());
  let systemButton = null;

  function apply(key, options) {
    const theme = byKey(key);
    document.documentElement.dataset.theme = theme.key;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme.meta);
    document.dispatchEvent(new CustomEvent("jahesh-theme-changed", {detail:{key:theme.key}}));
    if (options && options.persist) {
      remember(theme.key);
      writeRaw(SKIN_OVERRIDE_KEY, "1");
      applyMemberSkin("");
    }
    paint();
    return theme.key;
  }

  function setAuto(on) {
    autoMode = Boolean(on);
    writeRaw(AUTO_KEY, autoMode ? "1" : null);
    if (autoMode) { writeRaw(KEY, null); apply(autoTheme()); }
    paint();
  }

  let fab = null, sheet = null, grid = null;
  const MEMBER_SKINS = ["girl-child", "boy-child", "girl-teen", "boy-teen", "woman", "man", "neutral"];
  const SKIN_OVERRIDE_KEY = "jahesh-member-skin-off";
  const skinOverride = () => readRaw(SKIN_OVERRIDE_KEY) === "1";
  function applyMemberSkin(key) {
    if (skinOverride()) { delete document.documentElement.dataset.memberSkin; return ""; }
    const value = MEMBER_SKINS.includes(key) ? key : "";
    if (value) document.documentElement.dataset.memberSkin = value;
    else delete document.documentElement.dataset.memberSkin;
    document.dispatchEvent(new CustomEvent("jahesh-member-skin-changed", { detail: { skin: value } }));
    return value;
  }
  function paint() {
    if (grid) {
      const current = document.documentElement.dataset.theme || "rose";
      for (const button of grid.querySelectorAll("[data-theme-key]")) {
        button.setAttribute("aria-pressed", String(!autoMode && button.dataset.themeKey === current));
      }
    }
    if (systemButton) systemButton.setAttribute("aria-pressed", String(autoMode));
    if (simpleButton) simpleButton.setAttribute("aria-pressed", String(Boolean(document.documentElement.classList?.contains?.("xp-simple"))));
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

    systemButton = document.createElement("button");
    systemButton.type = "button";
    systemButton.className = "secondary theme-system";
    systemButton.textContent = "تم خودکار سیستم (روشن/تیره)";
    systemButton.onclick = () => setAuto(true);
    systemButton.setAttribute("aria-pressed", String(autoMode));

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
      option.onclick = () => { autoMode = false; writeRaw(AUTO_KEY, null); apply(theme.key, {persist:true}); close(); };
      grid.append(option);
    }
    card.append(head, systemButton, grid);

    const fontRow = document.createElement("div");
    fontRow.className = "theme-font";
    const fontTitle = document.createElement("strong");
    fontTitle.textContent = "اندازهٔ نوشته‌ها";
    const fontControls = document.createElement("div");
    fontControls.className = "theme-font-controls";
    const smaller = document.createElement("button");
    smaller.type = "button"; smaller.className = "secondary"; smaller.textContent = "A−";
    smaller.setAttribute("aria-label", "کوچک‌تر کردن نوشته‌ها");
    smaller.onclick = () => applyFont(fontScale - FONT_STEP, {persist:true});
    fontLabel = document.createElement("span");
    fontLabel.className = "theme-font-label";
    fontLabel.setAttribute("aria-live", "polite");
    const bigger = document.createElement("button");
    bigger.type = "button"; bigger.className = "secondary"; bigger.textContent = "A+";
    bigger.setAttribute("aria-label", "بزرگ‌تر کردن نوشته‌ها");
    bigger.onclick = () => applyFont(fontScale + FONT_STEP, {persist:true});
    const reset = document.createElement("button");
    reset.type = "button"; reset.className = "secondary theme-font-reset"; reset.textContent = "پیش‌فرض";
    reset.onclick = () => applyFont(1, {persist:true});
    fontControls.append(smaller, fontLabel, bigger, reset);
    fontRow.append(fontTitle, fontControls);
    card.append(fontRow);

    contrastButton = document.createElement("button");
    contrastButton.type = "button";
    contrastButton.className = "secondary theme-contrast";
    contrastButton.onclick = () => applyContrast(document.documentElement.dataset.contrast !== "high", {persist:true});
    card.append(contrastButton);
    paintContrast();

    motionButton = document.createElement("button");
    motionButton.type = "button";
    motionButton.className = "secondary theme-motion";
    motionButton.onclick = () => applyMotion(!motionOn(), {persist:true});
    card.append(motionButton);
    paintMotion();
    paintFont();

    const a11y = document.createElement("div");
    a11y.className = "theme-a11y";
    const a11yTitle = document.createElement("strong");
    a11yTitle.textContent = "دسترس‌پذیری و راهنما";
    simpleButton = document.createElement("button");
    simpleButton.type = "button";
    simpleButton.className = "secondary theme-simple";
    simpleButton.textContent = "نمای ساده (فقط خدمات اصلی)";
    simpleButton.onclick = () => { try { window.JaheshExperience?.toggleSimple?.(); } catch {} paint(); };
    const shortcutsButton = document.createElement("button");
    shortcutsButton.type = "button";
    shortcutsButton.className = "secondary theme-shortcuts";
    shortcutsButton.textContent = "راهنمای میان‌برها";
    shortcutsButton.onclick = () => { close(); try { window.JaheshExperience?.openShortcuts?.(); } catch {} };
    const tourButton = document.createElement("button");
    tourButton.type = "button";
    tourButton.className = "secondary theme-tour";
    tourButton.textContent = "تور آشنایی جهش";
    tourButton.onclick = () => { close(); try { window.JaheshExperience?.openTour?.(); } catch {} };
    a11y.append(a11yTitle, simpleButton, shortcutsButton, tourButton);
    card.append(a11y);

    sheet.append(card);
    sheet.addEventListener("click", event => { if (event.target === sheet) close(); });
    document.addEventListener("keydown", event => { if (event.key === "Escape" && sheet && !sheet.hidden) close(); });
    document.body.append(fab, sheet);
  }

  const initial = autoMode ? autoTheme() : (saved() || fromUrl() || "rose");
  apply(initial);
  applyContrast(contrastOn());
  applyFont(savedFont());
  applyMotion(motionOn());
  try {
    if (typeof matchMedia === "function") {
      const mq = matchMedia("(prefers-color-scheme: dark)");
      const onChange = () => { if (autoMode) apply(autoTheme()); };
      if (mq && typeof mq.addEventListener === "function") mq.addEventListener("change", onChange);
      else if (mq && typeof mq.addListener === "function") mq.addListener(onChange);
    }
  } catch {}
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();

  window.JaheshTheme = Object.freeze({
    apply: key => { autoMode = false; writeRaw(AUTO_KEY, null); return apply(key, {persist:true}); },
    current: () => document.documentElement.dataset.theme || "rose",
    list: () => THEMES.map(theme => ({...theme})),
    contrast: on => applyContrast(Boolean(on), {persist:true}),
    contrastOn: () => document.documentElement.dataset.contrast === "high",
    auto: () => autoMode,
    setAuto,
    fontScale: () => fontScale,
    setFontScale: value => applyFont(value, {persist:true}),
    motion: on => applyMotion(Boolean(on), {persist:true}),
    motionOn: () => document.documentElement.dataset.motion === "reduce",
    open: () => open(),
    close: () => close(),
    memberSkin: key => applyMemberSkin(key),
    memberSkinValue: () => document.documentElement.dataset.memberSkin || "",
    memberSkins: () => MEMBER_SKINS.slice(),
    memberSkinAuto: () => { writeRaw(SKIN_OVERRIDE_KEY, null); return true; }
  });
})();
