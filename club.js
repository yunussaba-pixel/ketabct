"use strict";
(() => {
  const hub = document.getElementById("club-hub");
  if (!hub) return;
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
    for (const child of children) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child);
    }
    return node;
  };
  const number = value => Number(value || 0).toLocaleString("fa-IR");
  const faDigits = value => String(value ?? "").replace(/[0-9]/g, digit => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
  const clear = node => { while (node.firstChild) node.removeChild(node.firstChild); };
  const deviceLabel = key => {
    const label = window.jaheshGameArt?.label?.(key);
    return label || key || "بازی";
  };
  const DEVICE_OPTIONS = ["ps5", "ps4", "xbox", "pc", "ps4_projector", "kinect", "racing",
    "foosball", "airhockey", "tennis", "billiards", "darts", "trampoline", "board"];
  const LEVEL_CLASS = { "خلوت": "low", "متوسط": "mid", "شلوغ": "high" };

  const status = el("p", { class: "club-status", role: "status", "aria-live": "polite" });
  let busy = false;
  let loaded = false;

  const loginPrompt = () => {
    clear(hub);
    hub.append(el("div", { class: "club-login" },
      el("h2", { text: "برای دیدن باشگاه من وارد شو" }),
      el("p", { class: "club-note", text: "لیگ ماهانه، مأموریت‌ها، صف زنده و جایزه‌های تو فقط برای حساب خودت نمایش داده می‌شود." }),
      el("button", { type: "button", class: "primary", text: "ورود / ثبت‌نام",
        onclick: () => document.dispatchEvent(new CustomEvent("jahesh-account-open")) })));
  };

  const section = (title, body) => el("details", { class: "club-section", open: true },
    el("summary", {}, el("strong", { text: title })), body);

  const leaderboardSection = data => {
    const board = data.leaderboard || {};
    const body = el("div", { class: "club-body" });
    if (!board.available) {
      body.append(el("p", { class: "club-note", text: board.notice || "رتبه‌بندی این ماه هنوز آماده نیست." }));
      return section("لیگ ماهانهٔ بازیکده", body);
    }
    if (board.items?.length) {
      const list = el("ol", { class: "club-leaderboard" });
      for (const row of board.items) {
        list.append(el("li", { class: row.is_me ? "club-rank is-me" : "club-rank" },
          el("span", { class: "club-rank-no", text: faDigits(row.rank) }),
          el("span", { class: "club-rank-name", text: row.name }),
          el("span", { class: "club-rank-score", text: number(row.minutes) + " دقیقه" })));
      }
      body.append(list);
    } else {
      body.append(el("p", { class: "club-note", text: "هنوز بازی ثبت‌شده‌ای در این ماه نیست؛ اولین نفر باش!" }));
    }
    if (board.me) {
      body.append(el("p", { class: "club-me",
        text: `رتبهٔ تو: ${faDigits(board.me.rank)} · ${number(board.me.minutes)} دقیقه` }));
    }
    if (board.rewards?.length) {
      const rewards = el("ul", { class: "club-rewards" });
      for (const reward of board.rewards) rewards.append(el("li", { text: reward }));
      body.append(el("h3", { class: "club-note", text: "جوایز فصل" }), rewards);
    }
    if (board.notice) body.append(el("p", { class: "club-note", text: board.notice }));
    return section("لیگ ماهانهٔ بازیکده", body);
  };

  const missionSection = data => {
    const missions = data.missions || {};
    const body = el("div", { class: "club-body" });
    if (missions.items?.length) {
      for (const item of missions.items) {
        const card = el("div", { class: "club-mission" });
        card.append(el("div", { class: "club-mission-head" },
          el("strong", { text: item.title }),
          el("span", { class: "club-chip", text: item.module_label || "" })));
        if (item.description) card.append(el("p", { class: "club-note", text: item.description }));
        card.append(el("div", { class: "club-progress", role: "progressbar", "aria-valuemin": "0",
          "aria-valuemax": "100", "aria-valuenow": String(item.percent) },
          el("span", { class: "club-progress-bar", style: `width:${item.percent}%` })));
        card.append(el("p", { class: "club-note",
          text: `${number(item.value)} از ${number(item.target)} · ${faDigits(item.percent)}٪` }));
        if (item.reward_label) card.append(el("p", { class: "club-reward-label", text: "جایزه: " + item.reward_label }));
        if (item.status === "completed" && item.progress_id) {
          const claim = el("button", { type: "button", class: "primary", text: "دریافت جایزه" });
          claim.addEventListener("click", () => act(async () => {
            const result = await api.call("/club/missions/claim", { progress_id: item.progress_id });
            return result.repeated ? "جایزهٔ این مأموریت قبلاً دریافت شده بود." : "جایزهٔ مأموریت به حساب تو اضافه شد.";
          }));
          card.append(claim);
        } else if (item.status === "claimed") {
          card.append(el("p", { class: "club-claimed", text: "جایزهٔ این مأموریت دریافت شد." }));
        }
        body.append(card);
      }
    } else {
      body.append(el("p", { class: "club-note", text: missions.notice || "هنوز مأموریت فعالی برای باشگاه تعریف نشده است." }));
    }
    if (missions.badges?.length) {
      const badges = el("div", { class: "club-badges" });
      for (const badge of missions.badges) badges.append(el("span", { class: "club-badge", text: badge.label }));
      body.append(el("h3", { class: "club-note", text: "نشان‌های من" }), badges);
    }
    return section("مأموریت‌ها و نشان‌های من", body);
  };

  const queueSection = data => {
    const queue = data.queue || {};
    const body = el("div", { class: "club-body" });
    if (!queue.available) {
      body.append(el("p", { class: "club-note", text: queue.notice || "صف زندهٔ بازیکده در این لحظه در دسترس نیست." }));
      return section("صف زندهٔ بازیکده", body);
    }
    if (queue.notice) body.append(el("p", { class: "club-note", text: queue.notice }));
    const summary = el("div", { class: "club-queue-summary" },
      el("span", { class: "club-queue-count", text: `در صف: ${number(queue.waiting)} نفر` }));
    for (const [device, count] of Object.entries(queue.devices || {})) {
      summary.append(el("span", { class: "club-chip", text: `${deviceLabel(device)}: ${number(count)}` }));
    }
    body.append(summary);
    if (queue.mine) {
      const stateLabel = queue.mine.status === "invited" ? "دعوت‌شده" : "در انتظار";
      body.append(el("p", { class: "club-me",
        text: `نوبت تو: ${faDigits(queue.mine.position)} · ${stateLabel} · ${number(queue.mine.requested_minutes)} دقیقه` }));
      const leave = el("button", { type: "button", class: "secondary", text: "خروج از صف" });
      leave.addEventListener("click", () => act(() => api.call("/club/queue/leave", {}), "از صف انتظار خارج شدی."));
      body.append(leave);
    } else {
      const select = el("select", { name: "device_type", "aria-label": "دستگاه" });
      for (const key of DEVICE_OPTIONS) select.append(el("option", { value: key, text: deviceLabel(key) }));
      const minutes = el("select", { name: "requested_minutes", "aria-label": "مدت بازی" });
      for (const value of [30, 60, 90, 120]) {
        minutes.append(el("option", { value: String(value), text: `${faDigits(value)} دقیقه`,
          ...(value === 60 ? { selected: true } : {}) }));
      }
      const form = el("form", { class: "club-queue-form" },
        el("label", {}, "دستگاه", select),
        el("label", {}, "مدت بازی", minutes),
        el("button", { type: "submit", class: "primary", text: "ورود به صف انتظار" }));
      form.addEventListener("submit", event => {
        event.preventDefault();
        act(() => api.call("/club/queue/join",
          { device_type: select.value, requested_minutes: Number(minutes.value) }),
          "به صف انتظار اضافه شدی.");
      });
      body.append(form);
    }
    return section("صف زندهٔ بازیکده", body);
  };

  const raffleSection = data => {
    const raffles = data.raffles || {};
    const body = el("div", { class: "club-body" });
    if (raffles.items?.length) {
      for (const item of raffles.items) {
        const card = el("div", { class: "club-raffle" }, el("strong", { text: item.title }));
        if (item.ends_at) card.append(el("p", { class: "club-note", text: "مهلت: " + item.ends_at }));
        if (item.prizes?.length) {
          const prizes = el("ul", { class: "club-rewards" });
          for (const prize of item.prizes) {
            prizes.append(el("li", { text: `${prize.name}${prize.value && prize.value !== "0" ? " · " + prize.value : ""}` }));
          }
          card.append(prizes);
        }
        body.append(card);
      }
    } else {
      body.append(el("p", { class: "club-note", text: raffles.notice || "الان قرعه‌کشی فعالی نیست." }));
    }
    if (raffles.awards?.length) {
      const awards = el("ul", { class: "club-rewards" });
      for (const award of raffles.awards) {
        awards.append(el("li", { text: `${award.name} · مانده ${number(award.remaining)}` }));
      }
      body.append(el("h3", { class: "club-note", text: "جایزه‌های من" }), awards);
    }
    return section("قرعه‌کشی و جایزه‌های من", body);
  };

  const busySection = data => {
    const busy = data.busy || {};
    const body = el("div", { class: "club-body" });
    if (busy.available && busy.days?.length) {
      const grid = el("div", { class: "club-busy-days" });
      for (const day of busy.days) {
        grid.append(el("div", { class: `club-busy-day level-${LEVEL_CLASS[day.level] || "mid"}` },
          el("strong", { text: day.weekday }),
          el("span", { text: day.level })));
      }
      body.append(grid);
      if (busy.best_hours?.length) {
        body.append(el("p", { class: "club-note",
          text: "ساعت‌های پرترافیک: " + busy.best_hours.map(hour => faDigits(String(hour).padStart(2, "0")) + ":۰۰").join("، ") }));
      }
      if (busy.notice) body.append(el("p", { class: "club-note", text: busy.notice }));
    } else {
      body.append(el("p", { class: "club-note", text: busy.notice || "هنوز دادهٔ کافی برای تحلیل اوقات خلوت ثبت نشده است." }));
    }
    return section("اوقات خلوت و بهترین زمان مراجعه", body);
  };

  const picksSection = data => {
    const picks = data.picks || {};
    const body = el("div", { class: "club-body" });
    if (picks.items?.length) {
      for (const book of picks.items) {
        const card = el("button", { type: "button", class: "club-book" },
          el("strong", { text: book.title }),
          el("small", { text: [book.author, book.call_number].filter(Boolean).join(" · ") }));
        card.addEventListener("click", () => {
          if (window.jaheshLibraryDetail?.open) {
            window.jaheshLibraryDetail.open({ record_id: book.record_id, title: book.title,
              author: book.author, call_number: book.call_number, shelf: book.shelf,
              availability: book.availability || "unknown" });
          } else {
            document.dispatchEvent(new CustomEvent("jahesh-library-open"));
          }
        });
        body.append(card);
      }
      if (picks.notice) body.append(el("p", { class: "club-note", text: picks.notice }));
    } else {
      body.append(el("p", { class: "club-note", text: picks.notice || "پیشنهاد کتابدار این هفته هنوز آماده نیست." }));
    }
    return section("پیشنهاد کتابدار این هفته", body);
  };

  const familySection = data => {
    const family = data.family || {};
    const body = el("div", { class: "club-body" });
    if (family.children?.length) {
      const list = el("ul", { class: "club-rewards" });
      for (const child of family.children) {
        const meta = [child.relationship_label, child.age ? faDigits(child.age) + " سال" : ""].filter(Boolean).join(" · ");
        list.append(el("li", { text: `${child.display_name}${meta ? " · " + meta : ""}` }));
      }
      body.append(list);
    } else {
      body.append(el("p", { class: "club-note", text: family.notice || "هنوز پروفایل فرزندی به حساب تو متصل نیست." }));
    }
    return section("خانوادهٔ من", body);
  };

  const render = data => {
    clear(hub);
    const name = data.member?.name || "عضو جهش";
    hub.append(el("div", { class: "club-hero" },
      el("div", {}, el("strong", { text: `سلام ${name} 👋` }),
        el("small", { text: "باشگاه من؛ لیگ، مأموریت، صف و جایزه‌های تو" })),
      el("button", { type: "button", class: "secondary", text: "به‌روزرسانی", onclick: () => load(true) })));
    hub.append(status);
    hub.append(leaderboardSection(data));
    hub.append(missionSection(data));
    hub.append(queueSection(data));
    hub.append(raffleSection(data));
    hub.append(busySection(data));
    hub.append(picksSection(data));
    hub.append(familySection(data));
  };

  const load = async force => {
    if (busy) return;
    if (!api.hasSession()) { loginPrompt(); return; }
    if (loaded && !force) return;
    busy = true;
    status.textContent = "در حال دریافت باشگاه من…";
    try {
      const data = await api.call("/club/overview", {});
      loaded = true;
      render(data);
      status.textContent = "";
    } catch (error) {
      if (Number(error?.status) === 401) { loginPrompt(); return; }
      status.textContent = error?.message || "باشگاه من دریافت نشد؛ کمی بعد دوباره تلاش کن.";
    } finally {
      busy = false;
    }
  };

  const act = async (operation, successText) => {
    if (busy) return;
    busy = true;
    status.textContent = "در حال انجام…";
    let message = successText || "انجام شد.";
    try {
      const result = await operation();
      if (typeof result === "string") message = result;
      busy = false;
      await load(true);
      status.textContent = message;
    } catch (error) {
      status.textContent = error?.message || "درخواست انجام نشد.";
    } finally {
      busy = false;
    }
  };

  document.addEventListener("jahesh-view-changed", event => {
    if (event.detail?.view === "club") load();
  });
  document.addEventListener("jahesh-member-session-reset", () => {
    loaded = false;
    clear(hub);
    status.textContent = "";
  });
  window.addEventListener("online", () => { if (loaded) load(true); });
  if (document.querySelector('[data-view="club"]')?.hidden === false) load();
})();
