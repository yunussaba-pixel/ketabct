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
  let focusQueue = false;

  const loginPrompt = () => {
    clear(hub);
    hub.append(el("div", { class: "club-login" },
      el("h2", { text: "برای دیدن باشگاه من وارد شو" }),
      el("p", { class: "club-note", text: "لیگ ماهانه، مأموریت‌ها، صف زنده و جایزه‌های تو فقط برای حساب خودت نمایش داده می‌شود." }),
      el("button", { type: "button", class: "primary", text: "ورود / ثبت‌نام",
        onclick: () => document.dispatchEvent(new CustomEvent("jahesh-account-open")) })));
  };

  const section = (title, body, key) => el("details", { class: "club-section", open: true, "data-club-section": key },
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
      return section("صف زندهٔ بازیکده", body, "queue");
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
    return section("صف زندهٔ بازیکده", body, "queue");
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

  const KIND_LABEL = { book: "کتاب", film: "فیلم" };
  const PASS_STATUS = { pending: "در انتظار تأیید پذیرش", active: "فعال", expired: "منقضی", cancelled: "لغوشده" };
  const PASS_KIND = { gamenet: "بازیکده", cinema: "سینما", study: "میز مطالعه" };
  const passPartText = part => `${part.label} · ${number(part.quantity)}${part.unit ? " " + part.unit : ""}${part.kind && PASS_KIND[part.kind] ? " · " + PASS_KIND[part.kind] : ""}`;
  const SQUAD_STATUS = { open: "باز", full: "پر", closed: "بسته" };

  const wishlistSection = data => {
    const wishlist = data.wishlist || {};
    const body = el("div", { class: "club-body" });
    if (wishlist.items?.length) {
      for (const item of wishlist.items) {
        const row = el("div", { class: "club-wish" },
          el("div", { class: "club-wish-head" },
            el("span", { class: "club-chip", text: KIND_LABEL[item.kind] || item.kind }),
            el("strong", { text: item.title }),
            el("span", { class: "club-wish-votes", text: `${number(item.votes)} رأی` })));
        const vote = el("button", { type: "button",
          class: item.my_vote ? "secondary is-voted" : "secondary",
          text: item.my_vote ? "رأی داده‌ای" : "رأی می‌دهم" });
        vote.addEventListener("click", () => act(async () => {
          const result = await api.call("/club/wishlist/vote", { item_id: item.id });
          return result.voted ? "رأیت ثبت شد." : "رأیت برداشته شد.";
        }));
        row.append(vote);
        body.append(row);
      }
    } else {
      body.append(el("p", { class: "club-note", text: wishlist.notice || "هنوز پیشنهادی ثبت نشده است." }));
    }
    if (wishlist.can_suggest !== false) {
      const kind = el("select", { name: "kind", "aria-label": "نوع پیشنهاد" },
        el("option", { value: "book", text: "کتاب" }),
        el("option", { value: "film", text: "فیلم" }));
      const title = el("input", { type: "text", name: "title", maxlength: "120",
        placeholder: "نام کتاب یا فیلم", "aria-label": "نام کتاب یا فیلم" });
      const form = el("form", { class: "club-queue-form" },
        el("label", {}, "نوع", kind),
        el("label", {}, "عنوان", title),
        el("button", { type: "submit", class: "primary", text: "ثبت پیشنهاد" }));
      form.addEventListener("submit", event => {
        event.preventDefault();
        if (title.value.trim().length < 2) { status.textContent = "نام کتاب یا فیلم را کامل بنویس."; return; }
        act(() => api.call("/club/wishlist/suggest", { kind: kind.value, title: title.value.trim() }),
          "پیشنهادت ثبت شد؛ حالا بقیه می‌توانند به آن رأی بدهند.");
      });
      body.append(form);
    } else {
      body.append(el("p", { class: "club-note", text: "حداکثر پنج پیشنهاد فعال داری؛ پس از بررسی دوباره می‌توانی پیشنهاد بدهی." }));
    }
    return section("پیشنهاد کتاب و فیلم", body);
  };

  const readingSection = data => {
    const reading = data.reading || {};
    const body = el("div", { class: "club-body" });
    if (!reading.available) {
      body.append(el("p", { class: "club-note", text: reading.notice || "کارنامهٔ مطالعه در دسترس نیست." }));
      return section("چالش کتاب‌خوانی ماهانه", body);
    }
    body.append(el("div", { class: "club-progress", role: "progressbar", "aria-valuemin": "0",
      "aria-valuemax": "100", "aria-valuenow": String(reading.percent || 0) },
      el("span", { class: "club-progress-bar", style: `width:${reading.percent || 0}%` })));
    body.append(el("p", { class: "club-me",
      text: `${number(reading.done)} از ${number(reading.target)} کتاب این ماه · ${faDigits(reading.percent || 0)}٪` }));
    body.append(el("p", { class: "club-note",
      text: `امسال ${number(reading.year_total)} کتاب امانت گرفته‌ای · ${number(reading.active)} کتاب دست توست · مجموع ${number(reading.total)} امانت` }));
    const input = el("input", { type: "number", name: "target_books", min: "1", max: "100",
      value: String(reading.target || 2), "aria-label": "هدف کتاب در ماه" });
    const form = el("form", { class: "club-queue-form" },
      el("label", {}, "هدف این ماه (کتاب)", input),
      el("button", { type: "submit", class: "primary", text: "ثبت هدف" }));
    form.addEventListener("submit", event => {
      event.preventDefault();
      const value = Math.max(1, Math.min(100, Number(input.value) || 1));
      act(() => api.call("/club/reading/goal", { target_books: value }), "هدف مطالعهٔ این ماه ثبت شد.");
    });
    body.append(form);
    if (reading.notice) body.append(el("p", { class: "club-note", text: reading.notice }));
    return section("چالش کتاب‌خوانی ماهانه", body);
  };

  const squadsSection = data => {
    const squads = data.squads || {};
    const body = el("div", { class: "club-body" });
    if (squads.items?.length) {
      for (const squad of squads.items) {
        const card = el("div", { class: "club-squad" },
          el("div", { class: "club-wish-head" },
            el("strong", { text: squad.name }),
            el("span", { class: "club-chip", text: squad.game || "بازی" }),
            el("span", { class: "club-wish-votes",
              text: `${number(squad.count)} از ${number(squad.capacity)} نفر` })));
        card.append(el("p", { class: "club-note",
          text: SQUAD_STATUS[squad.status] || squad.status }));
        const button = el("button", { type: "button",
          class: squad.is_member ? "secondary" : "primary",
          text: squad.is_member ? "خروج از تیم" : "پیوستن به تیم" });
        button.addEventListener("click", () => act(async () => {
          if (squad.is_member) {
            await api.call("/club/squads/leave", { squad_id: squad.id });
            return "از تیم خارج شدی.";
          }
          await api.call("/club/squads/join", { squad_id: squad.id });
          return "به تیم پیوستی.";
        }));
        card.append(button);
        body.append(card);
      }
    } else {
      body.append(el("p", { class: "club-note", text: squads.notice || "هنوز تیمی ساخته نشده است." }));
    }
    const name = el("input", { type: "text", name: "name", maxlength: "120",
      placeholder: "نام تیم", "aria-label": "نام تیم" });
    const game = el("input", { type: "text", name: "game", maxlength: "80",
      placeholder: "بازی (اختیاری)", "aria-label": "بازی" });
    const capacity = el("select", { name: "capacity", "aria-label": "ظرفیت تیم" });
    for (const value of [2, 3, 4, 5, 6]) {
      capacity.append(el("option", { value: String(value), text: `${faDigits(value)} نفر`,
        ...(value === 4 ? { selected: true } : {}) }));
    }
    const form = el("form", { class: "club-queue-form" },
      el("label", {}, "نام تیم", name),
      el("label", {}, "بازی", game),
      el("label", {}, "ظرفیت", capacity),
      el("button", { type: "submit", class: "primary", text: "ساخت تیم" }));
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (name.value.trim().length < 2) { status.textContent = "نام تیم را کامل بنویس."; return; }
      act(() => api.call("/club/squads/create", { name: name.value.trim(), game: game.value.trim(),
        capacity: Number(capacity.value) }), "تیم ساخته شد و تو سرگروه آن هستی.");
    });
    body.append(form);
    return section("هم‌تیمی‌یاب و گروه دوستان", body);
  };

  const passesSection = data => {
    const passes = data.passes || {};
    const body = el("div", { class: "club-body" });
    if (passes.wallet_balance !== undefined) {
      body.append(el("p", { class: "club-me",
        text: `اعتبار کیف پول: ${number(passes.wallet_balance)} تومان` }));
    }
    if (passes.items?.length) {
      for (const item of passes.items) {
        const price = Number(item.price || 0);
        const balance = Number(passes.wallet_balance || 0);
        const card = el("div", { class: "club-pass" },
          el("strong", { text: item.title }),
          el("p", { class: "club-pass-price", text: `${number(item.price)} تومان` }));
        if (item.description) card.append(el("p", { class: "club-note", text: item.description }));
        if (item.items?.length) {
          const list = el("ul", { class: "club-rewards" });
          for (const part of item.items) {
            list.append(el("li", { text: passPartText(part) }));
          }
          card.append(list);
        }
        const buy = el("button", { type: "button", class: "primary", text: "خرید با کیف پول" });
        if (price <= 0 || balance < price) {
          buy.setAttribute("disabled", "");
          buy.title = price <= 0 ? "این بسته مبلغ پرداخت ندارد." : "اعتبار کیف پول کافی نیست.";
        }
        buy.addEventListener("click", () => act(async () => {
          const result = await api.call("/club/passes/buy", { pass_id: item.id });
          return `بسته فعال شد؛ اعتبار باقی‌ماندهٔ کیف پول: ${number(result.wallet_balance)} تومان.`;
        }));
        const request = el("button", { type: "button", class: "secondary",
          text: "درخواست خرید در پذیرش" });
        request.addEventListener("click", () => act(async () => {
          const result = await api.call("/club/passes/request", { pass_id: item.id });
          return result.repeated ? "درخواست این بسته قبلاً ثبت شده و در انتظار پذیرش است."
            : "درخواستت ثبت شد؛ برای پرداخت و فعال‌سازی به پذیرش مراجعه کن.";
        }));
        card.append(buy, request);
        body.append(card);
      }
    } else {
      body.append(el("p", { class: "club-note", text: passes.notice || "هنوز بستهٔ اشتراکی تعریف نشده است." }));
    }
    if (passes.mine?.length) {
      body.append(el("h3", { class: "club-note", text: "بسته‌های من" }));
      for (const row of passes.mine) {
        const card = el("div", { class: "club-pass" }, el("strong", { text: row.title || "بسته" }));
        card.append(el("p", { class: "club-note", text: PASS_STATUS[row.status] || row.status }));
        if (row.remaining?.length) {
          const list = el("ul", { class: "club-rewards" });
          for (const part of row.remaining) {
            list.append(el("li", { text: passPartText(part) }));
          }
          card.append(list);
        }
        if (row.expires_at) card.append(el("p", { class: "club-note", text: "اعتبار تا: " + row.expires_at.slice(0, 10) }));
        body.append(card);
      }
    }
    return section("بسته‌های اشتراک ماهانه", body);
  };

  const lostFoundSection = data => {
    const lost = data.lost_found || {};
    const body = el("div", { class: "club-body" });
    if (lost.items?.length) {
      for (const item of lost.items) {
        const meta = [item.place, item.found_at].filter(Boolean).join(" · ");
        body.append(el("div", { class: "club-lost" },
          el("strong", { text: item.title }),
          meta ? el("p", { class: "club-note", text: meta }) : null));
      }
    } else {
      body.append(el("p", { class: "club-note", text: lost.notice || "الان وسیلهٔ پیداشده‌ای ثبت نشده است." }));
    }
    return section("میز اشیای پیداشده", body);
  };

  const gallerySection = data => {
    const gallery = data.gallery || {};
    const body = el("div", { class: "club-body" });
    if (gallery.items?.length) {
      const grid = el("div", { class: "club-gallery" });
      for (const item of gallery.items) {
        const card = el("figure", { class: "club-gallery-item" });
        if (item.image) card.append(el("img", { src: item.image, alt: item.title || "گالری", loading: "lazy" }));
        card.append(el("figcaption", {},
          el("strong", { text: item.title || "" }),
          item.caption ? el("small", { text: item.caption }) : null));
        grid.append(card);
      }
      body.append(grid);
    } else {
      body.append(el("p", { class: "club-note", text: gallery.notice || "هنوز عکسی در گالری منتشر نشده است." }));
    }
    return section("گالری رویدادها و مسابقات", body);
  };

  const giftSection = () => {
    const body = el("div", { class: "club-body" });
    const code = el("input", { type: "text", name: "code", maxlength: "64", dir: "ltr",
      autocomplete: "off", placeholder: "کد کارت هدیه", "aria-label": "کد کارت هدیه" });
    const form = el("form", { class: "club-queue-form" },
      el("label", {}, "کد کارت هدیه", code),
      el("button", { type: "submit", class: "primary", text: "افزودن به اعتبار" }));
    form.addEventListener("submit", event => {
      event.preventDefault();
      const value = code.value.trim();
      if (value.length < 4) { status.textContent = "کد کارت هدیه را کامل وارد کن."; return; }
      act(async () => {
        const result = await api.call("/benefits/redeem", { code: value });
        const amount = number(result?.amount || 0);
        return (result?.repeated ? "این کارت قبلاً هم تسویه شده بود؛ " : "")
          + (result?.name ? `«${result.name}» ` : "") + `مبلغ ${amount} تومان به اعتبار حساب اضافه شد.`;
      }, "کد کارت هدیه بررسی شد.");
      code.value = "";
    });
    body.append(el("p", { class: "club-note",
      text: "کد کارت هدیه را وارد کن تا به اعتبار حساب اضافه شود؛ کدهای تخفیف هنگام پرداخت فاکتور اعمال می‌شوند." }));
    body.append(form);
    return section("کارت هدیه و کد تخفیف", body);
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
    hub.append(readingSection(data));
    hub.append(wishlistSection(data));
    hub.append(squadsSection(data));
    hub.append(passesSection(data));
    hub.append(lostFoundSection(data));
    hub.append(gallerySection(data));
    hub.append(giftSection());
    hub.append(familySection(data));
    if (focusQueue) { focusQueue = false; scrollToQueue(); }
  };

  const scrollToQueue = () => {
    const target = hub.querySelector?.('[data-club-section="queue"]');
    if (!target) return;
    target.scrollIntoView?.({ behavior: "smooth", block: "start" });
    target.classList?.add("is-highlight");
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
  document.addEventListener("jahesh-club-queue-open", () => {
    if (loaded) scrollToQueue(); else focusQueue = true;
  });
  document.addEventListener("jahesh-member-session-reset", () => {
    loaded = false;
    clear(hub);
    status.textContent = "";
  });
  window.addEventListener("online", () => { if (loaded) load(true); });
  if (document.querySelector('[data-view="club"]')?.hidden === false) load();
})();
