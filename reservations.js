"use strict";
(() => {
  const container=document.querySelector('[data-view="booking"]');
  if(!container)return;
  container.dataset.bookingTheme="hub";
  container.innerHTML=`<header class="page-heading booking-hero"><div><span>رزرو آنلاین · مرکز جهش</span><h1 id="booking-title">برای وقتت برنامه بچین</h1><p id="reservation-intro">بازی، فیلم یا یک دورهمی؟ از همین‌جا شروع کن.</p></div><svg aria-hidden="true"><use id="reservation-hero-icon" href="#calendar"/></svg></header>
    <nav class="booking-choices" aria-label="انتخاب بخش رزرو">
      <button type="button" data-booking-service="games"><svg aria-hidden="true"><use href="#game"/></svg><span><strong>بازیکده</strong><small>دستگاه و زمان بازی</small></span><b aria-hidden="true">←</b></button>
      <button type="button" data-booking-service="cinema"><svg aria-hidden="true"><use href="#film"/></svg><span><strong>سینما</strong><small>فیلم، سانس و صندلی</small></span><b aria-hidden="true">←</b></button>
      <button type="button" data-booking-service="cafe"><svg aria-hidden="true"><use href="#cafe"/></svg><span><strong>کافه</strong><small>میز یا فضای دورهمی</small></span><b aria-hidden="true">←</b></button>
      <button type="button" data-booking-service="venue"><svg aria-hidden="true"><use href="#game"/></svg><span><strong>کل بازیکده</strong><small>تولد، اردو و گروه‌های سازمانی</small></span><b aria-hidden="true">←</b></button>
      <button type="button" data-booking-service="space"><svg aria-hidden="true"><use href="#space"/></svg><span><strong>میز مطالعه</strong><small>ساعت آرام درس و کار</small></span><b aria-hidden="true">←</b></button>
      <button type="button" data-booking-service="contests"><svg aria-hidden="true"><use href="#book"/></svg><span><strong>مسابقات کتاب‌خوانی</strong><small>ثبت‌نام آنلاین و گروه سنی</small></span><b aria-hidden="true">←</b></button>
    </nav>
    <section id="reservation-game-program" class="reservation-panel" hidden aria-label="برنامه و تعرفه بازیکده">
      <h2>سانس‌ها و تعرفه‌های بازیکده</h2><p id="reservation-program-status" role="status"></p>
      <button id="reservation-program-toggle" type="button" class="primary tariff-toggle" aria-expanded="false" aria-controls="reservation-program-details">دیدن سانس‌ها و تعرفه‌ها</button>
      <div id="reservation-program-details" class="tariff-details" hidden></div>
      <button id="reservation-program-refresh" type="button" class="secondary" hidden>به‌روزرسانی برنامه و تعرفه</button>
    </section>
    <section id="reservation-cafe-program" class="reservation-panel" hidden aria-label="سانس‌ها و منوی کافه">
      <h2>سانس‌ها و منوی کافه</h2><p id="reservation-cafe-status" role="status"></p>
      <button id="reservation-cafe-toggle" type="button" class="primary tariff-toggle" aria-expanded="false" aria-controls="reservation-cafe-details">دیدن منو و قیمت‌ها</button>
      <div id="reservation-cafe-details" class="tariff-details" hidden></div>
      <div id="reservation-cafe-cart" class="cafe-cart" hidden></div>
      <button id="reservation-cafe-orders-button" type="button" class="secondary">سفارش‌های آنلاین من</button>
      <div id="reservation-cafe-orders" class="cafe-cart" hidden></div>
      <button id="reservation-cafe-refresh" type="button" class="secondary" hidden>به‌روزرسانی برنامه و منو</button>
    </section>
    <details id="reservation-guide-index" class="reservation-panel" hidden aria-label="راهنمای بازی‌ها و منوی کافه">
      <summary id="reservation-guide-summary">راهنمای بازی‌ها، دستگاه‌ها و منوی کافه</summary>
      <p>برای دیدن معرفی، خصوصیات، مزایا و آموزش هر مورد، روی آن بزن.</p>
      <div id="reservation-guide-games-wrap"><h3>بازی‌ها و دستگاه‌ها</h3><div id="reservation-guide-games" class="guide-chips"></div></div>
      <div id="reservation-guide-menus-wrap"><h3>منوی کافه</h3><div id="reservation-guide-menus" class="guide-chips"></div></div>
    </details>
    <section class="reservation-panel booking-panel" aria-label="رزرو و پیگیری">
    <button id="reservation-back" class="secondary" type="button" hidden>← تغییر فیلم یا سانس</button>
    <button id="reservation-load" class="primary" type="button" hidden>مشاهده گزینه‌های رزرو</button>
    <p id="reservation-status" class="booking-status" role="status" aria-live="polite" tabindex="-1">یکی از بخش‌ها را انتخاب کن.</p>
    <button id="reservation-share-group" class="secondary" type="button" hidden>اشتراک‌گذاری لینک رزرو گروهی</button>
    <p id="reservation-share-group-status" role="status" aria-live="polite"></p>
    <form id="reservation-form" hidden><div class="booking-flow" aria-label="مسیر رزرو"><span>۱ · انتخاب</span><span>۲ · مرور هزینه</span><span>۳ · ثبت درخواست</span></div>
      <section class="booking-stage"><h2>انتخاب رزرو</h2><label>بخش<select id="reservation-kind"><option value="gamenet">بازیکده</option><option value="venue">کل بازیکده (سالن کامل)</option><option value="cafe">کافه</option><option value="cinema">سینما</option><option value="study">میز مطالعه</option><option value="table">میز مسابقه</option><option value="contest">مسابقات کتاب‌خوانی</option></select></label>
      <label><span id="reservation-resource-caption">گزینهٔ رزرو</span><select id="reservation-resource" required></select></label>
      <div id="reservation-guide" class="resource-guide" hidden></div>
      <div id="reservation-shows" class="show-grid" hidden></div>
      <div id="reservation-window" class="reservation-grid booking-window"><label>روز (شمسی)<input id="reservation-date" type="date" required></label><label>ساعت محلی مرکز<input id="reservation-time" type="time" required></label><div><label for="reservation-minutes">مدت (دقیقه)</label><div class="reservation-duration"><button id="reservation-duration-less" type="button" aria-label="کاهش مدت رزرو">−</button><input id="reservation-minutes" type="number" required min="60" max="240" step="30" value="60"><button id="reservation-duration-more" type="button" aria-label="افزایش مدت رزرو">＋</button></div><small id="reservation-duration-help"></small></div></div>
      <fieldset id="reservation-availability" hidden><legend>زمان‌های بدون تداخل</legend><button id="reservation-search" class="secondary" type="button">نمایش زمان‌های قابل درخواست</button><details><summary>تغییر بازهٔ جست‌وجو</summary><div class="reservation-grid"><label>جست‌وجو از ساعت<input id="reservation-search-start" type="time" value="08:00"></label><label>تا ساعت<input id="reservation-search-end" type="time" value="23:00"></label></div></details><p id="reservation-slots-status" role="status" aria-live="polite"></p><div id="reservation-slots" class="reservation-seats"></div></fieldset>
      <label id="reservation-quantity-label">تعداد مهمان یا بلیت<input id="reservation-quantity" type="number" min="1" max="100" value="1" required><small id="reservation-quantity-help"></small></label>
      <fieldset id="reservation-seating" hidden><legend>صندلی‌های آزاد را انتخاب کن</legend><div id="reservation-seats" class="reservation-seats"></div><p id="reservation-seat-summary" aria-live="polite"></p></fieldset>
      <fieldset id="reservation-contest" hidden><legend>ثبت‌نام مسابقه کتاب‌خوانی</legend>
      <label>سن شرکت‌کننده<input id="reservation-age" type="number" min="1" max="120" inputmode="numeric" placeholder="مثلاً ۱۴"></label>
      <p id="reservation-age-group" role="status" aria-live="polite"></p>
      <label class="booking-consent"><input id="reservation-contest-consent" type="checkbox"><span>قوانین مسابقه و گروه سنی را خوانده‌ام و صحت سن اعلام‌شده را تأیید می‌کنم.</span></label></fieldset>
      <fieldset id="reservation-venue-details" hidden><legend>جزئیات برنامه</legend>
      <label>نوع برنامه<select id="reservation-event-kind"><option value="">انتخاب کنید</option><option value="تولد">جشن تولد</option><option value="اردو">اردو</option><option value="اداره یا سازمان">اداره یا سازمان</option><option value="دورهمی خانوادگی">دورهمی خانوادگی</option><option value="مراسم خصوصی">مراسم خصوصی</option><option value="سایر">سایر</option></select></label>
      <label>نام هماهنگ‌کننده<input id="reservation-contact-name" maxlength="120" autocomplete="name" placeholder="اگر غیر از خودتان است"></label>
      <label>شمارهٔ هماهنگی<input id="reservation-contact-phone" maxlength="30" inputmode="tel" dir="ltr" placeholder="۰۹…"></label>
      <label>توضیح کوتاه<textarea id="reservation-venue-note" maxlength="300" rows="2" placeholder="مثلاً کیک و پذیرایی، تعداد میز، نیاز به بلندگو"></textarea></label>
      <p class="small muted">این اطلاعات فقط برای هماهنگی برنامه به مسئول مرکز نشان داده می‌شود و در فاکتور اثری ندارد.</p></fieldset>
      </section><section class="booking-stage booking-review"><h2>خلاصهٔ رزرو</h2><p id="reservation-estimate" aria-live="polite"></p>
      <label class="booking-consent"><input id="reservation-consent" type="checkbox" required><span>زمان، خدمت و مبلغ برآوردی را بررسی کردم. ثبت درخواست به‌تنهایی تأیید نهایی نیست.</span></label>
      <button type="submit" class="primary">ثبت درخواست رزرو</button></section></form>
      <section id="reservation-quiz-panel" class="reservation-panel quiz-panel" hidden aria-label="برگهٔ پاسخ مسابقه">
      <h2 id="reservation-quiz-title">برگهٔ پاسخ مسابقه</h2>
      <p id="reservation-quiz-status" role="status" aria-live="polite"></p>
      <div id="reservation-quiz-body"></div></section>
      <button id="reservation-reconcile" class="secondary" type="button" hidden>بررسی نتیجه عملیات قبلی</button>
      <button id="reservation-retry" class="secondary" type="button" hidden>تکرار امن همان عملیات با همان شناسه</button>
      <section id="reservation-contests-panel" class="reservation-panel contests-panel" hidden aria-label="کارنامهٔ مسابقات من">
      <h2>کارنامهٔ مسابقات من</h2>
      <p id="reservation-contests-status" role="status" aria-live="polite"></p>
      <div id="reservation-contests-body"></div></section>
      <section class="booking-tracking" aria-label="پیگیری رزرو"><button id="reservation-track" class="secondary" type="button">رزروها و بلیت‌های من</button>
      <button id="reservation-contests-open" class="secondary" type="button">کارنامهٔ مسابقات من</button>
      <label><input id="reservation-auto-track" type="checkbox"> پیگیری خودکار هر ۳۰ ثانیه تا وقتی این بخش باز است</label>
      <p id="reservation-tracking-status" role="status" aria-live="polite"></p>
      <div id="reservation-filters" hidden><label>جست‌وجو در رزروها<input id="reservation-filter-query" type="search" placeholder="کد پیگیری، فیلم، دستگاه یا کد بلیت" autocomplete="off"></label>
      <label>صافی وضعیت<select id="reservation-filter-status"><option value="all">همه</option><option value="awaiting">در انتظار پرداخت یا بررسی</option><option value="confirmed">قطعی</option><option value="closed">لغوشده، منقضی یا ردشده</option></select></label>
      <p id="reservation-filter-count" role="status" aria-live="polite"></p></div>
      <div id="reservation-list"></div></section></section>`;
  const node=id=>document.getElementById("reservation-"+id);
  const readProgram=async path=>{
    if(typeof jaheshPreviewRead==="function")return jaheshPreviewRead(path);
    const endpoint=await connectionEndpoint();
    if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw new Error();
    const response=await fetch(endpoint.slice(0,-8)+"/"+path,{credentials:"omit",redirect:"error",cache:"no-store",
      ...(typeof AbortSignal!=="undefined"&&typeof AbortSignal.timeout==="function"?{signal:AbortSignal.timeout(20000)}:{})});
    if(!response.ok)throw new Error();
    return response.json();
  };
  const programCacheKey=path=>"jahesh-cache-program-"+path.replace(/[^a-z0-9]+/gi,"-");
  const readProgramCache=path=>{try{const raw=localStorage.getItem(programCacheKey(path));if(!raw)return null;const parsed=JSON.parse(raw);if(parsed&&parsed.data&&typeof parsed.data==="object")return {at:Number(parsed.at)||0,data:parsed.data};return null;}catch{return null;}};
  const writeProgramCache=(path,data)=>{try{localStorage.setItem(programCacheKey(path),JSON.stringify({at:Date.now(),data}));}catch{}};
  const programCacheStamp=at=>{try{return at?new Intl.DateTimeFormat("fa-IR",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Tehran"}).format(new Date(at)):"";}catch{return "";}};
  const form=node("form"),status=node("status");
  let durationPolicySignature="";
  const enforceGamenetDuration=(reset=false)=>{
    const control=node("minutes");
    const kind=node("kind").value;
    const gamenet=kind==="gamenet";
    const venue=kind==="venue";
    const chosen=gamenet||venue?resource():null;
    const settings=catalog?.settings||{};
    if(venue){
      control.min=String(Number(chosen?.min_minutes)||60);
      control.max=String(Number(chosen?.max_minutes)||240);
      control.step="30";
    }else if(gamenet){
      control.min=String(Number(chosen?.min_minutes??chosen?.minimum_minutes)||Math.max(60,Number(settings.min_gamenet_minutes)||60));
      control.max=String(Number(chosen?.max_minutes)||Number(settings.max_gamenet_minutes)||240);
      control.step=String(Number(chosen?.duration_step||chosen?.package_minutes)||Number(settings.gamenet_duration_step)||30);
    }else{
      control.min="1";control.max="1440";control.step="1";
    }
    const preferred=venue?Math.min(Number(control.max),120)
      :gamenet?(Number(chosen?.default_minutes)||Number(settings.default_gamenet_minutes)||Number(control.min)):60;
    const snap=value=>{const step=Number(control.step)||1,low=Number(control.min),high=Number(control.max);
      return Math.max(low,Math.min(high,low+Math.round(((Number(value)||low)-low)/step)*step));};
    const signature=JSON.stringify([kind,chosen?.id,control.min,control.max,control.step,preferred]);
    if(reset&&signature!==durationPolicySignature){
      if(gamenet||venue)control.value=String(snap(preferred));
      durationPolicySignature=signature;
    }
    if(reset&&(!control.value||Number(control.value)<Number(control.min)||Number(control.value)>Number(control.max))){
      control.value=String((gamenet||venue)?snap(preferred):Math.max(Number(control.min),Math.min(Number(control.max),preferred)));
    }
    control.readOnly=false;
    node("duration-help").textContent=gamenet||venue?`شروع از ${number(control.min)} دقیقه؛ افزایش هر بار ${number(control.step)} دقیقه، تا ${number(control.max)} دقیقه.`:"مدت استفاده به دقیقه";
    node("duration-less").disabled=Number(control.value)<=Number(control.min);
    node("duration-more").disabled=Number(control.value)>=Number(control.max);
    control.classList.toggle("gamenet-duration",gamenet);
  };
  let guestPolicySignature="";
  const enforceMinGuests=(reset=false)=>{
    const control=node("quantity");
    const row=resource();
    const minimum=Math.max(1,Number(row?.min_guests)||1);
    const signature=JSON.stringify([node("kind").value,row?.id,minimum]);
    control.min=String(minimum);
    if(reset&&signature!==guestPolicySignature){
      if(Number(control.value||0)<minimum)control.value=String(minimum);
      guestPolicySignature=signature;
    }
    paintGuide();
  };
  const labels={gamenet:"بازیکده",venue:"کل بازیکده",cafe:"کافه",cinema:"سینما",study:"میز مطالعه",table:"میز مسابقه",contest:"مسابقات کتاب‌خوانی"};
  const openGuide=payload=>{if(window.jaheshGuide)window.jaheshGuide.open(payload);};
  const paintGuide=()=>{
    const box=node("guide");
    if(!box)return;
    box.replaceChildren();
    const row=resource();
    const known=row&&row.kind==="gamenet"&&window.jaheshGuide?.has("game",row.device_type,row.label);
    box.hidden=!known;
    if(!known)return;
    const button=document.createElement("button");
    button.type="button";
    button.textContent="این بازی چیست؟ خصوصیات و مزایا";
    button.onclick=()=>openGuide({kind:"game",key:row.device_type,label:row.label,
      price:row.kind==="gamenet"&&row.unit_price!=null
        ?number(row.unit_price)+" تومان "+((Number(row.unit_minutes)||60)===60?"در ساعت":`هر ${number(row.unit_minutes)} دقیقه`)
        :row.hourly_rate?number(row.hourly_rate)+" تومان در ساعت":""});
    const hint=document.createElement("small");
    hint.className="muted";
    hint.textContent="معرفی، خصوصیات و نکات بازی پیش از رزرو.";
    box.append(button,hint);
  };
  const guideLive={games:null,menu:null};
  const guideNorm=value=>String(value||"").trim().toLowerCase()
    .replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\u200c\u200e\u200f]/g,"").replace(/[-\s]+/g," ");
  const guideNumber=new Intl.NumberFormat("fa-IR");
  const guideToman=value=>guideNumber.format(Number(value))+" تومان";
  const guideGamePrice=item=>{
    const program=guideLive.games;
    if(!program)return null;
    const art=window.jaheshGameArt;
    const tariffs=(program.tariffs||[]).filter(tariff=>{
      const key=art?art.kind(tariff.device_type):String(tariff.device_type||"");
      return key===item.key||(art&&art.guessKind(tariff.name)===item.key);
    });
    if(!tariffs.length)return "";
    const amounts=tariffs.map(tariff=>{
      const tiers=Object.values(tariff.minute_bands?.player_prices||{}).map(Number).filter(Number.isFinite);
      if(tiers.length)return Math.min(...tiers);
      return Number(tariff.unit_minutes===60?tariff.hourly:tariff.unit_price)||0;
    }).filter(value=>value>0);
    if(!amounts.length)return "";
    return "از "+guideToman(Math.min(...amounts));
  };
  const guideMenuPrice=item=>{
    const program=guideLive.menu;
    if(!program)return null;
    const found=(program.menu||[]).find(row=>guideNorm(row.name)===guideNorm(item.key)||
      guideNorm(row.name)===guideNorm(item.title));
    if(!found)return "";
    return guideToman(found.price);
  };
  const paintGuideIndex=(force)=>{
    const gamesBox=node("guide-games"),menusBox=node("guide-menus");
    if(!gamesBox||!menusBox||!window.jaheshGuide)return;
    if(gamesBox.dataset.painted&&!force)return;
    const fill=(box,kind,items,priceOf)=>{
      box.replaceChildren();
      for(const item of items||[]){
        const chip=document.createElement("button");
        chip.type="button";
        chip.textContent=item.title||item.key;
        const price=priceOf?priceOf(item):null;
        if(price){
          chip.dataset.price=price;
          chip.title="برای دیدن معرفی، خصوصیات و آموزش بزن";
          chip.onclick=()=>openGuide({kind,key:item.key,label:item.title||item.key,price});
        }else{
          if(price==="")chip.classList.add("is-off");
          if(price==="")chip.title="فعلاً در مرکز ارائه نمی‌شود";
          chip.onclick=()=>openGuide({kind,key:item.key,label:item.title||item.key});
        }
        box.append(chip);
      }
    };
    fill(gamesBox,"game",window.jaheshGuide.games?.(),guideGamePrice);
    fill(menusBox,"menu",window.jaheshGuide.menus?.(),guideMenuPrice);
    gamesBox.dataset.painted="1";
  };
  const bookingThemes={
    gamenet:["game","دستگاه و مدت بازی را انتخاب کن؛ زمان‌های قابل درخواست را از مرکز بگیر.","دستگاه"],
    venue:["game","کل بازیکده را برای تولد، اردو یا دورهمی گروهی رزرو کن؛ نرخ بر حسب کل فضا یا هر نفر محاسبه می‌شود.","سالن کامل بازیکده"],
    cinema:["film","اکران دلخواهت را پیدا کن و سانس و در صورت شماره‌دار بودن سالن، صندلی را انتخاب کن.","فیلم و سانس"],
    cafe:["cafe","میز یا فضای دورهمی، مدت استفاده و تعداد مهمان‌ها را مشخص کن.","میز یا فضای دورهمی"],
    study:["space","میز مطالعه، روز و مدت استفاده را انتخاب کن؛ تداخل با رزروهای دیگر هنگام ثبت بررسی می‌شود.","میز مطالعه"],
    contest:["book","مسابقهٔ باز را انتخاب کن، سن شرکت‌کننده را وارد کن و ثبت‌نام را برای تأیید اپراتور بفرست.","مسابقه کتاب‌خوانی"]
  };
  const paintTheme=kind=>{
    const [icon,intro,caption]=bookingThemes[kind]||["calendar","بازی، فیلم یا یک دورهمی؟ از همین‌جا شروع کن.","گزینهٔ رزرو"];
    container.dataset.bookingTheme=kind||"hub";
    node("hero-icon").setAttribute("href","#"+icon);
    node("intro").textContent=intro;
    node("resource-caption").textContent=caption;
    const serviceKinds={games:"gamenet",venue:"venue",space:"study",contests:"contest"};
    container.querySelectorAll("[data-booking-service]").forEach(button=>button.setAttribute("aria-pressed",String((serviceKinds[button.dataset.bookingService]||button.dataset.bookingService)===kind)));
  };
  container.querySelectorAll("[data-booking-service]").forEach(button=>button.onclick=()=>document.dispatchEvent(new CustomEvent("jahesh-booking-service",{detail:{key:button.dataset.bookingService,trigger:button}})));
  let sectionKind=null;
  let preferredDevice=null;
  const number=value=>new Intl.NumberFormat("fa-IR").format(value);
  const money=value=>number(value)+" تومان";
  const registration=document.createElement("form");
  registration.className="reservation-panel";
  registration.hidden=true;
  registration.innerHTML=`<h2>ورود و ادامه رزرو</h2><p>اگر قبلاً عضو مرکز هستی، پرونده خودت را همین‌جا با مشخصات و کد تأیید همراه متصل کن؛ نیازی به حضور اپراتور نیست.</p>
    <button id="reservation-member-mode" type="button" class="secondary">قبلاً عضو هستم؛ اتصال خودکار</button>
    <button id="reservation-new-mode" type="button" class="secondary" hidden>اولین مراجعه؛ ثبت‌نام جدید</button>
    <fieldset id="reservation-register-new"><legend>مشخصات عضو جدید</legend>
    <label>نام<input name="first_name" autocomplete="given-name" maxlength="80" required></label>
    <label>نام خانوادگی<input name="last_name" autocomplete="family-name" maxlength="80" required></label>
    <label>نام پدر<input name="father_name" maxlength="100" required></label>
    <label>شماره همراه<input name="phone" type="tel" inputmode="numeric" maxlength="11" required></label>
    <label><input name="consent" type="checkbox" required> ذخیره مشخصات برای رزرو و بررسی رسید توسط مرکز را می‌پذیرم. شماره همراه هنوز تأیید پیامکی نمی‌شود.</label></fieldset>
    <fieldset id="reservation-register-member" hidden disabled><legend>اتصال پرونده قبلی</legend>
    <label>کد ملی<input name="member_national_id" inputmode="numeric" minlength="10" maxlength="10" required autocomplete="off"></label>
    <label>همراه ثبت‌شده در پرونده<input name="member_phone" type="tel" inputmode="numeric" maxlength="20" required autocomplete="tel"></label>
    <label><input name="member_consent" type="checkbox" required> تطبیق مشخصات و دریافت کد تأیید همراه خودم را می‌پذیرم.</label></fieldset>
    <fieldset id="reservation-register-proof" hidden disabled><legend>تأیید همراه</legend>
    <label>کد تأیید شش‌رقمی<input name="member_code" inputmode="numeric" minlength="6" maxlength="6" required autocomplete="one-time-code"></label></fieldset>
    <button id="reservation-member-edit" type="button" class="secondary" hidden>اصلاح مشخصات / دریافت کد تازه</button>
    <button id="reservation-register-submit" type="submit" class="primary">ثبت‌نام و ادامه رزرو</button>`;
  container.insertBefore(registration,container.querySelector(".reservation-panel"));
  let catalog=null,busy=false,pending=null,listRevision=0,resumeBooking=false;
  let receiptForms=new Map(),autoTimer=null,autoDelay=30000,hasList=false,viewActive=container.hidden===false;
  const stopAuto=()=>{if(autoTimer!==null)clearTimeout(autoTimer);autoTimer=null;};
  const editingReservation=()=>node("list").contains?.(document.activeElement)||form.contains?.(document.activeElement);
  const canAuto=()=>node("auto-track").checked&&hasList&&viewActive&&!document.hidden&&(typeof navigator==="undefined"||navigator.onLine!==false);
  const scheduleAuto=()=>{
    stopAuto();if(!canAuto())return;
    autoTimer=setTimeout(async()=>{
      autoTimer=null;if(!canAuto())return;
      if(busy||pending||editingReservation()){scheduleAuto();return;}
      await node("track").onclick({automatic:true});
    },autoDelay);
  };
  const invalidateList=()=>{listRevision++;hasList=false;autoDelay=30000;stopAuto();receiptForms.clear();clearTicketUrls();node("list").replaceChildren();node("tracking-status").textContent="";node("filters").hidden=true;node("filter-count").textContent="";node("filter-query").value="";node("filter-status").value="all";};
  node("auto-track").addEventListener("change",()=>{autoDelay=30000;scheduleAuto();});
  document.addEventListener("visibilitychange",scheduleAuto);
  window.addEventListener?.("offline",stopAuto);
  window.addEventListener?.("online",scheduleAuto);
  document.addEventListener("jahesh-view-changed",event=>{viewActive=event.detail?.view==="booking";if(viewActive)paintGuideIndex();scheduleAuto();});
  let memberMode=false,memberChallenge="";
  const memberStep=()=>{
    for(const [name,enabled] of [["new",!memberMode],["member",memberMode&&!memberChallenge],["proof",memberMode&&Boolean(memberChallenge)]]){
      node("register-"+name).hidden=!enabled;node("register-"+name).disabled=!enabled;
    }
    node("member-mode").hidden=memberMode;node("new-mode").hidden=!memberMode;
    node("member-edit").hidden=!memberChallenge;
    node("register-submit").textContent=memberMode?(memberChallenge?"تأیید و ادامه همان رزرو":"بررسی مشخصات و دریافت کد"):"ثبت‌نام و ادامه رزرو";
  };
  node("member-mode").onclick=()=>{if(busy)return;memberMode=true;memberChallenge="";memberStep();};
  node("new-mode").onclick=()=>{if(busy)return;memberMode=false;memberChallenge="";memberStep();};
  node("member-edit").onclick=()=>{if(busy)return;memberChallenge="";registration.elements.namedItem("member_code").value="";memberStep();};
  const selectedSeats=new Set();
  const query=typeof URLSearchParams!=="undefined"?new URLSearchParams(window.location?.search||""):null;
  let selectedShowId=query?.get("show")||null;
  const initialKind={cinema:"cinema",games:"gamenet",gamenet:"gamenet",cafe:"cafe",space:"study",study:"study",
    venue:"venue",contests:"contest",contest:"contest",events:"contest"}[query?.get("section")];
  if(initialKind){sectionKind=initialKind;node("kind").value=initialKind;node("kind").parentElement.hidden=true;document.getElementById("booking-title").textContent=labels[initialKind];paintTheme(initialKind);node("load").hidden=initialKind==="cinema";}
  node("share-group").hidden=!sectionKind;
  const message=text=>{status.textContent=text;};
  const alertMessage=text=>{
    message(text);
    try{status.scrollIntoView?.({behavior:"smooth",block:"center"});}catch{}
    try{window.JaheshExperience?.toast?.(text,{icon:"⚠"});}catch{}
  };
  const blockedMessage=()=>alertMessage(pending
    ?"عملیات قبلی هنوز نامعلوم است؛ ابتدا «بررسی نتیجه عملیات قبلی» یا «تکرار امن همان عملیات» را بزن."
    :"عملیات قبلی در حال انجام است؛ چند لحظه صبر کن و دوباره تلاش کن.");
  const draftKey="jahesh-reservation-draft";
  const draftStore=()=>{try{if(typeof localStorage!=="undefined")return localStorage;if(typeof window!=="undefined"&&window.localStorage)return window.localStorage;}catch{}return null;};
  const draftFields=["kind","resource","date","time","minutes","quantity","age","event-kind","contact-name","contact-phone","venue-note"];
  const saveDraft=()=>{
    if(!catalog||form.hidden)return;
    const data={savedAt:Date.now()};
    for(const name of draftFields){const field=node(name);if(field&&typeof field.value==="string"&&field.value)data[name]=field.value;}
    data.audienceConsent=Boolean(node("audience-consent")?.checked);
    data.contestConsent=Boolean(node("contest-consent")?.checked);
    try{draftStore()?.setItem(draftKey,JSON.stringify(data));}catch{}
  };
  const clearDraft=()=>{try{draftStore()?.removeItem(draftKey);}catch{}};
  const restoreDraft=()=>{
    let data=null;
    try{const raw=draftStore()?.getItem(draftKey);data=raw?JSON.parse(raw):null;}catch{}
    if(!data||typeof data!=="object")return false;
    if(!Number.isFinite(data.savedAt)||Date.now()-data.savedAt>24*3600000){clearDraft();return false;}
    if(typeof data.kind==="string"&&data.kind!==node("kind").value){
      if(sectionKind&&data.kind!==sectionKind)return false;
      const options=node("kind").options;
      const known=!options||Array.from(options).some(option=>option.value===data.kind);
      if(!known){clearDraft();return false;}
      node("kind").value=data.kind;selectResources();
    }
    for(const name of draftFields){
      if(name==="kind")continue;
      const field=node(name);if(!field||typeof data[name]!=="string")continue;
      field.value=data[name];
    }
    if(typeof data.audienceConsent==="boolean")node("audience-consent").checked=data.audienceConsent;
    if(typeof data.contestConsent==="boolean")node("contest-consent").checked=data.contestConsent;
    enforceGamenetDuration(true);enforceMinGuests(true);selectSeats();estimate();
    return true;
  };
  form.addEventListener("change",saveDraft);
  form.addEventListener("input",saveDraft);
  const reveal=()=>{const target=registration.hidden?status:registration;target.scrollIntoView?.({behavior:"smooth",block:"start"});if(registration.hidden)status.focus?.({preventScroll:true});};
  const selectStep=selected=>{container.classList.toggle("booking-selected",selected);node("back").hidden=!selected;node("load").hidden=selected||!sectionKind||sectionKind==="cinema";};
  node("back").onclick=()=>{if(busy||pending)return;selectedShowId=null;selectStep(false);registration.hidden=true;form.hidden=true;message("فیلم و سانس دلخواهت را انتخاب کن.");};
  document.addEventListener("jahesh-program-open",()=>{if(!busy&&!pending)selectStep(false);});
  document.addEventListener("jahesh-before-service-change",event=>{if(busy||pending||libraryBusy){event.preventDefault();message("ابتدا نتیجه عملیات قبلی را پیگیری کن.");}});
  document.addEventListener("jahesh-booking-section",event=>{
    if(busy||pending){blockedMessage();return;}
    sectionKind=event.detail.kind;node("kind").value=sectionKind||"gamenet";
    node("game-program").hidden=sectionKind!=="gamenet"&&sectionKind!=="venue";
    if(sectionKind==="gamenet"||sectionKind==="venue")loadGameProgram();
    node("cafe-program").hidden=sectionKind!=="cafe";
    if(sectionKind==="cafe")loadCafeProgram();
    const showGamesGuide=sectionKind==="gamenet"||sectionKind==="venue";
    const showCafeGuide=sectionKind==="cafe";
    const guideBox=node("guide-index");
    if(guideBox){
      guideBox.hidden=!(showGamesGuide||showCafeGuide);
      if(guideBox.hidden)guideBox.open=false;
      const guideSummary=node("guide-summary");
      if(guideSummary)guideSummary.textContent=showCafeGuide?"راهنمای منوی کافه":"راهنمای بازی‌ها و دستگاه‌های بازیکده";
      const gamesWrap=node("guide-games-wrap"),menusWrap=node("guide-menus-wrap");
      if(gamesWrap)gamesWrap.hidden=!showGamesGuide;
      if(menusWrap)menusWrap.hidden=!showCafeGuide;
    }
    const contestsOpenBtn=node("contests-open");
    if(contestsOpenBtn)contestsOpenBtn.hidden=Boolean(sectionKind)&&sectionKind!=="contest";
    paintTheme(sectionKind);
    node("kind").parentElement.hidden=true;
    node("share-group").hidden=!sectionKind;
    node("share-group-status").textContent="";
    document.getElementById("booking-title").textContent=event.detail.title;
    selectedShowId=null;resumeBooking=false;selectedSeats.clear();form.hidden=true;registration.hidden=true;
    registration.querySelector("h2").textContent="ورود و ادامه رزرو";
    invalidateList();selectStep(false);
    contestsPanel.hidden=true;contestsBody.replaceChildren();contestsStatus.textContent="";
    node("load").textContent=sectionKind?(sectionKind==="contest"?"دیدن مسابقات باز و ثبت‌نام":sectionKind==="study"?"انتخاب میز مطالعه و زمان":"انتخاب زمان و رزرو "+labels[sectionKind]):"انتخاب خدمت و رزرو جدید";
    node("track").textContent=sectionKind?"پیگیری رزروها و بلیت‌های من در "+labels[sectionKind]:event.detail.tracking?"به‌روزرسانی همهٔ رزروها و بلیت‌های من":"رزروها و بلیت‌های من";
    node("kind").parentElement.hidden=Boolean(sectionKind);
    if(event.detail.tracking){message("رسید و وضعیت پرداخت هر رزرو را در همان کارت ببین؛ ثبت رسید، تأیید پرداخت نیست.");node("track").onclick();return;}
    message(sectionKind==="cinema"?"فیلم و سانس دلخواه را انتخاب کن.":sectionKind==="contest"?"مسابقهٔ باز را انتخاب کن و سن شرکت‌کننده را وارد کن.":sectionKind==="study"?"میز مطالعه و زمان دلخواه را انتخاب کن.":sectionKind?"برای دیدن گزینه‌ها، رزرو جدید را شروع کن.":"یکی از بخش‌ها را انتخاب کن.");
  });
  document.addEventListener("jahesh-guide-book",event=>{
    if(busy||pending)return;
    const detail=event.detail||{};
    preferredDevice=detail.kind==="cafe"?null:(detail.key||null);
    document.dispatchEvent(new CustomEvent("jahesh-booking-service",
      {detail:{key:detail.kind==="cafe"?"cafe":"games"}}));
    if(detail.kind==="cafe")message("میز یا فضای کافه را انتخاب کن؛ منو و قیمت‌ها در بخش «برنامه و منوی کافه» همین صفحه است.");
    else message("دستگاه دلخواه را انتخاب کن؛ زمان‌های آزاد را از دکمهٔ «نمایش زمان‌های قابل درخواست» ببین.");
  });
  document.addEventListener("jahesh-guide-ask",event=>{
    const prompt=(event.detail||{}).prompt;
    if(!prompt)return;
    try{window.JaheshHost?.open?.();}catch{}
    try{window.JaheshMemberAssistant?.ask?.(prompt);}catch{}
  });
  const identity=()=>{
    if(window.JaheshPublic)return window.JaheshPublic.identity();
    const raw=window.Eitaa?.WebApp?.initData;
    if(!raw)throw new Error("صفحه را از داخل برنامک ایتا باز کن؛ ورود امضاشده لازم است.");
    return raw;
  };
  const hasSession=()=>window.JaheshPublic
    ?window.JaheshPublic.hasSession?.()===true
    :Boolean(window.Eitaa?.WebApp?.initData);
  const call=async(path,payload={})=>{
    if(window.JaheshPublic)return window.JaheshPublic.call("/reservations/"+path,payload);
    const raw=identity(),endpoint=await connectionEndpoint();
    if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw new Error("نشانی امن مرکز در دسترس نیست.");
    let response;
    try{
      response=await fetch(endpoint.slice(0,-8)+"/reservations/"+path,{method:"POST",credentials:"omit",redirect:"error",cache:"no-store",
        headers:{"Content-Type":"application/json"},body:JSON.stringify({init_data:raw,...payload}),
        ...(typeof AbortSignal!=="undefined"&&AbortSignal.timeout?{signal:AbortSignal.timeout(20000)}:{})});
    }catch{throw Object.assign(new Error("ارتباط قطع شد؛ نتیجه را بررسی کن. دوباره پرداخت نکن."),{unknown:true});}
    let data;
    try{data=await response.json();}catch{throw Object.assign(new Error("پاسخ مرکز قابل بررسی نیست؛ ابتدا استعلام بگیر."),{unknown:true});}
    if(!response.ok)throw Object.assign(new Error(response.status===404?"رزرو واقعی هنوز روی درگاه مرکز فعال نشده است.":data.message||"درخواست پذیرفته نشد."),{unknown:response.status>=500,status:response.status});
    return data;
  };
  const reportUsage=(kind,key="")=>{try{window.JaheshPublic?.reportUsage?.(kind,key);}catch{}};
  const cafeCall=async(path,payload={})=>{
    if(window.JaheshPublic)return window.JaheshPublic.call("/cafe/"+path,payload);
    const raw=identity(),endpoint=await connectionEndpoint();
    if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw new Error("نشانی امن مرکز در دسترس نیست.");
    let response;
    try{
      response=await fetch(endpoint.slice(0,-8)+"/cafe/"+path,{method:"POST",credentials:"omit",redirect:"error",cache:"no-store",
        headers:{"Content-Type":"application/json"},body:JSON.stringify({init_data:raw,...payload}),
        ...(typeof AbortSignal!=="undefined"&&AbortSignal.timeout?{signal:AbortSignal.timeout(20000)}:{})});
    }catch{throw Object.assign(new Error("ارتباط قطع شد؛ نتیجه را بررسی کن. دوباره پرداخت نکن."),{unknown:true});}
    let data;
    try{data=await response.json();}catch{throw Object.assign(new Error("پاسخ مرکز قابل بررسی نیست؛ ابتدا استعلام بگیر."),{unknown:true});}
    if(!response.ok)throw Object.assign(new Error(data.message||"درخواست پذیرفته نشد."),{unknown:response.status>=500,status:response.status});
    return data;
  };
  const date=value=>new Intl.DateTimeFormat("fa-IR",{dateStyle:"medium",timeStyle:"short",timeZone:catalog?.timezone||"Asia/Tehran"}).format(new Date(value));
  const reminderCall=async(payload={})=>{
    if(window.JaheshPublic)return window.JaheshPublic.call("/reminders",payload);
    const raw=identity(),endpoint=await connectionEndpoint();
    if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw new Error("نشانی امن مرکز در دسترس نیست.");
    let response;
    try{
      response=await fetch(endpoint.slice(0,-8)+"/reminders",{method:"POST",credentials:"omit",redirect:"error",cache:"no-store",
        headers:{"Content-Type":"application/json"},body:JSON.stringify({init_data:raw,...payload}),
        ...(typeof AbortSignal!=="undefined"&&AbortSignal.timeout?{signal:AbortSignal.timeout(20000)}:{})});
    }catch{throw Object.assign(new Error("ارتباط قطع شد؛ ثبت یادآوری را دوباره بررسی کن."),{unknown:true});}
    let data;
    try{data=await response.json();}catch{throw Object.assign(new Error("پاسخ مرکز قابل بررسی نیست؛ دوباره تلاش کن."),{unknown:true});}
    if(!response.ok)throw Object.assign(new Error(data.message||"ثبت یادآوری پذیرفته نشد."),{unknown:response.status>=500,status:response.status});
    return data;
  };
  const libraryDate=value=>{
    const raw=String(value||"");
    const normalized=raw.replace(/[۰-۹]/g,digit=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
    const parts=normalized.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if(!parts)return raw;
    if(Number(parts[1])<1700)return parts.slice(1).map(part=>new Intl.NumberFormat("fa-IR",{useGrouping:false}).format(Number(part))).join("/");
    const parsed=new Date(normalized+"T12:00:00Z");
    return Number.isFinite(parsed.getTime())?new Intl.DateTimeFormat("fa-IR",{dateStyle:"medium",timeZone:"UTC"}).format(parsed):raw;
  };
  const icsText=value=>String(value||"").replace(/\\/g,"\\\\").replace(/[;,]/g,match=>"\\"+match).replace(/\r?\n/g,"\\n");
  const loanDueCalendarHref=loan=>{
    const raw=String(loan.due_date||"").replace(/[۰-۹]/g,digit=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
    const parts=raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if(!parts||Number(parts[1])<1700)return "";
    const year=Number(parts[1]),month=Number(parts[2]),dayNumber=Number(parts[3]);
    const day=new Date(Date.UTC(year,month-1,dayNumber));
    if(!Number.isFinite(day.getTime())||day.getUTCMonth()!==month-1)return "";
    const start=day.toISOString().slice(0,10).replace(/-/g,"");
    const end=new Date(day.getTime()+86400000).toISOString().slice(0,10).replace(/-/g,"");
    const uid="jahesh-loan-"+String(loan.barcode||loan.book||"book").replace(/[^A-Za-z0-9_-]/g,"")+"-"+start+"@jahesh";
    const stamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");
    const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Jahesh//Library//FA","CALSCALE:GREGORIAN","BEGIN:VEVENT",
      "UID:"+uid,"DTSTAMP:"+stamp,"DTSTART;VALUE=DATE:"+start,"DTEND;VALUE=DATE:"+end,
      "SUMMARY:"+icsText("سررسید بازگشت کتاب: "+(loan.book||"کتاب")),
      "DESCRIPTION:"+icsText("آخرین مهلت بازگشت این کتاب به کتابخانه شهدای محمودآباد."),
      "BEGIN:VALARM","TRIGGER:-P1D","ACTION:DISPLAY","DESCRIPTION:"+icsText("یادآوری بازگشت کتاب"),"END:VALARM",
      "END:VEVENT","END:VCALENDAR"];
    return "data:text/calendar;charset=utf-8,"+encodeURIComponent(lines.join("\r\n"));
  };
  const resource=()=>catalog?.resources.find(row=>row.kind===node("kind").value&&String(row.id)===node("resource").value);
  let availabilityRevision=0;
  node("availability").insertAdjacentHTML("afterbegin",'<label><input id="reservation-audience-consent" type="checkbox"> اگر پرونده من بانو است، با حضور در سانس آقایان برای همین رزرو رضایت دارم.</label>');
  node("audience-consent").addEventListener("change",()=>{availabilityRevision++;node("slots").replaceChildren();node("slots-status").textContent="شرایط حضور تغییر کرد؛ زمان‌های مجاز را دوباره بررسی کن.";});
  let gameConsentVisible=true;
  let gameProgramLoaded=false;
  const paintGameProgram=program=>{
    const status=node("program-status"),details=node("program-details");
    const add=(parent,tag,text,className)=>{
      const element=document.createElement(tag);element.textContent=text;if(className)element.className=className;parent.append(element);return element;
    };
    details.replaceChildren();
    status.textContent=program.published?"":"برنامهٔ بازیکده فعلاً منتشر نشده است.";
    if(!program.published)return;
    gameProgramLoaded=true;
    guideLive.games=program;
    paintGuideIndex(true);
      const consent=node("audience-consent");
      gameConsentVisible=program.allow_female_in_male&&program.windows.some(window=>window.audience==="male");
      if(consent.parentElement)consent.parentElement.hidden=sectionKind!=="gamenet"||!gameConsentVisible;
      if(!gameConsentVisible&&consent.checked){consent.checked=false;consent.dispatchEvent(new Event("change"));}
      const days=["دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه","شنبه","یکشنبه"];
      const groups={all:"دختران و پسران",female:"دختران",male:"پسران"};
      const digits=new Intl.NumberFormat("fa-IR"), price=value=>digits.format(value)+" تومان";
      const clock=value=>value.slice(0,5).replace(/[0-9]/g,digit=>"۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
      const art=window.jaheshGameArt||{icon:()=>"",tone:()=>"#a5264d",label:value=>String(value||""),kind:value=>"other"};
      const todayWeekday=(new Date().getDay()+6)%7;
      const sectionTitle=(parent,iconName,text)=>{
        const head=add(parent,"h3","","program-block-title");
        head.insertAdjacentHTML("afterbegin",art.icon(iconName,"program-block-icon"));
        const span=document.createElement("span");span.textContent=text;head.append(span);
        return head;
      };

      const schedule=add(details,"section","","program-block");
      sectionTitle(schedule,"clock","سانس‌های هفتگی");
      add(schedule,"p",program.windows.length
        ?`${digits.format(program.windows.length)} سانس در هفته؛ ساعت‌ها به وقت مرکز است.`
        :"هنوز سانسی برای این هفته ثبت نشده است.","tariff-note");
      const dayGrid=add(schedule,"div","","session-days");
      for(const day of [5,6,0,1,2,3,4]){
        const windows=program.windows.filter(window=>window.weekday===day).sort((first,second)=>first.starts.localeCompare(second.starts));
        const card=add(dayGrid,"article","","session-day"+(day===todayWeekday?" is-today":"")+(windows.length?"":" is-empty"));
        const head=add(card,"header","","session-day-head");
        add(head,"span",days[day],"session-day-name");
        const meta=add(head,"span","","session-day-meta");
        if(day===todayWeekday)add(meta,"span","امروز","session-day-today");
        add(meta,"span",windows.length?`${digits.format(windows.length)} سانس`:"بدون سانس","session-day-count");
        const pills=add(card,"div","","session-pills");
        if(!windows.length){
          add(pills,"p",day===4&&program.friday_private?"فقط درخواست اختصاصی":(program.restricted?"سانس عادی ندارد":"ساعتی اعلام نشده"),"session-empty");
          continue;
        }
        for(const window of windows){
          const pill=add(pills,"div","","session-pill");
          pill.dataset.audience=window.audience||"all";
          const times=add(pill,"span","","session-times");
          add(times,"b",clock(window.starts));
          add(times,"span","تا","session-dash");
          add(times,"b",clock(window.ends));
          add(pill,"em",groups[window.audience]||groups.all,"session-audience");
          if(window.title)add(pill,"small",window.title,"session-title");
        }
      }
      if(program.friday_note)add(schedule,"p","جمعه: "+program.friday_note,"tariff-note");
      if(program.friday_private){
        const actions=add(schedule,"div","","program-actions");
        const button=add(actions,"button","درخواست اختصاصی کل بازیکده برای جمعه");
        button.type="button";button.className="secondary";
        button.onclick=()=>document.dispatchEvent(new CustomEvent("jahesh-private-friday-request"));
        add(schedule,"p","زمان و هزینه با مرکز هماهنگ می‌شود؛ ثبت درخواست به معنی تأیید یا پرداخت نیست.","tariff-note");
      }

      const tariffsBlock=add(details,"section","","program-block");
      sectionTitle(tariffsBlock,"tag","تعرفه‌ها و قیمت‌ها");
      if(!program.tariffs.length&&!program.menu?.length)add(tariffsBlock,"p","هنوز تعرفه فعالی اعلام نشده است.","tariff-note");
      else add(tariffsBlock,"p","قیمت‌ها از میز مرکز می‌آید و هر لحظه به‌روز می‌شود؛ مبلغ نهایی رزرو اینترنتی را در مرحله مرور می‌بینی.","tariff-note");
      const grid=add(tariffsBlock,"div","","tariff-grid");
      const tariffCard=options=>{
        const card=add(grid,"article","","tariff-card");
        card.dataset.kind=art.kind(options.kind);
        card.setAttribute("style","--kind-tone:"+art.tone(options.kind));
        const artBox=add(card,"div","","tariff-art"+(options.label?"":" tariff-art-mini"));
        artBox.insertAdjacentHTML("afterbegin",art.icon(options.kind));
        if(options.label)add(artBox,"span",options.label,"tariff-kind");
        const body=add(card,"div","","tariff-body");
        const head=add(body,"div","","tariff-head");
        add(head,"strong",options.name,"tariff-name");
        if(options.badge)add(head,"span",options.badge,"tariff-badge");
        const priceRow=add(body,"div","","tariff-price-row");
        add(priceRow,"span",options.price,"tariff-price");
        if(options.unit)add(priceRow,"span",options.unit,"tariff-unit");
        if(options.guide&&window.jaheshGuide?.has(options.guide.kind,options.guide.key,options.guide.label)){
          const detail=document.createElement("button");
          detail.type="button";detail.className="tariff-detail";
          detail.textContent=options.guide.kind==="menu"?"این نوشیدنی چیست؟":"معرفی، خصوصیات و مزایا";
          detail.onclick=event=>{event.stopPropagation();openGuide(options.guide);};
          body.append(detail);
        }
        return {card,body};
      };
      for(const item of program.menu||[]){
        const menuPrice=item.maximum==null?price(item.price):digits.format(item.price)+" تا "+price(item.maximum);
        tariffCard({kind:"menu",label:art.label("menu"),name:item.name,badge:"بوفه",
          price:menuPrice,unit:item.unit||"",
          guide:{kind:"menu",key:item.name,label:item.name,price:menuPrice}});
      }
      for(const tariff of program.tariffs){
        const kind=tariff.device_type;
        const tierTable=tariff.minute_bands?.player_prices||{};
        const tierCounts=Object.keys(tierTable).map(Number).filter(Number.isFinite).sort((first,second)=>first-second);
        const tierPrices=tierCounts.map(count=>Number(tierTable[String(count)])).filter(Number.isFinite);
        const tiered=tierPrices.length>0;
        const tariffPrice=tiered?`${price(Math.min(...tierPrices))} تا ${price(Math.max(...tierPrices))}`:tariff.unit_minutes===60?price(tariff.hourly):price(tariff.unit_price);
        const unitText=tariff.unit_minutes===60?"هر ساعت":`هر ${digits.format(tariff.unit_minutes)} دقیقه`;
        const {body}=tariffCard({kind,label:art.label(kind),name:tariff.name,
          badge:tiered?"پلکانی بر اساس تعداد نفر":tariff.player_count===null?"تعرفهٔ عمومی":digits.format(tariff.player_count)+" نفره",
          price:tariffPrice,
          unit:unitText+(tiered?" · بر اساس تعداد نفر":""),
          guide:{kind:"game",key:kind,label:`${tariff.name} ${art.label(kind)}`,price:tariffPrice}});
        const chips=add(body,"ul","","tariff-chips");
        add(chips,"li",art.label(kind));
        add(chips,"li","حداقل "+digits.format(tariff.minimum_minutes)+" دقیقه");
        if(tariff.package_minutes)add(chips,"li","بستهٔ "+digits.format(tariff.package_minutes)+" دقیقه‌ای: "+price(tariff.package_price));
        if(tiered){
          const tierMore=add(body,"details","","tariff-more");
          add(tierMore,"summary","قیمت هر تعداد نفر");
          const tierList=add(tierMore,"ul","","tariff-band-list");
          for(const count of tierCounts)
            add(tierList,"li",`${digits.format(count)} نفر: ${price(tierTable[String(count)])} ${tariff.unit_minutes===60?"در ساعت":`هر ${digits.format(tariff.unit_minutes)} دقیقه`}`);
          const extra=Number(tariff.minute_bands?.extra_player_price||0);
          if(extra)add(tierList,"li",`هر نفر اضافه: ${price(extra)} ${tariff.unit_minutes===60?"در ساعت":`هر ${digits.format(tariff.unit_minutes)} دقیقه`}`);
        }
        const bands=[];
        for(const [scope,label] of Object.entries({hourly:"ساعتی",package:"بسته",paused:"توقف"}))
          for(const band of tariff.minute_bands?.[scope]||[])
            bands.push(`${label}: ${digits.format(band.from_minute)} تا ${digits.format(band.to_minute)} دقیقه ← ${digits.format(band.billable_minutes)} دقیقه محاسبه`);
        if(bands.length){
          const more=add(body,"details","","tariff-more");
          add(more,"summary","جزئیات محاسبه دقیقه");
          const list=add(more,"ul","","tariff-band-list");
          for(const text of bands)add(list,"li",text);
        }
      }
    const close=add(details,"button","بستن سانس‌ها و تعرفه‌ها","secondary program-close");
    close.type="button";close.onclick=()=>node("program-toggle").click();
  };
  const loadGameProgram=async()=>{
    const refresh=node("program-refresh"),status=node("program-status");
    if(refresh.disabled)return;
    refresh.disabled=true;
    const cached=readProgramCache("gamenet/program");
    if(cached&&!gameProgramLoaded){
      try{
        paintGameProgram(cached.data);
        if(gameProgramLoaded){const stamp=programCacheStamp(cached.at);status.textContent="نمایش نسخهٔ ذخیره‌شده"+(stamp?" ("+stamp+")":"")+"؛ در حال به‌روزرسانی…";}
      }catch{}
    }
    if(!gameProgramLoaded)status.textContent="در حال دریافت برنامه و تعرفه‌های مرکز…";
    try{
      const program=await readProgram("gamenet/program");
      writeProgramCache("gamenet/program",program);
      paintGameProgram(program);
    }catch{
      if(!gameProgramLoaded)status.textContent="دریافت برنامه و تعرفه ممکن نشد؛ «به‌روزرسانی برنامه و تعرفه» را بزن.";
      else status.textContent="اتصال برقرار نشد؛ نسخهٔ ذخیره‌شده نمایش داده می‌شود.";
    }
    finally{refresh.disabled=false;refresh.hidden=false;}
  };
  node("program-refresh").onclick=loadGameProgram;
  node("program-toggle").onclick=()=>{
    const details=node("program-details"),toggle=node("program-toggle");
    const open=details.hidden;
    details.hidden=!open;
    toggle.setAttribute("aria-expanded",String(open));
    toggle.textContent=open?"پنهان‌کردن سانس‌ها و تعرفه‌ها":"دیدن سانس‌ها و تعرفه‌ها";
    if(open&&!gameProgramLoaded)void loadGameProgram();
  };
  if(initialKind==="gamenet"||initialKind==="venue"){node("game-program").hidden=false;}
  let cafeProgramLoaded=false;
  const cafeCart=new Map();
  let cafeCartNote="",cafeCartBusy=false,cafeOrderKey="",cafeOrdersBusy=false;
  const cafeCartNumber=value=>new Intl.NumberFormat("fa-IR").format(Number(value)||0);
  const renderCafeCart=finalMessage=>{
    const box=node("cafe-cart");
    if(!box)return;
    box.replaceChildren();
    const add=(parent,tag,text,className)=>{
      const element=document.createElement(tag);
      if(text!==undefined&&text!==null)element.textContent=text;
      if(className)element.className=className;
      parent.append(element);return element;
    };
    if(!cafeCart.size){
      if(finalMessage){box.hidden=false;add(box,"p",finalMessage,"cafe-cart-status");}
      else box.hidden=true;
      return;
    }
    box.hidden=false;
    add(box,"h3","سفارش آنلاین کافه","program-block-title");
    const list=add(box,"ul","","cafe-cart-list");
    let total=0;
    for(const [id,row] of cafeCart){
      total+=row.price*row.quantity;
      const line=add(list,"li","","cafe-cart-item");
      add(line,"span",row.name+" × "+cafeCartNumber(row.quantity),"cafe-cart-name");
      add(line,"span",cafeCartNumber(row.price*row.quantity)+" تومان","cafe-cart-price");
      const remove=add(line,"button","حذف","secondary small");remove.type="button";
      remove.onclick=()=>{if(cafeCartBusy)return;cafeCart.delete(id);renderCafeCart();};
    }
    add(box,"p","جمع: "+cafeCartNumber(total)+" تومان","cafe-cart-total");
    const noteField=document.createElement("textarea");
    noteField.maxLength=300;noteField.placeholder="توضیح کوتاه (اختیاری)";noteField.value=cafeCartNote||"";
    noteField.oninput=()=>{cafeCartNote=noteField.value;};
    const noteLabel=add(box,"label","توضیح سفارش (اختیاری)");noteLabel.append(noteField);
    const consent=document.createElement("input");consent.type="checkbox";
    const consentLabel=add(box,"label","");
    consentLabel.append(consent);
    consentLabel.append(document.createTextNode("ثبت سفارش را تأیید می‌کنم؛ پرداخت و تحویل در کافه انجام می‌شود."));
    const submit=add(box,"button","ثبت سفارش کافه","primary");submit.type="button";
    const status=add(box,"p","","cafe-cart-status");status.setAttribute("role","status");
    submit.onclick=async()=>{
      if(cafeCartBusy)return;
      if(!consent.checked){status.textContent="ابتدا ثبت سفارش را تأیید کن.";return;}
      if(!hasSession()){status.textContent="برای ثبت سفارش ابتدا وارد حساب شو.";return;}
      cafeCartBusy=true;submit.disabled=true;status.textContent="در حال ثبت سفارش…";
      try{
        if(!cafeOrderKey)cafeOrderKey=crypto.randomUUID();
        const result=await cafeCall("order",{
          request_key:cafeOrderKey,
          items:[...cafeCart].map(([id,row])=>({product_id:Number(id),quantity:row.quantity})),
          note:cafeCartNote||"",confirm_submission:true});
        cafeCart.clear();cafeOrderKey="";cafeCartNote="";
        renderCafeCart(result.message||"سفارش ثبت شد؛ برای پرداخت و تحویل به کافه مراجعه کنید.");
        void loadCafeOrders();
      }catch(error){
        status.textContent=error.message||"ثبت سفارش ممکن نشد؛ دوباره تلاش کن.";
        submit.disabled=false;
      }finally{cafeCartBusy=false;}
    };
  };
  const renderCafeOrders=items=>{
    const box=node("cafe-orders");
    if(!box)return;
    box.replaceChildren();
    box.hidden=false;
    const add=(parent,tag,text,className)=>{
      const element=document.createElement(tag);
      if(text!==undefined&&text!==null)element.textContent=text;
      if(className)element.className=className;
      parent.append(element);return element;
    };
    if(!items.length){add(box,"p","هنوز سفارش آنلاین کافه‌ای ثبت نکرده‌اید.","cafe-cart-status");return;}
    add(box,"h3","سفارش‌های آنلاین من","program-block-title");
    for(const order of items){
      const card=add(box,"article","","cafe-order-card");
      add(card,"strong","سفارش #"+cafeCartNumber(order.id)+" · "+(order.status_label||order.status));
      for(const item of order.items||[])add(card,"p",item.name+" × "+cafeCartNumber(item.quantity)+" · "+cafeCartNumber(item.line_total)+" تومان");
      add(card,"p","جمع: "+cafeCartNumber(order.total)+" تومان");
      if(order.expires_at)add(card,"p","مهلت نگه‌داری: "+date(order.expires_at),"small muted");
      if(order.cancellable){
        const cancel=add(card,"button","لغو سفارش","secondary small");cancel.type="button";
        let armed=false;
        cancel.onclick=async()=>{
          if(cafeOrdersBusy)return;
          if(!armed){armed=true;cancel.textContent="تأیید نهایی لغو";return;}
          cafeOrdersBusy=true;cancel.disabled=true;
          try{await cafeCall("orders/"+order.id+"/cancel",{});await loadCafeOrders(true);}
          catch(error){add(card,"p",error.message||"لغو سفارش ممکن نشد.","cafe-cart-status");cancel.disabled=false;armed=false;cancel.textContent="لغو سفارش";}
          finally{cafeOrdersBusy=false;}
        };
      }
    }
  };
  const loadCafeOrders=async(force=false)=>{
    if(cafeOrdersBusy&&!force)return;
    if(!hasSession()){
      node("cafe-orders").hidden=false;node("cafe-orders").textContent="برای دیدن سفارش‌ها ابتدا وارد حساب شوید.";return;
    }
    cafeOrdersBusy=true;
    try{const result=await cafeCall("orders",{});renderCafeOrders(result.items||[]);}
    catch(error){node("cafe-orders").hidden=false;node("cafe-orders").textContent=error.message||"دریافت سفارش‌ها ممکن نشد.";}
    finally{cafeOrdersBusy=false;}
  };
  node("cafe-orders-button").onclick=()=>loadCafeOrders();
  const paintCafeProgram=program=>{
    const status=node("cafe-status"),details=node("cafe-details");
    const add=(parent,tag,text,className)=>{
      const element=document.createElement(tag);element.textContent=text;if(className)element.className=className;parent.append(element);return element;
    };
    details.replaceChildren();
    status.textContent=program.published?"":"برنامه و منوی کافه فعلاً منتشر نشده است.";
    if(!program.published)return;
    cafeProgramLoaded=true;
    guideLive.menu=program;
    paintGuideIndex(true);
      const digits=new Intl.NumberFormat("fa-IR"),hours=new Intl.NumberFormat("fa-IR",{minimumIntegerDigits:2,useGrouping:false});
      const clock=value=>hours.format(Number(value.slice(0,2)))+":"+hours.format(Number(value.slice(3,5)));
      const days=["دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه","شنبه","یکشنبه"];
      const groups={all:"عمومی",female:"ویژه بانوان",male:"ویژه آقایان"};
      const cafeArt=window.jaheshGameArt||{icon:()=>"",tone:()=>"#a5264d",label:value=>String(value||""),kind:value=>"other"};
      const todayWeekday=(new Date().getDay()+6)%7;
      const cafeBlock=add(details,"section","","program-block");
      const cafeHead=add(cafeBlock,"h3","","program-block-title");
      cafeHead.insertAdjacentHTML("afterbegin",cafeArt.icon("clock","program-block-icon"));
      const cafeSpan=document.createElement("span");cafeSpan.textContent="ساعت‌بندی هفتگی";cafeHead.append(cafeSpan);
      if(!program.enabled)add(cafeBlock,"p","ساعت‌بندی کافه هنوز اعلام نشده است.","tariff-note");
      else{
        const dayGrid=add(cafeBlock,"div","","session-days");
        for(const day of [5,6,0,1,2,3,4]){
          const windows=program.windows.filter(window=>window.weekday===day).sort((first,second)=>first.starts.localeCompare(second.starts));
          const card=add(dayGrid,"article","","session-day"+(day===todayWeekday?" is-today":"")+(windows.length?"":" is-empty"));
          const head=add(card,"header","","session-day-head");
          add(head,"span",days[day],"session-day-name");
          const meta=add(head,"span","","session-day-meta");
          if(day===todayWeekday)add(meta,"span","امروز","session-day-today");
          add(meta,"span",windows.length?`${digits.format(windows.length)} بازه`:"تعطیل","session-day-count");
          const pills=add(card,"div","","session-pills");
          if(!windows.length){add(pills,"p","تعطیل","session-empty");continue;}
          for(const window of windows){
            const pill=add(pills,"div","","session-pill");
            pill.dataset.audience=window.audience||"all";
            const times=add(pill,"span","","session-times");
            add(times,"b",clock(window.starts));
            add(times,"span","تا","session-dash");
            add(times,"b",clock(window.ends));
            add(pill,"em",groups[window.audience]||groups.all,"session-audience");
            if(window.title)add(pill,"small",window.title,"session-title");
          }
        }
      }
      const menuBlock=add(details,"section","","program-block");
      const menuHead=add(menuBlock,"h3","","program-block-title");
      menuHead.insertAdjacentHTML("afterbegin",cafeArt.icon("menu","program-block-icon"));
      const menuSpan=document.createElement("span");menuSpan.textContent="منو و قیمت‌ها";menuHead.append(menuSpan);
      if(!program.menu.length)add(menuBlock,"p","هنوز موردی در منو ثبت نشده است.","tariff-note");
      const categories=new Map();
      for(const item of program.menu){
        if(!categories.has(item.category)){
          add(menuBlock,"h4",item.category,"tariff-group-title");
          categories.set(item.category,add(menuBlock,"div","","tariff-grid"));
        }
        const card=add(categories.get(item.category),"article","","tariff-card"+(item.available?"":" tariff-unavailable"));
        card.dataset.kind="menu";card.setAttribute("style","--kind-tone:"+cafeArt.tone("menu"));
        const artBox=add(card,"div","","tariff-art tariff-art-mini");
        artBox.insertAdjacentHTML("afterbegin",cafeArt.icon("menu"));
        const body=add(card,"div","","tariff-body");
        add(body,"strong",item.name,"tariff-name");
        const priceRow=add(body,"div","","tariff-price-row");
        add(priceRow,"span",digits.format(item.price)+" تومان","tariff-price");
        add(body,"small",item.available?"موجود":"فعلاً ناموجود","tariff-chip"+(item.available?"":" is-out"));
        if(item.available&&Number.isInteger(item.id)&&item.id>0){
          const row=add(body,"div","","cafe-order-row");
          const qty=document.createElement("input");qty.type="number";qty.min="1";qty.max="20";qty.value="1";
          qty.className="cafe-order-qty";qty.setAttribute("aria-label","تعداد "+item.name);
          const addButton=document.createElement("button");addButton.type="button";
          addButton.className="secondary small";addButton.textContent="افزودن به سفارش";
          addButton.onclick=()=>{
            const count=Math.max(1,Math.min(20,Math.floor(Number(qty.value)||1)));
            const previous=cafeCart.get(item.id);
            cafeCart.set(item.id,{name:item.name,price:Number(item.price)||0,
              quantity:Math.min(20,(previous?.quantity||0)+count)});
            renderCafeCart();
          };
          row.append(qty,addButton);body.append(row);
        }
        if(window.jaheshGuide?.has("menu",item.name,item.name)){
          const detail=document.createElement("button");
          detail.type="button";detail.className="tariff-detail";
          detail.textContent="این نوشیدنی چیست؟";
          detail.onclick=event=>{event.stopPropagation();
            openGuide({kind:"menu",key:item.name,label:item.name,price:digits.format(item.price)+" تومان"});};
          body.append(detail);
        }
      }
    const close=add(details,"button","بستن منو و قیمت‌ها","secondary program-close");
    close.type="button";close.onclick=()=>node("cafe-toggle").click();
    renderCafeCart();
  };
  const loadCafeProgram=async()=>{
    const refresh=node("cafe-refresh"),status=node("cafe-status");
    if(refresh.disabled)return;
    refresh.disabled=true;
    const cached=readProgramCache("cafe/program");
    if(cached&&!cafeProgramLoaded){
      try{
        paintCafeProgram(cached.data);
        if(cafeProgramLoaded){const stamp=programCacheStamp(cached.at);status.textContent="نمایش نسخهٔ ذخیره‌شده"+(stamp?" ("+stamp+")":"")+"؛ در حال به‌روزرسانی…";}
      }catch{}
    }
    if(!cafeProgramLoaded)status.textContent="در حال دریافت برنامه و منو…";
    try{
      const program=await readProgram("cafe/program");
      writeProgramCache("cafe/program",program);
      paintCafeProgram(program);
    }catch{
      if(!cafeProgramLoaded)status.textContent="دریافت برنامه و منوی کافه ممکن نشد؛ «به‌روزرسانی برنامه و منو» را بزن.";
      else status.textContent="اتصال برقرار نشد؛ نسخهٔ ذخیره‌شده نمایش داده می‌شود.";
    }
    finally{refresh.disabled=false;refresh.hidden=false;}
  };
  node("cafe-refresh").onclick=loadCafeProgram;
  node("cafe-toggle").onclick=()=>{
    const details=node("cafe-details"),toggle=node("cafe-toggle");
    const open=details.hidden;
    details.hidden=!open;
    toggle.setAttribute("aria-expanded",String(open));
    toggle.textContent=open?"پنهان‌کردن منو و قیمت‌ها":"دیدن منو و قیمت‌ها";
    if(open&&!cafeProgramLoaded)void loadCafeProgram();
  };
  document.addEventListener("jahesh-cafe-menu-open",()=>{
    const details=node("cafe-details"),toggle=node("cafe-toggle");
    if(!details||!toggle||!details.hidden)return;
    toggle.click();
    details.scrollIntoView?.({behavior:"smooth",block:"start"});
  });
  if(initialKind==="cafe"){node("cafe-program").hidden=false;}
  const clearAvailability=()=>{
    availabilityRevision++;node("slots").replaceChildren();node("slots-status").textContent="روز و مدت را مشخص کن و «نمایش زمان‌ها» را بزن.";
    const kind=resource()?.kind;
    node("availability").hidden=!["gamenet","cafe","study","table"].includes(kind);
    const consentLabel=node("audience-consent").parentElement;
    if(consentLabel)consentLabel.hidden=kind!=="gamenet"||!gameConsentVisible;
  };
  node("search").onclick=async()=>{
    const kind=resource()?.kind;
    if(busy||pending||!["gamenet","cafe","study","table"].includes(kind))return;
    if(!node("date").value||!Number.isInteger(Number(node("minutes").value))||Number(node("minutes").value)<1){node("slots-status").textContent="روز و مدت معتبر را انتخاب کن.";return;}
    const revision=++availabilityRevision;
    const availability={kind,...(["cafe","venue","table"].includes(kind)?{quantity:Number(node("quantity").value)}:{}),resource_id:resource().id,local_date:node("date").value,minutes:Number(node("minutes").value),window_start:node("search-start").value,window_end:node("search-end").value,audience_consent:kind==="gamenet"&&node("audience-consent").checked};
    node("search").disabled=true;node("slots").replaceChildren();node("slots-status").textContent="در حال بررسی زمان‌ها…";
    try{
      const result=await call("availability",{availability});
      if(revision!==availabilityRevision)return;
      if(!Array.isArray(result.items))throw new Error("پاسخ زمان‌های قابل درخواست معتبر نیست.");
      node("slots-status").textContent=(result.items.length?"زمان را انتخاب کن. ":"زمان مجازی پیدا نشد؛ برنامه سانس‌ها، بازه جست‌وجو یا مدت را بررسی کن. ")+(result.items.some(slot=>slot.waitlist)?"زمان‌های نشان‌دار «فهرست انتظار» تکمیل‌اند و بدون پرداخت فوری ثبت می‌شوند. ":"")+(result.live_session_notice||"")+" "+(result.notice||"");
      node("slots").replaceChildren(...result.items.map(slot=>{
        const button=document.createElement("button");button.type="button";button.className="secondary";
        const faLength=value=>new Intl.NumberFormat("fa-IR",{minimumIntegerDigits:2,useGrouping:false}).format(value);
        const queueLabel=slot.waitlist&&Number(slot.waitlist_queue)>0?" ("+number(slot.waitlist_queue)+" نفر جلوتر)":"";
        const freeLabel=slot.waitlist&&slot.waitlist_free_at?" · آزادشدن ≈ "+slot.waitlist_free_at:"";
        button.textContent=faLength(Number(slot.local_time.slice(0,2)))+":"+faLength(Number(slot.local_time.slice(3)))+(slot.waitlist?" · فهرست انتظار"+queueLabel:"");
        button.setAttribute("aria-pressed",String(slot.local_time===node("time").value));
        button.dataset.slotTime=slot.local_time;
        if(slot.waitlist){button.dataset.slotWaitlist="true";button.dataset.slotQueue=String(Number(slot.waitlist_queue)||0);button.dataset.slotFree=slot.waitlist_free_at||"";button.classList.add("is-waitlist");button.title="ظرفیت تکمیل؛ این زمان در فهرست انتظار ثبت می‌شود."+queueLabel+freeLabel;}
        button.onclick=()=>{if(busy||pending||revision!==availabilityRevision)return;node("time").value=slot.local_time;estimate();node("slots-status").textContent="ساعت "+button.textContent+" انتخاب شد؛ "+(slot.waitlist?"این زمان تکمیل است و بدون پرداخت فوری در فهرست انتظار ثبت می‌شود."+queueLabel+freeLabel:"برای نگه‌داشتن زمان، رزرو را ثبت کن.");};
        return button;
      }));
    }catch(error){if(revision===availabilityRevision)node("slots-status").textContent=error.message;}
    finally{node("search").disabled=false;}
  };
  const sync=()=>{
    form.querySelectorAll("input,select,button").forEach(control=>{control.disabled=busy||Boolean(pending)||control.dataset.seatUnavailable==="true";});
    node("load").disabled=busy;
    node("track").disabled=busy||Boolean(pending);
    node("reconcile").hidden=!pending;node("retry").hidden=!pending;
    node("reconcile").disabled=busy;node("retry").disabled=busy;
    container.querySelectorAll("[data-reservation-action]").forEach(button=>{button.disabled=busy||Boolean(pending);});
  };
  const contestAgeHint=row=>{
    if(!node("age").value)return "سن را وارد کن تا گروه سنی مشخص شود.";
    const age=Number(node("age").value);
    const group=(row.age_groups||[]).find(item=>Number(item.minimum)<=age&&age<=Number(item.maximum));
    return group?"گروه سنی: "+group.name:"این سن در گروه‌های سنی این مسابقه نیست؛ سن را بررسی کن.";
  };
  const estimate=()=>{
    enforceGamenetDuration();
    const row=resource();node("consent").checked=false;
    node("slots").querySelectorAll("[data-slot-time]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.slotTime===node("time").value)));
    const kind=node("kind").value;
    const timed=["gamenet","study","cafe","venue","table"].includes(kind);
    const contest=kind==="contest";
    node("contest").hidden=!contest;
    node("venue-details").hidden=kind!=="venue";
    node("age").required=contest;
    node("contest-consent").required=contest;
    node("window").hidden=!timed;
    node("quantity-label").hidden=contest||kind==="study";
    node("quantity").required=!contest&&kind!=="study";
    node("seating").hidden=contest||row?.seat_mode!=="numbered";
    for(const key of ["date","time","minutes"])node(key).required=timed;
    if(!timed){node("minutes").step="any";node("minutes").min="";node("minutes").max="";}
    if(!row){
      node("age-group").textContent="";
      if(node("quantity-help"))node("quantity-help").textContent="";
      node("estimate").textContent=kind==="cafe"
        ? "هنوز میز یا سالنی برای رزرو آنلاین کافه تعریف نشده است؛ برای رزرو با مرکز تماس بگیر یا بعداً دوباره سر بزن."
        : kind==="venue"
        ? "هنوز رزرو کل بازیکده فعال نشده است؛ برای هماهنگی تولد یا دورهمی گروهی با مرکز تماس بگیر."
        : kind==="study"
        ? "هنوز میز مطالعه‌ای برای رزرو آنلاین تعریف نشده است؛ برای هماهنگی با مرکز تماس بگیر."
        : kind==="table"
        ? "هنوز میز مسابقه‌ای برای رزرو آنلاین تعریف نشده است؛ برای هماهنگی با مرکز تماس بگیر."
        : kind==="contest"
        ? "در حال حاضر مسابقهٔ کتاب‌خوانی باز برای ثبت‌نام وجود ندارد؛ خبر مسابقهٔ بعدی را از کانال مرکز بگیر."
        : "گزینه‌ای برای این بخش عرضه نشده است؛ با مرکز تماس بگیر.";
      return;
    }
    if(contest){
      node("age-group").textContent=contestAgeHint(row);
      const groups=(row.age_groups||[]).map(item=>item.name+" ("+number(item.minimum)+" تا "+number(item.maximum)+")").join(" · ");
      node("estimate").textContent=row.label+"\n"+
        "مهلت ثبت‌نام: "+date(row.registration_ends_at)+"\n"+
        (groups?"گروه‌های سنی: "+groups+"\n":"")+
        (row.books?.length?"کتاب‌های مسابقه: "+row.books.join("، ")+"\n":"")+
        (row.remaining==null?"ظرفیت: بدون سقف اعلام‌شده":"ظرفیت باقی‌مانده: "+number(row.remaining)+" نفر")+"\n"+
        (row.joined?"شما قبلاً در این مسابقه ثبت‌نام کرده‌اید؛ برگهٔ پاسخ در پایین همین صفحه قابل مشاهده است.":"ثبت‌نام رایگان است و پس از تأیید اپراتور قطعی می‌شود.");
      return;
    }
    node("seat-summary").textContent="انتخاب شده: "+number(selectedSeats.size)+" از "+number(node("quantity").value)+" صندلی";
    const quantityText=node("quantity-label").firstChild;
    if(quantityText&&quantityText.nodeType===3)quantityText.textContent=kind==="cinema"?"تعداد بلیت":kind==="gamenet"||kind==="venue"||kind==="table"?"تعداد نفر":"تعداد مهمان یا بلیت";
    if(timed&&kind!=="gamenet"){
      node("minutes").min=row.min_minutes||1;node("minutes").max=row.max_minutes||1440;node("minutes").step=row.step_minutes||1;
    }
    if(["study","table"].includes(kind)){
      const control=node("minutes");
      if(!control.value||Number(control.value)<Number(control.min)||Number(control.value)>Number(control.max))
        control.value=String(row.default_minutes||row.min_minutes||60);
      if(!node("date").value)
        node("date").value=new Intl.DateTimeFormat("en-CA",{timeZone:catalog?.timezone||"Asia/Tehran",
          year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    }
    node("quantity").max=kind==="cafe"||kind==="gamenet"||kind==="venue"||kind==="table"?(row.capacity||(kind==="gamenet"?4:catalog.settings.max_cinema_quantity)):catalog.settings.max_cinema_quantity;
    node("quantity").min=String(Math.max(1,Number(row.min_guests)||1));
    const capacity=Number(node("quantity").max)||0;
    const quantityHelp=node("quantity-help");
    if(quantityHelp){
      const floor=Number(row.min_minutes)||0;
      const spaceHint=capacity?"ظرفیت این فضا تا "+number(capacity)+" نفر است"+(floor?" و کف رزرو "+number(floor)+" دقیقه":"")+".":"";
      quantityHelp.textContent=contest||kind==="study"?""
        :kind==="venue"||kind==="cafe"?spaceHint
        :kind==="table"?(capacity?"این میز تا "+number(capacity)+" نفر را می‌پذیرد.":"")
        :kind==="gamenet"?(capacity?"این جایگاه تا "+number(capacity)+" نفر را می‌پذیرد.":"")
        :capacity?"تا "+number(capacity)+" بلیت در هر درخواست.":"";
    }
    const players=Math.max(1,Number(node("quantity").value)||1);
    const tierTable=row.player_prices||{},tierCounts=Object.keys(tierTable).map(Number).filter(Number.isFinite).sort((first,second)=>first-second);
    const unitMinutes=kind==="gamenet"?(Number(row.unit_minutes)||60):60;
    const unitLabel=unitMinutes===60?"در ساعت":"هر "+number(unitMinutes)+" دقیقه";
    const tierRate=kind!=="gamenet"||!tierCounts.length?(kind==="gamenet"?Number(row.unit_price??row.hourly_rate):row.hourly_rate):(()=>{
      const exact=tierTable[String(players)];
      if(exact!==undefined)return Number(exact);
      const lower=tierCounts.filter(count=>count<players).pop();
      return lower!==undefined?Number(tierTable[String(lower)])+Number(row.extra_player_price||0)*(players-lower):Number(tierTable[String(tierCounts[0])]);
    })();
    const perPerson=(kind==="venue"||kind==="cafe")&&row.pricing_mode==="per_person";
    const total=kind==="gamenet"?Math.round(tierRate*Number(node("minutes").value)/unitMinutes)
      :kind==="table"?0
      :timed?Math.ceil(row.hourly_rate*Number(node("minutes").value)/60)*(perPerson?players:1)
      :row.price*Number(node("quantity").value);
    const mode=row.payment_mode||catalog.settings[kind+"_payment_mode"];
    const percent=mode==="full"?100:row.deposit_percent??catalog.settings[kind+"_deposit_percent"];
    const due=mode==="none"?0:Math.ceil(total*percent/100);
    const balance=mode==="none"?0:Math.max(0,total-due);
    const waitlist=kind==="cinema"&&Number(row.remaining)<=0&&row.waitlist_enabled;
    const waitlistChip=timed?[...node("slots").querySelectorAll("[data-slot-time]")].find(button=>button.dataset.slotTime===node("time").value&&button.dataset.slotWaitlist==="true"):null;
    const slotWaitlist=Boolean(waitlistChip);
    const slotQueue=waitlistChip&&Number(waitlistChip.dataset.slotQueue)>0?" · جایگاه شما در صف: "+number(waitlistChip.dataset.slotQueue):"";
    const slotFree=waitlistChip&&waitlistChip.dataset.slotFree?" · تخمین آزادشدن: "+waitlistChip.dataset.slotFree:"";
    const schedule=timed?[libraryDate(node("date").value),node("time").value,number(node("minutes").value)+" دقیقه"].filter(Boolean).join(" · ")
      :(kind==="cinema"?"سانس: ":"")+date(row.starts_at)+" · "+(waitlist?"ظرفیت تکمیل؛ ثبت در فهرست انتظار":number(row.remaining)+" ظرفیت باقی‌مانده");
    node("estimate").textContent=row.label+"\n"+schedule+"\n"+
      (kind==="cinema"?"هر بلیت: "+number(row.price)+" تومان · "+number(players)+" بلیت\n":"")+
      "برآورد کل: "+number(total)+" تومان\n"+(mode==="none"?"بدون پیش‌پرداخت":mode==="deposit"&&percent>0&&percent<100?"پرداخت کامل (پیشنهادی): "+number(total)+" تومان · یا بیعانه: "+number(due)+" تومان":"پرداخت لازم: "+number(due)+" تومان")+
      (kind==="gamenet"?"\nنرخ برای "+number(players)+" نفر: "+number(tierRate)+" تومان "+unitLabel:"")+
      (kind==="gamenet"?"\nتعرفه تقویمی یا شرایط مرکز ممکن است برآورد را تغییر دهد؛ مبلغ ثبت‌شده مرکز ملاک است.":"")+
      (kind==="cafe"?(perPerson?"\nنرخ برای هر نفر محاسبه شده است؛ مبلغ بالا ضربدر تعداد مهمان شده است.":"\nنرخ برای کل میز یا سالن است، نه هر نفر. تعداد مهمان فقط برای بررسی ظرفیت است."):"")+
      (kind==="venue"?(perPerson?"\nنرخ برای هر نفر محاسبه شده است؛ مبلغ بالا ضربدر تعداد نفر شده است.":"\nنرخ برای کل بازیکده است، نه هر نفر. تعداد نفر فقط برای بررسی ظرفیت است.")+"\nبیعانه هنگام رزرو و مانده هنگام حضور تسویه می‌شود.":"")+
      (kind==="venue"&&perPerson&&Number(node("quantity").value)<Number(row.min_guests||1)?
        `\nبرای رزرو گروهی حداقل ${number(row.min_guests)} نفر لازم است؛ برای تعداد کمتر تعرفهٔ «اجارهٔ کامل فضا» را انتخاب کن.`:"")+
      (mode==="deposit"&&percent>0&&percent<100?`\nپیشنهاد ما پرداخت کامل است: ${number(total)} تومان`:"")+
      ((kind==="venue"||kind==="cafe")&&mode==="deposit"&&percent>0&&percent<100?
        `\nبیعانهٔ ${number(percent)}٪ هنگام رزرو: ${number(due)} تومان\nماندهٔ قابل پرداخت هنگام حضور: ${number(balance)} تومان`:"")+
      (mode==="deposit"&&percent>0&&percent<100&&kind!=="venue"&&kind!=="cafe"?
        `\nیا اگر الان امکان پرداخت کامل نیست: بیعانهٔ ${number(percent)}٪ = ${number(due)} تومان هنگام رزرو، مانده ${number(balance)} تومان در محل`:"")+
      (kind==="study"?"\nتداخل این میز هنگام ثبت و تأیید بررسی می‌شود؛ تأیید نهایی با اپراتور است.":"")+
      (kind==="table"?"\nرزرو میز مسابقه بدون هزینه است؛ درخواست پس از تأیید اپراتور قطعی می‌شود.":"")+
      (waitlist?"\nظرفیت این سانس تکمیل است؛ درخواست شما در فهرست انتظار ثبت می‌شود و پرداخت فوری ندارد.":"")+
      (slotWaitlist?"\nاین زمان تکمیل است؛ درخواست شما بدون پرداخت فوری در فهرست انتظار ثبت می‌شود و اپراتور پس از آزادشدن جا آن را بررسی می‌کند."+slotQueue+slotFree+".":"");
  };
  const showArt=window.jaheshGameArt||{icon:()=>"",tone:()=>"#9d174d"};
  const paintShows=()=>{
    const grid=node("shows");if(!grid)return;
    for(const card of grid.querySelectorAll(".show-card"))card.classList.toggle("is-selected",card.dataset?.showId===node("resource").value);
  };
  const showTrailer=value=>{
    try{const address=new URL(String(value||""));if(address.protocol!=="http:"&&address.protocol!=="https:")return null;
      const link=document.createElement("a");link.href=address.href;link.target="_blank";link.rel="noopener noreferrer";
      link.referrerPolicy="no-referrer";link.className="show-trailer";link.textContent="تماشای تیزر فیلم ↗";
      link.addEventListener("click",event=>event.stopPropagation());return link;}catch{return null;}
  };
  const trailerVideo=value=>{
    try{const address=new URL(String(value||""));if(address.protocol!=="https:"||!address.hostname.includes(".")||address.username||address.password)return null;
      if(!/\.(mp4|webm|ogg|ogv|mov|m4v)$/i.test(address.pathname))return null;
      const video=document.createElement("video");video.className="show-trailer-video";video.controls=true;video.preload="none";video.playsInline=true;video.src=address.href;
      video.setAttribute("referrerpolicy","no-referrer");video.addEventListener("click",event=>event.stopPropagation());return video;}catch{return null;}
  };
  const renderShows=()=>{
    const grid=node("shows");if(!grid)return;
    const rows=(catalog?.resources||[]).filter(row=>row.kind==="cinema");
    const active=node("kind").value==="cinema";
    const label=node("resource").parentElement;
    if(label)label.hidden=active&&rows.length>0;
    grid.hidden=!active||!rows.length;
    if(!active||!rows.length){grid.replaceChildren();return;}
    const digits=new Intl.NumberFormat("fa-IR");
    const when=value=>value?new Intl.DateTimeFormat("fa-IR",{dateStyle:"medium",timeStyle:"short",timeZone:catalog?.timezone||"Asia/Tehran"}).format(new Date(value)):"";
    grid.replaceChildren(...rows.map(row=>{
      const card=document.createElement("button");
      card.type="button";card.className="show-card";card.dataset.showId=String(row.id);
      card.setAttribute("style","--kind-tone:"+showArt.tone("film"));
      if(String(row.id)===node("resource").value)card.classList.add("is-selected");
      const art=document.createElement("span");art.className="show-art";
      if(typeof row.poster==="string"&&(/^data:image\//.test(row.poster)||/^\/api\/public-center\/poster\//.test(row.poster))){
        const image=document.createElement("img");
        if(/^data:image\//.test(row.poster))image.src=row.poster;
        else if(typeof connectionEndpoint==="function"){connectionEndpoint().then(ep=>{if(ep&&ep.endsWith("/connect"))image.src=ep.slice(0,-8)+row.poster;}).catch(()=>{});}
        image.alt="";image.loading="lazy";image.decoding="async";art.append(image);
      }else art.insertAdjacentHTML("afterbegin",showArt.icon("film"));
      const body=document.createElement("span");body.className="show-body";
      const title=document.createElement("strong");title.className="show-title";title.textContent=row.label||"فیلم";body.append(title);
      const meta=document.createElement("small");meta.className="show-meta";meta.textContent=when(row.starts_at);body.append(meta);
      const chips=document.createElement("span");chips.className="show-chips";
      const price=document.createElement("span");price.className="show-chip";price.textContent=digits.format(row.price||0)+" تومان";chips.append(price);
      const seats=document.createElement("span");seats.className="show-chip";seats.textContent=row.seat_mode==="numbered"?"صندلی شماره‌دار":"ظرفیت آزاد";chips.append(seats);
      const waitlist=Number(row.remaining)<=0&&row.waitlist_enabled;
      const left=document.createElement("span");left.className="show-chip"+(Number(row.remaining)>0||waitlist?"":" is-out");
      left.textContent=Number(row.remaining)>0?digits.format(row.remaining)+" جای خالی":waitlist?"فهرست انتظار فعال":"تکمیل شده";chips.append(left);
      body.append(chips);
      if(typeof row.description==="string"&&row.description.trim()){
        const summary=document.createElement("span");summary.className="show-desc";summary.textContent=row.description.trim().slice(0,200);body.append(summary);
      }
      card.append(art,body);
      card.onclick=()=>{if(busy||pending)return;node("resource").value=String(row.id);selectSeats();estimate();paintShows();};
      const trailer=showTrailer(row.trailer_url);
      if(!trailer)return card;
      const item=document.createElement("div");item.className="show-item";item.append(card,trailer);
      const video=trailerVideo(row.trailer_url);if(video)item.append(video);
      return item;
    }));
  };
  const renderCafeTables=()=>{
    const grid=node("shows");if(!grid)return;
    if(node("kind").value!=="cafe")return;
    const rows=(catalog?.resources||[]).filter(row=>row.kind==="cafe");
    const label=node("resource").parentElement;
    if(label)label.hidden=rows.length>0;
    grid.hidden=!rows.length;
    if(!rows.length){grid.replaceChildren();return;}
    const digits=new Intl.NumberFormat("fa-IR");
    grid.replaceChildren(...rows.map(row=>{
      const card=document.createElement("button");
      card.type="button";card.className="show-card";card.dataset.showId=String(row.id);
      card.setAttribute("style","--kind-tone:"+showArt.tone("table"));
      if(String(row.id)===node("resource").value)card.classList.add("is-selected");
      const art=document.createElement("span");art.className="show-art";
      art.insertAdjacentHTML("afterbegin",showArt.icon("table"));
      const body=document.createElement("span");body.className="show-body";
      const title=document.createElement("strong");title.className="show-title";title.textContent=row.label||"میز کافه";body.append(title);
      const meta=document.createElement("small");meta.className="show-meta";
      meta.textContent="ظرفیت "+digits.format(row.capacity||0)+" نفر · "+
        digits.format(row.min_minutes||0)+" تا "+digits.format(row.max_minutes||0)+" دقیقه";
      body.append(meta);
      const chips=document.createElement("span");chips.className="show-chips";
      const price=document.createElement("span");price.className="show-chip";
      price.textContent=digits.format(row.hourly_rate||0)+" تومان / ساعت"+(row.pricing_mode==="per_person"?" برای هر نفر":"");chips.append(price);
      if(row.whole_space){const whole=document.createElement("span");whole.className="show-chip";
        whole.textContent="کل سالن";chips.append(whole);}
      const mode=document.createElement("span");mode.className="show-chip";
      mode.textContent=row.payment_mode==="none"?"بدون پیش‌پرداخت":
        row.payment_mode==="full"?"پرداخت کامل":"بیعانه "+digits.format(row.deposit_percent||0)+"٪";
      chips.append(mode);body.append(chips);card.append(art,body);
      card.onclick=()=>{if(busy||pending)return;node("resource").value=String(row.id);estimate();paintShows();maybeLoadQuiz();};
      return card;
    }));
  };
  const renderVenues=()=>{
    const grid=node("shows");if(!grid)return;
    if(node("kind").value!=="venue")return;
    const rows=(catalog?.resources||[]).filter(row=>row.kind==="venue");
    const label=node("resource").parentElement;
    if(label)label.hidden=rows.length>0;
    grid.hidden=false;
    if(!rows.length){
      const empty=document.createElement("p");
      empty.className="notice";
      empty.textContent="هنوز رزرو کل بازیکده تعریف نشده است؛ برای هماهنگی تولد، اردو یا برنامهٔ گروهی با مرکز تماس بگیرید.";
      grid.replaceChildren(empty);return;
    }
    const digits=new Intl.NumberFormat("fa-IR");
    grid.replaceChildren(...rows.map(row=>{
      const card=document.createElement("button");
      card.type="button";card.className="show-card";card.dataset.showId=String(row.id);
      card.setAttribute("style","--kind-tone:"+showArt.tone("game"));
      if(String(row.id)===node("resource").value)card.classList.add("is-selected");
      const art=document.createElement("span");art.className="show-art";
      art.insertAdjacentHTML("afterbegin",showArt.icon("game"));
      const body=document.createElement("span");body.className="show-body";
      const title=document.createElement("strong");title.className="show-title";title.textContent=row.label||"کل بازیکده";body.append(title);
      const meta=document.createElement("small");meta.className="show-meta";
      meta.textContent="ظرفیت "+digits.format(row.capacity||0)+" نفر · "+
        digits.format(row.min_minutes||0)+" تا "+digits.format(row.max_minutes||0)+" دقیقه";
      body.append(meta);
      const chips=document.createElement("span");chips.className="show-chips";
      const price=document.createElement("span");price.className="show-chip";
      price.textContent=digits.format(row.hourly_rate||0)+" تومان / ساعت"+(row.pricing_mode==="per_person"?" برای هر نفر":" برای کل فضا");
      chips.append(price);
      const mode=document.createElement("span");mode.className="show-chip";
      mode.textContent=row.payment_mode==="none"?"بدون پیش‌پرداخت":
        row.payment_mode==="full"?"پرداخت کامل":"بیعانه "+digits.format(row.deposit_percent||0)+"٪";
      chips.append(mode);body.append(chips);card.append(art,body);
      card.onclick=()=>{if(busy||pending)return;node("resource").value=String(row.id);enforceGamenetDuration(true);enforceMinGuests(true);estimate();paintShows();};
      return card;
    }));
  };
  const renderStudyDesks=()=>{
    const grid=node("shows");if(!grid)return;
    if(node("kind").value!=="study")return;
    const rows=(catalog?.resources||[]).filter(row=>row.kind==="study");
    const label=node("resource").parentElement;
    if(label)label.hidden=rows.length>0;
    grid.hidden=!rows.length;
    if(!rows.length){grid.replaceChildren();return;}
    const digits=new Intl.NumberFormat("fa-IR");
    grid.replaceChildren(...rows.map(row=>{
      const card=document.createElement("button");
      card.type="button";card.className="show-card";card.dataset.showId=String(row.id);
      card.setAttribute("style","--kind-tone:"+showArt.tone("desk"));
      if(String(row.id)===node("resource").value)card.classList.add("is-selected");
      const art=document.createElement("span");art.className="show-art";
      art.insertAdjacentHTML("afterbegin",showArt.icon("desk"));
      const body=document.createElement("span");body.className="show-body";
      const title=document.createElement("strong");title.className="show-title";title.textContent=row.label||"میز مطالعه";body.append(title);
      const meta=document.createElement("small");meta.className="show-meta";
      meta.textContent="ظرفیت "+digits.format(row.capacity||1)+" نفر · "+digits.format(row.min_minutes||0)+" تا "+digits.format(row.max_minutes||0)+" دقیقه";
      body.append(meta);
      const chips=document.createElement("span");chips.className="show-chips";
      const price=document.createElement("span");price.className="show-chip";
      price.textContent=row.hourly_rate?digits.format(row.hourly_rate)+" تومان / ساعت":"بدون هزینهٔ ساعتی";
      chips.append(price);
      const mode=document.createElement("span");mode.className="show-chip";
      mode.textContent=row.payment_mode==="none"?"بدون پیش‌پرداخت":row.payment_mode==="full"?"پرداخت کامل":"بیعانه "+digits.format(row.deposit_percent||0)+"٪";
      chips.append(mode);body.append(chips);card.append(art,body);
      card.onclick=()=>{if(busy||pending)return;node("resource").value=String(row.id);estimate();paintShows();};
      return card;
    }));
  };
  const renderContests=()=>{
    const grid=node("shows");if(!grid)return;
    if(node("kind").value!=="contest")return;
    const rows=(catalog?.resources||[]).filter(row=>row.kind==="contest");
    const label=node("resource").parentElement;
    if(label)label.hidden=rows.length>0;
    grid.hidden=!rows.length;
    if(!rows.length){grid.replaceChildren();return;}
    const digits=new Intl.NumberFormat("fa-IR");
    grid.replaceChildren(...rows.map(row=>{
      const card=document.createElement("button");
      card.type="button";card.className="show-card contest-card";card.dataset.showId=String(row.id);
      card.setAttribute("style","--kind-tone:"+showArt.tone("trophy"));
      if(String(row.id)===node("resource").value)card.classList.add("is-selected");
      const art=document.createElement("span");art.className="show-art contest-art";
      if(typeof row.poster==="string"&&/^data:image\//.test(row.poster)){
        const image=document.createElement("img");image.src=row.poster;image.alt="پوستر "+row.label;image.loading="lazy";image.decoding="async";art.append(image);
      }else art.insertAdjacentHTML("afterbegin",showArt.icon("trophy"));
      const body=document.createElement("span");body.className="show-body";
      const title=document.createElement("strong");title.className="show-title";title.textContent=row.label||"مسابقه کتاب‌خوانی";body.append(title);
      const meta=document.createElement("small");meta.className="show-meta";meta.textContent="مهلت ثبت‌نام: "+date(row.registration_ends_at);body.append(meta);
      const chips=document.createElement("span");chips.className="show-chips";
      for(const group of (row.age_groups||[]).slice(0,3)){
        const chip=document.createElement("span");chip.className="show-chip";chip.textContent=group.name;chips.append(chip);
      }
      const left=document.createElement("span");left.className="show-chip"+(row.joined||row.remaining===0?" is-out":"");
      left.textContent=row.joined?"ثبت‌نام کرده‌اید":row.remaining==null?"ثبت‌نام باز":row.remaining>0?digits.format(row.remaining)+" جای باقی":"ظرفیت تکمیل";
      chips.append(left);body.append(chips);
      if(row.description){const note=document.createElement("small");note.className="show-meta contest-note";note.textContent=row.description.slice(0,140);body.append(note);}
      card.append(art,body);
      card.onclick=()=>{if(busy||pending)return;node("resource").value=String(row.id);estimate();paintShows();maybeLoadQuiz();};
      return card;
    }));
  };
  const quizPanel=node("quiz-panel"),quizBody=node("quiz-body"),quizStatus=node("quiz-status");
  let quiz={id:null,data:null,busy:false,requestId:null};
  let quizTimer=null;
  const stopQuizTimer=()=>{if(quizTimer){clearInterval(quizTimer);quizTimer=null;}};
  const clearQuiz=()=>{stopQuizTimer();quiz={id:null,data:null,busy:false,requestId:null};quizPanel.hidden=true;quizBody.replaceChildren();quizStatus.textContent="";};
  const quizStatusLabel=status=>status==="graded"?"تصحیح‌شده":status==="pending"?"در انتظار تصحیح تشریحی":status||"ثبت‌شده";
  const renderQuiz=()=>{
    stopQuizTimer();
    const data=quiz.data;quizBody.replaceChildren();
    if(!data||!data.quiz){quizStatus.textContent=(data&&data.message)||"برگهٔ سؤال این مسابقه هنوز تعریف نشده است.";return;}
    if(data.awards&&data.awards.length){
      const list=document.createElement("ul");list.className="quiz-awards";
      for(const award of data.awards){
        const item=document.createElement("li");
        item.textContent="جایزهٔ این مسابقه: "+award.gift+(Number(award.quantity)>1?" × "+number(award.quantity):"")+
          (award.delivered?" · تحویل شده":" · در انتظار تحویل");
        list.append(item);
      }
      quizBody.append(list);
    }
    if(data.submitted){
      const parts=["پاسخ شما ثبت شده است","وضعیت: "+quizStatusLabel(data.submitted.status)];
      if(data.submitted.total!=null)parts.push("امتیاز: "+number(data.submitted.total)+" از "+number(data.submitted.max_score));
      if(data.submitted.passed===true)parts.push("نتیجه: قبول");
      else if(data.submitted.passed===false)parts.push("نتیجه: زیر حدنصاب");
      if(data.submitted.received_at)parts.push("زمان ثبت: "+date(data.submitted.received_at));
      quizStatus.textContent=parts.join(" · ");
      return;
    }
    if(!data.web_allowed){quizStatus.textContent="ارسال پاسخ از وب‌اپ برای این مسابقه فعال نیست؛ از مسیر اعلام‌شدهٔ مرکز پاسخ دهید.";return;}
    if(data.attempt_error&&!data.attempt){quizStatus.textContent=data.attempt_error;return;}
    const deadlineAt=data.expires_at?new Date(data.expires_at).getTime():(data.answer_deadline?new Date(data.answer_deadline).getTime():null);
    const expired=deadlineAt!==null&&Number.isFinite(deadlineAt)&&Date.now()>deadlineAt;
    const intro=document.createElement("p");
    const countdown=document.createElement("span");countdown.id="quiz-countdown";
    intro.textContent=(data.instructions||"")+"\nمهلت پاسخ: "+date(data.expires_at||data.answer_deadline)+(expired?" · مهلت پاسخ گذشته است.":"");
    if(data.timer_minutes&&deadlineAt!==null&&Number.isFinite(deadlineAt)){
      intro.append(" · زمان باقی‌مانده: ",countdown);
    }
    quizBody.append(intro);
    const controls=[];
    (data.questions||[]).forEach((question,index)=>{
      const field=document.createElement("label");field.className="quiz-question";
      const caption=document.createElement("span");caption.textContent=(index+1)+") "+question.text+" ("+number(question.points)+" امتیاز)";
      field.append(caption);
      let control;
      if(question.kind==="written"){
        control=document.createElement("textarea");control.rows=3;control.maxLength=2000;
        control.placeholder="پاسخ تشریحی خود را بنویسید؛ برای بی‌پاسخ خالی بگذارید";
      }else{
        control=document.createElement("select");
        const empty=document.createElement("option");empty.value="";empty.textContent="بی‌پاسخ";control.append(empty);
        (question.options||[]).forEach((option,optionIndex)=>{
          const item=document.createElement("option");item.value=String(optionIndex+1);
          item.textContent=number(optionIndex+1)+") "+option;control.append(item);
        });
      }
      control.disabled=expired;field.append(control);controls.push(control);quizBody.append(field);
    });
    const consentLabel=document.createElement("label");consentLabel.className="booking-consent";
    const consent=document.createElement("input");consent.type="checkbox";consent.disabled=expired;
    const consentText=document.createElement("span");consentText.textContent="پاسخ نهایی است و پس از ارسال قابل ویرایش نیست.";
    consentLabel.append(consent,consentText);quizBody.append(consentLabel);
    const submit=document.createElement("button");submit.type="button";submit.className="primary";
    submit.textContent="ارسال نهایی برگهٔ پاسخ";submit.disabled=expired;
    const result=document.createElement("p");result.setAttribute("role","status");result.setAttribute("aria-live","polite");
    const refreshCountdown=()=>{
      if(!data.timer_minutes||deadlineAt===null||!Number.isFinite(deadlineAt))return;
      const left=Math.max(0,Math.floor((deadlineAt-Date.now())/1000));
      const minutes=String(Math.floor(left/60)).padStart(2,"0"),seconds=String(left%60).padStart(2,"0");
      countdown.textContent=number(minutes)+":"+number(seconds);
      if(left<=0&&!expired){
        controls.forEach(control=>{control.disabled=true;});consent.disabled=true;submit.disabled=true;
        result.textContent="زمان آزمون به پایان رسید؛ پاسخ دیرتر پذیرفته نمی‌شود.";
        stopQuizTimer();
      }
    };
    refreshCountdown();
    if(data.timer_minutes&&deadlineAt!==null&&Number.isFinite(deadlineAt)&&Date.now()<deadlineAt){
      quizTimer=setInterval(refreshCountdown,1000);
    }
    submit.onclick=async()=>{
      if(quiz.busy)return;
      if(!consent.checked){result.textContent="برای ارسال، تأیید نهایی بودن پاسخ را علامت بزنید.";return;}
      const answers=controls.map(control=>String(control.value||"").trim());
      quiz.busy=true;submit.disabled=true;result.textContent="در حال ارسال پاسخ…";
      try{
        if(!quiz.requestId)quiz.requestId=crypto.randomUUID();
        const response=await call("contests/"+quiz.id+"/answer",{answer:{request_id:quiz.requestId,answers}});
        quiz.data.submitted={status:response.status,received_at:response.received_at};
        quizStatus.textContent="پاسخ شما با موفقیت ثبت شد.";
        try{quiz.data=await call("contests/"+quiz.id+"/quiz");}catch{quiz.data.submitted={status:response.status,received_at:response.received_at};}
        renderQuiz();
      }catch(error){
        result.textContent=error.message+" در صورت خطای شبکه دوباره همین دکمه را بزنید؛ شناسهٔ درخواست ثابت می‌ماند.";
      }finally{quiz.busy=false;if(!(quiz.data&&quiz.data.submitted))submit.disabled=expired;}
    };
    quizBody.append(submit,result);quizStatus.textContent="";
  };
  const loadQuiz=async(row,force=false)=>{
    if(!row||row.kind!=="contest"||quiz.busy)return;
    if(!force&&quiz.id===row.id&&quiz.data)return;
    quiz.busy=true;quiz.id=row.id;quiz.data=null;quiz.requestId=null;
    quizPanel.hidden=false;quizStatus.textContent="در حال دریافت برگهٔ سؤال…";quizBody.replaceChildren();
    try{quiz.data=await call("contests/"+row.id+"/quiz");renderQuiz();}
    catch(error){quizStatus.textContent=error.message;}
    finally{quiz.busy=false;}
  };
  const maybeLoadQuiz=()=>{
    const row=resource();
    if(node("kind").value!=="contest"||!row||!row.joined){clearQuiz();return;}
    loadQuiz(row);
  };
  const contestsPanel=node("contests-panel"),contestsBody=node("contests-body"),contestsStatus=node("contests-status");
  const renderContestsMine=data=>{
    contestsBody.replaceChildren();
    const items=Array.isArray(data&&data.items)?data.items:[];
    const summary=(data&&data.summary)||{};
    if(!items.length){
      contestsStatus.textContent="هنوز در هیچ مسابقه‌ای ثبت‌نام نکرده‌اید؛ از بخش «مسابقات کتاب‌خوانی» شروع کنید.";
      return;
    }
    contestsStatus.textContent="شرکت در "+number(summary.competitions||0)+" مسابقه · "+number(summary.awards||0)+
      " جایزه · "+number(summary.open_loans||0)+" کتاب امانی"+
      (summary.overdue_loans?" ("+number(summary.overdue_loans)+" دیرکرد)":"")+
      (summary.passed?" · "+number(summary.passed)+" قبولی":"");
    for(const item of items){
      const card=document.createElement("article");card.className="reservation-result contests-card";
      text(card,"strong",item.title+(item.occasion?" · "+item.occasion:""));
      text(card,"p","گروه سنی: "+item.age_group+(item.active?"":" · شرکت غیرفعال")+
        (item.status&&item.status!=="open"?" · وضعیت مسابقه: "+item.status:""));
      if(item.quiz)text(card,"p",item.quiz.score!=null?"امتیاز: "+number(item.quiz.score)+" از "+number(item.quiz.max_score)+
        (item.quiz.passed?" · قبول":" · زیر حدنصاب"):"پاسخ مسابقه "+quizStatusLabel(item.quiz.status)+" است");
      else text(card,"p","برگهٔ پاسخ برای این مسابقه ثبت نشده است.");
      for(const award of item.awards||[])text(card,"p","جایزه: "+award.gift+
        (Number(award.quantity)>1?" × "+number(award.quantity):"")+(award.delivered?" · تحویل شده":" · در انتظار تحویل"));
      for(const loan of item.loans||[])text(card,"p","امانت کتاب: "+loan.book_title+" · سررسید "+date(loan.due_at)+
        (loan.returned_at?" · بازگردانده شده":loan.overdue?" · دیرکرد دارد":""));
      contestsBody.append(card);
    }
  };
  let contestsBusy=false;
  node("contests-open").onclick=async()=>{
    if(contestsBusy)return;
    contestsBusy=true;contestsPanel.hidden=false;
    contestsStatus.textContent="در حال دریافت کارنامهٔ مسابقات…";contestsBody.replaceChildren();
    try{renderContestsMine(await call("contests/mine",{}));}
    catch(error){contestsStatus.textContent=error.message+" کارنامه دریافت نشد؛ دوباره تلاش کنید.";}
    finally{contestsBusy=false;contestsPanel.scrollIntoView?.({behavior:"smooth",block:"start"});}
  };
  const selectResources=()=>{
    enforceGamenetDuration(true);
    const options=catalog.resources.filter(row=>row.kind===node("kind").value).map(row=>{
      const option=document.createElement("option");option.value=row.id;
      let text=row.label;
      if(row.kind==="gamenet"){
        const unitMinutes=Number(row.unit_minutes)||60;
        const unit=unitMinutes===60?"ساعتی":"هر "+number(unitMinutes)+" دقیقه";
        const tiers=Object.values(row.player_prices||{}).map(Number).filter(Number.isFinite);
        if(tiers.length)text+=" · "+unit+" از "+number(Math.min(...tiers))+" تا "+number(Math.max(...tiers))+" تومان";
        else if(row.unit_price!=null)text+=" · "+unit+" "+number(row.unit_price)+" تومان";
      }
      if(row.starts_at)text+=" · "+date(row.starts_at);
      if(row.kind==="cinema"&&Number(row.remaining)<=0&&row.waitlist_enabled)text+=" · فهرست انتظار";
      option.textContent=text;return option;
    });
    node("resource").replaceChildren(...options);
    if(node("kind").value==="cinema"&&selectedShowId)node("resource").value=options.some(option=>String(option.value)===String(selectedShowId))?String(selectedShowId):"";
    if(node("kind").value==="gamenet"&&preferredDevice){
      const match=catalog.resources.find(row=>row.kind==="gamenet"&&row.device_type===preferredDevice);
      if(match)node("resource").value=String(match.id);
      preferredDevice=null;
    }
    enforceGamenetDuration(true);
    enforceMinGuests(true);
    selectSeats();estimate();
    clearAvailability();
    renderShows();
    renderCafeTables();
    renderVenues();
    renderStudyDesks();
    renderContests();
    maybeLoadQuiz();
    node("shows").classList.toggle("contest-grid",node("kind").value==="contest");
    form.querySelector('[type="submit"]').hidden=!options.length||!resource();
  };
  const selectSeats=()=>{
    selectedSeats.clear();
    const row=resource();node("seating").hidden=row?.seat_mode!=="numbered";
    node("seats").replaceChildren(...(row?.seats||[]).map(seat=>{
      const label=document.createElement("label"),input=document.createElement("input"),caption=document.createElement("span");
      input.type="checkbox";input.disabled=!seat.available;input.dataset.seatUnavailable=String(!seat.available);
      caption.textContent=seat.code+(seat.available?"":" · اشغال");
      input.addEventListener("change",()=>{if(input.checked)selectedSeats.add(seat.code);else selectedSeats.delete(seat.code);estimate();});
      label.append(input,caption);return label;
    }));
  };
  const text=(parent,tag,value)=>{const child=document.createElement(tag);child.textContent=value;parent.append(child);return child;};
  const ticketUrls=new Set();
  const clearTicketUrls=()=>{for(const url of ticketUrls)URL.revokeObjectURL(url);ticketUrls.clear();};
  const shareValue=async(value,statusNode)=>{
    const payload=String(value||"");
    try{
      if(typeof navigator!=="undefined"&&typeof navigator.share==="function"){
        await navigator.share({title:"جهش",text:payload});
        if(statusNode)statusNode.textContent="اشتراک‌گذاری انجام شد.";
        return true;
      }
      if(typeof navigator!=="undefined"&&navigator.clipboard&&typeof navigator.clipboard.writeText==="function"){
        await navigator.clipboard.writeText(payload);
        if(statusNode)statusNode.textContent="متن برای اشتراک‌گذاری رونوشت شد.";
        return true;
      }
      if(statusNode)statusNode.textContent="اشتراک‌گذاری در این مرورگر پشتیبانی نمی‌شود.";
      return false;
    }catch(error){
      if(statusNode)statusNode.textContent=error?.name==="AbortError"?"اشتراک‌گذاری لغو شد.":"اشتراک‌گذاری انجام نشد؛ دوباره تلاش کن.";
      return false;
    }
  };
  node("share-group").onclick=async()=>{
    const kind=sectionKind||node("kind").value||"";
    if(!kind)return;
    const origin=typeof location!=="undefined"&&location.origin?location.origin+location.pathname:"";
    let url=origin+"?section="+encodeURIComponent(kind);
    if(kind==="cinema"&&selectedShowId)url+="&show="+encodeURIComponent(selectedShowId);
    await shareValue(url,node("share-group-status"));
  };
  let activeTicketOverlay=null;
  if(typeof document!=="undefined"&&typeof document.addEventListener==="function")document.addEventListener("keydown",event=>{
    if(event&&event.key==="Escape"&&activeTicketOverlay){activeTicketOverlay.hidden=true;activeTicketOverlay=null;}
  });
  const renderTicket=(card,ticket)=>{
    const panel=document.createElement("section");panel.className="cinema-ticket";
    panel.classList.add(ticket.entry_allowed===true?"cinema-ticket-ready":"cinema-ticket-blocked");
    panel.setAttribute("aria-label","بلیت سینما");
    const rows=["بلیت سینما جهش",ticket.status_label,"کد بلیت: "+ticket.tracking_code,
      "کد درخواست: "+ticket.request_code,"فیلم: "+ticket.film_title,"سالن: "+ticket.hall_name,
      "شروع: "+date(ticket.starts_at),"پایان: "+date(ticket.ends_at),
      "تعداد: "+number(ticket.quantity),"صندلی‌ها: "+(ticket.seat_codes?.join("، ")||"بدون شماره؛ پذیرش بر اساس ظرفیت"),
      "ورود ثبت‌شده: "+number(ticket.admitted_count)+" · باقی‌مانده: "+number(ticket.remaining_count),
      "آخرین بررسی: "+date(ticket.checked_at),ticket.notice];
    rows.forEach((value,index)=>text(panel,index===0?"strong":"p",value));
    const qr=typeof ticket.qr==="string"&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(ticket.qr)?ticket.qr:"";
    if(qr){
      const image=document.createElement("img");image.className="cinema-ticket-qr";
      image.alt="کد QR بلیت سینما";image.src=qr;panel.append(image);
      const save=text(panel,"a","ذخیرهٔ تصویر QR بلیت");save.className="secondary";
      save.href=qr;save.download="jahesh-ticket-qr-"+String(ticket.tracking_code||"ticket").replace(/[^A-Za-z0-9-]/g,"")+".png";
      if(ticket.entry_allowed===true){
        const bigButton=text(panel,"button","نمایش QR بزرگ برای ورودی");
        bigButton.type="button";bigButton.className="secondary ticket-qr-big";
        let overlay=null,overlayClose=null,attached=false;
        bigButton.onclick=()=>{
          if(!overlay){
            overlay=document.createElement("div");overlay.className="ticket-qr-overlay";
            overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","کد QR بلیت سینما برای ورودی");
            const overlayCard=document.createElement("div");overlayCard.className="ticket-qr-overlay-card";
            const overlayTitle=text(overlayCard,"p","بلیت سینما جهش");overlayTitle.className="ticket-qr-overlay-title";
            const overlayImage=document.createElement("img");overlayImage.className="ticket-qr-overlay-image";
            overlayImage.src=qr;overlayImage.alt="کد QR بلیت سینما برای ورودی";overlayCard.append(overlayImage);
            const overlayCode=text(overlayCard,"p",String(ticket.tracking_code||""));overlayCode.className="ticket-qr-overlay-code";
            const overlayMeta=text(overlayCard,"p",["فیلم: "+(ticket.film_title||"—"),"سالن: "+(ticket.hall_name||"—"),
              "شروع: "+date(ticket.starts_at),"تعداد: "+number(ticket.quantity),
              "ورود ثبت‌شده: "+number(ticket.admitted_count)+" · باقی‌مانده: "+number(ticket.remaining_count)].join("\n"));
            overlayMeta.className="ticket-qr-overlay-meta";
            const overlayHint=text(overlayCard,"p","این کد را اپراتور ورودی اسکن می‌کند؛ باقی‌ماندهٔ همین رزرو مصرف می‌شود. QR مدرک هویتی نیست؛ نام و تعداد با بلیت شما مقایسه می‌شود.");
            overlayHint.className="ticket-qr-overlay-hint";
            overlayClose=text(overlayCard,"button","بستن");overlayClose.type="button";overlayClose.className="primary ticket-qr-overlay-close";
            overlayClose.onclick=()=>{overlay.hidden=true;activeTicketOverlay=null;};
            overlay.append(overlayCard);
          }
          if(!attached){panel.append(overlay);attached=true;}
          overlay.hidden=false;activeTicketOverlay=overlay;
          if(overlayClose)overlayClose.focus();
        };
      }
    }
    const shareRows=["بلیت سینما جهش",ticket.film_title?"فیلم: "+ticket.film_title:"",ticket.hall_name?"سالن: "+ticket.hall_name:"",
      ticket.starts_at?"شروع: "+date(ticket.starts_at):"",ticket.quantity?"تعداد: "+number(ticket.quantity):"",
      ticket.seat_codes?.length?"صندلی‌ها: "+ticket.seat_codes.join("، "):"","این بلیت در وب‌اپ جهش ثبت شده است."].filter(Boolean).join("\n");
    const shareButton=text(panel,"button","اشتراک‌گذاری بلیت");shareButton.type="button";shareButton.className="secondary";
    const shareStatus=text(panel,"p","");shareStatus.className="ticket-share-status";shareStatus.setAttribute("role","status");
    shareButton.onclick=()=>shareValue(shareRows,shareStatus);
    if(ticket.entry_allowed===true){
      const escape=value=>String(value).replace(/[&<>"']/g,character=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[character]));
      const html='<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>بلیت سینما جهش</title><style>body{font-family:Tahoma,sans-serif;max-width:520px;margin:24px auto;padding:24px;border:2px solid #22754a;border-radius:18px;line-height:1.9;overflow-wrap:anywhere}h1{font-size:22px}p{margin:8px 0}</style></head><body><h1>'+escape(rows[0])+'</h1>'+rows.slice(1).map(value=>"<p>"+escape(value)+"</p>").join("")+"</body></html>";
      const url=URL.createObjectURL(new Blob([html],{type:"text/html;charset=utf-8"}));ticketUrls.add(url);
      const download=text(panel,"a","دریافت بلیت برای نگهداری یا چاپ");download.href=url;
      download.download="jahesh-cinema-"+String(ticket.tracking_code).replace(/[^A-Za-z0-9-]/g,"")+".html";
    }
    card.append(panel);
  };
  let lastItems=null;
  const filterText=value=>String(value||"").replace(/[ي]/g,"ی").replace(/[ك]/g,"ک").replace(/[۰-۹]/g,digit=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g,digit=>String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).toLowerCase();
  const statusGroup=item=>{
    if(item.status==="cancelled"||item.ticket?.status==="cancelled")return "cancelled";
    if(["expired","rejected"].includes(item.status))return "closed";
    if(["awaiting_payment","awaiting_operator"].includes(item.status))return "awaiting";
    if(item.status==="confirmed"||item.reservation_confirmed===true)return "confirmed";
    return "other";
  };
  const matchesFilter=(item,query,status)=>{
    if(status!=="all"){
      const group=statusGroup(item);
      if(status==="closed"?!["cancelled","closed"].includes(group):group!==status)return false;
    }
    if(!query)return true;
    const detail=item.details||{};
    const hay=filterText([item.code,item.status_label,labels[item.kind],detail.film_title,detail.device_name,
      detail.desk_name,detail.resource_name,detail.competition_title,item.ticket?.tracking_code,
      item.ticket?.film_title].filter(Boolean).join(" "));
    return query.split(/\s+/).filter(Boolean).every(word=>hay.includes(word));
  };
  const render=items=>{
    if(!Array.isArray(items))throw new Error("فهرست رزرو معتبر نیست.");
    lastItems=items;
    const drafts=new Map(Array.from(receiptForms,([requestId,previous])=>[requestId,{
      amountDue:previous.amountDue,
      values:Object.fromEntries(["amount","payment_date","payment_time","reference"].map(name=>[name,previous.form.elements.namedItem(name).value])),
      confirmed:previous.form.elements.namedItem("paid_confirmed").checked
    }]));
    receiptForms=new Map();
    clearTicketUrls();
    const base=items.filter(item=>!sectionKind||item.kind===sectionKind);
    const query=filterText(node("filter-query").value||"").trim();
    const status=node("filter-status").value||"all";
    const visible=base.filter(item=>matchesFilter(item,query,status));
    node("filters").hidden=!base.length;
    node("filter-count").textContent=query||status!=="all"?number(visible.length)+" از "+number(base.length)+" مورد نمایش داده شد.":"";
    node("list").replaceChildren(...visible.map(item=>{
      const card=document.createElement("article");card.className="reservation-result";
      if(item.reservation_confirmed===true&&Number.isSafeInteger(item.reservation_reference))card.classList.add("reservation-confirmed");
      text(card,"strong",labels[item.kind]+" · "+item.status_label);
      text(card,"p","کد پیگیری: "+item.code+(item.ticket?.status==="cancelled"?" · رزرو رسمی فعال نیست":item.reservation_confirmed?" · شماره رزرو رسمی: "+item.reservation_reference:" · هنوز قطعی نشده"));
      const detail=item.details||{};
      text(card,"p",detail.device_name||detail.desk_name||detail.resource_name||detail.competition_title||detail.film_title||"");
      if(detail.starts_at)text(card,"p",date(detail.starts_at)+(detail.minutes?" · "+number(detail.minutes)+" دقیقه":""));
      if(detail.age_group)text(card,"p","گروه سنی: "+detail.age_group);
      if(detail.contest_result){
        const cr=detail.contest_result;
        if(cr.quiz)text(card,"p",cr.quiz.score!=null?"امتیاز مسابقه: "+number(cr.quiz.score)+" از "+number(cr.quiz.max_score)+(cr.quiz.passed?" · قبول":" · زیر حدنصاب"):"پاسخ مسابقه "+quizStatusLabel(cr.quiz.status)+" است");
        for(const award of cr.awards||[])text(card,"p","جایزه: "+award.gift+(Number(award.quantity)>1?" × "+number(award.quantity):"")+(award.delivered?" · تحویل شده":" · در انتظار تحویل"));
        for(const loan of cr.loans||[])text(card,"p","امانت کتاب مسابقه: "+loan.book_title+" · سررسید "+date(loan.due_at)+(loan.returned_at?" · بازگردانده شده":loan.overdue?" · دیرکرد دارد":""));
      }
      if(detail.seat_codes?.length)text(card,"p","صندلی‌ها: "+detail.seat_codes.join("، "));
      text(card,"p","مبلغ کل: "+number(item.estimate)+" · پرداخت لازم: "+number(item.amount)+" تومان");
      if(item.pass_credit)text(card,"p","با اعتبار بستهٔ «"+(item.pass_credit.pass_title||"اشتراک")+"» پوشش داده شد؛ "+number(item.pass_credit.units)+" واحد از «"+(item.pass_credit.item_label||"بسته")+"» کم شد.");
      if(item.payment_authorized===false)text(card,"p","پیش‌درخواست در انتظار بررسی اپراتور است؛ فعلاً پرداخت نکن. ظرفیت هنوز نگه داشته نشده است.");
      if(["awaiting_payment","awaiting_operator"].includes(item.status)){
        if(detail.waitlist){
          const queueNote=Number(detail.waitlist_position)>0?"جایگاه شما در صف: "+number(detail.waitlist_position):"در فهرست انتظار";
          const freeNote=detail.waitlist_free_at?" · تخمین آزادشدن: "+detail.waitlist_free_at:"";
          const readyNote=detail.waitlist_ready===true?" · میز آزاد شده است؛ برای قطعی‌سازی منتظر تأیید اپراتور باش":"";
          text(card,"p",queueNote+freeNote+". به‌محض آزادشدن جا، اپراتور آن را بررسی می‌کند و پرداخت فوری ندارد."+readyNote);
        }else text(card,"p","مهلت بررسی: "+date(item.expires_at));
        if(item.payment_authorized!==false&&item.amount>0&&!item.receipts.some(row=>["pending","confirmed"].includes(row.status))){
          const walletBalance=Number(item.wallet_balance);
          if(Number.isFinite(walletBalance)&&walletBalance>0){
            const walletBox=document.createElement("div");walletBox.className="wallet-pay";
            text(walletBox,"p","اعتبار کیف پول شما: "+number(walletBalance)+" تومان. آیا می‌خواهید هزینه این رزرو را از اعتبار کیف پول پرداخت کنید؟");
            const fullAmount=Number(item.estimate)||0,depositAmount=Number(item.amount)||0;
            const addWalletButton=(label,amount,mode)=>{
              const button=text(walletBox,"button",label);button.type="button";button.className="wallet-pay-button";button.dataset.reservationAction="";
              button.disabled=walletBalance<amount;
              button.onclick=()=>write(item.id+"/wallet",{wallet:{request_key:crypto.randomUUID(),mode}});
            };
            if(fullAmount>0)addWalletButton("پرداخت کامل از کیف پول ("+number(fullAmount)+" تومان) — پیشنهادی",fullAmount,"full");
            if(depositAmount>0&&depositAmount<fullAmount)addWalletButton("پرداخت بیعانه از کیف پول ("+number(depositAmount)+" تومان) و تسویه مانده در محل",depositAmount,"deposit");
            if(walletBalance<Math.min(depositAmount||fullAmount,fullAmount||depositAmount))text(walletBox,"p","موجودی کیف پول برای پرداخت این رزرو کافی نیست؛ می‌توانید کیف پول را شارژ کنید یا کارت‌به‌کارت بپردازید.");
            card.append(walletBox);
          }
          if(item.card_number){
            text(card,"p","کارت مرکز · "+item.card_holder);
            const copy=text(card,"button",item.card_number+" · لمس برای کپی");
            copy.type="button";copy.className="payment-card-copy";copy.dir="ltr";
            copy.setAttribute("aria-label","کپی شماره کارت مرکز");
            const copied=text(card,"p","");copied.setAttribute("role","status");
            copy.onclick=async()=>{
              const digits=String(item.card_number).replace(/[۰-۹]/g,digit=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g,digit=>String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/[\s-]/g,"");
              if(!/^\d{16}$/.test(digits)){copied.textContent="شماره کارت معتبر نیست؛ پیش از پرداخت با مرکز بررسی کن.";return;}
              try{await navigator.clipboard.writeText(digits);copied.textContent="شماره کارت کپی شد.";}
              catch{copied.textContent="کپی خودکار در این مرورگر ممکن نیست؛ شمارهٔ نمایش‌داده‌شده را دستی کپی کن.";}
            };
          }else text(card,"p","شماره کارت مرکز تنظیم نشده؛ قبل از پرداخت با مرکز تماس بگیر.");
          const receipt=document.createElement("form");
          receipt.innerHTML='<label>مبلغ واریزی (تومان)<input name="amount" type="number" required min="1" max="1000000000"></label><label>تاریخ واریز<input name="payment_date" type="date" required></label><label>ساعت دقیق واریز به وقت مرکز<input name="payment_time" type="time" required></label><label>شماره پیگیری واریز<input name="reference" minlength="3" maxlength="60" required></label><label><input name="paid_confirmed" type="checkbox" required> واریز را انجام داده‌ام؛ تأیید دریافت با اپراتور است.</label><button type="submit" class="secondary" data-reservation-action>ثبت اطلاعات رسید</button>';
          receipt.elements.namedItem("amount").value=item.amount;
          const draft=drafts.get(item.id);
          if(draft){
            for(const [name,value] of Object.entries(draft.values))receipt.elements.namedItem(name).value=value;
            receipt.elements.namedItem("paid_confirmed").checked=draft.confirmed&&draft.amountDue===item.amount;
            if(draft.amountDue!==item.amount)text(card,"p","مبلغ لازم تغییر کرده است؛ مبلغ رسید و شرایط پرداخت را دوباره بررسی کن.");
          }
          receiptForms.set(item.id,{form:receipt,amountDue:item.amount});
          receipt.onsubmit=event=>{event.preventDefault();write(item.id+"/receipt",{receipt:{request_key:crypto.randomUUID(),amount:Number(receipt.elements.namedItem("amount").value),reference:receipt.elements.namedItem("reference").value.trim(),payment_date:receipt.elements.namedItem("payment_date").value,payment_time:receipt.elements.namedItem("payment_time").value}});};card.append(receipt);
          if(typeof jalaliPickerScan==="function")jalaliPickerScan(receipt);
        }
        if(!item.receipts.some(row=>["pending","confirmed"].includes(row.status))){
          const cancel=text(card,"button","لغو این درخواست");cancel.type="button";cancel.className="secondary";cancel.dataset.reservationAction="";
          let armed=false;
          cancel.onclick=()=>{if(!armed){armed=true;cancel.textContent="تأیید نهایی لغو";return;}write(item.id+"/cancel",{cancellation:{request_key:crypto.randomUUID()}});};
        }
      }
      for(const receipt of item.receipts){
        const isWallet=receipt.channel==="wallet";
        const label=isWallet?"پرداخت از کیف پول":receipt.reference;
        const statusLabel=isWallet?"انجام شد":({pending:"منتظر بررسی",confirmed:"تأیید اپراتور",rejected:"ردشده"}[receipt.status]||receipt.status);
        text(card,"p","رسید "+label+": "+statusLabel);
      }
      if(item.kind==="cinema"&&item.ticket)renderTicket(card,item.ticket);
      return card;
    }));
    if(!visible.length)text(node("list"),"p",base.length&&(query||status!=="all")?"رزروی با این جست‌وجو یا صافی پیدا نشد؛ عبارت یا وضعیت دیگری را امتحان کن.":sectionKind?"در بخش "+labels[sectionKind]+" رزروی برای این حساب ثبت نشده است.":"رزروی برای این حساب ثبت نشده است.");
    sync();
  };
  const applyListFilters=()=>{if(Array.isArray(lastItems))render(lastItems);};
  node("filter-query").addEventListener("input",applyListFilters);
  node("filter-status").addEventListener("change",applyListFilters);
  const refresh=async(automatic=false)=>{
    const revision=++listRevision,result=await call("list");
    if(revision!==listRevision)return false;
    if(automatic&&editingReservation()){node("tracking-status").textContent="تازه‌سازی تا پایان ویرایش فرم متوقف است.";return false;}
    render(result.items);hasList=true;autoDelay=30000;scheduleAuto();return true;
  };
  node("track").onclick=async event=>{
    if(busy||pending)return;
    const automatic=event?.automatic===true;
    stopAuto();
    busy=true;sync();node("list").setAttribute("aria-busy","true");
    node("tracking-status").textContent="در حال دریافت آخرین وضعیت رزروها و بلیت‌ها…";
    const revision=listRevision;
    try{
      if(await refresh(automatic)){
        const ready=(lastItems||[]).filter(item=>(item.details||{}).waitlist_ready===true).length;
        node("tracking-status").textContent="آخرین بررسی: "+date(new Date())+"؛ وضعیت فعلی از مرکز دریافت شد."+(ready?" "+number(ready)+" درخواست از فهرست انتظار آزاد شده و آماده بررسی است؛ برای قطعی‌سازی منتظر تأیید اپراتور بمان.":"");
      }
    }catch(error){
      if(listRevision===revision+1){
        autoDelay=automatic?Math.min(autoDelay*2,120000):30000;
        if(error.status===401||error.status===403){invalidateList();node("tracking-status").textContent=error.message+" برای ادامه، ورود و دسترسی حساب را دوباره بررسی کن.";}
        else node("tracking-status").textContent=error.message+" وضعیت تازه دریافت نشد؛ اطلاعات قبلی ممکن است تغییر کرده باشد. می‌توانی دوباره پیگیری کنی.";
      }
    }finally{busy=false;node("list").setAttribute("aria-busy","false");sync();scheduleAuto();}
  };
  async function write(path,payload){
    if(busy||pending){blockedMessage();return;}
    try{identity();}catch(error){alertMessage(error.message);return;}
    pending={path,payload,key:(payload.booking||payload.receipt||payload.cancellation||payload.wallet).request_key};
    await execute();
  }
  async function writeBooking(booking){
    if(busy||pending){blockedMessage();return;}
    try{identity();}catch(error){alertMessage(error.message);return;}
    reportUsage("reservation_start");
    if(booking.kind==="contest"){await write("book",{booking});return;}
    busy=true;sync();message("در حال بررسی نهایی تعرفه و ظرفیت…");
    let quote;
    try{quote=await call("preview",{booking});}
    catch(error){busy=false;sync();alertMessage(error.message);return;}
    busy=false;sync();
    const priced={...booking};
    if(quote&&quote.amount!=null&&Number.isFinite(Number(quote.amount)))priced.expected_amount=Number(quote.amount);
    if(quote&&quote.estimate!=null&&Number.isFinite(Number(quote.estimate)))priced.expected_total=Number(quote.estimate);
    await write("book",{booking:priced});
  }
  async function execute(){
    busy=true;sync();let result;
    try{
      result=await call(pending.path,pending.payload);const wasBooking=pending.path==="book";pending=null;
      if(wasBooking)clearDraft();
      if(wasBooking&&(result.reservation_confirmed||result.status==="confirmed"))reportUsage("reservation_done");
      message(result.reservation_confirmed||result.status==="confirmed"?"رزرو رسمی تأیید شده است.":"ثبت شد؛ وضعیت و شرایط پرداخت را در کارت زیر بررسی کن. هنوز قطعی نیست.");
      await refresh();
    }catch(error){
      if(!error.unknown)pending=null;
      alertMessage(error.message);
    }finally{busy=false;sync();}
  }
  node("load").onclick=async()=>{
    if(busy||pending){blockedMessage();return;}busy=true;sync();
    message("در حال آماده‌سازی ادامه رزرو…");reveal();
    try{catalog=await call("catalog");resumeBooking=false;form.hidden=false;selectResources();const restored=restoreDraft();message(restored?"پیش‌نویس رزرو قبلی بازیابی شد؛ بررسی و در صورت نیاز اصلاح کن.":node("kind").value==="cinema"?"تعداد بلیت را انتخاب کن و ادامه بده.":node("kind").value==="contest"?"مسابقهٔ باز را انتخاب کن و سن شرکت‌کننده را وارد کن.":node("kind").value==="study"?"میز مطالعه و زمان دلخواه را انتخاب کن.":"روز، ساعت و مدت استفاده را انتخاب کن.");reveal();await refresh();}
    catch(error){resumeBooking=error.status===401;if(error.status===403&&window.Eitaa?.WebApp?.initData)registration.hidden=false;alertMessage(error.message);if(error.status!==401)reveal();}finally{busy=false;sync();}
  };
  document.addEventListener("jahesh-before-account-change",event=>{
    if(busy||pending||libraryBusy){event.preventDefault();message("ابتدا نتیجه عملیات قبلی را بررسی کن؛ تغییر حساب فعلاً ممکن نیست.");}
  });
  document.addEventListener("jahesh-web-session-ready",()=>{stopRenewalTracking();invalidateList();catalog=null;libraryRevision++;renewalKeys.clear();node("library-loans").replaceChildren();});
  document.addEventListener("jahesh-resume-service",()=>{
    if(libraryResumeAfterLogin){libraryResumeAfterLogin=false;document.dispatchEvent(new CustomEvent("jahesh-library-open"));return;}
    if((selectedShowId||resumeBooking)&&!busy&&!pending)node("load").onclick();
  });
  document.addEventListener("jahesh-web-session-ended",()=>{
    stopRenewalTracking();
    invalidateList();catalog=null;form.hidden=true;node("library-loans").replaceChildren();libraryRevision++;renewalKeys.clear();
    node("library-status").textContent="برای مشاهده امانت‌های خودت وارد حساب شو.";
    node("library-load").textContent="ورود و مشاهده امانت‌های من";
  });
  document.addEventListener("jahesh-cinema-selected",event=>{
    if(busy||pending){blockedMessage();return;}
    selectedShowId=String(event.detail.show_id);sectionKind="cinema";node("kind").value="cinema";paintTheme("cinema");
    node("share-group").hidden=false;
    node("kind").parentElement.hidden=true;
    document.dispatchEvent(new CustomEvent("jahesh-booking-open"));
    selectStep(true);form.hidden=true;
    registration.hidden=true;
    registration.querySelector("h2").textContent="مشخصات خریدار برای «"+event.detail.title+"»";
    node("load").onclick();
  });
  registration.onsubmit=async event=>{
    event.preventDefault();if(busy)return;
    const values=new FormData(registration),button=node("register-submit");
    busy=true;button.disabled=true;sync();
    try{
      if(memberMode){
        if(!memberChallenge){
          const result=await call("member-link/start",{details:{national_id:values.get("member_national_id"),phone:values.get("member_phone"),consent:values.get("member_consent")==="on"}});
          if(!/^[A-Za-z0-9_-]{43}$/.test(result.challenge))throw new Error("پاسخ بررسی معتبر نیست.");
          memberChallenge=result.challenge;memberStep();message(result.message);return;
        }
        await call("member-link/finish",{proof:{challenge:memberChallenge,code:values.get("member_code")}});
        memberChallenge="";registration.elements.namedItem("member_code").value="";memberStep();
      }else{
        await call("register",{registration:{first_name:values.get("first_name"),last_name:values.get("last_name"),father_name:values.get("father_name"),phone:values.get("phone"),consent:values.get("consent")==="on"}});
      }
      registration.hidden=true;
      catalog=await call("catalog");form.hidden=false;selectResources();await refresh();
      message("ثبت‌نام انجام شد؛ زمان و خدمت دلخواه را انتخاب کن. ثبت رسید به‌تنهایی تأیید واریز نیست.");
    }catch(error){
      if(error.status===409&&!memberMode){
        memberMode=true;memberChallenge="";registration.elements.namedItem("member_phone").value=values.get("phone")||"";memberStep();
      }
      alertMessage(error.message);
    }finally{busy=false;button.disabled=false;sync();}
  };
  node("reconcile").onclick=async()=>{
    if(!pending||busy)return;busy=true;sync();
    try{
      const result=await call("actions/"+pending.key);
      if(result.status==="found"){pending=null;await refresh();message("عملیات قبلی ثبت شده بود؛ وضعیت تازه شد.");}
      else message("ثبت قبلی هنوز پیدا نشد. در صورت نیاز فقط دکمه تکرار امن همان عملیات را بزن؛ دوباره پرداخت نکن.");
    }catch(error){alertMessage(error.message);}finally{busy=false;sync();}
  };
  node("retry").onclick=()=>{if(pending&&!busy)execute();};
  node("kind").onchange=()=>{enforceGamenetDuration(true);selectResources();};
  node("resource").addEventListener("change",()=>{enforceGamenetDuration(true);enforceMinGuests(true);selectSeats();paintShows();maybeLoadQuiz();estimate();});
  for(const key of ["resource","date","time","minutes","quantity","age"])node(key).addEventListener("change",estimate);
  node("age").addEventListener("input",()=>{const row=resource();node("age-group").textContent=row&&row.kind==="contest"?contestAgeHint(row):"";});
  node("quantity").addEventListener("change",()=>{if(["cafe","venue","table"].includes(resource()?.kind))clearAvailability();estimate();});
  node("minutes").addEventListener("input",()=>{clearAvailability();estimate();});
  node("minutes").addEventListener("change",()=>{
    const control=node("minutes"),kind=node("kind").value;
    if(kind==="gamenet"||kind==="venue"){
      const step=Number(control.step)||1,low=Number(control.min),high=Number(control.max);
      const value=Math.max(low,Math.min(high,low+Math.round(((Number(control.value)||low)-low)/step)*step));
      control.value=String(value);
    }
    clearAvailability();estimate();
  });
  for(const [name,direction] of [["duration-less",-1],["duration-more",1]])node(name).onclick=()=>{
    const control=node("minutes"),step=Number(control.step)||1;
    control.value=String(Math.max(Number(control.min),Math.min(Number(control.max),(Number(control.value)||Number(control.min))+direction*step)));
    clearAvailability();estimate();
  };
  for(const key of ["resource","date","minutes","search-start","search-end"])node(key).addEventListener("change",clearAvailability);
  form.onsubmit=event=>{
    event.preventDefault();const row=resource();if(!row)return;
    if(busy||pending){blockedMessage();return;}
    const booking={request_key:crypto.randomUUID(),kind:row.kind,resource_id:row.id,quantity:1};
    if(row.kind==="contest"){
      const age=Number(node("age").value);
      if(!Number.isInteger(age)||age<1||age>120){alertMessage("سن شرکت‌کننده را بین ۱ تا ۱۲۰ وارد کن.");node("age").focus();return;}
      const group=(row.age_groups||[]).find(item=>Number(item.minimum)<=age&&age<=Number(item.maximum));
      if(!group){alertMessage("این سن در گروه‌های سنی این مسابقه نیست؛ سن را بررسی کن.");node("age").focus();return;}
      if(!node("contest-consent").checked){alertMessage("برای ثبت‌نام، تأیید قوانین مسابقه لازم است.");node("contest-consent").focus();return;}
      if(row.joined){alertMessage("شما قبلاً در این مسابقه ثبت‌نام کرده‌اید؛ برگهٔ پاسخ در پایین همین صفحه قابل مشاهده است.");return;}
      writeBooking({...booking,age});
      return;
    }
    if(row.kind!=="study")booking.quantity=Number(node("quantity").value);
    if(row.kind==="venue"){
      const details={event_kind:node("event-kind").value.trim(),contact_name:node("contact-name").value.trim(),
        contact_phone:node("contact-phone").value.trim(),note:node("venue-note").value.trim()};
      for(const [key,value] of Object.entries(details))if(value)booking[key]=value;
      if(details.contact_phone&&!details.contact_name){alertMessage("برای شمارهٔ هماهنگی، نام هماهنگ‌کننده را هم بنویس.");node("contact-name").focus();return;}
    }
    if(row.kind==="cinema"&&row.seat_mode==="numbered"){
      if(selectedSeats.size!==booking.quantity){alertMessage("برای هر بلیت دقیقاً یک صندلی آزاد انتخاب کن.");return;}
      booking.seat_codes=Array.from(selectedSeats);
    }
    if(row.kind!=="cinema")Object.assign(booking,{local_date:node("date").value,local_time:node("time").value,minutes:Number(node("minutes").value),audience_consent:node("audience-consent").checked});
    writeBooking(booking);
  };
  const libraryPanel=document.createElement("section");
  libraryPanel.hidden=true;libraryPanel.className="reservation-panel";
  libraryPanel.innerHTML='<h3>کتابخانه شهدای محمودآباد</h3><form id="reservation-library-search"><label>عنوان کتاب، نویسنده، موضوع یا شابک<input id="reservation-library-query" type="search" maxlength="200" autocomplete="off"></label><button id="reservation-library-search-button" type="submit" class="secondary">جست‌وجوی کتاب‌های این کتابخانه</button></form><p id="reservation-library-catalog-status" role="status" aria-live="polite"></p><div id="reservation-library-books"></div><button id="reservation-library-more" type="button" class="secondary" hidden>نتایج بیشتر</button><details id="reservation-library-membership" class="reservation-panel"><summary>درخواست عضویت کتابخانه (برای امانت کتاب)</summary><p class="info">این مسیر همان «درخواست عضويت» سامانهٔ کتابخانهٔ مرکزی اصفهان است، بدون ورود به آن سایت: نام، نام خانوادگی، کد ملی و شمارهٔ همراه را همین‌جا ثبت کن و کد پیگیری بگیر. رمز یا کد سامانهٔ مرکزی را این‌جا ننویس؛ عضویت رسمی را مسئول کتابخانهٔ شهدای محمودآباد می‌سازد و تا آن زمان امانت کتاب انجام نمی‌شود.</p><form id="reservation-library-membership-form"><label for="reservation-library-membership-first">نام</label><input id="reservation-library-membership-first" maxlength="80" autocomplete="given-name" required><label for="reservation-library-membership-last">نام خانوادگی</label><input id="reservation-library-membership-last" maxlength="80" autocomplete="family-name" required><label for="reservation-library-membership-father">نام پدر (اختیاری)</label><input id="reservation-library-membership-father" maxlength="100"><label for="reservation-library-membership-national">کد ملی (۱۰ رقم)</label><input id="reservation-library-membership-national" inputmode="numeric" maxlength="10" placeholder="۱۲۳۴۵۶۷۸۹۰" required><label for="reservation-library-membership-mobile">شمارهٔ همراه</label><input id="reservation-library-membership-mobile" inputmode="tel" maxlength="20" autocomplete="tel" placeholder="۰۹۱۲۳۴۵۶۷۸۹" required><label for="reservation-library-membership-email">پست الکترونیکی (اختیاری)</label><input id="reservation-library-membership-email" type="email" maxlength="120" autocomplete="email"><label for="reservation-library-membership-note">توضیح برای مسئول کتابخانه (اختیاری)</label><textarea id="reservation-library-membership-note" rows="2" maxlength="300" placeholder="مثلاً شعبه یا ساعت مناسب تماس"></textarea><label class="reservation-consent"><input id="reservation-library-membership-consent" type="checkbox" required> مشخصاتم برای بررسی درخواست عضویت کتابخانه ثبت شود.</label><button id="reservation-library-membership-submit" type="button" class="primary">ثبت درخواست عضویت</button></form><p id="reservation-library-membership-status" role="status" aria-live="polite"></p><h4>پیگیری درخواست عضویت</h4><label for="reservation-library-membership-key">کد پیگیری</label><input id="reservation-library-membership-key" maxlength="36" placeholder="کد پیگیری درخواست"><button id="reservation-library-membership-check" type="button" class="secondary">دیدن نتیجهٔ درخواست</button><div id="reservation-library-membership-result" aria-live="polite"></div></details><h3>عضویت و امانت‌های من</h3><button id="reservation-library-load" type="button" class="secondary">دریافت وضعیت من</button><button id="reservation-library-activity" type="button" class="secondary">کارکردهای من</button><p id="reservation-library-status" role="status" aria-live="polite"></p><div class="collapsible-panel"><button id="reservation-library-loans-toggle" type="button" class="collapsible-toggle" aria-expanded="false" aria-controls="reservation-library-loans">امانت‌های من</button><div id="reservation-library-loans" class="collapsible-body" hidden></div></div><div class="collapsible-panel"><button id="reservation-library-activity-toggle" type="button" class="collapsible-toggle" aria-expanded="false" aria-controls="reservation-library-activity-result">کارکردهای من</button><div id="reservation-library-activity-result" class="collapsible-body" aria-live="polite" hidden></div></div>';
  document.getElementById("service-dialog")?.append(libraryPanel);
  const setLibraryMembershipAllowed=visible=>{
    const panel=node("library-membership");
    if(!panel)return;
    panel.hidden=visible===false;
    if(visible===false)panel.open=false;
  };
  let libraryRevision=0,libraryBusy=false,libraryResumeAfterLogin=false;
  const hasLibrarySession=()=>window.JaheshPublic
    ?window.JaheshPublic.hasSession?.()===true:Boolean(window.Eitaa?.WebApp?.initData);
  const setLibraryPanelOpen=(bodyId,toggleId,open)=>{
    const body=node(bodyId),toggle=node(toggleId);
    if(!body||!toggle)return;
    body.hidden=!open;
    toggle.setAttribute("aria-expanded",String(open));
  };
  node("library-loans-toggle").onclick=()=>{
    const body=node("library-loans"),open=body.hidden===true;
    setLibraryPanelOpen("library-loans","library-loans-toggle",open);
    if(open&&!body.childElementCount&&hasLibrarySession())node("library-load").onclick();
    if(open)body.scrollIntoView?.({behavior:"smooth",block:"nearest"});
  };
  node("library-activity-toggle").onclick=()=>{
    const body=node("library-activity-result"),open=body.hidden===true;
    setLibraryPanelOpen("library-activity-result","library-activity-toggle",open);
    if(open&&!body.childElementCount&&hasLibrarySession())node("library-activity").onclick();
    if(open)body.scrollIntoView?.({behavior:"smooth",block:"nearest"});
  };
  const renewalTimers=new Map();
  let libraryRefreshTimer=null,libraryRefreshAttempts=0;
  const stopRenewalTracking=()=>{clearTimeout(libraryRefreshTimer);libraryRefreshTimer=null;for(const timer of renewalTimers.values())clearTimeout(timer);renewalTimers.clear();};
  const watchRenewal=(renewal,target,revision,attempt=0)=>{
    const requestKey=renewal.request_key;
    if(!requestKey||revision!==libraryRevision)return;
    const previous=renewalTimers.get(requestKey);if(previous!==undefined)clearTimeout(previous);
    renewalTimers.delete(requestKey);
    if(!["pending","claimed"].includes(renewal.status)||attempt>=20)return;
    renewalTimers.set(requestKey,setTimeout(async()=>{
      renewalTimers.delete(requestKey);
      if(revision!==libraryRevision||libraryPanel.hidden)return;
      if(document.hidden||(typeof navigator!=="undefined"&&navigator.onLine===false)){
        watchRenewal(renewal,target,revision,attempt);return;
      }
      try{
        const result=await call("library/renewals/"+encodeURIComponent(requestKey)+"/status");
        if(revision!==libraryRevision)return;
        target.textContent=(result.public_reply||"تمدید هنوز تأیید نشده است.")+" · کد پیگیری: "+requestKey;
        if(result.renewal_confirmed&&result.due_date)target.textContent+=" · سررسید تازه: "+libraryDate(result.due_date);
        watchRenewal(result,target,revision,attempt+1);
      }catch(error){
        if(revision!==libraryRevision)return;
        target.textContent="پیگیری نتیجه ممکن نشد؛ تمدید دوباره درخواست نکن. "+error.message;
        if(error.status!==401&&error.status!==403&&error.status!==404)watchRenewal(renewal,target,revision,attempt+1);
      }
    },15000));
  };
  const branchLabel=document.createElement("label"),allBranches=document.createElement("input");
  allBranches.type="checkbox";allBranches.id="reservation-library-all-branches";
  branchLabel.append(allBranches,document.createTextNode("جست‌وجو در همهٔ کتابخانه‌های سامانه کتابخانه مرکزی اصفهان"));
  node("library-search").append(branchLabel);
  const catalogLabel=document.createElement("label"),catalogType=document.createElement("select");
  catalogType.id="reservation-library-catalog-type";
  for(const [value,label] of [["general","جست‌وجوی جامع (شامل کودک، نوجوان و بزرگسال)"],["children","فقط پایگاه کتاب‌های فارسی کودک"]]){
    const option=document.createElement("option");option.value=value;option.textContent=label;catalogType.append(option);
  }
  catalogType.value="general";
  catalogLabel.append(document.createTextNode("نوع جست‌وجو"),catalogType);node("library-search").append(catalogLabel);
  const teenHelp=document.createElement("p");
  teenHelp.id="reservation-library-teen-help";
  teenHelp.textContent="برای کتاب‌های نوجوان با علامت (ج) یا [ج] کنار رده، جست‌وجوی جامع را انتخاب کن؛ «فقط کودک» پایگاه جداگانهٔ کتاب‌های فارسی کودک را جست‌وجو می‌کند، نه تمام کتاب‌های نوجوان.";
  catalogType.setAttribute("aria-describedby",teenHelp.id);node("library-search").append(teenHelp);
  node("library-search-button").textContent="جست‌وجو در سامانه رسمی کتابخانه";
  node("library-more").hidden=true;
  const clearLibrarySearch=()=>{
    document.dispatchEvent(new CustomEvent("jahesh-library-search-clear"));
    node("library-books").replaceChildren();
    node("library-catalog-status").textContent="جست‌وجوی مستقیم سامانه کتابخانه مرکزی اصفهان؛ نوع جست‌وجو را جامع یا فقط کودک انتخاب کن. پیش‌فرض فقط شهدای محمودآباد است؛ جست‌وجو در همهٔ کتابخانه‌ها هم قابل انتخاب است.";
  };
  allBranches.onchange=clearLibrarySearch;
  catalogType.onchange=clearLibrarySearch;
  node("library-search").onsubmit=event=>{
    event.preventDefault();clearLibrarySearch();
    const query=node("library-query").value.trim();
    if(!query||query.length>200||/[\u0000-\u001f\u007f]/.test(query)){
      node("library-catalog-status").textContent="عبارت جست‌وجو باید بین ۱ تا ۲۰۰ نویسه و بدون نویسهٔ کنترلی باشد.";return;
    }
    if(!["general","children"].includes(catalogType.value)){
      node("library-catalog-status").textContent="نوع جست‌وجو را از فهرست انتخاب کن.";return;
    }
    const encoded=query.split("").map(character=>"\\u"+character.charCodeAt(0).toString(16).toUpperCase().padStart(4,"0")).join("");
    const parameters={q:"(f:-2,t:"+encoded+",c:7)",dts:catalogType.value==="children"?"119":"101,100,113,103,104,105,106,111,119,143,145,154,162",searchType:"indexed",branches:allBranches.checked?"":"50",branchSelectAll:allBranches.checked?"True":"False",sortfield:"0",sorttype:"DESC",digitalStatus:"2",digitalTypes:"1,2,3,4,5,6,7"};
    const address="https://lib.isfahan.ir/dl/search/searchPad.aspx?"+Object.entries(parameters).map(([name,value])=>encodeURIComponent(name)+"="+encodeURIComponent(value)).join("&");
    const external=document.createElement("a");external.href=address;external.target="_blank";external.rel="noopener noreferrer";
    external.textContent="نمایش نتایج در مرورگر";external.className="secondary";
    external.onclick=event=>{
      const app=window.Eitaa?.WebApp;
      if(app?.initData&&typeof app.openLink==="function"){
        try{app.openLink(address);event.preventDefault();}catch{}
      }
    };
    const sameTab=document.createElement("a");sameTab.href=address;sameTab.target="_self";sameTab.rel="noreferrer";
    sameTab.textContent="اگر پنجره جدید باز نشد، در همین صفحه باز کن";
    node("library-books").append(external,sameTab);
    if(typeof navigator!=="undefined"&&typeof navigator.clipboard?.writeText==="function"){
      const copy=document.createElement("button");copy.type="button";copy.className="secondary";copy.textContent="رونوشت نشانی برای مرورگر دیگر";
      copy.onclick=async()=>{
        try{await navigator.clipboard.writeText(address);copy.textContent="نشانی کپی شد؛ در Chrome یا مرورگر گوشی باز کن.";}
        catch{copy.textContent="کپی خودکار ممکن نشد؛ نشانی را از دکمه نمایش نتایج کپی کن.";}
      };
      node("library-books").append(copy);
    }
    node("library-catalog-status").textContent=(catalogType.value==="children"?"کتاب‌های کودک":"فهرست عمومی")+
      (allBranches.checked?" · همه شعب":" · شهدای محمودآباد")+" · در حال جست‌وجو در وب‌اپ؛ لینک سامانه رسمی اختیاری است.";
    document.dispatchEvent(new CustomEvent("jahesh-library-search",{detail:{query,scope:allBranches.checked?"all":"branch",catalog:catalogType.value}}));
  };
  const renewalKeys=new Map();
  const membershipDigits=value=>String(value||"").replace(/[۰-۹٠-٩]/g,digit=>{
    const index="۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(digit);return index<0?digit:String(index%10);}).replace(/[^0-9]/g,"");
  const membershipStoreKey="jahesh-library-membership";
  const membershipStore={read:()=>{try{return localStorage.getItem(membershipStoreKey)||"";}catch{return "";}},
    write:key=>{try{if(key)localStorage.setItem(membershipStoreKey,key);}catch{}}};
  const membershipCall=async(path,payload={})=>{
    if(window.JaheshPublic)return window.JaheshPublic.call(path,payload,{account:true});
    const endpoint=await connectionEndpoint();
    if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw new Error("نشانی امن مرکز در دسترس نیست؛ اطلاعات ارسال نشد.");
    let response;
    try{
      response=await fetch(endpoint.slice(0,-8)+"/web"+path,{method:"POST",credentials:"omit",redirect:"error",cache:"no-store",
        headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),
        ...(typeof AbortSignal!=="undefined"&&AbortSignal.timeout?{signal:AbortSignal.timeout(20000)}:{})});
    }catch{throw Object.assign(new Error("ارتباط قطع شد؛ نتیجهٔ ثبت مشخص نیست؛ دوباره نفرست و با کد پیگیری پیگیری کن."),{unknown:true});}
    let data;
    try{data=await response.json();}catch{throw Object.assign(new Error("پاسخ مرکز قابل بررسی نیست؛ ابتدا نتیجه را پیگیری کن."),{unknown:true});}
    if(!response.ok)throw Object.assign(new Error(response.status===404?"مسیر درخواست عضویت روی درگاه مرکز فعال نشده است.":data.message||"درخواست پذیرفته نشد."),{status:response.status,unknown:response.status>=500});
    return data;
  };
  const membershipStatus=value=>{node("library-membership-status").textContent=value;};
  const membershipReply=(reply,extra)=>{
    const box=node("library-membership-result");box.replaceChildren();
    if(reply)text(box,"p",reply);
    if(extra)text(box,"small",extra);
  };
  const membershipKeys=new Map();
  const membershipSignature=()=>[node("library-membership-national").value,node("library-membership-mobile").value,
    node("library-membership-first").value,node("library-membership-last").value].join("|");
  node("library-membership-submit").onclick=async()=>{
    const button=node("library-membership-submit");
    if(button.disabled)return;
    const first=node("library-membership-first").value.trim(),last=node("library-membership-last").value.trim();
    if(first.length<2||last.length<2){membershipStatus("نام و نام خانوادگی را کامل بنویس.");node("library-membership-first").focus();return;}
    const national=membershipDigits(node("library-membership-national").value.trim());
    if(!/^\d{10}$/.test(national)){membershipStatus("کد ملی باید ۱۰ رقم باشد.");node("library-membership-national").focus();return;}
    const mobile=membershipDigits(node("library-membership-mobile").value.trim());
    if(!/^09\d{9}$/.test(mobile)){membershipStatus("شمارهٔ همراه را مثل ۰۹۱۲۳۴۵۶۷۸۹ بنویس.");node("library-membership-mobile").focus();return;}
    if(!node("library-membership-consent").checked){membershipStatus("برای ثبت درخواست، تیک موافقت لازم است.");node("library-membership-consent").focus();return;}
    const signature=membershipSignature();
    if(!membershipKeys.has(signature))membershipKeys.set(signature,crypto.randomUUID());
    const requestKey=membershipKeys.get(signature);
    button.disabled=true;membershipStatus("در حال ثبت درخواست عضویت…");membershipReply("");
    try{
      const result=await membershipCall("/library/membership-request",{request_key:requestKey,
        first_name:first,last_name:last,father_name:node("library-membership-father").value.trim(),
        national_id:national,mobile,email:node("library-membership-email").value.trim(),
        note:node("library-membership-note").value.trim(),confirm_submission:true});
      const key=result.request_key||requestKey;
      node("library-membership-key").value=key;membershipStore.write(key);
      membershipStatus((result.repeated?"درخواست همین عضو از قبل در صف بود؛ ":"")+(result.status_label||"درخواست ثبت شد")+" · کد پیگیری: "+key);
      membershipReply(result.public_reply||"درخواست عضویت برای بررسی مسئول کتابخانه ثبت شد.",
        "کد پیگیری را نگه دار؛ ساخت عضویت رسمی در سامانهٔ کتابخانهٔ مرکزی اصفهان کار مسئول کتابخانه است و تا آن زمان امانت کتاب انجام نمی‌شود.");
    }catch(error){
      membershipStatus(error.message);
      if(error.unknown){node("library-membership-key").value=requestKey;membershipStore.write(requestKey);
        membershipReply("نتیجهٔ ثبت نامعلوم است؛ فرم را دوباره نفرست.",
          "کد پیگیری "+requestKey+" برای همین مشخصات ساخته شد؛ چند لحظه بعد با «دیدن نتیجهٔ درخواست» وضعیت را بررسی کن.");}
    }finally{button.disabled=false;}
  };
  node("library-membership-check").onclick=async()=>{
    const button=node("library-membership-check");
    if(button.disabled)return;
    const key=node("library-membership-key").value.trim();
    if(!/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(key)){membershipStatus("کد پیگیری را کامل وارد کن.");node("library-membership-key").focus();return;}
    const national=membershipDigits(node("library-membership-national").value.trim());
    if(!/^\d{10}$/.test(national)){membershipStatus("برای پیگیری، کد ملی ۱۰ رقمی همان درخواست را بنویس.");node("library-membership-national").focus();return;}
    button.disabled=true;
    try{
      const result=await membershipCall("/library/membership-status",{request_key:key,national_id:national});
      membershipStatus(result.status_label||"وضعیت درخواست عضویت");
      membershipReply(result.public_reply||"",
        result.approved?"درخواست بررسی و تأیید شده است؛ عضویت رسمی را مسئول کتابخانه در سامانهٔ مرکزی می‌سازد.":"");
    }catch(error){membershipStatus(error.message);}
    finally{button.disabled=false;}
  };
  node("library-membership-key").value=membershipStore.read()||node("library-membership-key").value;
  document.addEventListener("jahesh-library-membership-open",()=>{
    const panel=node("library-membership");
    if(!panel||panel.hidden)return;
    panel.open=true;
    panel.scrollIntoView?.({behavior:"smooth",block:"start"});
    if(!node("library-membership-first").value)node("library-membership-first").focus?.();
  });
  document.addEventListener("jahesh-library-membership-visibility",event=>{
    setLibraryMembershipAllowed(event.detail?.visible!==false);
  });
  document.addEventListener("jahesh-service-open",event=>{
    stopRenewalTracking();
    libraryRevision++;libraryPanel.hidden=event.detail?.service!=="library";
    setLibraryPanelOpen("library-loans","library-loans-toggle",false);
    setLibraryPanelOpen("library-activity-result","library-activity-toggle",false);
    clearLibrarySearch();
    document.getElementById("service-dialog")?.classList.toggle("library-service-open",!libraryPanel.hidden);
    node("library-loans").replaceChildren();node("library-activity-result")?.replaceChildren();node("library-status").textContent="اطلاعات فقط برای صاحب حساب معتبر و پرونده متصل کتابخانه نمایش داده می‌شود؛ ورود وب هم قابل استفاده است.";
    node("library-load").textContent=hasLibrarySession()?"تازه‌سازی عضویت و امانت‌های من":"ورود و مشاهده امانت‌های من";
    if(!libraryPanel.hidden&&hasLibrarySession())node("library-load").onclick();
  });
  document.addEventListener("jahesh-library-search-open",()=>{
    if(libraryPanel.hidden)return;
    const input=node("library-query");
    if(!input)return;
    input.scrollIntoView?.({behavior:"smooth",block:"center"});
    input.focus?.({preventScroll:true});
  });
  document.getElementById("service-dialog")?.addEventListener("close",()=>{
    stopRenewalTracking();
    clearTicketUrls();
    libraryRevision++;node("library-loans").replaceChildren();node("library-activity-result")?.replaceChildren();node("library-status").textContent="";
    setLibraryPanelOpen("library-loans","library-loans-toggle",false);
    setLibraryPanelOpen("library-activity-result","library-activity-toggle",false);
    clearLibrarySearch();
  });
  node("library-load").onclick=async(event)=>{
    if(libraryBusy)return;
    if(event?.automaticRefresh!==true)libraryRefreshAttempts=0;
    if(!hasLibrarySession()){
      libraryResumeAfterLogin=true;
      try{identity();}catch(error){node("library-status").textContent=error.message;}
      return;
    }
    setLibraryPanelOpen("library-loans","library-loans-toggle",true);
    stopRenewalTracking();
    libraryBusy=true;node("library-load").disabled=true;
    const revision=++libraryRevision;
    node("library-loans").replaceChildren();node("library-status").textContent="در حال دریافت اطلاعات کتابخانه…";
    try{
      const polling=event?.automaticRefresh===true;
      const result=await call("library/status",{force_refresh:!polling});if(revision!==libraryRevision)return;
      const membership={active:"فعال",inactive:"غیرفعال",unknown:"نامشخص"};
      const expiry=result.membership_ends_on?libraryDate(result.membership_ends_on):"ثبت نشده";
      const captured=result.captured_at&&Number.isFinite(Date.parse(result.captured_at))?" · آخرین دریافت از سامانه کتابخانه مرکزی اصفهان: "+date(result.captured_at):"";
      node("library-status").textContent=(result.membership_status_label||("عضویت: "+(membership[result.membership_status]||"نامشخص")))+
        " · اعتبار تا: "+expiry+captured+" · "+result.notice;
      if(["active","inactive"].includes(result.membership_status))setLibraryMembershipAllowed(false);
      const link=result.link||{};
      if(link.required){
        const form=document.createElement("article");form.className="reservation-result";
        text(form,"h4","اتصال پروندهٔ کتابخانه");
        text(form,"p",link.action||"برای مشاهدهٔ امانت‌های خود، کد ملی را ثبت و تأیید کنید.");
        const field=document.createElement("input");field.type="text";field.inputMode="numeric";field.maxLength=10;field.placeholder="کد ملی ۱۰ رقمی";
        const consent=document.createElement("input");consent.type="checkbox";
        const label=document.createElement("label");label.append(consent,document.createTextNode("ثبت درخواست اتصال با کد ملی خودم را تأیید می‌کنم."));
        const button=document.createElement("button");button.type="button";button.textContent="اتصال پروندهٔ کتابخانه";
        const notice=text(form,"p","");notice.setAttribute("role","status");
        button.onclick=async()=>{
          if(libraryBusy||revision!==libraryRevision)return;
          if(!consent.checked){notice.textContent="ابتدا تأیید اتصال را علامت بزنید.";return;}
          if(!/^\d{10}$/.test(field.value.trim())){notice.textContent="کد ملی باید ۱۰ رقم باشد.";return;}
          libraryBusy=true;button.disabled=true;
          try{
            const answer=await call("library/link",{national_id:field.value.trim(),confirm_submission:true});
            if(revision!==libraryRevision)return;
            notice.textContent=answer.action||"درخواست اتصال ثبت شد.";
            button.textContent=answer.linked?"اتصال ثبت شد":"درخواست ثبت شد";
            if(!answer.linked)setTimeout(()=>{if(revision===libraryRevision&&!libraryPanel.hidden&&hasLibrarySession())node("library-load").onclick({automaticRefresh:true});},5000);
          }catch(error){if(revision===libraryRevision){notice.textContent=error.message;button.disabled=false;}}
          finally{libraryBusy=false;}
        };
        form.append(field,label,button,notice);
        node("library-loans").append(form);
      }
      const renewals=Array.isArray(result.renewals)?result.renewals:[];
      for(const renewal of renewals){
        const progress=document.createElement("article");progress.className="reservation-result";
        text(progress,"h4",renewal.renewal_confirmed?"تمدید تأیید شد":"پیگیری تمدید کتاب");
        const progressNotice=text(progress,"p",renewal.public_reply||"در انتظار بررسی رسمی");
        progressNotice.setAttribute("role","status");
        watchRenewal(renewal,progressNotice,revision);
        text(progress,"p","بارکد: "+renewal.barcode+" · کد پیگیری: "+renewal.request_key);
        if(renewal.renewal_confirmed&&renewal.due_date)text(progress,"p","سررسید تازه: "+libraryDate(renewal.due_date));
        node("library-loans").append(progress);
      }
      const baseline=polling?event.baseline:result.captured_at;
      const waiting=["pending","claimed"].includes(result.refresh_status)||(polling&&baseline&&result.fresh&&result.captured_at===baseline);
      if(!result.fresh||waiting){
        if(waiting&&libraryRefreshAttempts<12){
          if(!result.fresh&&result.worker_online===false&&libraryRefreshAttempts>=1){
            node("library-status").textContent="میز داخلی کتابخانه در این لحظه پاسخ نمی‌دهد؛ درخواست شما ثبت شده و به‌محض باز شدن پنجره‌ی کتابخانه در جهش، وضعیت تازه دریافت می‌شود. دوباره تلاش خودکار متوقف شد."+captured;
            libraryRefreshAttempts=12;return;
          }
          if(result.fresh)node("library-status").textContent+=" · این آخرین وضعیت ثبت‌شده است؛ پاسخ تازهٔ کتابخانه هنوز نرسیده است.";
          else node("library-status").textContent="در حال دریافت وضعیت تازهٔ همین پرونده از سامانه کتابخانه مرکزی اصفهان…"+captured;
          libraryRefreshAttempts++;
          libraryRefreshTimer=setTimeout(()=>{
            libraryRefreshTimer=null;
            if(revision!==libraryRevision||libraryPanel.hidden||!hasLibrarySession())return;
            if(document.visibilityState==="hidden"||navigator.onLine===false){
              node("library-status").textContent="برای ادامهٔ دریافت اطلاعات، صفحه را باز نگه دارید و وضعیت را تازه کنید.";return;
            }
            return node("library-load").onclick({automaticRefresh:true,baseline});
          },15000);
        }else if(waiting){
          node("library-status").textContent+=(result.fresh?" · ":" ")+"دریافت پاسخ تازهٔ سامانه کتابخانه مرکزی اصفهان بیشتر طول کشیده است. درخواست ثبت‌شده را دوباره نفرستید.";
        }
        if(!result.fresh)return;
      }
      if(!waiting)libraryRefreshAttempts=0;
      if(result.activity)renderLibraryActivity(result.activity,++libraryActivityRevision);
      const fine=result.financial?.unpaid_fines_rial;
      node("library-status").textContent+=" · "+(Number.isSafeInteger(fine)?"جریمهٔ پرداخت‌نشده: "+number(fine)+" ریال":"مبلغ جریمه در پاسخ رسمی مشخص نشده است.");
      if(result.loan_policy){
        const policy=result.loan_policy;
        text(node("library-loans"),"p",`مدت معمول امانت: ${number(policy.loan_days)} روز. تمدید پیشنهادی: ${number(policy.renewal_days)} روز. امکان تمدید از ${number(policy.renewal_window_days_before_due||2)} روز پیش از تاریخ بازگشت کتاب (سررسید) فعال می‌شود؛ پس از آن نیز تا زمانی که جریمه از حد مجاز (${number(policy.renewal_fine_limit_toman||24000)} تومان) بیشتر نشود، تمدید ممکن است. بررسی نهایی را سامانه کتابخانه مرکزی اصفهان هنگام درخواست انجام می‌دهد.`);
      }
      if(!result.loans.length)text(node("library-loans"),"p","در آخرین اطلاعات معتبر، امانتی ثبت نشده است.");
      for(const loan of result.loans){
        const card=document.createElement("article");card.className="reservation-result";
        text(card,"h4",loan.book||"کتاب");
        if(loan.loan_date)text(card,"p","تاریخ امانت: "+libraryDate(loan.loan_date));
        if(loan.due_date){
          text(card,"p","سررسید: "+libraryDate(loan.due_date));
          const dueHref=loanDueCalendarHref(loan);
          if(dueHref){
            const link=document.createElement("a");link.className="secondary";link.textContent="افزودن سررسید به تقویم";
            link.href=dueHref;
            link.download="jahesh-loan-"+String(loan.barcode||"book").replace(/[^A-Za-z0-9_-]/g,"")+".ics";
            card.append(link);
          }
        }
        if(loan.overdue_days)text(card,"p",number(loan.overdue_days)+" روز دیرکرد"+(loan.estimated_fine_toman!=null?" · برآورد جریمه: "+number(loan.estimated_fine_toman)+" تومان":""));
        if(loan.barcode&&result.membership_status!=="active"){
          text(card,"p",result.membership_status==="inactive"?
            "عضویت غیرفعال است؛ درخواست تمدید ثبت نمی‌شود.":
            "وضعیت عضویت رسمی هنوز تأیید نشده؛ ابتدا وضعیت را تازه کنید.");
        } else if(loan.barcode&&result.membership_status==="active"&&result.can_request_renewal!==true){
          text(card,"p","برای تمدید، ابتدا وضعیت لحظه‌ای کتابخانه را تازه کنید («تازه‌سازی عضویت و امانت‌های من»).");
        } else if(loan.barcode&&result.membership_status==="active"){
          const pending=renewals.find(renewal=>renewal.barcode===loan.barcode&&["pending","claimed"].includes(renewal.status));
          if(pending){
            text(card,"p","درخواست این کتاب در صف است؛ برای دیدن نتیجه، وضعیت کتابخانه را تازه کن.");
            if(pending.estimated_due_date)text(card,"p","سررسید پیشنهادی (تأییدنشده): "+libraryDate(pending.estimated_due_date));
            node("library-loans").append(card);continue;
          }
          if(loan.estimated_renewal_due_date)text(card,"p","در صورت تأیید، سررسید پیشنهادی: "+libraryDate(loan.estimated_renewal_due_date));
          const label=document.createElement("label"),consent=document.createElement("input");consent.type="checkbox";
          consent.onchange=()=>{if(consent.checked){clearTimeout(libraryRefreshTimer);libraryRefreshTimer=null;}};
          label.append(consent,document.createTextNode("ثبت درخواست تمدید همین کتاب در صف سامانه کتابخانه مرکزی اصفهان را تأیید می‌کنم."));card.append(label);
          const button=document.createElement("button");button.type="button";button.className="secondary";button.textContent="درخواست تمدید";card.append(button);
          const notice=text(card,"p","");notice.setAttribute("role","status");
          const signature=loan.barcode+":"+loan.due_date;
          button.onclick=async()=>{
            if(!consent.checked){notice.textContent="ابتدا ثبت درخواست بررسی را تأیید کن.";return;}
            if(libraryBusy||revision!==libraryRevision)return;
            libraryBusy=true;button.disabled=true;
            if(!renewalKeys.has(signature))renewalKeys.set(signature,crypto.randomUUID());
            try{
              const response=await call("library/renew-request",{request_key:renewalKeys.get(signature),barcode:loan.barcode,confirm_submission:true});
              if(revision!==libraryRevision)return;
              notice.textContent=response.renewal_confirmed?"تمدید رسمی تأیید شد. کد پیگیری: "+response.request_key:
                (response.public_reply||"درخواست در صف بررسی کتابخانه ثبت شد؛ تمدید هنوز تأیید نشده است.")+" کد پیگیری: "+response.request_key+(response.estimated_due_date?" · سررسید پیشنهادی: "+libraryDate(response.estimated_due_date):"");
              button.textContent="درخواست ثبت شد";
              watchRenewal({...response,status:response.status||"pending"},notice,revision);
            }catch(error){if(revision===libraryRevision){notice.textContent=error.message;button.textContent="تکرار امن همان درخواست";button.disabled=false;}}
            finally{libraryBusy=false;}
          };
        }
        if(loan.barcode&&loan.due_date){
          const reminder=document.createElement("button");reminder.type="button";reminder.className="secondary";reminder.textContent="یادآوری سررسید در اعلان‌های من";card.append(reminder);
          const reminderNotice=text(card,"p","");reminderNotice.setAttribute("role","status");
          reminder.onclick=async()=>{
            if(reminder.disabled)return;
            reminder.disabled=true;reminderNotice.textContent="در حال ثبت یادآوری…";
            try{
              const response=await reminderCall({kind:"library",barcode:loan.barcode,due_date:loan.due_date});
              reminderNotice.textContent=response?.message||"یادآوری ثبت شد.";
              reminder.textContent="یادآوری ثبت شد";
            }catch(error){reminderNotice.textContent=error?.message||"ثبت یادآوری ممکن نشد.";reminder.disabled=false;}
          };
        }
        node("library-loans").append(card);
      }
      const readyBooks=Array.isArray(result.reservations)?result.reservations:[];
      if(readyBooks.length){
        text(node("library-loans"),"h4","کتاب‌های آمادهٔ امانت");
        for(const row of readyBooks){
          const card=document.createElement("article");card.className="reservation-result";
          text(card,"h4",row.book||"کتاب");
          if(row.barcode)text(card,"p","بارکد: "+row.barcode);
          if(row.ready_at)text(card,"p","آماده از: "+libraryDate(row.ready_at));
          if(row.expires_at)text(card,"p","مهلت دریافت: "+libraryDate(row.expires_at));
          node("library-loans").append(card);
        }
      }
    }catch(error){
      if(error.status===401)libraryResumeAfterLogin=true;
      if(revision===libraryRevision)node("library-status").textContent=error.message;
    }
    finally{libraryBusy=false;node("library-load").disabled=false;}
  };
  let libraryActivityRevision=0,libraryActivityBusy=false;
  const activityBehaviorClass=behavior=>({
    early:"activity-good",on_time:"activity-good",late:"activity-late",
    active:"activity-neutral",active_overdue:"activity-late",
    renewed:"activity-neutral",cancelled:"activity-neutral"}[behavior]||"activity-neutral");
  const renderLibraryActivity=(result,revision)=>{
    const box=node("library-activity-result");
    if(!box||revision!==libraryActivityRevision)return;
    box.replaceChildren();
    if(!result.available){
      text(box,"p",result.notice||result.action||"برای مشاهدهٔ کارکرد، ابتدا پروندهٔ کتابخانه را متصل کنید.");
      return;
    }
    const summary=result.summary||{};
    const head=document.createElement("article");head.className="reservation-result";
    text(head,"h4","کارکردهای من");
    text(head,"p","وضعیت رفتاری: "+(summary.behavior_label||"—"));
    text(head,"p","کل امانت‌ها: "+number(summary.total_loans||0)+
      " · در امانت: "+number(summary.currently_borrowed||0)+
      " · بازگردانده: "+number(summary.returned||0));
    text(head,"p","به‌موقع: "+number((summary.on_time||0)+(summary.early||0))+
      " · زودتر: "+number(summary.early||0)+
      " · با تأخیر: "+number(summary.late||0)+
      " · دیرکرد جاری: "+number(summary.active_overdue||0));
    if(summary.total_overdue_days)text(head,"p","مجموع روزهای دیرکرد: "+number(summary.total_overdue_days)+" روز");
    if(summary.total_fine_rial)text(head,"p","مجموع جریمهٔ ثبت‌شده: "+number(summary.total_fine_rial)+" ریال");
    if(result.captured_at&&Number.isFinite(Date.parse(result.captured_at)))
      text(head,"p","آخرین دریافت از سامانه: "+date(result.captured_at));
    if(result.notice)text(head,"p",result.notice);
    box.append(head);
    const rows=Array.isArray(result.loans)?result.loans:[];
    if(!rows.length){text(box,"p","هنوز امانتی برای این پرونده ثبت نشده است.");return;}
    for(const row of rows){
      const card=document.createElement("article");card.className="reservation-result";
      text(card,"h4",row.book||"کتاب");
      if(row.barcode)text(card,"p","بارکد: "+row.barcode);
      if(row.loan_date)text(card,"p","تاریخ امانت: "+libraryDate(row.loan_date));
      if(row.due_date)text(card,"p","سررسید: "+libraryDate(row.due_date));
      if(row.returned_at&&Number.isFinite(Date.parse(row.returned_at)))
        text(card,"p","تاریخ بازگشت: "+date(row.returned_at));
      const badge=text(card,"p",row.behavior_label||row.status_label||"");
      badge.className=activityBehaviorClass(row.behavior);
      if(row.overdue_days)text(card,"p","دیرکرد: "+number(row.overdue_days)+" روز");
      if(row.fine_rial)text(card,"p","جریمهٔ ثبت‌شده: "+number(row.fine_rial)+" ریال");
      box.append(card);
    }
  };
  const loadLibraryActivity=async(automatic=false)=>{
    if(libraryActivityBusy)return;
    if(!hasLibrarySession()){
      if(!automatic){try{identity();}catch(error){node("library-status").textContent=error.message;}}
      return;
    }
    setLibraryPanelOpen("library-activity-result","library-activity-toggle",true);
    libraryActivityBusy=true;
    const revision=++libraryActivityRevision;
    const box=node("library-activity-result");
    if(box&&!automatic)box.textContent="در حال دریافت کارکردهای شما…";
    try{
      const result=await call("library/activity");
      renderLibraryActivity(result,revision);
    }catch(error){
      if(revision===libraryActivityRevision&&box)box.textContent="دریافت کارکردها ممکن نشد: "+error.message;
    }finally{libraryActivityBusy=false;}
  };
  node("library-activity").onclick=()=>loadLibraryActivity(false);
  if(typeof jalaliPickerScan==="function")jalaliPickerScan(container);
  if(selectedShowId)node("load").onclick();
  paintGuideIndex();
  const guideIndexBox=node("guide-index");
  if(guideIndexBox){
    guideIndexBox.addEventListener("toggle",()=>{
      if(!guideIndexBox.open)return;
      if(!gameProgramLoaded)void loadGameProgram();
      if(!cafeProgramLoaded)void loadCafeProgram();
    });
  }
})();
