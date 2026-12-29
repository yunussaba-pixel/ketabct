"use strict";
(() => {
  const host = document.getElementById("public-classes-list");
  if (!host) return;
  const status = document.getElementById("public-classes-status");
  const refresh = document.getElementById("public-classes-refresh");
  const KINDS = { course: "دوره چندجلسه‌ای", workshop: "کارگاه" };
  const STAGES = { open: "ثبت‌نام باز", running: "در حال برگزاری" };
  let revision = 0, loaded = false, loadedAt = 0;
  const CACHE_KEY = "jahesh-cache-classes";
  const readCache = () => { try { const raw = localStorage.getItem(CACHE_KEY); if (!raw) return null; const parsed = JSON.parse(raw); if (Array.isArray(parsed)) return { at: 0, items: parsed }; if (parsed && Array.isArray(parsed.items)) return { at: Number(parsed.at) || 0, items: parsed.items }; return null; } catch { return null; } };
  const writeCache = items => { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), items })); } catch {} };
  const cacheStamp = at => { try { return at ? new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Tehran" }).format(new Date(at)) : ""; } catch { return ""; } };
  const number = value => new Intl.NumberFormat("fa-IR").format(Number(value || 0));
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = String(text);
    if (className) node.className = className;
    return node;
  };
  const skeleton = (count = 3) => {
    const list = [];
    for (let i = 0; i < count; i++) {
      const card = element("div", undefined, "xp-skeleton-card skeleton");
      card.setAttribute?.("aria-hidden", "true");
      list.push(card);
    }
    return list;
  };
  const preview = () => typeof jaheshPreviewRead === "function";
  const secure = endpoint => /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint);
  const timeout = () => (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
    ? { signal: AbortSignal.timeout(20000) } : {});
  async function base() {
    const endpoint = await connectionEndpoint();
    if (!secure(endpoint)) throw new Error("نشانی مرکز معتبر نیست.");
    return endpoint.slice(0, -8);
  }
  async function read(path) {
    const response = await fetch((await base()) + path, { credentials: "omit", redirect: "error", cache: "no-store", ...timeout() });
    if (!response.ok) throw new Error("دریافت برنامهٔ دوره‌ها ناموفق بود؛ دوباره تلاش کنید.");
    return response.json();
  }
  async function send(path, payload) {
    const response = await fetch((await base()) + path, { method: "POST", credentials: "omit", redirect: "error",
      cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), ...timeout() });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error((data && data.message) || "ثبت درخواست پیش‌ثبت‌نام انجام نشد.");
    return data || {};
  }
  function poster(node) {
    const image = element("img", undefined, "class-poster");
    image.alt = node.dataset.title || "پوستر دوره";
    image.loading = "lazy"; image.decoding = "async"; image.hidden = true;
    (async () => {
      try {
        const response = await fetch((await base()) + `/education/courses/${node.dataset.course}/poster`,
          { credentials: "omit", redirect: "error", cache: "no-store", ...timeout() });
        if (!response.ok) return;
        const blob = await response.blob();
        const url = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("poster"));
          reader.readAsDataURL(blob);
        });
        if (!url.startsWith("data:image/")) return;
        image.src = url; image.hidden = false;
      } catch {}
    })();
    return image;
  }
  function registration(course, card) {
    const open = element("button", "پیش‌ثبت‌نام دوره", "primary"); open.type = "button";
    const box = element("div", undefined, "class-registration"); box.hidden = true;
    const name = element("input"); name.type = "text"; name.placeholder = "نام و نام خانوادگی";
    name.setAttribute("aria-label", "نام و نام خانوادگی");
    const phone = element("input"); phone.type = "tel"; phone.inputMode = "numeric"; phone.placeholder = "شماره همراه";
    phone.setAttribute("aria-label", "شماره همراه");
    const national = element("input"); national.type = "text"; national.inputMode = "numeric";
    national.placeholder = "کد ملی (اختیاری)"; national.setAttribute("aria-label", "کد ملی");
    const note = element("input"); note.type = "text"; note.placeholder = "توضیح (اختیاری)";
    note.setAttribute("aria-label", "توضیح");
    const submit = element("button", "ثبت درخواست پیش‌ثبت‌نام", "primary"); submit.type = "button";
    const state = element("p", undefined, "class-registration-status"); state.setAttribute("role", "status");
    box.append(name, phone, national, note, submit, state);
    open.onclick = () => { box.hidden = !box.hidden; if (!box.hidden) name.focus?.(); };
    submit.onclick = async () => {
      const full = name.value.trim(), contact = phone.value.trim();
      if (full.length < 2 || contact.length < 8) { state.textContent = "نام و شماره همراه معتبر را وارد کنید."; return; }
      submit.disabled = true; state.textContent = "در حال ثبت درخواست…";
      try {
        const result = await send("/education/pre-register", { course_id: course.id, name: full, phone: contact,
          national_id: national.value.trim(), note: note.value.trim() });
        state.textContent = result.message || "درخواست پیش‌ثبت‌نام ثبت شد.";
        submit.textContent = "ثبت شد";
      } catch (error) { state.textContent = error.message; submit.disabled = false; }
    };
    card.append(open, box);
  }
  function course(course) {
    const card = element("article", undefined, "tournament-card class-card");
    card.dataset.course = course.id; card.dataset.title = course.title || "";
    const head = element("div", undefined, "tournament-head");
    const art = element("div", undefined, "tournament-art");
    art.style.cssText = "--kind-tone:#64518d";
    art.innerHTML = '<svg aria-hidden="true"><use href="#class"></use></svg>';
    const body = element("div", undefined, "tournament-body");
    body.append(element("h2", course.title || "دوره بدون عنوان", "tournament-title"));
    if (course.subject) body.append(element("p", course.subject, "tournament-desc"));
    const chips = element("div", undefined, "tournament-chips");
    chips.append(element("span", KINDS[course.kind] || "دوره", "tournament-chip"));
    chips.append(element("span", STAGES[course.status] || course.status_label || course.status, "tournament-chip is-status"));
    if (course.first_session) chips.append(element("span", "آغاز: " + course.first_session, "tournament-chip"));
    chips.append(element("span", "ظرفیت " + number(course.capacity) + " · " + number(course.remaining) + " جای خالی", "tournament-chip"));
    if (Number(course.waitlist)) chips.append(element("span", number(course.waitlist) + " در انتظار", "tournament-chip"));
    if (Number(course.tuition)) chips.append(element("span", "شهریه کل: " + number(course.tuition) + " تومان", "tournament-chip"));
    body.append(chips);
    head.append(art, body);
    card.append(head);
    if (course.has_poster) card.append(poster(card));
    registration(course, card);
    return card;
  }
  function render(items) {
    host.replaceChildren();
    host.className = "service-list tournament-grid";
    for (const item of items) host.append(course(item));
  }
  async function load() {
    const request = ++revision;
    if (refresh) refresh.disabled = true;
    const cached = !loaded ? readCache() : null;
    if (cached && cached.items.length) {
      render(cached.items); loaded = true;
      const stamp = cacheStamp(cached.at);
      status.textContent = "نمایش نسخهٔ ذخیره‌شده" + (stamp ? " (" + stamp + ")" : "") + "؛ در حال به‌روزرسانی…";
    } else {
      status.textContent = "در حال دریافت برنامهٔ دوره‌ها و کارگاه‌ها…";
    }
    host?.setAttribute?.("aria-busy", "true");
    if (!host.children?.length) host.replaceChildren(...skeleton());
    try {
      const data = preview() ? await jaheshPreviewRead("education/courses")
        : await read("/education/courses");
      if (request !== revision) return;
      if (!Array.isArray(data.items)) throw new Error("پاسخ برنامهٔ دوره‌ها معتبر نیست.");
      writeCache(data.items);
      render(data.items);
      loaded = true;
      loadedAt = Date.now();
      status.textContent = data.items.length ? "" : "هنوز دوره یا کارگاه قابل ثبت‌نامی منتشر نشده است.";
    } catch (error) {
      if (request === revision) {
        const cached = readCache();
        if (cached && cached.items.length) {
          render(cached.items); loaded = true;
          const stamp = cacheStamp(cached.at);
          status.textContent = "آفلاین — آخرین فهرست ذخیره‌شدهٔ دوره‌ها" + (stamp ? " (" + stamp + ")" : "") + " نمایش داده می‌شود.";
        } else { host.replaceChildren(); status.textContent = error.message; loaded = false; }
      }
    }
    finally { if (request === revision) { if (refresh) refresh.disabled = false; host?.setAttribute?.("aria-busy", "false"); } }
  }
  if (refresh) refresh.onclick = () => load();
  document.addEventListener("jahesh-view-changed", event => { if (event.detail.view === "classes" && !loaded) load(); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || !loaded) return;
    if (Date.now() - loadedAt > 300000) load();
  });
})();
