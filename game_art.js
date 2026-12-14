"use strict";
/* نقش‌های برداری بازی‌ها برای وب‌اپ جهش؛ همه درون‌خطی تا بدون درخواست اضافه و در هر تمی خوانا بمانند. */
(() => {
  const ART = {
    ps5: {tone: "#4f46e5", path: '<path d="M11 10h10c4.2 0 6.6 10.6 5.2 13.2-1.7 3.2-6.3-3.6-8.2-3.6h-4c-1.9 0-6.5 6.8-8.2 3.6C4.4 20.6 6.8 10 11 10Z"/><path d="M11 13.5v5M8.5 16h5"/><circle cx="20.5" cy="14.5" r="1"/><circle cx="23" cy="17.5" r="1"/>'},
    ps4: {tone: "#4338ca", path: '<path d="M11 10h10c4.2 0 6.6 10.6 5.2 13.2-1.7 3.2-6.3-3.6-8.2-3.6h-4c-1.9 0-6.5 6.8-8.2 3.6C4.4 20.6 6.8 10 11 10Z"/><path d="M11 13.5v5M8.5 16h5"/><circle cx="20.5" cy="14.5" r="1"/><circle cx="23" cy="17.5" r="1"/>'},
    xbox: {tone: "#15803d", path: '<circle cx="16" cy="16" r="10.5"/><path d="M11.5 11.5c3 2.4 6 5.4 9 9M20.5 11.5c-3 2.4-6 5.4-9 9"/>'},
    ps4_projector: {tone: "#6d28d9", path: '<rect x="3.5" y="7" width="15" height="10.5" rx="2"/><path d="M11 17.5v4m-3.5 0h7"/><path d="M20 12.5l8-3.2v9.4l-8-3.2"/>'},
    kinect: {tone: "#0f766e", path: '<rect x="4" y="12.5" width="24" height="7" rx="3.5"/><circle cx="10.5" cy="16" r="1.5"/><circle cx="16" cy="16" r="1.5"/><path d="M9 24.5h14"/>'},
    racing: {tone: "#b91c1c", path: '<circle cx="16" cy="15" r="9.5"/><circle cx="16" cy="15" r="3"/><path d="M6.8 19.5h6.4m5.6 0h6.4M16 18v6.5"/>'},
    foosball: {tone: "#b45309", path: '<rect x="3.5" y="8.5" width="25" height="15" rx="3"/><path d="M3.5 16h25M10 8.5v15m6-15v15m6-15v15"/><path d="M10 8.5V6m6 2.5V6m6 2.5V6"/>'},
    airhockey: {tone: "#0369a1", path: '<circle cx="12.5" cy="12.5" r="6"/><path d="M17 17l8 8"/><ellipse cx="24" cy="8.5" rx="4" ry="2.4"/>'},
    tennis: {tone: "#4d7c0f", path: '<circle cx="12.5" cy="12" r="6.5"/><path d="M17 16.5l8.5 8.5"/><circle cx="24.5" cy="7.5" r="2.6"/>'},
    billiards: {tone: "#047857", path: '<circle cx="16" cy="16" r="10"/><circle cx="16" cy="16" r="4.2"/>'},
    darts: {tone: "#be123c", path: '<circle cx="15" cy="17" r="9.5"/><circle cx="15" cy="17" r="4.5"/><path d="M15 7.5v3m0 13v3M5.5 17h3m13 0h3"/><path d="M20 12l7-7m0 0h-3.5M27 5v3.5"/>'},
    trampoline: {tone: "#a21caf", path: '<ellipse cx="16" cy="11" rx="11" ry="4.5"/><path d="M6.5 13.5 4 24m21.5-10.5L28 24M11 24h10"/><path d="M13 20.5l3-3 3 3"/>'},
    mafia: {tone: "#3f4a5a", path: '<path d="M6.5 15c0-4.4 4.3-7.5 9.5-7.5s9.5 3.1 9.5 7.5v5c0 3-4.3 5-9.5 5s-9.5-2-9.5-5Z"/><path d="M11 15.5h3.5m3 0H21"/>'},
    vr: {tone: "#0e7490", path: '<path d="M4.5 14a4 4 0 0 1 4-4h15a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4h-3.2L16 20.6 11.7 23H8.5a4 4 0 0 1-4-4Z"/><circle cx="11.5" cy="16" r="1.8"/><circle cx="20.5" cy="16" r="1.8"/>'},
    pc: {tone: "#1d4ed8", path: '<rect x="4.5" y="6" width="15" height="10.5" rx="2"/><path d="M9.5 20.5h5m-2.5-4v4"/><rect x="22.5" y="9" width="5" height="11.5" rx="1.5"/><path d="M24 12h2"/>'},
    board: {tone: "#c2410c", path: '<rect x="5" y="5" width="22" height="22" rx="4.5"/><circle cx="11.5" cy="11.5" r="1.5"/><circle cx="20.5" cy="20.5" r="1.5"/><circle cx="16" cy="16" r="1.5"/>'},
    seat: {tone: "#7e22ce", path: '<path d="M8 6.5v11h16v-11"/><path d="M8 17.5h16l-1.8 8H9.8Z"/>'},
    desk: {tone: "#92400e", path: '<path d="M4.5 12h23M8 12v12m16-12v12M4.5 12l3-5.5h17l3 5.5"/>'},
    table: {tone: "#a16207", path: '<ellipse cx="16" cy="10.5" rx="11" ry="4"/><path d="M16 14.5v11m-5.5 0h11"/>'},
    other: {tone: "#a5264d", path: '<path d="M16 5l2.6 6.4L25 14l-6.4 2.6L16 23l-2.6-6.4L7 14l6.4-2.6Z"/>'},
    menu: {tone: "#9d3f6a", path: '<path d="M7 11h15v6.5A7.5 7.5 0 0 1 14.5 25 7.5 7.5 0 0 1 7 17.5Z"/><path d="M22 12.5h2.5a3.5 3.5 0 0 1 0 7H22M6 27h18"/>'},
    clock: {tone: "#a5264d", path: '<circle cx="16" cy="16" r="10.5"/><path d="M16 10v6.5l4 2.5"/>'},
    tag: {tone: "#a5264d", path: '<path d="M16.5 5H26v9.5L14.5 26 6 17.5Z"/><circle cx="21.5" cy="10.5" r="1.6"/>'},
    film: {tone: "#9d174d", path: '<rect x="4.5" y="9.5" width="23" height="15" rx="3"/><path d="M4.5 13.5h23M10 9.5 7.5 5.5m9 4-2.5-4m9 4-2.5-4"/><path d="M13.5 17.5l5.5 3-5.5 3Z"/>'},
    trophy: {tone: "#b45309", path: '<path d="M11 5h10v5.5a5 5 0 0 1-10 0Z"/><path d="M11 7.5H7.5A3.5 3.5 0 0 0 11 11m10-3.5h3.5A3.5 3.5 0 0 1 21 11"/><path d="M16 15.5V20m-4.5 7h9m-7.5 0 .9-4.5h4.2l.9 4.5"/>'},
    football: {tone: "#15803d", path: '<circle cx="16" cy="16" r="10.5"/><path d="M16 10.5l4.6 3.3-1.8 5.4h-5.6l-1.8-5.4Z"/><path d="M16 5.5v5M6.6 12.4l5 1.2M25.4 12.4l-5 1.2M9.6 25.2l2.4-4.6M22.4 25.2l-2.4-4.6"/>'},
    basketball: {tone: "#c2410c", path: '<circle cx="16" cy="16" r="10.5"/><path d="M5.5 16h21M16 5.5v21M9 9c4 3.6 4 10.4 0 14M23 9c-4 3.6-4 10.4 0 14"/>'},
    volleyball: {tone: "#0e7490", path: '<circle cx="16" cy="16" r="10.5"/><path d="M16 5.5c4.2 3.4 6.2 8 6.2 10.5M16 5.5c-4.2 3.4-6.2 8-6.2 10.5M9.7 26c1-5.2 3.9-8.8 6.3-10.2M22.3 26c-1-5.2-3.9-8.8-6.3-10.2"/>'},
    chess: {tone: "#475569", path: '<path d="M11 26h10M12.5 22h7l-1-5h-5Z"/><path d="M13.5 17v-4a2.5 2.5 0 0 1 5 0v4"/><circle cx="16" cy="7.5" r="2"/>'},
    book: {tone: "#0f766e", path: '<path d="M16 9.5C12 6.5 7 7.5 5 8.5v15c3-1 7-1.5 11 1 4-2.5 8-2 11-1v-15c-2-1-7-2-11 1Z"/><path d="M16 9.5v15"/>'}
  };
  const LABELS = {
    ps5: "پلی‌استیشن ۵", ps4: "پلی‌استیشن ۴", xbox: "ایکس‌باکس", ps4_projector: "پلی‌استیشن روی پرده",
    kinect: "کینکت", racing: "ریس‌نت", foosball: "فوتبال دستی", airhockey: "ایرهاکی", tennis: "تنیس روی میز",
    billiards: "بیلیارد", darts: "دارت", trampoline: "ترامپولین", mafia: "مافیا", vr: "واقعیت مجازی",
    pc: "رایانه بازی", board: "بازی رومیزی", seat: "صندلی تماشا", desk: "میز مطالعه", table: "میز کافه",
    other: "بازی", menu: "بوفه و منو", clock: "زمان", tag: "تعرفه",
    film: "سینما", trophy: "مسابقه", football: "فوتبال", basketball: "بسکتبال", volleyball: "والیبال", chess: "شطرنج",
    book: "کتاب"
  };
  const ALIASES = {
    controller: "ps5", playstation5: "ps5", playstation4: "ps4", "ps4_projection": "ps4_projector",
    projector: "ps4_projector", "racing_sim": "racing", "racing_simulator": "racing",
    pingpong: "tennis", "ping_pong": "tennis", "table_tennis": "tennis", "air_hockey": "airhockey",
    "billiard": "billiards", "pool": "billiards", "trampolin": "trampoline", "console": "ps5",
    "gamepad": "ps5", "food": "menu", "cafe": "menu", "buffet": "menu"
  };
  const GUESS = [
    ["foosball", ["فوتبال دستی", "فوتبال‌دستی", "foosball"]],
    ["airhockey", ["ایرهاکی", "ایر هاکی", "air hockey", "airhockey"]],
    ["ps5", ["پلی استیشن 5", "پلی‌استیشن 5", "پلی‌استیشن5", "ps5", "پلی استیشن پنج"]],
    ["ps4", ["پلی استیشن 4", "پلی‌استیشن 4", "ps4"]],
    ["xbox", ["ایکس باکس", "ایکس‌باکس", "xbox"]],
    ["kinect", ["کینکت", "kinect"]],
    ["football", ["فوتبال", "فیفا", "fifa", "football", "ساکر"]],
    ["basketball", ["بسکتبال", "basketball"]],
    ["volleyball", ["والیبال", "volleyball"]],
    ["tennis", ["تنیس", "پینگ پنگ", "پینگ‌پنگ", "table tennis"]],
    ["billiards", ["بیلیارد", "اسنوکر", "snooker", "billiard"]],
    ["darts", ["دارت", "dart"]],
    ["trampoline", ["ترامپولین", "ترامپلین", "trampoline"]],
    ["mafia", ["مافیا", "mafia", "گرگ نما"]],
    ["vr", ["واقعیت مجازی", "vr"]],
    ["racing", ["ریس", "مسابقه ماشین", "racing", "ماشین سواری"]],
    ["chess", ["شطرنج", "chess"]],
    ["pc", ["رایانه", "کامپیوتر", "pc", "گیم نت"]],
    ["board", ["رومیزی", "برد گیم", "بردگیم", "board game"]],
    ["film", ["فیلم", "سینما", "film", "movie"]]
  ];
  const guessKind = value => {
    const text = String(value || "").toLowerCase().replace(/\u064a/g, "ی").replace(/\u0643/g, "ک")
      .replace(/\u200c/g, " ").replace(/\s+/g, " ");
    for (const [kind, words] of GUESS) if (words.some(word => text.includes(word))) return kind;
    return "trophy";
  };
  const normalize = value => {
    const key = String(value || "").trim().toLowerCase().replace(/[-\s]+/g, "_");
    return ALIASES[key] || (ART[key] ? key : "other");
  };
  const icon = (kind, className) => {
    const key = normalize(kind);
    return `<svg class="game-art-icon${className ? " " + className : ""}" viewBox="0 0 32 32" fill="none" `
      + `stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ART[key].path}</svg>`;
  };
  window.jaheshGameArt = {
    kind: normalize,
    icon,
    tone: kind => ART[normalize(kind)].tone,
    label: kind => LABELS[normalize(kind)] || LABELS.other,
    guessKind
  };
})();
