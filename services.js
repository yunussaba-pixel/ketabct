"use strict";
(() => {
  const services = {
    games: {title: "بازیکده جهش", theme: "games", icon: "game", intro: "هیجانِ بازی، کنار دوستانت؛ از بازی‌های حرکتی تا رقابت‌های فکری و کنسولی.", features: ["PS5، PS4، پلی‌استیشن روی پرده، Xbox و Kinect", "فوتبال‌دستی، ایرهاکی، تنیس روی میز، بیلیارد و دارت", "ترامپولین، بازی‌های فکری، مافیا و ریسنت"], state: "دستگاه‌ها، تعرفه و زمان‌های آزاد از فهرست زندهٔ مرکز خوانده می‌شود؛ رزرو پس از تأیید و پرداخت بیعانه قطعی می‌شود.", booking: true},
    venue: {title: "رزرو کل بازیکده", theme: "games", icon: "game", intro: "کل بازیکده را برای تولد، اردو یا دورهمی گروهی و سازمانی رزرو کن.", features: ["رزرو کامل فضا برای گروه‌های خانوادگی، مدارس و ارگان‌ها", "نرخ بر حسب کل فضا یا هر نفر، بر اساس تنظیم مرکز", "بیعانه هنگام رزرو و تسویهٔ مانده هنگام حضور"], state: "زمان‌های قابل درخواست از مرکز خوانده می‌شود؛ رزرو پس از تأیید و پرداخت بیعانه قطعی می‌شود.", booking: true},
    cinema: {title: "سینما جهش", theme: "cinema", icon: "film", intro: "لذت تماشای فیلم روی پردهٔ بزرگ، در کنار خانواده و دوستان.", features: ["اکران‌های کودک، نوجوان و بزرگسال طبق اطلاعیهٔ هر فیلم", "قیمت بلیت و شرایط ورود برای هر اکران جدا اعلام می‌شود", "انتخاب صندلی در سالن شماره‌دار، پس از دریافت فهرست زنده"], state: "درخواست و رسید به‌تنهایی رزرو قطعی نیست؛ تأیید وصول وجه و ظرفیت توسط مرکز لازم است.", booking: true},
    library: {title: "کتابخانه شهدای محمودآباد", theme: "library", icon: "book", intro: "از کتاب‌های کودک و نوجوان تا انتخاب‌های بزرگسال؛ جایی برای خواندن و کشف‌کردن.", features: ["نمایش امانت‌ها و اعتبار عضویت برای حساب متصل و احرازشده", "درخواست تمدید امانت برای بررسی مسئول کتابخانه", "معرفی کتاب، مسابقات کتابخوانی و برنامه‌های فرهنگی"], state: "اطلاعات از آخرین تصویر معتبر سامانه کتابخانه خوانده می‌شود؛ درخواست تمدید، جای تأیید رسمی تمدید را نمی‌گیرد."},
  cafe: {title: "کافه و دورهمی", theme: "cafe", icon: "cafe", intro: "یک فرصت برای مکث، گفت‌وگو و کنار هم بودن در مرکز.", features: ["رزرو کل سالن کافه برای جشن تولد و مراسم خصوصی", "هماهنگی برنامه‌های دورهمی و جشن تولد با مسئول مرکز", "منو و قیمت‌های جاری از مرکز استعلام شود"], state: "رزرو تنها برای منابع و زمان‌های عرضه‌شده در فهرست زنده و پس از تأیید مرکز قطعی می‌شود.", booking: true},
    events: {title: "رویدادها و مسابقات", theme: "events", icon: "calendar", intro: "قرارهای فرهنگی، مناسبت‌ها و مسابقات کتابخوانی؛ هر برنامه با شرایط خودش.", features: ["اطلاع‌رسانی برنامه‌های مناسبتی و اکران‌های ویژه", "معرفی مسابقات کتابخوانی و گروه‌های سنی مخاطب", "شرایط هدایا و تخفیف‌ها فقط طبق اطلاعیهٔ رسمی هر طرح"], state: "برنامه‌های زنده و اطلاعیه‌های مرکز در بخش «خبرها و برنامه‌ها» و ثبت‌نام مسابقات از بخش خودش در دسترس است."},
    contests: {title: "مسابقات کتاب‌خوانی", theme: "events", icon: "book", intro: "مسابقهٔ باز را ببین، سن شرکت‌کننده را وارد کن و ثبت‌نام را برای تأیید مرکز بفرست.", features: ["نمایش مسابقات باز، مهلت ثبت‌نام و گروه‌های سنی", "ثبت‌نام آنلاین رایگان با تأیید نهایی اپراتور", "پیگیری وضعیت ثبت‌نام در بخش رزروها و بلیت‌های من"], state: "ثبت‌نام آنلاین پس از فعال‌بودن بخش رویدادها و تأیید اپراتور قطعی می‌شود.", booking: true},
    tournaments: {title: "مسابقات بازیکده", theme: "events", icon: "game", intro: "مسابقات برنامه‌ریزی‌شدهٔ بازیکده را ببین، ثبت‌نام اولیه کن و مراحل، نتایج و گزارش تصویری را دنبال کن.", features: ["نمایش مسابقات منتشرشده و وضعیت ثبت‌نام", "ثبت‌نام اولیه تا رسیدن به حدنصاب", "نمایش مراحل برگزاری، نتایج و تصاویر مسابقه"], state: "برگزاری هر مسابقه پس از رسیدن به حدنصاب و تأیید شرایط مرکز انجام می‌شود."},
    classes: {title: "کلاس‌ها و کارگاه‌ها", theme: "classes", icon: "class", intro: "یادگیری و تجربهٔ مهارت‌های تازه در کنار هم.", features: ["معرفی دوره‌ها پس از اعلام برنامهٔ قطعی مرکز", "زمان، مربی، شهریه و ظرفیت برای هر دوره جدا اعلام می‌شود", "پیش‌ثبت‌نام آنلاین دوره‌ها از همین صفحه"], state: "در حال حاضر دورهٔ قابل ثبت‌نامی در این صفحه منتشر نشده است."},
    club: {title: "باشگاه مشتریان", theme: "club", icon: "star", intro: "قرار است همراهی تو با مرکز، تجربه‌های بهتری بسازد.", features: ["معرفی طرح‌های وفاداری و مزایای ویژهٔ هر بخش", "اطلاع‌رسانی قرعه‌کشی‌ها و شرایط شرکت در هر طرح", "نمایش امتیاز، اعتبار و مزایای شخصی در حساب من"], state: "هیچ امتیاز یا جایزه‌ای با بازکردن این صفحه به حساب اضافه نمی‌شود."},
    space: {title: "مطالعه و فضای گروهی", theme: "library", icon: "space", intro: "برای مطالعه، اردو، برنامهٔ گروهی یا یک مناسبت ویژه با مرکز هماهنگ کن.", features: ["بررسی امکان استفاده از فضای مطالعه", "هماهنگی رزرو سالن به‌صورت گروهی یا اختصاصی", "برنامه‌های ترکیبی با کافه، سینما و بازیکده با توافق مرکز"], state: "زمان‌های آزاد میزهای مطالعه از فهرست زندهٔ مرکز خوانده می‌شود؛ رزرو پس از تأیید مرکز قطعی می‌شود.", booking: true}
  };
  let views = Array.from(document.querySelectorAll("[data-view]"));
  const setDesignScope=key=>{
    document.documentElement.dataset.designScope=key;
    window.JaheshHomeDesign?.activate(key);
    document.dispatchEvent(new CustomEvent("jahesh-design-scope",{detail:{key}}));
  };
  document.addEventListener("jahesh-center-content",event=>{
    const statuses={active:"فعال",maintenance:"در حال تعمیر",unavailable:"خارج از سرویس",coming_soon:"به‌زودی"};
    for(const [key,value] of Object.entries(event.detail||{})){
      if(!services[key]||!value||!Array.isArray(value.paragraphs))continue;
      Object.assign(services[key],{title:value.title,intro:value.intro,features:value.paragraphs,state:statuses[value.status]||"وضعیت نامشخص",booking:value.status==="active"&&value.booking_enabled});
      document.querySelectorAll(`[data-service="${key}"] strong`).forEach(title=>{title.textContent=value.title;});
    }
  });
  const navigation = Array.from(document.querySelectorAll("[data-go]"));
  const dialog = document.getElementById("service-dialog");
  let dialogTrigger = null;
  let returnView = "home";
  let lastBookingKind = "";
  let lastCountedSection = "";
  document.addEventListener("jahesh-booking-section", event => { lastBookingKind = event.detail?.kind || ""; });
  const viewSection = name => name === "booking"
    ? (lastBookingKind || "other")
    : ({ home: "home", tournaments: "tournaments", account: "account", classes: "classes", club: "club" }[name] || "other");
  const countView = name => {
    const section = viewSection(name);
    if (!section || section === lastCountedSection) return;
    lastCountedSection = section;
    try { window.JaheshPublic?.call?.("/views", { section }, { account: true })?.catch?.(() => {}); } catch {}
  };
  const VIEW_LABELS = {home:"خانه", services:"خدمات", booking:"رزرو", news:"خبرها", feedback:"نظر شما", account:"حساب من", tournaments:"مسابقات بازیکده", classes:"کلاس‌ها", club:"باشگاه من"};
  const applyView = name => {
    views.forEach(view => {view.hidden = view.dataset.view !== name;});
    navigation.forEach(button => {
      if (button.dataset.go === name) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    document.getElementById("main")?.focus?.({preventScroll: true});
    window.scrollTo({top: 0, behavior: "instant"});
    const announcer = document.getElementById("view-announcer");
    if (announcer) announcer.textContent = "نمای " + (VIEW_LABELS[name] || name) + " باز شد";
    document.dispatchEvent(new CustomEvent("jahesh-view-changed",{detail:{view:name}}));
    countView(name);
    const requests=document.getElementById("service-requests-panel");
    if(requests){requests.hidden=name!=="booking";if(name==="booking")views.find(view=>view.dataset.view==="booking")?.append(requests);}
  };
  const showView = name => {
    views=Array.from(document.querySelectorAll("[data-view]"));
    if (!views.some(view => view.dataset.view === name)) return;
    if(name!=="booking"&&name!=="tournaments")delete document.documentElement.dataset.designScope;
    if(name==="account")returnView=views.find(view=>!view.hidden&&view.dataset.view!=="account")?.dataset.view||returnView;
    const reduceMotion = document.documentElement?.dataset?.motion === "reduce";
    if (typeof document.startViewTransition === "function" && !reduceMotion) {
      try {
        const transition = document.startViewTransition(() => applyView(name));
        if (transition && typeof transition.finished?.catch === "function") transition.finished.catch(() => {});
        return;
      } catch { applyView(name); return; }
    }
    applyView(name);
  };
  document.addEventListener("jahesh-open-designed-page",event=>showView(event.detail.key));
  document.addEventListener("click",event=>{
    if(event.target.closest?.("[data-builder-custom] [data-go='home']"))showView("home");
  });
  const openService = (key, trigger) => {
    if(document.dispatchEvent(new CustomEvent("jahesh-before-service-change",{cancelable:true}))===false)return;
    const kinds={cinema:"cinema",games:"gamenet",venue:"venue",cafe:"cafe",space:"study",contests:"contest"};
    if(key==="tournaments"){
      showView("tournaments");
      document.documentElement.dataset.designScope="tournaments";
      document.dispatchEvent(new CustomEvent("jahesh-tournaments-open"));
      return;
    }
    if(key==="classes"){
      showView("classes");
      document.documentElement.dataset.designScope="classes";
      document.dispatchEvent(new CustomEvent("jahesh-classes-open"));
      return;
    }
    if(kinds[key]){
      window.JaheshHomeDesign?.reset("booking");
      showView("booking");
      const requestSection=document.getElementById("request-section");if(requestSection){requestSection.value=key;requestSection.disabled=true;}
      document.dispatchEvent(new CustomEvent("jahesh-booking-section",{detail:{kind:kinds[key],title:services[key].title}}));
      const heading=document.getElementById("booking-title");
      if(document.documentElement.dataset.designPreview&&heading)heading.textContent=services[key].title;
      setDesignScope(key);
      if(key==="cinema")document.dispatchEvent(new CustomEvent("jahesh-program-open"));
      return;
    }
    const service = services[key];
    if (!service) return;
    window.JaheshHomeDesign?.reset(key);
    dialogTrigger = trigger;
    document.getElementById("dialog-title").textContent = service.title;
    document.getElementById("dialog-description").textContent = service.intro;
    document.getElementById("dialog-state").textContent = service.state;
    const qrLink = document.getElementById("dialog-qr");
    if (qrLink) {
      const qrKeys = { cinema: "cinema", library: "library", cafe: "cafe", games: "games", classes: "classes", tournaments: "tournaments", space: "space" };
      qrLink.href = qrKeys[key] ? "./qr.html#qr-" + qrKeys[key] : "./qr.html";
    }
    document.getElementById("dialog-symbol").setAttribute("href", "#" + service.icon);
    document.getElementById("dialog-art").className = service.theme;
    const allowBooking = Boolean(service.booking) && key !== "library" && key !== "club";
    document.getElementById("dialog-booking").hidden = !allowBooking;
    const venueButton = document.getElementById("dialog-venue");
    if (venueButton) {
      venueButton.hidden = key !== "games";
      venueButton.onclick = () => {
        dialog.close();
        openService("venue", document.querySelector('[data-service="games"]'));
      };
    }
    document.getElementById("dialog-features").replaceChildren(...service.features.map(text => {
      const item = document.createElement("li");
      item.textContent = text;
      return item;
    }));
    dialog.showModal();
    const requests=document.getElementById("service-requests-panel");
    if(requests){
      if(allowBooking){dialog.append(requests);requests.hidden=false;}
      else{requests.hidden=true;}
    }
    const requestSection=document.getElementById("request-section");if(requestSection){requestSection.value=key;requestSection.disabled=true;}
    document.dispatchEvent(new CustomEvent("jahesh-service-open",{detail:{service:key}}));
    setDesignScope(key);
  };
  const list = document.getElementById("all-services");
  const filter = document.getElementById("service-filter");
  filter?.setAttribute?.("enterkeyhint", "search");
  const filterEmpty = document.getElementById("service-filter-empty");
  const searchTerms = {
    games:"تعرفه قیمت رزرو پلی استیشن کنسول دستگاه",
    cinema:"فیلم اکران بلیت صندلی سانس رزرو",
    library:"جستجوی کتاب امانت تمدید عضویت کتابخانه",
    cafe:"منو قیمت نوشیدنی قهوه رزرو",
    events:"برنامه رویداد فرهنگی مسابقه کتابخوانی",
    tournaments:"ثبت نام مسابقه بازی نتیجه",
    classes:"آموزش کارگاه دوره",
    club:"عضویت امتیاز جایزه تخفیف",
    space:"رزرو میز مطالعه سالن تولد",
    contests:"مسابقه کتاب خوانی ثبت نام گروه سنی جایزه"
  };
  const searchText = value => value.toLowerCase().replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[‌‍\s]+/g," ").trim();
  const faDigits = value => String(value).replace(/\d/g, digit => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
  const applyServiceFilter = () => {
    const words = searchText(filter?.value || "").split(" ").filter(Boolean);
    let visible = 0;
    for(const row of list.children){
      const key = row.dataset.service, service = services[key];
      if(!service)continue;
      const text = searchText([service.title,service.intro,...service.features,searchTerms[key]].join(" "));
      row.hidden = !words.every(word=>text.includes(word));
      if(!row.hidden)visible++;
    }
    if(filterEmpty){
      if(!words.length){filterEmpty.hidden = true; filterEmpty.textContent = "خدمتی با این عبارت پیدا نشد. یک عبارت کوتاه‌تر امتحان کن.";}
      else if(visible > 0){filterEmpty.hidden = false; filterEmpty.textContent = faDigits(visible) + " خدمت با این عبارت پیدا شد.";}
      else {filterEmpty.hidden = false; filterEmpty.textContent = "خدمتی با این عبارت پیدا نشد. یک عبارت کوتاه‌تر امتحان کن.";}
    }
  };
  Object.entries(services).forEach(([key, service]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "service-row " + service.theme;
    button.dataset.service = key;
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#" + service.icon);
    icon.append(use);
    const text = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = service.title;
    const subtitle = document.createElement("small");
    subtitle.textContent = service.intro;
    text.append(title, subtitle);
    button.append(icon, text);
    list.append(button);
  });
  filter?.addEventListener("input",applyServiceFilter);
  document.addEventListener("jahesh-center-content",applyServiceFilter);
  document.querySelector("[data-showcase-tracking]")?.addEventListener("click",()=>document.dispatchEvent(new CustomEvent("jahesh-my-reservations-open")));
  document.querySelectorAll("[data-service]").forEach(button => {
    button.addEventListener("click", () => openService(button.dataset.service, button));
  });
  document.addEventListener("click", event => {
    const button = event.target?.closest?.("[data-library-membership]");
    if (!button || button.hidden) return;
    document.dispatchEvent(new CustomEvent("jahesh-library-membership-open"));
  });
  document.addEventListener("jahesh-booking-service",event=>openService(event.detail.key,event.detail.trigger));
  navigation.forEach(button => button.addEventListener("click", () => {
    if(button.dataset.go!=="booking"){showView(button.dataset.go);return;}
    if(document.dispatchEvent(new CustomEvent("jahesh-before-service-change",{cancelable:true}))===false)return;
    if(dialog.open)dialog.close();
    window.JaheshHomeDesign?.reset("booking");
    showView("booking");
    const selector=document.getElementById("request-section");if(selector)selector.disabled=false;
    document.dispatchEvent(new CustomEvent("jahesh-booking-section",{detail:{kind:null,title:"برای وقتت برنامه بچین"}}));
    setDesignScope("booking");
  }));
  document.addEventListener("jahesh-booking-open",()=>showView("booking"));
  document.addEventListener("jahesh-my-reservations-open",()=>{
    if(document.dispatchEvent(new CustomEvent("jahesh-before-service-change",{cancelable:true}))===false)return;
    if(dialog.open)dialog.close();
    window.JaheshHomeDesign?.reset("booking");
    showView("booking");
    document.dispatchEvent(new CustomEvent("jahesh-booking-section",{detail:{kind:null,title:"رزروها، پرداخت‌ها و بلیت‌های من",tracking:true}}));
    setDesignScope("booking");
  });
  document.addEventListener("jahesh-library-open",()=>openService("library",document.querySelector('[data-service="library"]')));
  document.addEventListener("click", event => {
    const button = event.target?.closest?.("[data-club-open]");
    if (!button) return;
    if (dialog.open) dialog.close();
    showView("club");
  });
  document.addEventListener("jahesh-club-open", () => showView("club"));
  document.addEventListener("jahesh-account-open",()=>showView("account"));
  document.addEventListener("jahesh-account-return",()=>{showView(returnView==="home"?"services":returnView);document.dispatchEvent(new CustomEvent("jahesh-resume-service"));});
  document.querySelector(".brand").addEventListener("click", event => {event.preventDefault(); showView("home");});
  document.getElementById("close-dialog").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => dialogTrigger?.focus());
  document.getElementById("dialog-booking").addEventListener("click", () => {document.getElementById("service-requests-panel").open=true;});
  const feedback = document.getElementById("feedback-text");
  const result = document.getElementById("feedback-result");
  const prepared = document.getElementById("feedback-prepared");
  const status = document.getElementById("feedback-status");
  document.getElementById("feedback-form").addEventListener("submit", event => {
    event.preventDefault();
    if(window.JaheshFeedback){window.JaheshFeedback.submit();return;}
    const text = feedback.value.trim();
    if (!text || text.length > 1000) {
      result.hidden = true;
      status.textContent = "لطفاً یک نظر تا ۱۰۰۰ نویسه بنویس.";
      feedback.focus();
      return;
    }
    const rating = document.getElementById("feedback-rating").value;
    prepared.value = "نظر دربارهٔ خدمات جهش\nبخش: " + document.getElementById("feedback-section").value +
      (rating ? "\nامتیاز: " + rating : "") + "\n" + text;
    result.hidden = false;
    status.textContent = "متن آماده است؛ هنوز ارسال نشده. آن را کپی و در گفت‌وگوی مرکز ارسال کن.";
  });
  [feedback, document.getElementById("feedback-section"), document.getElementById("feedback-rating")].forEach(control => {
    control.addEventListener("input", () => {result.hidden = true; prepared.value = ""; status.textContent = "";});
  });
  document.getElementById("copy-feedback").addEventListener("click", async () => {
    if (!prepared.value) return;
    try {
      await navigator.clipboard.writeText(prepared.value);
      status.textContent = "متن کپی شد؛ خودت در گفت‌وگوی مرکز بچسبان و ارسال کن.";
    } catch {
      prepared.focus();
      prepared.select();
      status.textContent = "کپی خودکار در دسترس نیست؛ متن انتخاب‌شده را دستی کپی کن. چیزی ارسال نشده است.";
    }
  });
  if(typeof URLSearchParams!=="undefined"){
    const params=new URLSearchParams(window.location?.search||"");
    const section=params.get("section"),open=params.get("open"),search=params.get("search");
    const bookingSection=section==="study"?"space":section;
    const queueLink=section==="games"&&open==="queue";
    if(!queueLink&&["cinema","games","gamenet","venue","cafe","space","contests"].includes(bookingSection)){showView("booking");const selector=document.getElementById("request-section");if(selector){selector.value=bookingSection==="gamenet"?"games":bookingSection;selector.disabled=true;}setDesignScope(bookingSection==="gamenet"?"games":bookingSection);}
    if(section==="classes"){showView("classes");document.documentElement.dataset.designScope="classes";document.dispatchEvent(new CustomEvent("jahesh-classes-open"));}
    if(section==="tournaments"){showView("tournaments");document.documentElement.dataset.designScope="tournaments";document.dispatchEvent(new CustomEvent("jahesh-tournaments-open"));}
    if(section==="library")document.addEventListener("DOMContentLoaded",()=>{document.dispatchEvent(new CustomEvent("jahesh-library-open"));if(search==="1")document.dispatchEvent(new CustomEvent("jahesh-library-search-open"));},{once:true});
    if(section==="cafe"&&open==="menu")document.addEventListener("DOMContentLoaded",()=>document.dispatchEvent(new CustomEvent("jahesh-cafe-menu-open")),{once:true});
    if(queueLink)document.addEventListener("DOMContentLoaded",()=>{document.dispatchEvent(new CustomEvent("jahesh-club-open"));document.dispatchEvent(new CustomEvent("jahesh-club-queue-open"));},{once:true});
  }
})();
