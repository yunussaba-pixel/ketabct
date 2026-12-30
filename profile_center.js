"use strict";
(() => {
  const host = document.getElementById("web-profile-card");
  if (!host) return;
  const api = window.JaheshPublic;
  if (!api) return;

  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2), value);
      else if (value !== false && value !== null && value !== undefined) node.setAttribute(key, value === true ? "" : value);
    }
    for (const child of children) if (child) node.append(child);
    return node;
  };
  const number = value => Number(value || 0).toLocaleString("fa-IR");
  const faDate = value => {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("fa-IR", { dateStyle: "medium" });
  };

  const clear = node => { while (node.firstChild) node.removeChild(node.firstChild); };
  const faDigits = value => String(value).replace(/[0-9]/g, digit => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
  const libraryDate = value => {
    const raw = String(value || "");
    const normalized = raw.replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
    const parts = normalized.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (!parts) return raw;
    if (Number(parts[1]) < 1700) return faDigits(parts.slice(1).map(part => String(Number(part))).join("/"));
    const parsed = new Date(normalized + "T12:00:00Z");
    return Number.isFinite(parsed.getTime())
      ? new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "UTC" }).format(parsed) : raw;
  };
  const problem = error => {
    const status = Number(error && error.status) || 0;
    const raw = String((error && error.message) || "").trim();
    if (error && error.offline) return "اینترنت قطع است؛ پس از اتصال دوباره تلاش کن.";
    if (status === 401) return "نشست این حساب منقضی شده؛ با کد پیامک دوباره وارد شو.";
    if (status === 403) return "این حساب هنوز به پروندهٔ کتابخانه وصل نشده یا اجازهٔ آن فعال نیست؛ مسئول مرکز باید پیوند پرونده را تأیید کند.";
    if (status === 404) return "این نشانی روی درگاه مرکز فعال نیست؛ مسئول مرکز باید درگاه را به‌روز کند.";
    if (status >= 500) return "سرویس مرکز در این لحظه پاسخ نداد؛ کمی بعد دوباره تلاش کن.";
    return raw || "اطلاعات پرونده دریافت نشد؛ کمی بعد دوباره تلاش کن.";
  };
  const renewalKey = () => {
    const uuid = globalThis.crypto?.randomUUID?.();
    if (uuid) return uuid;
    const bytes = new Uint8Array(16);
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
    else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
    return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-"
      + hex.slice(16, 20) + "-" + hex.slice(20);
  };

  let card = null;
  let stream = null;
  let detectTimer = 0;
  let greenSince = 0;
  let busy = false;

  const avatar = el("img", { id: "profile-card-avatar", class: "profile-card-avatar", alt: "تصویر پرونده", hidden: true });
  const avatarFallback = el("span", { id: "profile-card-initial", class: "profile-card-initial", text: "ج" });
  const nameLine = el("strong", { id: "profile-card-name", class: "profile-card-name", text: "پروفایل من" });
  const metaLine = el("small", { id: "profile-card-meta", class: "profile-card-meta", text: "" });
  const facts = el("dl", { id: "profile-card-facts", class: "profile-card-facts" });
  const status = el("p", { id: "profile-card-status", class: "profile-card-status", role: "status", "aria-live": "polite" });
  const pendingList = el("ul", { id: "profile-card-pending", class: "profile-card-pending", hidden: true });

  const photoButton = el("button", { id: "profile-photo-open", type: "button", class: "primary", text: "ثبت / تغییر تصویر" });
  const editButton = el("button", { id: "profile-edit-open", type: "button", class: "secondary", text: "ویرایش مشخصات" });

  const video = el("video", { id: "profile-video", class: "selfie-video", playsinline: true, muted: true, autoplay: true });
  const oval = el("div", { id: "profile-oval", class: "selfie-oval", "aria-hidden": "true" });
  const ring = el("div", { id: "profile-ring", class: "selfie-ring", "aria-hidden": "true" });
  const stage = el("div", { class: "selfie-stage" }, video, oval, ring);
  const photoHint = el("p", { id: "profile-photo-hint", class: "selfie-hint", text: "برای شروع، دوربین را روشن کن و صورتت را داخل کادر قرار بده." });
  const startCamera = el("button", { id: "profile-photo-start", type: "button", class: "primary", text: "روشن کردن دوربین" });
  const shootButton = el("button", { id: "profile-photo-shoot", type: "button", class: "secondary", text: "گرفتن عکس", hidden: true });
  const cancelPhoto = el("button", { id: "profile-photo-cancel", type: "button", class: "secondary", text: "بستن" });
  const canvas = el("canvas", { id: "profile-canvas", width: 480, height: 480, hidden: true });
  const preview = el("img", { id: "profile-preview", class: "selfie-preview", alt: "پیش‌نمایش عکس", hidden: true });
  const sendPhoto = el("button", { id: "profile-photo-send", type: "button", class: "primary", text: "ارسال برای تأیید", hidden: true });
  const photoPanel = el("section", { id: "profile-photo-panel", class: "profile-photo-panel", hidden: true },
    stage, photoHint, el("div", { class: "selfie-actions" }, startCamera, shootButton, cancelPhoto), preview,
    el("div", { class: "selfie-actions" }, sendPhoto), canvas);

  const editForm = el("form", { id: "profile-edit-form", class: "profile-edit-form", hidden: true },
    el("label", {}, "نام", el("input", { name: "first_name", maxlength: 100, required: true, autocomplete: "given-name" })),
    el("label", {}, "نام خانوادگی", el("input", { name: "last_name", maxlength: 100, required: true, autocomplete: "family-name" })),
    el("label", {}, "نام پدر", el("input", { name: "father_name", maxlength: 100, required: true })),
    el("div", { class: "selfie-actions" },
      el("button", { type: "submit", class: "primary", text: "ارسال برای تأیید" }),
      el("button", { id: "profile-edit-cancel", type: "button", class: "secondary", text: "انصراف" })));

  const libraryTitle = el("h4", { class: "profile-card-section-title", text: "وضعیت کتابخانه" });
  const libraryStatus = el("p", { id: "profile-card-library-status", class: "profile-card-status", role: "status", "aria-live": "polite" });
  const libraryList = el("div", { id: "profile-card-library", class: "profile-card-library" });
  const libraryRefresh = el("button", { id: "profile-card-library-refresh", type: "button", class: "secondary", text: "خواندن تازه از سامانهٔ کتابخانه" });
  const libraryBox = el("section", { id: "profile-card-library-box", class: "profile-card-library-box" },
    libraryTitle, libraryStatus, libraryList, el("div", { class: "profile-card-actions" }, libraryRefresh));

  const membershipQr = el("img", { id: "profile-card-qr", class: "profile-card-qr",
    alt: "کد QR کارت عضویت", hidden: true });
  const membershipId = el("strong", { id: "profile-card-public-id", class: "profile-card-public-id", dir: "ltr" });
  const membershipCopy = el("button", { id: "profile-card-copy-id", type: "button", class: "secondary",
    text: "کپی شناسهٔ عضویت" });
  const membershipSave = el("a", { id: "profile-card-save", class: "secondary",
    text: "ذخیرهٔ تصویر کارت", download: "jahesh-membership-card.png" });
  const membershipStatus = el("span", { id: "profile-card-membership-status", class: "profile-card-status",
    role: "status", "aria-live": "polite" });
  const membershipBox = el("section", { id: "profile-card-membership", class: "profile-card-membership", hidden: true },
    el("h4", { class: "profile-card-section-title", text: "کارت عضویت دیجیتال" }),
    el("div", { class: "profile-card-membership-body" },
      membershipQr,
      el("div", { class: "profile-card-membership-info" },
        el("small", { text: "شناسهٔ عضویت" }),
        membershipId,
        el("div", { class: "profile-card-actions" }, membershipCopy, membershipSave),
        membershipStatus)));

  const notifyToggle = el("input", { id: "profile-notify-optout", type: "checkbox" });
  const notifyChannel = el("select", { id: "profile-notify-channel", class: "profile-notify-channel" });
  const notifySave = el("button", { id: "profile-notify-save", type: "button", class: "primary",
    text: "ذخیرهٔ تنظیم اعلان" });
  const notifyStatus = el("p", { id: "profile-notify-status", class: "profile-card-status",
    role: "status", "aria-live": "polite" });
  const notifyBox = el("section", { id: "profile-card-notify", class: "profile-card-library-box", hidden: true },
    el("h4", { class: "profile-card-section-title", text: "تنظیمات اعلان" }),
    el("span", { class: "muted small",
      text: "به‌صورت پیش‌فرض پیام‌های مرکز برایت فرستاده می‌شود؛ اگر نخواهی، اینجا لغو کن." }),
    el("label", { class: "profile-library-consent" }, notifyToggle,
      document.createTextNode("دریافت پیام‌ها و پیامک‌های مرکز را لغو کن")),
    el("label", { class: "profile-library-consent" }, "کانال دلخواه", notifyChannel),
    el("div", { class: "profile-card-actions" }, notifySave),
    notifyStatus);

  const sessionsList = el("ul", { id: "profile-sessions-list", class: "profile-card-sessions" });
  const sessionsStatus = el("p", { id: "profile-sessions-status", class: "profile-card-status",
    role: "status", "aria-live": "polite" });
  const sessionsRevokeAll = el("button", { id: "profile-sessions-revoke-all", type: "button",
    class: "secondary", text: "خروج از همهٔ دستگاه‌ها" });
  const sessionsBox = el("section", { id: "profile-card-sessions", class: "profile-card-library-box", hidden: true },
    el("h4", { class: "profile-card-section-title", text: "دستگاه‌های واردشده" }),
    el("span", { class: "muted small",
      text: "هر مرورگری که با حساب تو وارد شده اینجا دیده می‌شود؛ می‌توانی هر دستگاه را جداگانه خارج کنی." }),
    sessionsList,
    el("div", { class: "profile-card-actions" }, sessionsRevokeAll),
    sessionsStatus);

  const pushToggle = el("button", { id: "profile-push-toggle", type: "button", class: "secondary",
    text: "روشن‌کردن اعلان مرورگر" });
  const pushStatus = el("p", { id: "profile-push-status", class: "profile-card-status",
    role: "status", "aria-live": "polite" });
  const pushBox = el("section", { id: "profile-card-push", class: "profile-card-library-box", hidden: true },
    el("h4", { class: "profile-card-section-title", text: "اعلان مرورگر" }),
    el("span", { class: "muted small",
      text: "با روشن‌بودن این گزینه، وقتی اعلان تازه‌ای در حسابت ثبت شود مرورگر فقط یک پیام عمومی «اعلان تازه در جهش» نشان می‌دهد؛ جزئیات فقط داخل حساب دیده می‌شود." }),
    el("div", { class: "profile-card-actions" }, pushToggle),
    pushStatus);

  const referralCode = el("strong", { id: "profile-referral-code", class: "profile-card-public-id", dir: "ltr" });
  const referralCopy = el("button", { id: "profile-referral-copy", type: "button", class: "secondary",
    text: "کپی کد معرف" });
  const referralLink = el("a", { id: "profile-referral-link", class: "secondary", text: "اشتراک‌گذاری لینک دعوت" });
  const referralCount = el("span", { id: "profile-referral-count", class: "muted small" });
  const referralStatus = el("span", { id: "profile-referral-status", class: "profile-card-status",
    role: "status", "aria-live": "polite" });
  const referralBox = el("section", { id: "profile-card-referral", class: "profile-card-library-box", hidden: true },
    el("h4", { class: "profile-card-section-title", text: "دعوت دوستان" }),
    el("span", { class: "muted small",
      text: "این کد یا لینک را برای دوستانت بفرست؛ وقتی با آن ثبت‌نام کنند، به‌عنوان معرف تو ثبت می‌شود." }),
    el("div", { class: "profile-card-membership-info" },
      el("small", { text: "کد معرف" }),
      referralCode,
      el("div", { class: "profile-card-actions" }, referralCopy, referralLink),
      referralCount),
    referralStatus);

  const passesList = el("div", { id: "profile-card-passes", class: "profile-card-library" });
  const passesStatus = el("p", { id: "profile-card-passes-status", class: "profile-card-status",
    role: "status", "aria-live": "polite" });
  const passesBox = el("section", { id: "profile-card-passes-box", class: "profile-card-library-box", hidden: true },
    el("h4", { class: "profile-card-section-title", text: "بسته‌های اشتراک باشگاه" }),
    passesList, passesStatus);

  const avatarGrid = el("div", { id: "profile-avatar-grid", class: "profile-avatar-grid" });
  const avatarClear = el("button", { id: "profile-avatar-clear", type: "button", class: "secondary",
    text: "بازگشت به عکس پرونده" });
  const avatarStatus = el("p", { id: "profile-avatar-status", class: "profile-card-status",
    role: "status", "aria-live": "polite" });
  const avatarBox = el("section", { id: "profile-card-avatar-box", class: "profile-card-library-box", hidden: true },
    el("h4", { class: "profile-card-section-title", text: "آواتار من" }),
    el("span", { class: "muted small",
      text: "اگر نمی‌خواهی عکس واقعی‌ات دیده شود، یک آواتار مناسب انتخاب کن؛ همان در پیام خوش‌آمد، باشگاه و جدول‌ها نمایش داده می‌شود." }),
    avatarGrid,
    el("div", { class: "profile-card-actions" }, avatarClear),
    avatarStatus);

  const visual = el("div", { class: "profile-card-visual" }, avatar, avatarFallback);
  const head = el("div", { class: "profile-card-head" }, visual, el("div", { class: "profile-card-title" }, nameLine, metaLine));
  const actions = el("div", { class: "profile-card-actions" }, photoButton, editButton);
  const birthdayBanner = el("p", { id: "profile-birthday-banner", class: "profile-birthday-banner", hidden: true,
    role: "status", text: "تولدت مبارک! امروز روز توست؛ از طرف مجموعهٔ جهش برایت آرزوی بهترین‌ها را داریم." });
  const extra = el("div", { id: "profile-center-extra", class: "profile-center-extra" },
    birthdayBanner, facts, avatarBox, membershipBox, referralBox, passesBox, pendingList, libraryBox, notifyBox, pushBox, sessionsBox, status, actions, photoPanel, editForm);
  host.append(head, extra);

  let avatarBusy = false;
  const renderAvatar = data => {
    if (!window.JaheshAvatar) { avatarBox.hidden = true; return; }
    const audience = window.JaheshAvatar.skinFor(data);
    const all = window.JaheshAvatar.list();
    const filtered = audience !== "neutral" ? all.filter(item => item.audience === audience) : [];
    const source = filtered.length ? filtered : all;
    const selected = typeof data.avatar_key === "string" ? data.avatar_key : "";
    clear(avatarGrid);
    for (const item of source) {
      const active = item.key === selected;
      const button = el("button", { type: "button", class: "profile-avatar-option" + (active ? " is-active" : ""),
        title: item.label, "aria-pressed": active ? "true" : "false" });
      button.append(el("img", { src: window.JaheshAvatar.dataUri(item.key), alt: item.label,
        width: 64, height: 64, loading: "lazy" }));
      button.onclick = () => chooseAvatar(item.key);
      avatarGrid.append(button);
    }
    avatarBox.hidden = false;
    avatarClear.hidden = !selected;
    avatarStatus.textContent = selected
      ? "آواتار انتخابی فعال است."
      : (data.avatar ? "الان عکس پروندهٔ تو نمایش داده می‌شود." : "هنوز آواتاری انتخاب نشده است.");
  };
  const chooseAvatar = async key => {
    if (avatarBusy) return;
    avatarBusy = true;
    avatarStatus.textContent = "در حال ذخیره…";
    try {
      const result = await api.call("/profile/avatar", { avatar: key });
      if (card) card.avatar_key = result && typeof result.avatar === "string" ? result.avatar : key;
      renderAvatar(card || {});
      avatarStatus.textContent = "آواتار ذخیره شد.";
      document.dispatchEvent(new CustomEvent("jahesh-avatar-changed", { detail: { avatar: (card && card.avatar_key) || "" } }));
    } catch (error) {
      avatarStatus.textContent = problem(error);
    } finally { avatarBusy = false; }
  };
  const clearAvatar = async () => {
    if (avatarBusy) return;
    avatarBusy = true;
    avatarStatus.textContent = "در حال حذف…";
    try {
      await api.call("/profile/avatar", { avatar: "" });
      if (card) card.avatar_key = "";
      renderAvatar(card || {});
      avatarStatus.textContent = "آواتار حذف شد؛ عکس پرونده نمایش داده می‌شود.";
      document.dispatchEvent(new CustomEvent("jahesh-avatar-changed", { detail: { avatar: "" } }));
    } catch (error) {
      avatarStatus.textContent = problem(error);
    } finally { avatarBusy = false; }
  };
  avatarClear.onclick = clearAvatar;

  let membershipPublicId = "";
  let referralCodeValue = "";
  membershipCopy.onclick = async () => {
    if (!membershipPublicId) return;
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
        throw new Error("clipboard unavailable");
      }
      await navigator.clipboard.writeText(membershipPublicId);
      membershipStatus.textContent = "شناسهٔ عضویت کپی شد.";
    } catch {
      membershipStatus.textContent = "کپی خودکار ممکن نشد؛ شناسه را دستی انتخاب کن.";
    }
  };

  referralCopy.onclick = async () => {
    if (!referralCodeValue) return;
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
        throw new Error("clipboard unavailable");
      }
      await navigator.clipboard.writeText(referralCodeValue);
      referralStatus.textContent = "کد معرف کپی شد.";
    } catch {
      referralStatus.textContent = "کپی خودکار ممکن نشد؛ کد را دستی انتخاب کن.";
    }
  };

  const renderCard = data => {
    card = data;
    nameLine.textContent = data.display_name || "پروفایل من";
    metaLine.textContent = (data.national_id_masked ? "کد ملی " + data.national_id_masked : "")
      + (data.phone_masked ? " · همراه " + data.phone_masked : "");
    const presetAvatar = !data.avatar && data.avatar_key && window.JaheshAvatar?.has?.(data.avatar_key)
      ? window.JaheshAvatar.dataUri(data.avatar_key) : "";
    const shownAvatar = data.avatar || presetAvatar;
    if (shownAvatar) {
      avatar.src = shownAvatar;
      avatar.hidden = false;
      avatarFallback.hidden = true;
    } else {
      avatar.removeAttribute("src");
      avatar.hidden = true;
      avatarFallback.hidden = false;
      avatarFallback.textContent = (data.first_name || "ج").slice(0, 1);
    }
    renderAvatar(data);
    clear(facts);
    const row = (label, value) => {
      if (!value) return;
      facts.append(el("div", {}, el("dt", { text: label }), el("dd", { text: value })));
    };
    row("نام", data.first_name || "");
    row("نام خانوادگی", data.last_name || "");
    row("نام پدر", data.father_name || "");
    row("عضویت از", faDate(data.member_since));
    row("امتیاز باشگاه", data.points === undefined ? "" : number(data.points));
    const qr = typeof data.card_qr === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data.card_qr)
      ? data.card_qr : "";
    membershipPublicId = typeof data.public_id === "string" ? data.public_id.trim() : "";
    membershipBox.hidden = !(qr || membershipPublicId);
    membershipStatus.textContent = "";
    membershipQr.hidden = !qr;
    if (qr) membershipQr.src = qr;
    else membershipQr.removeAttribute("src");
    membershipId.textContent = membershipPublicId;
    membershipCopy.hidden = !membershipPublicId;
    membershipSave.hidden = !(qr && membershipPublicId);
    if (qr && membershipPublicId) {
      membershipSave.href = qr;
      membershipSave.download = "jahesh-membership-" + membershipPublicId.replace(/[^A-Za-z0-9_-]/g, "") + ".png";
    } else {
      membershipSave.removeAttribute("href");
    }
    referralCodeValue = typeof data.referral_code === "string" ? data.referral_code.trim() : "";
    referralBox.hidden = !referralCodeValue;
    referralStatus.textContent = "";
    referralCode.textContent = referralCodeValue;
    referralCopy.hidden = !referralCodeValue;
    referralLink.hidden = !referralCodeValue;
    const invited = Number(data.referral_count || 0);
    referralCount.textContent = invited > 0
      ? number(invited) + " نفر با کد تو ثبت‌نام کرده‌اند."
      : "هنوز کسی با کد تو ثبت‌نام نکرده است.";
    if (referralCodeValue) {
      const base = typeof location !== "undefined" && location.origin
        ? location.origin + location.pathname : "";
      referralLink.href = base + "?ref=" + encodeURIComponent(referralCodeValue);
      referralLink.target = "_blank";
      referralLink.rel = "noopener";
    } else {
      referralLink.removeAttribute("href");
    }
    const clubPasses = data.club_passes || {};
    const passItems = clubPasses.items || [];
    passesBox.hidden = !passItems.length;
    clear(passesList);
    if (passItems.length) {
      const list = el("ul", { class: "profile-card-pending" });
      for (const part of passItems) {
        list.append(el("li", {},
          el("span", { text: (part.pass_title ? part.pass_title + " · " : "") + (part.label || "بسته") }),
          el("b", { text: number(part.quantity) + (part.unit ? " " + part.unit : "") })));
      }
      passesList.append(list);
      passesStatus.textContent = "اعتبار باقی‌ماندهٔ بسته‌های فعال تو؛ هنگام رزرو بازیکده، سینما یا میز مطالعه خودکار مصرف می‌شود.";
    } else {
      passesStatus.textContent = "";
    }
    const pending = (data.history || []).filter(item => item.status === "pending");
    pendingList.hidden = !pending.length;
    clear(pendingList);
    for (const item of pending) pendingList.append(el("li", {},
      el("span", { text: item.kind === "photo" ? "تصویر تازه" : "ویرایش مشخصات" }),
      el("b", { text: "در انتظار تأیید اپراتور" })));
    renderNotify(data.notification_preference);
    birthdayBanner.hidden = data.birthday_today !== true;
    loadSessions();
  };

  const notifyStateLabel = {
    ready: "آماده", not_linked: "حساب متصل نشده", connector_off: "اتصال مرکز خاموش است",
    unsupported: "پشتیبانی نمی‌شود", blocked: "دریافت لغو شده"
  };
  let notifyBusy = false;
  const notifyText = pref => {
    if (pref.opt_out) return "دریافت پیام‌های مرکز برای تو لغو شده است؛ اعلان‌ها فقط داخل حساب نمایش داده می‌شوند.";
    if (pref.effective === "in_app") return "در حال حاضر پیام از کانال بیرونی فرستاده نمی‌شود؛ اعلان‌ها داخل حساب نمایش داده می‌شوند.";
    const route = (pref.routes || []).find(row => row.key === pref.effective);
    return "پیام‌های مرکز از کانال " + ((route && route.label) || pref.effective) + " برایت فرستاده می‌شود.";
  };
  const renderNotify = pref => {
    if (!pref || !Array.isArray(pref.choices)) {
      notifyBox.hidden = true;
      notifyStatus.textContent = "";
      return;
    }
    notifyBox.hidden = false;
    notifyToggle.checked = pref.opt_out === true;
    clear(notifyChannel);
    let selected = false;
    for (const choice of pref.choices) {
      const ready = choice.state === "ready";
      if (choice.key === pref.preference) selected = true;
      notifyChannel.append(el("option", {
        value: choice.key, disabled: !ready, selected: choice.key === pref.preference
      }, choice.label + (ready ? "" : " — " + (notifyStateLabel[choice.state] || choice.state))));
    }
    if (!selected) notifyChannel.value = "auto";
    notifyStatus.textContent = notifyText(pref);
  };
  notifySave.onclick = async () => {
    if (notifyBusy) return;
    notifyBusy = true;
    notifySave.disabled = true;
    notifyStatus.textContent = "در حال ذخیرهٔ تنظیم اعلان…";
    try {
      const result = await api.call("/notifications/preference", {
        opt_out: notifyToggle.checked === true,
        channel: notifyChannel.value || "auto"
      });
      renderNotify(result);
      notifyStatus.textContent = "تنظیم اعلان ذخیره شد. " + notifyText(result);
    } catch (error) {
      notifyStatus.textContent = problem(error);
    } finally {
      notifyBusy = false;
      notifySave.disabled = false;
    }
  };

  let sessionsBusy = false;
  const sessionTime = value => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    try { return date.toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short" }); }
    catch { return date.toLocaleString("fa-IR"); }
  };
  const renderSessions = data => {
    const items = Array.isArray(data && data.items) ? data.items : [];
    sessionsBox.hidden = !items.length;
    clear(sessionsList);
    for (const item of items) {
      const revoke = el("button", { type: "button", class: "secondary small", text: "خروج" });
      revoke.onclick = () => revokeSession(item.id);
      sessionsList.append(el("li", { class: item.current ? "current" : "" },
        el("span", { class: "profile-session-device" },
          el("b", { text: item.device || "دستگاه" }),
          item.current ? el("em", { text: " (همین دستگاه)" }) : null),
        el("small", { class: "muted", text: "ورود: " + sessionTime(item.created_at) }),
        item.current ? null : revoke));
    }
  };
  const loadSessions = async () => {
    try { renderSessions(await api.call("/sessions", {})); }
    catch { sessionsBox.hidden = true; }
  };
  const revokeSession = async id => {
    if (sessionsBusy) return;
    sessionsBusy = true;
    sessionsStatus.textContent = "در حال خروج از دستگاه…";
    try {
      await api.call("/sessions/revoke", { session_id: id });
      sessionsStatus.textContent = "آن دستگاه خارج شد.";
      await loadSessions();
    } catch (error) {
      sessionsStatus.textContent = problem(error);
    } finally {
      sessionsBusy = false;
    }
  };
  sessionsRevokeAll.onclick = async () => {
    if (sessionsBusy) return;
    sessionsBusy = true;
    sessionsStatus.textContent = "در حال خروج از همهٔ دستگاه‌ها…";
    try {
      await api.call("/sessions/revoke-all", {});
      sessionsStatus.textContent = "از همهٔ دستگاه‌ها خارج شدی. دوباره وارد شو.";
      renderSessions({ items: [] });
      document.dispatchEvent(new CustomEvent("jahesh-web-session-ended"));
    } catch (error) {
      sessionsStatus.textContent = problem(error);
    } finally {
      sessionsBusy = false;
    }
  };

  const memberStateLabel = { active: "فعال", inactive: "غیرفعال", unknown: "نامشخص" };
  let libraryRevision = 0;
  let libraryBusy = false;
  let libraryLoadedAt = 0;
  const renewalKeys = new Map();

  const libraryCard = (title, ...children) => {
    const box = el("article", { class: "profile-library-card" });
    if (title) box.append(el("strong", { text: title }));
    for (const child of children) if (child) box.append(child);
    return box;
  };

  const renderLibraryLink = (link, revision) => {
    const field = el("input", { type: "text", inputMode: "numeric", maxLength: 10, placeholder: "کد ملی ۱۰ رقمی", dir: "ltr" });
    const consent = el("input", { type: "checkbox" });
    const button = el("button", { type: "button", class: "secondary", text: "اتصال پروندهٔ کتابخانه" });
    const notice = el("span", { class: "profile-card-status", role: "status", "aria-live": "polite" });
    const box = libraryCard("اتصال پروندهٔ کتابخانه",
      el("span", { class: "muted small", text: link.action || "برای دیدن امانت‌ها، کد ملی خودت را ثبت و تأیید کن." }),
      field,
      el("label", { class: "profile-library-consent" }, consent,
        document.createTextNode("ثبت درخواست اتصال با کد ملی خودم را تأیید می‌کنم.")),
      button, notice);
    button.onclick = async () => {
      if (libraryBusy || revision !== libraryRevision) return;
      if (!consent.checked) { notice.textContent = "ابتدا تأیید اتصال را علامت بزن."; return; }
      if (!/^\d{10}$/.test(field.value.trim())) { notice.textContent = "کد ملی باید ۱۰ رقم باشد."; return; }
      libraryBusy = true; button.disabled = true;
      try {
        const answer = await api.call("/reservations/library/link", { national_id: field.value.trim(), confirm_submission: true });
        if (revision !== libraryRevision) return;
        notice.textContent = answer.action || "درخواست اتصال ثبت شد.";
        if (answer.linked) { field.disabled = true; button.hidden = true; setTimeout(() => loadLibrary(true), 1500); }
        else { button.disabled = false; setTimeout(() => loadLibrary(true), 5000); }
      } catch (error) {
        notice.textContent = error.message || "ثبت اتصال ممکن نشد.";
        button.disabled = false;
      } finally { libraryBusy = false; }
    };
    return box;
  };

  const renderLibraryLoan = (loan, result, renewals, revision) => {
    const box = libraryCard(loan.book || "کتاب");
    if (loan.barcode) box.append(el("span", { class: "muted small", text: "بارکد: " + loan.barcode }));
    if (loan.loan_date) box.append(el("span", { text: "تاریخ امانت: " + libraryDate(loan.loan_date) }));
    if (loan.due_date) box.append(el("span", { text: "سررسید: " + libraryDate(loan.due_date) }));
    if (loan.overdue_days) box.append(el("span", { class: "profile-library-late",
      text: number(loan.overdue_days) + " روز دیرکرد"
        + (loan.estimated_fine_toman != null ? " · برآورد جریمه: " + number(loan.estimated_fine_toman) + " تومان" : "") }));
    const pending = renewals.find(row => row.barcode === loan.barcode && ["pending", "claimed"].includes(row.status));
    if (pending) {
      box.append(el("span", { class: "muted small",
        text: (pending.public_reply || "درخواست تمدید در صف سامانهٔ کتابخانه ثبت شده است.")
          + " · کد پیگیری: " + pending.request_key
          + (pending.estimated_due_date ? " · سررسید پیشنهادی: " + libraryDate(pending.estimated_due_date) : "") }));
      return box;
    }
    if (loan.barcode && result.membership_status !== "active") {
      box.append(el("span", { class: "muted small", text: result.membership_status === "inactive"
        ? "عضویت غیرفعال است؛ درخواست تمدید ثبت نمی‌شود."
        : "وضعیت عضویت رسمی هنوز تأیید نشده؛ ابتدا «خواندن تازه از سامانهٔ کتابخانه» را بزن." }));
      return box;
    }
    if (!loan.barcode) return box;
    if (result.can_request_renewal !== true) {
      box.append(el("span", { class: "muted small",
        text: "برای تمدید، ابتدا «خواندن تازه از سامانهٔ کتابخانه» را بزن تا وضعیت لحظه‌ای همین امانت خوانده شود." }));
      return box;
    }
    const consent = el("input", { type: "checkbox" });
    const button = el("button", { type: "button", class: "secondary", text: "درخواست تمدید" });
    const notice = el("span", { class: "profile-card-status", role: "status", "aria-live": "polite" });
    box.append(el("label", { class: "profile-library-consent" }, consent,
      document.createTextNode("ثبت درخواست تمدید همین کتاب در سامانهٔ کتابخانهٔ مرکزی اصفهان را تأیید می‌کنم.")));
    box.append(button, notice);
    button.onclick = async () => {
      if (libraryBusy || revision !== libraryRevision) return;
      if (!consent.checked) { notice.textContent = "ابتدا ثبت درخواست تمدید را تأیید کن."; return; }
      libraryBusy = true; button.disabled = true;
      const signature = loan.barcode + ":" + loan.due_date;
      if (!renewalKeys.has(signature)) renewalKeys.set(signature, renewalKey());
      try {
        const answer = await api.call("/reservations/library/renew-request",
          { request_key: renewalKeys.get(signature), barcode: loan.barcode, confirm_submission: true });
        if (revision !== libraryRevision) return;
        notice.textContent = answer.renewal_confirmed
          ? "تمدید رسمی تأیید شد." + (answer.due_date ? " سررسید تازه: " + libraryDate(answer.due_date) : "")
          : (answer.public_reply || "درخواست در صف کتابخانه ثبت شد؛ سامانه هنوز تأیید نکرده است.")
            + (answer.request_key ? " · کد پیگیری: " + answer.request_key : "")
            + (answer.estimated_due_date ? " · سررسید پیشنهادی: " + libraryDate(answer.estimated_due_date) : "");
        button.textContent = "درخواست ثبت شد";
        loadLibrary(false);
      } catch (error) {
        notice.textContent = error.message || "ثبت درخواست تمدید ممکن نشد؛ دوباره تلاش کن.";
        button.disabled = false;
      } finally { libraryBusy = false; }
    };
    return box;
  };

  const renderLibrary = (result, revision) => {
    if (revision !== libraryRevision) return;
    const expiry = result.membership_ends_on ? libraryDate(result.membership_ends_on) : "ثبت نشده";
    const captured = result.captured_at && Number.isFinite(Date.parse(result.captured_at))
      ? " · آخرین دریافت از سامانهٔ کتابخانه: " + faDate(result.captured_at) : "";
    libraryStatus.textContent = (result.membership_status_label || ("عضویت: " + (memberStateLabel[result.membership_status] || "نامشخص")))
      + " · اعتبار تا: " + expiry + captured + (result.notice ? " · " + result.notice : "");
    clear(libraryList);
    const link = result.link || {};
    if (link.required) libraryList.append(renderLibraryLink(link, revision));
    const renewals = Array.isArray(result.renewals) ? result.renewals : [];
    const loans = Array.isArray(result.loans) ? result.loans : [];
    for (const loan of loans) libraryList.append(renderLibraryLoan(loan, result, renewals, revision));
    const ready = Array.isArray(result.reservations) ? result.reservations : [];
    for (const row of ready) libraryList.append(libraryCard(row.book || "کتاب آمادهٔ امانت",
      row.barcode ? el("span", { class: "muted small", text: "بارکد: " + row.barcode }) : null,
      row.ready_at ? el("span", { text: "آماده از: " + libraryDate(row.ready_at) }) : null,
      row.expires_at ? el("span", { text: "مهلت دریافت: " + libraryDate(row.expires_at) }) : null));
    if (!loans.length && !ready.length && !link.required) {
      libraryList.append(el("p", { class: "muted small", text: "در آخرین اطلاعات معتبر، کتابی در امانت تو ثبت نشده است." }));
    }
  };

  const loadLibrary = async force => {
    if (!api.hasSession() || !api.call) return;
    if (!force && Date.now() - libraryLoadedAt < 20000) return;
    const revision = ++libraryRevision;
    libraryLoadedAt = Date.now();
    libraryRefresh.disabled = true;
    libraryStatus.textContent = force
      ? "درخواست تازه به سامانهٔ کتابخانهٔ مرکزی اصفهان فرستاده شد؛ نتیجه کمی طول می‌کشد."
      : "در حال خواندن وضعیت عضویت و امانت‌ها از سامانهٔ کتابخانه…";
    try {
      let result = await api.call("/reservations/library/status", { force_refresh: force === true });
      if (revision !== libraryRevision) return;
      const baseline = result.captured_at;
      let attempt = 0;
      while (force && revision === libraryRevision && attempt < 30
             && (result.fresh !== true || result.captured_at === baseline)) {
        attempt += 1;
        libraryStatus.textContent = "در حال دریافت پاسخ تازهٔ کتابخانه… (تلاش " + number(attempt) + ")";
        await new Promise(resolve => setTimeout(resolve, 5000));
        if (revision !== libraryRevision) return;
        const next = await api.call("/reservations/library/status", { force_refresh: false });
        if (revision !== libraryRevision) return;
        const advanced = next.captured_at !== baseline;
        result = next;
        if (advanced && next.fresh === true) break;
        if (next.worker_online === false && attempt >= 2) break;
      }
      libraryLoadedAt = Date.now();
      renderLibrary(result, revision);
    } catch (error) {
      if (revision === libraryRevision) {
        clear(libraryList);
        libraryStatus.textContent = problem(error);
      }
    } finally {
      if (revision === libraryRevision) libraryRefresh.disabled = false;
    }
  };
  libraryRefresh.onclick = () => loadLibrary(true);

  const loadCard = async () => {
    if (!api.hasSession()) return;
    try {
      renderCard(await api.call("/profile/card", {}));
      status.textContent = "";
    } catch (error) {
      try {
        renderCard(await api.call("/profile", {}));
        status.textContent = "نمایش کامل پرونده ممکن نشد؛ نام و تصویر نمایش داده می‌شود. " + problem(error);
      } catch (fallbackError) {
        status.textContent = problem(error.status ? error : fallbackError);
      }
    }
    loadLibrary(false);
  };

  const stopCamera = () => {
    clearTimeout(detectTimer);
    greenSince = 0;
    ring.classList.remove("is-ready");
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
    }
    video.srcObject = null;
    stage.classList.remove("is-live");
  };

  const closePhoto = () => {
    stopCamera();
    photoPanel.hidden = true;
    preview.hidden = true;
    sendPhoto.hidden = true;
    shootButton.hidden = true;
    startCamera.hidden = false;
    photoHint.textContent = "برای شروع، دوربین را روشن کن و صورتت را داخل کادر قرار بده.";
  };

  const captureFrame = () => {
    const size = Math.min(video.videoWidth || 0, video.videoHeight || 0);
    if (!size) return "";
    const side = Math.round(size * 0.82);
    const sx = Math.round((video.videoWidth - side) / 2);
    const sy = Math.round((video.videoHeight - side) / 2);
    canvas.width = 480;
    canvas.height = 480;
    canvas.getContext("2d").drawImage(video, sx, sy, side, side, 0, 0, 480, 480);
    return canvas.toDataURL("image/jpeg", 0.86);
  };

  const takePhoto = () => {
    const data = captureFrame();
    if (!data) {
      photoHint.textContent = "تصویر دوربین آماده نیست؛ یک لحظه صبر و دوباره تلاش کن.";
      return;
    }
    preview.src = data;
    preview.hidden = false;
    sendPhoto.hidden = false;
    shootButton.hidden = true;
    stopCamera();
    photoHint.textContent = "اگر از عکس راضی هستی، برای تأیید اپراتور بفرست.";
  };

  const watchFace = async () => {
    if (!stream) return;
    if (typeof window.FaceDetector === "function") {
      try {
        const faces = await new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 }).detect(video);
        const face = faces && faces[0];
        const box = face && face.boundingBox;
        const centred = box && Math.abs((box.x + box.width / 2) - video.videoWidth / 2) < video.videoWidth * 0.22
          && Math.abs((box.y + box.height / 2) - video.videoHeight / 2) < video.videoHeight * 0.24
          && box.width > video.videoWidth * 0.16;
        if (centred) {
          ring.classList.add("is-ready");
          greenSince = greenSince || Date.now();
          photoHint.textContent = "عالی! چند لحظه ثابت بمان تا عکس گرفته شود…";
          if (Date.now() - greenSince > 1100) {
            takePhoto();
            return;
          }
        } else {
          ring.classList.remove("is-ready");
          greenSince = 0;
          photoHint.textContent = "صورتت را کامل داخل کادر بیضی و نزدیک مرکز قرار بده.";
        }
      } catch {
        ring.classList.remove("is-ready");
      }
    }
    if (stream) detectTimer = setTimeout(watchFace, 220);
  };

  const openPhoto = async () => {
    photoPanel.hidden = false;
    editForm.hidden = true;
    photoHint.textContent = "برای شروع، دوربین را روشن کن و صورتت را داخل کادر قرار بده.";
    startCamera.hidden = false;
    shootButton.hidden = true;
    preview.hidden = true;
    sendPhoto.hidden = true;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      photoHint.textContent = "این مرورگر دوربین را در اختیار نمی‌گذارد؛ از مرورگر دیگری امتحان کن یا عکس را به مرکز بده.";
      startCamera.hidden = true;
    }
  };

  startCamera.onclick = async () => {
    if (busy) return;
    busy = true;
    startCamera.disabled = true;
    photoHint.textContent = "در حال روشن کردن دوربین…";
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 720 } }, audio: false });
      video.srcObject = stream;
      await video.play().catch(() => {});
      stage.classList.add("is-live");
      startCamera.hidden = true;
      shootButton.hidden = false;
      photoHint.textContent = "صورتت را داخل کادر قرار بده؛ اگر تشخیص چهره در دسترس باشد، خودش عکس می‌گیرد.";
      watchFace();
    } catch {
      photoHint.textContent = "اجازهٔ دسترسی به دوربین داده نشد؛ در تنظیمات مرورگر اجازه بده و دوباره تلاش کن.";
      startCamera.hidden = false;
    } finally {
      busy = false;
      startCamera.disabled = false;
    }
  };
  shootButton.onclick = takePhoto;
  cancelPhoto.onclick = closePhoto;
  photoButton.onclick = openPhoto;

  sendPhoto.onclick = async () => {
    if (busy || !preview.src) return;
    busy = true;
    sendPhoto.disabled = true;
    sendPhoto.textContent = "در حال ارسال…";
    try {
      await api.call("/profile/photo", { image: preview.src, note: "" });
      status.textContent = "تصویر برای بررسی اپراتور ارسال شد؛ پس از تأیید در پرونده نمایش داده می‌شود.";
      closePhoto();
      await loadCard();
    } catch (error) {
      status.textContent = error.message || "ارسال تصویر ممکن نشد؛ دوباره تلاش کن.";
    } finally {
      busy = false;
      sendPhoto.disabled = false;
      sendPhoto.textContent = "ارسال برای تأیید";
    }
  };

  editButton.onclick = () => {
    editForm.hidden = false;
    photoPanel.hidden = true;
    stopCamera();
    if (card) {
      editForm.elements.namedItem("first_name").value = card.first_name || "";
      editForm.elements.namedItem("last_name").value = card.last_name || "";
      editForm.elements.namedItem("father_name").value = card.father_name || "";
    }
    editForm.querySelector("input")?.focus();
  };
  document.getElementById("profile-edit-cancel").onclick = () => { editForm.hidden = true; };
  editForm.onsubmit = async event => {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(editForm);
    busy = true;
    const submit = editForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    submit.textContent = "در حال ارسال…";
    try {
      await api.call("/profile/edit", {
        first_name: String(values.get("first_name") || "").trim(),
        last_name: String(values.get("last_name") || "").trim(),
        father_name: String(values.get("father_name") || "").trim(),
      });
      status.textContent = "درخواست ویرایش برای تأیید اپراتور ارسال شد؛ پس از تأیید روی پرونده اعمال می‌شود.";
      editForm.hidden = true;
      await loadCard();
    } catch (error) {
      status.textContent = error.message || "ارسال ویرایش ممکن نشد؛ دوباره تلاش کن.";
    } finally {
      busy = false;
      submit.disabled = false;
      submit.textContent = "ارسال برای تأیید";
    }
  };

  document.addEventListener("jahesh-profile-ready", loadCard);

  const pushSupported = () => typeof navigator !== "undefined" && "serviceWorker" in navigator
    && typeof window !== "undefined" && "PushManager" in window && typeof Notification !== "undefined";
  const pushKeyBytes = value => {
    const padded = String(value || "").replace(/-/g, "+").replace(/_/g, "/")
      + "=".repeat((4 - (String(value || "").length % 4)) % 4);
    const raw = atob(padded);
    const bytes = new Uint8Array(raw.length);
    for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
    return bytes;
  };
  let pushBusy = false;
  const paintPush = subscribed => {
    pushBox.hidden = false;
    pushToggle.textContent = subscribed ? "خاموش‌کردن اعلان مرورگر" : "روشن‌کردن اعلان مرورگر";
    pushToggle.dataset.subscribed = subscribed ? "1" : "0";
    if (typeof Notification !== "undefined" && Notification.permission === "denied") {
      pushStatus.textContent = "مرورگر اجازهٔ اعلان را نداده است؛ از تنظیمات مرورگر برای همین نشانی اجازه بده.";
    } else if (subscribed) {
      pushStatus.textContent = "اعلان مرورگر برای این دستگاه روشن است.";
    } else {
      pushStatus.textContent = "اعلان مرورگر برای این دستگاه خاموش است.";
    }
  };
  const loadPush = async () => {
    if (!pushSupported()) { pushBox.hidden = true; return; }
    try {
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      paintPush(Boolean(existing));
    } catch { pushBox.hidden = true; }
  };
  pushToggle.onclick = async () => {
    if (pushBusy || !pushSupported()) return;
    pushBusy = true;
    pushToggle.disabled = true;
    pushStatus.textContent = "در حال بررسی اعلان مرورگر…";
    try {
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        await api.call("/push/unsubscribe", { endpoint: existing.endpoint });
        await existing.unsubscribe();
        paintPush(false);
        return;
      }
      if (Notification.permission !== "granted") {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          pushStatus.textContent = "اجازهٔ اعلان داده نشد؛ هر وقت خواستی دوباره تلاش کن.";
          return;
        }
      }
      const keyReply = await api.call("/push/key", {});
      if (!keyReply || !keyReply.key) throw new Error("کلید اعلان دریافت نشد.");
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true, applicationServerKey: pushKeyBytes(keyReply.key)
      });
      const payload = subscription.toJSON ? subscription.toJSON() : {};
      await api.call("/push/subscribe", {
        endpoint: subscription.endpoint,
        keys: {
          p256dh: (payload.keys && payload.keys.p256dh) || "",
          auth: (payload.keys && payload.keys.auth) || ""
        }
      });
      paintPush(true);
    } catch (error) {
      pushStatus.textContent = problem(error);
    } finally {
      pushBusy = false;
      pushToggle.disabled = false;
    }
  };
  loadPush();

  document.addEventListener("jahesh-view-changed", event => {
    if (event.detail?.view === "account") loadCard();
  });
  document.addEventListener("jahesh-member-session-reset", () => {
    libraryRevision++;
    libraryLoadedAt = 0;
    renewalKeys.clear();
    clear(libraryList);
    libraryStatus.textContent = "";
    notifyBox.hidden = true;
    notifyStatus.textContent = "";
  });
  window.addEventListener("online", loadCard);
  loadCard();
})();
