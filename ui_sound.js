"use strict";
(() => {
  const KEY = "jahesh-ui-sound";
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let enabled = !reduced;
  try { enabled = enabled && localStorage.getItem(KEY) !== "off"; } catch {}
  let ctx = null;
  const tone = (freq, duration, gain = 0.02, type = "sine") => {
    if (!enabled) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === "suspended") ctx.resume();
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      amp.gain.setValueAtTime(0, ctx.currentTime);
      amp.gain.linearRampToValueAtTime(gain, ctx.currentTime + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      osc.connect(amp).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration + 0.03);
    } catch {}
  };
  document.addEventListener("click", event => {
    const target = event.target?.closest?.("button, [role='button'], .tile, .service-row");
    if (target && !target.disabled) tone(620, 0.05, 0.015, "triangle");
  }, true);
  const original = window.fetch;
  if (typeof original === "function") {
    window.fetch = function (...args) {
      return original.apply(this, args).then(response => {
        tone(response.ok ? 860 : 240, response.ok ? 0.08 : 0.12, 0.018, response.ok ? "sine" : "sawtooth");
        return response;
      }, error => {
        tone(200, 0.14, 0.018, "sawtooth");
        throw error;
      });
    };
  }
  const toggle = document.createElement("button");
  toggle.id = "sound-toggle";
  toggle.type = "button";
  toggle.className = "sound-toggle";
  toggle.setAttribute("aria-pressed", String(enabled));
  toggle.title = "صداهای رابط";
  toggle.setAttribute("aria-label", "روشن یا خاموش کردن صداهای رابط");
  toggle.textContent = enabled ? "🔊" : "🔇";
  toggle.onclick = () => {
    enabled = !enabled;
    try { localStorage.setItem(KEY, enabled ? "on" : "off"); } catch {}
    toggle.textContent = enabled ? "🔊" : "🔇";
    toggle.setAttribute("aria-pressed", String(enabled));
    if (enabled) tone(880, 0.08, 0.02);
  };
  document.querySelector(".topbar")?.append(toggle);
})();
