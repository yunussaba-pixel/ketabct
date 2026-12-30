"use strict";
/* آواتارهای آمادهٔ جهش: تصاویر تخت و باکلاس برای کودک، نوجوان و بزرگسال —
   دخترانه و پسرانه — تا عضوی که نمی‌خواهد عکس واقعی‌اش دیده شود، یک تصویر
   مناسب انتخاب کند. خروجی هر آواتار یک SVG سبک و بی‌وابستگی است. */
(() => {
  const AUDIENCES = {
    "girl-child": { label: "دختر کوچک", skins: ["#f7cbab", "#efb894", "#dfa079"], hairs: ["#3d2412", "#6b3f24", "#20150f"],
      cloths: ["#ff8fc0", "#b28cff", "#ff6f91"], bgs: [["#ffe6f3", "#ffd0e6"], ["#efe7ff", "#e2d6ff"]],
      styles: ["pony", "long", "bun", "curly"], extras: ["bow", "star", "bow", "flower"] },
    "boy-child": { label: "پسر کوچک", skins: ["#f3c4a1", "#e5ae87", "#d59a72"], hairs: ["#2c1a0e", "#4a2c1a", "#151006"],
      cloths: ["#3fa9f5", "#38c172", "#ffb020"], bgs: [["#e2f0ff", "#cfe4ff"], ["#e6fbf1", "#d2f5e4"]],
      styles: ["short", "buzz", "curly", "short"], extras: ["cap", "star", "cap", "none"] },
    "girl-teen": { label: "دختر نوجوان", skins: ["#f7c6a4", "#ecb28c", "#dda078"], hairs: ["#2f1b10", "#5a3218", "#7a4a22"],
      cloths: ["#a86bff", "#ff6fae", "#5ad2c8"], bgs: [["#f2e9ff", "#e3d5ff"], ["#ffe9f4", "#ffd6e8"]],
      styles: ["long", "pony", "bun", "curly"], extras: ["flower", "star", "none", "bow"] },
    "boy-teen": { label: "پسر نوجوان", skins: ["#f0bf9b", "#e2a878", "#cf9163"], hairs: ["#241509", "#3f2716", "#120c06"],
      cloths: ["#2f8fff", "#ff4d6d", "#22c55e"], bgs: [["#e4efff", "#cfe2ff"], ["#ffe8ec", "#ffd4dd"]],
      styles: ["short", "curly", "buzz", "short"], extras: ["none", "cap", "star", "none"] },
    "woman": { label: "خانم", skins: ["#f6c9a8", "#eab793", "#dda07a"], hairs: ["#2c1a12", "#5b3520", "#40261a"],
      cloths: ["#0f766e", "#8a5cf6", "#c2417a"], bgs: [["#e8f4f1", "#d3ebe5"], ["#f6ecff", "#eadcff"]],
      styles: ["bun", "long", "hijab", "pony"], extras: ["none", "flower", "none", "star"] },
    "man": { label: "آقا", skins: ["#f0c19c", "#e0a878", "#cb8f61"], hairs: ["#241509", "#3a2415", "#0f0b06"],
      cloths: ["#1e6f63", "#2f5aa8", "#7a5646"], bgs: [["#e9f2f0", "#d6e8e3"], ["#edf0f7", "#dde4f2"]],
      styles: ["short", "buzz", "short", "curly"], extras: ["none", "none", "glasses", "none"] }
  };
  const STEPS = 4;

  function hairBack(style, color) {
    if (style === "long") return `<path d="M30 60c0-24 15-38 34-38s34 14 34 38v26c0 6-6 9-12 7V58c-8 8-36 8-44 0v35c-6 2-12-1-12-7z" fill="${color}"/>`;
    if (style === "pony") return `<path d="M34 62c0-23 14-37 32-37s32 14 32 37v10c0 5-5 8-10 6v-8c-8 7-36 7-44 0v8c-5 2-10-1-10-6z" fill="${color}"/>`;
    if (style === "bun") return `<path d="M62 14a10 10 0 1 1 4 0z" fill="${color}"/>`;
    if (style === "hijab") return `<path d="M26 66c0-26 17-42 38-42s38 16 38 42v22c0 8-8 12-16 10-6-2-8-8-8-16-10 6-38 6-48 0 0 8-2 14-8 16-8 2-16-2-16-10z" fill="${color}"/>`;
    return "";
  }
  function hairFront(style, color) {
    switch (style) {
      case "short": return `<path d="M36 54c0-18 12-30 28-30s28 12 28 30c-10-6-14-12-28-12s-18 6-28 12z" fill="${color}"/>`;
      case "buzz": return `<path d="M38 52c0-16 10-26 26-26s26 10 26 26c-8-8-14-10-26-10s-18 2-26 10z" fill="${color}"/>`;
      case "curly": return `<g fill="${color}"><circle cx="42" cy="42" r="10"/><circle cx="56" cy="32" r="11"/><circle cx="72" cy="32" r="11"/><circle cx="86" cy="42" r="10"/><circle cx="50" cy="34" r="9"/><circle cx="79" cy="34" r="9"/></g>`;
      case "long": return `<path d="M34 62c-2-22 11-38 30-38s32 15 30 38c-6-14-12-20-30-20s-24 6-30 20z" fill="${color}"/>`;
      case "pony": return `<path d="M35 58c-1-21 12-35 29-35s30 14 29 35c-6-13-11-18-29-18s-23 5-29 18z" fill="${color}"/><path d="M84 30c12 4 16 16 12 30-2 7-9 9-13 4 4-10 3-24 1-34z" fill="${color}"/>`;
      case "bun": return `<path d="M36 54c0-18 12-30 28-30s28 12 28 30c-10-6-14-12-28-12s-18 6-28 12z" fill="${color}"/>`;
      case "hijab": return "";
      default: return "";
    }
  }
  function extra(accessory, color) {
    switch (accessory) {
      case "bow": return `<g transform="translate(78 40)"><path d="M0 0l-11 -6v12z" fill="${color}"/><path d="M0 0l11 -6v12z" fill="${color}"/><circle r="3.4" fill="${color}"/></g>`;
      case "flower": return `<g transform="translate(80 42)"><g fill="${color}"><circle cx="0" cy="-6" r="4"/><circle cx="6" cy="0" r="4"/><circle cx="0" cy="6" r="4"/><circle cx="-6" cy="0" r="4"/></g><circle r="2.6" fill="#ffd166"/></g>`;
      case "star": return `<path transform="translate(84 40)" d="M0 -7l2 5 5 .5-4 3.5 1.4 5.2L0 4.4-4.4 7.5-3 2.3-7 -1.2-2 -1.7z" fill="${color}"/>`;
      case "cap": return `<path d="M34 50c0-17 13-28 30-28s30 11 30 28c0 2-2 3-4 2-14-6-38-6-52 0-2 1-4 0-4-2z" fill="${color}"/><rect x="78" y="46" width="22" height="6" rx="3" fill="${color}"/>`;
      case "glasses": return `<g fill="none" stroke="#33405a" stroke-width="3"><circle cx="51" cy="66" r="9"/><circle cx="77" cy="66" r="9"/><path d="M60 66h8"/></g>`;
      default: return "";
    }
  }

  function pick(list, index) { return list[index % list.length]; }
  function build(audience, index) {
    const spec = AUDIENCES[audience];
    if (!spec) return "";
    const style = spec.styles[index % spec.styles.length];
    const accessory = spec.extras[(index + 1) % spec.extras.length];
    const skin = spec.skins[index % spec.skins.length];
    const hair = spec.hairs[(index + 2) % spec.hairs.length];
    const cloth = pick(spec.cloths, index);
    const [bg1, bg2] = pick(spec.bgs, index);
    const accent = audience.includes("girl") || audience === "woman" ? "#ff5d9e" : "#2f8fff";
    const hijab = style === "hijab";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="آواتار ${spec.label}">`
      + `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient></defs>`
      + `<rect width="128" height="128" rx="26" fill="url(#g)"/>`
      + (hijab ? `<path d="M30 120c0-18 15-30 34-30s34 12 34 30z" fill="${hair}"/>` : "")
      + hairBack(style, hair)
      + `<path d="M22 128c4-20 20-30 42-30s38 10 42 30z" fill="${cloth}"/>`
      + `<path d="M60 84h8v14h-8z" fill="${skin}"/>`
      + (hijab ? `<circle cx="64" cy="62" r="30" fill="${hair}"/>` : "")
      + `<circle cx="64" cy="62" r="27" fill="${skin}"/>`
      + (hijab ? `<path d="M40 62c0-16 11-27 24-27s24 11 24 27c0 6-1 10-3 14-3-14-9-20-21-20s-18 6-21 20c-2-4-3-8-3-14z" fill="#ffffff22"/>` : "")
      + hairFront(style, hair)
      + `<g fill="#2c2433"><ellipse cx="54" cy="64" rx="3.1" ry="3.8"/><ellipse cx="74" cy="64" rx="3.1" ry="3.8"/></g>`
      + `<circle cx="55" cy="62.6" r="1" fill="#fff"/><circle cx="75" cy="62.6" r="1" fill="#fff"/>`
      + `<path d="M57 74c3 3 11 3 14 0" fill="none" stroke="#b3596b" stroke-width="2.6" stroke-linecap="round"/>`
      + `<circle cx="47" cy="71" r="3.4" fill="#ff9db4" opacity=".5"/><circle cx="81" cy="71" r="3.4" fill="#ff9db4" opacity=".5"/>`
      + extra(accessory, accent)
      + `</svg>`;
  }

  const catalog = [];
  for (const audience of Object.keys(AUDIENCES)) {
    for (let index = 0; index < STEPS; index += 1) {
      catalog.push({ key: audience + "-" + (index + 1), audience, index, label: AUDIENCES[audience].label });
    }
  }
  const byKey = new Map(catalog.map(item => [item.key, item]));

  function svg(key) {
    const item = byKey.get(String(key || ""));
    return item ? build(item.audience, item.index) : "";
  }
  function dataUri(key) {
    const markup = svg(key);
    return markup ? "data:image/svg+xml;utf8," + encodeURIComponent(markup) : "";
  }
  function ageBand(age) {
    if (age === null || age === undefined || !Number.isFinite(Number(age))) return "";
    const years = Number(age);
    if (years < 12) return "child";
    if (years < 18) return "teen";
    return "adult";
  }
  function fromBirthDate(value) {
    const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(value || ""));
    if (!match) return null;
    const born = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (Number.isNaN(born.getTime())) return null;
    const now = new Date();
    let years = now.getFullYear() - born.getFullYear();
    if (now.getMonth() < born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() < born.getDate())) years -= 1;
    return years >= 0 && years < 120 ? years : null;
  }
  function skinFor(profile) {
    const data = profile || {};
    const gender = data.gender === "female" || data.gender === "male" ? data.gender : "";
    const band = ageBand(data.age !== undefined ? data.age : fromBirthDate(data.birth_date));
    if (!gender) return "neutral";
    if (band === "child") return gender === "female" ? "girl-child" : "boy-child";
    if (band === "teen") return gender === "female" ? "girl-teen" : "boy-teen";
    if (!band) return "neutral";
    return gender === "female" ? "woman" : "man";
  }
  function defaultKey(profile) {
    const audience = skinFor(profile);
    if (!AUDIENCES[audience]) return "";
    const seed = String(profile && (profile.public_id || profile.customer_id || profile.display_name) || audience);
    let total = 0;
    for (let index = 0; index < seed.length; index += 1) total = (total + seed.charCodeAt(index)) % 997;
    return audience + "-" + ((total % STEPS) + 1);
  }

  window.JaheshAvatar = Object.freeze({
    list: () => catalog.map(item => ({ ...item })),
    audiences: () => Object.keys(AUDIENCES).map(key => ({ key, label: AUDIENCES[key].label })),
    has: key => byKey.has(String(key || "")),
    svg, dataUri, skinFor, defaultKey, ageBand, fromBirthDate
  });
})();
