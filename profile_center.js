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

  const visual = el("div", { class: "profile-card-visual" }, avatar, avatarFallback);
  const head = el("div", { class: "profile-card-head" }, visual, el("div", { class: "profile-card-title" }, nameLine, metaLine));
  const actions = el("div", { class: "profile-card-actions" }, photoButton, editButton);
  const extra = el("div", { id: "profile-center-extra", class: "profile-center-extra" }, facts, pendingList, status, actions, photoPanel, editForm);
  host.append(extra);

  const renderCard = data => {
    card = data;
    nameLine.textContent = data.display_name || "پروفایل من";
    metaLine.textContent = (data.national_id_masked ? "کد ملی " + data.national_id_masked : "")
      + (data.phone_masked ? " · همراه " + data.phone_masked : "");
    if (data.avatar) {
      avatar.src = data.avatar;
      avatar.hidden = false;
      avatarFallback.hidden = true;
    } else {
      avatar.removeAttribute("src");
      avatar.hidden = true;
      avatarFallback.hidden = false;
      avatarFallback.textContent = (data.first_name || "ج").slice(0, 1);
    }
    facts.replaceChildren();
    const row = (label, value) => {
      if (!value) return;
      facts.append(el("div", {}, el("dt", { text: label }), el("dd", { text: value })));
    };
    row("نام", data.first_name || "");
    row("نام خانوادگی", data.last_name || "");
    row("نام پدر", data.father_name || "");
    row("عضویت از", faDate(data.member_since));
    row("امتیاز باشگاه", data.points === undefined ? "" : number(data.points));
    const pending = (data.history || []).filter(item => item.status === "pending");
    pendingList.hidden = !pending.length;
    pendingList.replaceChildren(...pending.map(item => el("li", {},
      el("span", { text: item.kind === "photo" ? "تصویر تازه" : "ویرایش مشخصات" }),
      el("b", { text: "در انتظار تأیید اپراتور" }))));
  };

  const loadCard = async () => {
    if (!api.hasSession()) return;
    try {
      renderCard(await api.call("/profile/card", {}));
    } catch {
      status.textContent = "اطلاعات پرونده دریافت نشد؛ کمی بعد دوباره تلاش کن.";
    }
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
  document.addEventListener("jahesh-view-changed", event => {
    if (event.detail?.view === "account") loadCard();
  });
  window.addEventListener("online", loadCard);
  loadCard();
})();
