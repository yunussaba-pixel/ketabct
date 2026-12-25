"use strict";
(() => {
  const doc = document;
  const KEY = "jahesh-welcome-version";
  const VERSION = "1";
  const ICONS = {book:"#book",film:"#film",game:"#game",cafe:"#cafe",class:"#class",star:"#star",calendar:"#calendar",space:"#space",home:"#home",message:"#message"};
  const STEPS = [
    {
      key:"what",
      badge:"جهش چیست؟",
      title:"پیشخوان خدمات مرکز، یک‌جا و ساده",
      body:"جهش ویترین خدمات مرکز است؛ برنامه‌ها، قیمت‌ها و ثبت‌نام‌ها را می‌بینی و همان‌جا درخواست می‌دهی.",
      points:[
        {icon:"book",title:"کتابخانهٔ شهدای محمودآباد",note:"جست‌وجوی کتاب، امانت و تمدید"},
        {icon:"game",title:"بازی‌کده و کنسول‌ها",note:"رزرو دستگاه و میز"},
        {icon:"film",title:"سانس‌های سینما",note:"انتخاب سانس و صندلی"},
        {icon:"cafe",title:"کافه و میز مطالعه",note:"منو، قیمت و رزرو فضا"}
      ]
    },
    {
      key:"services",
      badge:"چه خدماتی داری؟",
      title:"از آموزش تا مسابقه و رویداد",
      body:"هر خدمت کارت خودش را دارد؛ وضعیت، شرایط و هزینه‌اش را ببین و اگر فعال بود، همان‌جا رزرو کن.",
      points:[
        {icon:"class",title:"کلاس‌ها و کارگاه‌ها",note:"ثبت‌نام دوره با ظرفیت و زمان"},
        {icon:"star",title:"مسابقات بازی‌کده",note:"ثبت‌نام، جدول و گزارش تصویری"},
        {icon:"calendar",title:"رویدادها و اکران‌ها",note:"تقویم زندهٔ برنامه‌ها"},
        {icon:"space",title:"سالن تولد و نشست",note:"رزرو فضا با ظرفیت"}
      ]
    },
    {
      key:"how",
      badge:"چطور کار می‌کند؟",
      title:"سه قدم تا ثبت درخواست",
      body:"نیازی به رفت‌وآمد نیست؛ درخواستت را اینجا ثبت کن و وضعیتش را پیگیری کن.",
      steps:[
        "وارد حساب شو یا با کد ملی و شماره همراه ثبت‌نام کن.",
        "خدمت را انتخاب کن و زمان، سانس یا کتاب دلخواه را ببین.",
        "درخواست را تأیید کن و وضعیتش را در «حساب من» دنبال کن."
      ],
      points:[]
    },
    {
      key:"account",
      badge:"حساب من",
      title:"همهٔ کارهایت یک‌جا ثبت می‌شود",
      body:"با کد ملی و شماره همراه ثبت‌شده در مرکز، پرونده‌ات به حساب وصل می‌شود و دفعهٔ بعد همان‌جا برمی‌گردی.",
      points:[
        {icon:"calendar",title:"رزروها و بلیت‌های من",note:"زمان، مبلغ و وضعیت"},
        {icon:"book",title:"امانت‌های کتابخانه",note:"سررسید و تمدید"},
        {icon:"star",title:"امتیاز و باشگاه مشتریان",note:"پاداش و تخفیف"},
        {icon:"message",title:"اعلان‌ها و درخواست‌ها",note:"پیگیری پاسخ مرکز"}
      ]
    },
    {
      key:"ready",
      badge:"آماده‌ای؟",
      title:"همین حالا شروع کن",
      body:"اگر مطمئن نیستی، تور سریع را ببین تا با دکمه‌های اصلی جهش آشنا شوی.",
      points:[
        {icon:"home",title:"خانه",note:"نوار پایین برای جابه‌جایی بین بخش‌ها"},
        {icon:"message",title:"جست‌وجوی سریع",note:"دکمهٔ ذره‌بین یا Ctrl+K"}
      ]
    }
  ];
  const storage = () => { try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; } };
  const seen = () => { try { return storage()?.getItem(KEY) === VERSION; } catch { return false; } };
  const remember = () => { try { storage()?.setItem(KEY, VERSION); } catch {} };
  const param = name => { try { return typeof URLSearchParams !== "undefined" ? new URLSearchParams(location.search || "").get(name) : null; } catch { return null; } };
  const blocked = () => param("welcome") === "0";
  const forced = () => param("welcome") === "1";
  const targeted = () => Boolean(param("show") || param("tournament"));
  const tourRequested = () => param("tour") === "1";

  let dialog = null, cardNode = null, badgeNode = null, titleNode = null, bodyNode = null,
      pointsHost = null, stepsHost = null, dotHost = null, prevButton = null, nextButton = null,
      barNode = null, countNode = null, index = 0;

  const faDigits = value => String(value).replace(/\d/g, digit => "۰۱۲۳۴۵۶۷۸۹"[digit]);

  const element = (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = String(text);
    return node;
  };
  const spriteIcon = name => {
    const box = element("span", "xp-welcome-icon");
    box.setAttribute("aria-hidden", "true");
    const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 64 64");
    const use = doc.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", ICONS[name] || "#star");
    svg.append(use);
    box.append(svg);
    return box;
  };
  const build = () => {
    if (dialog) return dialog;
    dialog = doc.createElement("dialog");
    dialog.className = "xp-welcome";
    dialog.setAttribute("aria-labelledby", "xp-welcome-title");
    cardNode = element("div", "xp-welcome-card");
    const hero = element("div", "xp-welcome-hero");
    const head = element("div", "xp-welcome-head");
    badgeNode = element("span", "xp-welcome-badge");
    const skip = element("button", "xp-welcome-skip", "رد کردن");
    skip.type = "button";
    skip.setAttribute("aria-label", "بستن راهنمای آشنایی");
    skip.addEventListener("click", () => close());
    head.append(badgeNode, skip);
    const art = element("div", "xp-welcome-art");
    art.setAttribute("aria-hidden", "true");
    art.innerHTML = '<svg viewBox="0 0 64 64"><use href="#book"/></svg>' +
      '<svg viewBox="0 0 64 64"><use href="#game"/></svg>' +
      '<svg viewBox="0 0 64 64"><use href="#film"/></svg>';
    titleNode = element("h2", "xp-welcome-title");
    titleNode.id = "xp-welcome-title";
    bodyNode = element("p", "xp-welcome-body");
    hero.append(head, art, titleNode, bodyNode);
    const bar = element("div", "xp-welcome-bar");
    bar.setAttribute("aria-hidden", "true");
    barNode = element("span", "xp-welcome-bar-fill");
    bar.append(barNode);
    countNode = element("p", "xp-welcome-count");
    pointsHost = element("ul", "xp-welcome-points");
    stepsHost = element("ol", "xp-welcome-steps");
    dotHost = element("div", "xp-welcome-dots");
    dotHost.setAttribute("role", "group");
    dotHost.setAttribute("aria-label", "قدم‌های راهنمای آشنایی");
    const actions = element("div", "xp-welcome-actions");
    prevButton = element("button", "secondary xp-welcome-prev", "قبلی");
    prevButton.type = "button";
    prevButton.addEventListener("click", () => go(index - 1));
    nextButton = element("button", "primary xp-welcome-next", "بعدی");
    nextButton.type = "button";
    nextButton.addEventListener("click", () => {
      if (index >= STEPS.length - 1) { close(); return; }
      go(index + 1);
    });
    const tourButton = element("button", "secondary xp-welcome-tour", "تور سریع جهش");
    tourButton.type = "button";
    tourButton.addEventListener("click", () => { close(); try { window.JaheshExperience?.openTour?.(); } catch {} });
    actions.append(prevButton, nextButton);
    cardNode.append(hero, bar, countNode, pointsHost, stepsHost, dotHost, actions, tourButton);
    dialog.append(cardNode);
    dialog.addEventListener("click", event => { if (event.target === dialog) close(); });
    dialog.addEventListener("cancel", () => remember());
    dialog.addEventListener("keydown", event => {
      if (event.key === "ArrowLeft") { event.preventDefault(); go(index + 1); }
      else if (event.key === "ArrowRight") { event.preventDefault(); go(index - 1); }
    });
    doc.body.append(dialog);
    return dialog;
  };
  const render = () => {
    const step = STEPS[index] || STEPS[0];
    if (badgeNode) badgeNode.textContent = step.badge;
    if (titleNode) titleNode.textContent = step.title;
    if (bodyNode) bodyNode.textContent = step.body;
    if (countNode) countNode.textContent = "قدم " + faDigits(index + 1) + " از " + faDigits(STEPS.length);
    if (barNode && barNode.style) barNode.style.width = Math.round(((index + 1) / STEPS.length) * 100) + "%";
    if (pointsHost) {
      pointsHost.replaceChildren();
      for (const point of step.points || []) {
        const item = element("li", "xp-welcome-point");
        item.append(spriteIcon(point.icon), element("strong", null, point.title), element("small", null, point.note));
        pointsHost.append(item);
      }
      pointsHost.hidden = !(step.points || []).length;
    }
    if (stepsHost) {
      stepsHost.replaceChildren();
      (step.steps || []).forEach((text, order) => {
        const item = element("li", "xp-welcome-step", text);
        item.dataset.order = String(order + 1);
        stepsHost.append(item);
      });
      stepsHost.hidden = !(step.steps || []).length;
    }
    if (dotHost) {
      dotHost.replaceChildren();
      STEPS.forEach((entry, position) => {
        const dot = element("button", "xp-welcome-dot");
        dot.type = "button";
        dot.setAttribute("aria-label", "قدم " + (position + 1) + " از " + STEPS.length + ": " + entry.badge);
        if (position === index) dot.setAttribute("aria-current", "step");
        dot.addEventListener("click", () => go(position));
        dotHost.append(dot);
      });
    }
    if (prevButton) prevButton.hidden = index === 0;
    if (nextButton) nextButton.textContent = index >= STEPS.length - 1 ? "شروع کن" : "بعدی";
  };
  const go = target => {
    const next = Math.min(STEPS.length - 1, Math.max(0, target));
    if (next === index) return;
    index = next;
    render();
    if (cardNode) {
      cardNode.className = "xp-welcome-card";
      try { void cardNode.offsetWidth; } catch {}
      cardNode.className = "xp-welcome-card is-swap";
    }
    try { nextButton?.focus?.(); } catch {}
  };
  const open = options => {
    if (blocked()) return false;
    if ((!options || !options.force) && seen()) return false;
    build();
    index = 0;
    render();
    if (cardNode) cardNode.className = "xp-welcome-card";
    try {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    } catch {}
    try { dialog.focus?.(); } catch {}
    return true;
  };
  const close = () => {
    remember();
    try {
      if (dialog && typeof dialog.close === "function" && dialog.open) dialog.close();
      else dialog?.removeAttribute?.("open");
    } catch {}
  };
  // نگه‌داشتن نام تابع برای خوانایی خوانندهٔ کد
  const stepCount = () => STEPS.length;
  const willAutoOpen = () => !forced() && !seen() && !blocked() && !targeted() && !tourRequested();
  window.JaheshWelcome = Object.freeze({ open, close, go, willAutoOpen, steps: stepCount(), version: VERSION });
  const boot = () => {
    for (const button of doc.querySelectorAll?.("[data-xp-open-welcome]") || []) {
      button.addEventListener("click", () => open({ force: true }));
    }
    if (forced()) { open({ force: true }); return; }
    if (!willAutoOpen()) return;
    const launch = () => { try { open(); } catch {} };
    if (typeof requestIdleCallback === "function") requestIdleCallback(launch, { timeout: 4000 });
    else setTimeout(launch, 1800);
  };
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
