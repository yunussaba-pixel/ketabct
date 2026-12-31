/* connect.js */
"use strict";
const connectButton = document.getElementById("connect");
const connectStatus = document.getElementById("status");
let refreshWritePermission = false;
let pendingGatewayDiscovery;
let cachedGatewayEndpoint = null;
const GATEWAY_CACHE_KEY = "jahesh-gateway-endpoint";
function storedGatewayEndpoint() {
  try {
    const saved = JSON.parse(localStorage.getItem(GATEWAY_CACHE_KEY) || "null");
    if (saved && typeof saved.endpoint === "string" && Number(saved.expiresAt) > Date.now()) return saved;
  } catch {}
  return null;
}
function rememberGatewayEndpoint(endpoint, expiresAt) {
  try { localStorage.setItem(GATEWAY_CACHE_KEY, JSON.stringify({endpoint, expiresAt})); } catch {}
}
async function connectionEndpoint() {
  if (!connectButton.dataset?.gatewayManifest) return "/connect";
  if (cachedGatewayEndpoint && cachedGatewayEndpoint.expiresAt > Date.now()) return cachedGatewayEndpoint.endpoint;
  const stored = storedGatewayEndpoint();
  if (stored) { cachedGatewayEndpoint = stored; return stored.endpoint; }
  if (!pendingGatewayDiscovery) {
    pendingGatewayDiscovery = discoverGatewayWithRetry()
      .then(endpoint => {
        if (!cachedGatewayEndpoint || cachedGatewayEndpoint.endpoint !== endpoint
            || cachedGatewayEndpoint.expiresAt <= Date.now()) {
          cachedGatewayEndpoint = {endpoint, expiresAt: Date.now() + 30000};
        }
        return endpoint;
      })
      .finally(() => { pendingGatewayDiscovery = null; });
  }
  return pendingGatewayDiscovery;
}
connectionEndpoint.invalidate = () => {
  cachedGatewayEndpoint = null;
  try { localStorage.removeItem(GATEWAY_CACHE_KEY); } catch {}
};
async function discoverGatewayWithRetry() {
  try {
    return await discoverGateway();
  } catch (first) {
    await new Promise(resolve => setTimeout(resolve, 1500));
    try {
      return await discoverGateway();
    } catch {
      throw first;
    }
  }
}
async function discoverGateway() {
  let invalidManifest = false;
  const checkedOrigins = new Set();
  const sources = [
    "https://api.github.com/repos/yunussaba-pixel/ketabct/contents/gateway.json?ref=gateway-state&fresh=",
    "https://raw.githubusercontent.com/yunussaba-pixel/ketabct/gateway-state/gateway.json?fresh="
  ];
  for (const source of sources) {
    try {
      const response = await fetch(source + Date.now(), {
        credentials: "omit", cache: "no-store", redirect: "error",
        headers: {Accept: "application/vnd.github.raw+json"},
        ...(typeof AbortSignal !== "undefined" && AbortSignal.timeout ? {signal: AbortSignal.timeout(5000)} : {})
      });
      if (!response.ok) throw new Error("gateway discovery unavailable");
      const manifest = await response.json();
      const now = Date.now() / 1000;
      if (!manifest || manifest.version !== 1 || manifest.status !== "ready" ||
          !Number.isInteger(manifest.generated_at) || !Number.isInteger(manifest.expires_at) ||
          manifest.generated_at > now + 30 || manifest.expires_at <= now ||
          manifest.expires_at <= manifest.generated_at || manifest.expires_at - manifest.generated_at > 600 ||
          typeof manifest.origin !== "string" ||
          !/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)$/.test(manifest.origin)) {
        invalidManifest = true;
        continue;
      }
      if (checkedOrigins.has(manifest.origin)) continue;
      checkedOrigins.add(manifest.origin);
      const health = await fetch(manifest.origin + "/healthz", {
        credentials: "omit", cache: "no-store", redirect: "error",
        ...(typeof AbortSignal !== "undefined" && AbortSignal.timeout ? {signal: AbortSignal.timeout(12000)} : {})
      });
      if (health.ok && (await health.json()).mode === "connection_test_only") {
        const endpoint = manifest.origin + "/connect";
        const expiresAt = Math.min(manifest.expires_at * 1000, Date.now() + 120000);
        cachedGatewayEndpoint = {endpoint, expiresAt};
        rememberGatewayEndpoint(endpoint, expiresAt);
        return endpoint;
      }
    } catch {
      continue;
    }
  }
  throw new Error(invalidManifest
    ? "نشانی سرور مرکز منقضی یا غیرفعال است؛ اپراتور باید درگاه، تونل و انتشار نشانی را راه‌اندازی کند. اطلاعات شما ارسال نشد."
    : "نشانی سرور مرکز دریافت نشد؛ ارتباط اینترنت یا سرویس انتشار نشانی را بررسی کنید. اطلاعات شما ارسال نشد.");
}
connectButton.addEventListener("click", async () => {
  if (connectButton.disabled) return;
  const app = window.Eitaa && window.Eitaa.WebApp;
  if (!app || !app.initData) {
    connectStatus.textContent = "این صفحه را از دکمه خدمات مرکز داخل برنامک ایتا باز کنید.";
    return;
  }
  connectButton.disabled = true;
  connectStatus.textContent = "در حال بررسی اتصال…";
  let submitted = false;
  try {
    if (refreshWritePermission || !app.initDataUnsafe?.user?.allows_write_to_pm) {
      if (typeof app.requestWriteAccess !== "function") {
        connectStatus.textContent = "برای دریافت اجازه پیام، ایتا را به‌روز کنید.";
        connectButton.disabled = false;
        return;
      }
      const allowed = await new Promise(resolve => app.requestWriteAccess(resolve));
      if (!allowed) {
        connectStatus.textContent = "اجازه پیام داده نشد؛ هیچ پیام آزمایشی درخواست نشد.";
        connectButton.disabled = false;
        return;
      }
    }
    const endpoint = await connectionEndpoint();
    submitted = true;
    const response = await fetch(endpoint, {
      method: "POST", credentials: "omit", cache: "no-store", redirect: "error",
      ...(typeof AbortSignal !== "undefined" && AbortSignal.timeout ? {signal: AbortSignal.timeout(20000)} : {}),
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({init_data: app.initData, confirm_test_message: true})
    });
    const result = await response.json();
    if (!response.ok) {
      if (typeof result.message === "string" && result.message.includes("EITAA_PERMISSION")) {
        refreshWritePermission = true;
      }
      connectStatus.textContent = result.message || "اتصال تکمیل نشد؛ با مسئول مرکز هماهنگ کنید.";
      connectButton.disabled = false;
      return;
    }
    connectStatus.textContent = result.status === "accepted"
      ? (result.repeated ? "این حساب در ۲۴ ساعت اخیر آزمایش شده؛ پیام تکراری نفرستادیم. گفت‌وگو را بررسی کنید." : "سرویس درخواست پیام را پذیرفت؛ گفت‌وگوی برنامک در ایتا را بررسی کنید. تحویل قطعی هنوز تأیید نشده است.")
      : "نتیجه ارسال قطعی نیست؛ ابتدا گفت‌وگوی برنامک را بررسی کنید. برای جلوگیری از پیام تکراری، ارسال مجدد خودکار انجام نمی‌شود.";
  } catch {
    connectButton.disabled = submitted;
    connectStatus.textContent = submitted
      ? "ارتباط قطع شد؛ نتیجه ممکن است ثبت شده باشد. ابتدا گفت‌وگوی برنامک را بررسی کنید؛ پیام خودکار تکرار نمی‌شود."
      : "مسیر ارتباط مرکز فعلاً آماده نیست یا نشانی آن منقضی شده است؛ اطلاعات حساب ارسال نشد. کمی بعد دوباره همین دکمه را بزنید.";
  }
});
/* public_web.js */
"use strict";
(() => {
  const mount=document.getElementById("web-account");
  if(!mount)return;
  const signed=()=>window.Eitaa?.WebApp?.initData||"";
  let token="",expires="",busy=false,authMode=null,accountVisible=false,profile=null,profileRevision=0;
  let memberChallenge="";
  let profileCompleting=false;
  let familyProfiles=[],activeFamilyId="";
  let entryMode="member",pendingProfile=null;
  let phoneChallenge="",phoneProof="",verifiedPhone="",phoneStage="start",phoneRetryAt=0;
  let pendingReferral="",referralFromLink="";
  try{referralFromLink=typeof URLSearchParams!=="undefined"?new URLSearchParams(window.location?.search||"").get("ref")||"":"";}catch{referralFromLink="";}
  referralFromLink=referralFromLink.trim().slice(0,64);
  const durableStorage=()=>{try{return localStorage;}catch{return null;}};
  const temporaryStorage=()=>{try{return sessionStorage;}catch{return null;}};
  let referralInfo={code:"",count:0};
  let lastLoyalty=null;
  let libraryMembershipVisible=true;
  const hasLibraryMembership=data=>Boolean(data&&(
    data.library_member===true||data.library_active===true||
    ["active","inactive"].includes(data.library_membership_status)));
  const applyLibraryMembershipVisibility=data=>{
    const hidden=hasLibraryMembership(data);
    libraryMembershipVisible=!hidden;
    if(typeof document.querySelectorAll==="function"){
      for(const button of document.querySelectorAll("[data-library-membership]"))button.hidden=hidden;
    }
    const panel=document.getElementById("reservation-library-membership");
    if(panel){panel.hidden=hidden;if(hidden)panel.open=false;}
    document.dispatchEvent(new CustomEvent("jahesh-library-membership-visibility",{
      detail:{visible:!hidden,hasMembership:hidden,status:data?.library_membership_status||"none"}}));
  };
  const homeReminderKey="jahesh-home-reminder-dismissed";
  const snapshotStoreKey="jahesh-offline-snapshot";
  const dayStamp=(date=new Date())=>date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
  const readLocal=key=>{try{return (durableStorage()||temporaryStorage())?.getItem(key)||"";}catch{return "";}};
  const writeLocal=(key,value)=>{try{(durableStorage()||temporaryStorage())?.setItem(key,value);}catch{}};
  const tehranDay=value=>{try{return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Tehran"}).format(new Date(value));}catch{return "";}};
  for(const storage of [durableStorage(),temporaryStorage()]){
    try{
      const saved=JSON.parse(storage?.getItem("jahesh-public-session")||"null");
      if(saved&&/^[A-Za-z0-9_-]{43}$/.test(saved.token)&&Date.parse(saved.expires_at)>Date.now()){
        token=saved.token;expires=saved.expires_at;
        if(saved.auth_mode==="web")authMode="web";
        break;
      }
    }catch{}
  }
  mount.innerHTML=`<button id="web-account-toggle" type="button" class="secondary">ورود / حساب من</button>
    <section id="web-account-panel" class="reservation-panel" hidden aria-label="ورود و ثبت‌نام">
    <h2>حساب من</h2><p id="web-account-intro">برای ادامه خدمات وارد حساب خودت شو یا ثبت‌نام کن.</p>
    <section id="web-profile-card" class="member-profile-card" aria-label="مشخصات پرونده" hidden>
    <h3>پروفایل من</h3><div id="web-family-switcher" class="family-switcher" role="tablist" aria-label="انتخاب پروفایل" hidden></div>
    <button id="web-family-add-open" type="button" class="secondary" hidden>افزودن فرزند به حساب</button>
    <form id="web-family-add-form" hidden>
    <p class="muted small">فرزند را یک‌بار اینجا ثبت کن تا هم پرونده و خدمات کتابخانه برایش ساخته شود و هم بتوانی از همین حساب بین پروفایل‌ها جابه‌جا شوی. شمارهٔ همراه الزامی است.</p>
    <label>نام<input name="first_name" maxlength="100" required autocomplete="given-name"></label>
    <label>نام خانوادگی<input name="last_name" maxlength="100" required autocomplete="family-name"></label>
    <label>نام پدر<input name="father_name" maxlength="100" autocomplete="off"></label>
    <label>کد ملی فرزند<input name="national_id" inputmode="numeric" minlength="10" maxlength="10" dir="ltr" required autocomplete="off"></label>
    <label>تاریخ تولد<input name="child_birth_date" type="date" dir="ltr" autocomplete="off"></label>
    <label>جنسیت<select name="gender"><option value="unspecified">نامشخص</option><option value="female">دختر</option><option value="male">پسر</option></select></label>
    <label>شماره همراه<input name="phone" type="tel" inputmode="tel" maxlength="20" dir="ltr" required autocomplete="tel"></label>
    <div class="family-add-actions"><button type="submit" class="primary">ثبت فرزند</button><button id="web-family-add-cancel" type="button" class="secondary">انصراف</button></div>
    </form>
    <p id="web-family-add-status" role="status" aria-live="polite"></p>
    <section id="web-family-tree" class="reservation-panel" hidden aria-label="شجرهٔ خانواده">
    <h3>شجرهٔ خانواده</h3><p>والدین، فرزندان و خواهر/برادرهای متصل به این پرونده.</p>
    <button id="web-family-tree-load" type="button" class="secondary">نمایش شجرهٔ خانواده</button>
    <p id="web-family-tree-status" role="status" aria-live="polite"></p>
    <div id="web-family-tree-list" class="my-program-list"></div></section>
    <section id="web-library-membership" class="reservation-panel" hidden aria-label="عضویت کتابخانه">
    <h3>عضویت کتابخانه</h3><p>درخواست عضویت کتابخانهٔ شهدای محمودآباد (سامانهٔ کتابخانهٔ مرکزی اصفهان) برای همین پروفایل فعال؛ مسئول کتابخانه آن را بررسی و عضویت رسمی را می‌سازد.</p>
    <label id="web-library-membership-phone-label" hidden>شمارهٔ همراه (الزامی)<input id="web-library-membership-phone" type="tel" inputmode="tel" maxlength="20" dir="ltr" autocomplete="tel"></label>
    <button id="web-library-membership-request" type="button" class="primary">ثبت درخواست عضویت کتابخانه برای این پروفایل</button>
    <p id="web-library-membership-status" role="status" aria-live="polite"></p>
    <div id="web-library-membership-result" class="my-program-list"></div></section>
    <p id="web-profile-full-name"></p>
    <div id="web-loyalty" class="member-loyalty" hidden aria-label="باشگاه مشتریان"></div>
    <div id="web-profile-completion" hidden><p>برای تکمیل مشخصات پرونده، با مسئول مرکز در ارتباط باش. نیازی به ثبت‌نام دوباره نیست.</p>
    <a href="https://eitaa.com/ketab6332" target="_blank" rel="noopener noreferrer">گفت‌وگو با مرکز در ایتا</a></div></section>
    <nav id="web-my-services" aria-label="خدمات حساب من" hidden><button id="web-my-reservations" type="button" class="primary">رزروها، پرداخت‌ها و بلیت‌های من</button><button type="button" data-service="cinema" class="secondary">فیلم‌ها و رزرو سینما</button><button type="button" data-service="games" class="secondary">رزرو بازیکده</button><button type="button" data-service="cafe" class="secondary">رزرو کافه</button><button type="button" data-service="library" class="secondary">عضویت و امانت‌های من</button><button id="web-my-activity-open" type="button" class="secondary">کارنامهٔ فعالیت من</button><button id="web-message-archive-open" type="button" class="secondary">آرشیو پیام‌ها</button></nav>
    <section id="web-my-program" class="reservation-panel" hidden aria-label="برنامهٔ من">
    <h3>برنامهٔ من</h3><p>نوبت‌ها و رزروهای پیش‌روی تو در یک نگاه؛ برای هر مورد می‌توانی فایل تقویم را ذخیره کنی.</p>
    <button id="web-my-program-load" type="button" class="secondary">نمایش برنامهٔ من</button>
    <p id="web-my-program-status" role="status" aria-live="polite"></p>
    <div id="web-my-program-list" class="my-program-list"></div></section>
    <section id="web-week-reminders" class="reservation-panel" hidden aria-label="یادآوری رویدادهای هفته">
    <h3>یادآوری رویدادهای هفته</h3><p>برنامه‌های پیش‌روی مرکز در هفتهٔ آینده؛ برای هر مورد فایل تقویم را ذخیره کن تا یادآوری بگیری.</p>
    <p id="web-week-reminders-status" role="status" aria-live="polite"></p>
    <div id="web-week-reminders-list" class="my-program-list"></div></section>
    <section id="web-my-notifications" class="reservation-panel" hidden aria-label="اعلان‌های من">
    <h3>اعلان‌های من <span id="web-notifications-badge" class="notification-badge" hidden></span></h3><p>پیام‌ها و اطلاع‌رسانی‌های مرکز برای تو.</p>
    <button id="web-my-notifications-load" type="button" class="secondary">نمایش اعلان‌های من</button>
    <button id="web-browser-reminders" type="button" class="secondary">یادآوری مرورگر</button>
    <p id="web-browser-reminders-status" role="status" aria-live="polite"></p>
    <p id="web-my-notifications-status" role="status" aria-live="polite"></p>
    <div id="web-my-notifications-list" class="my-program-list"></div></section>
    <section id="web-my-activity" class="reservation-panel" hidden aria-label="کارنامهٔ فعالیت من">
    <h3>کارنامهٔ فعالیت من</h3><p>خلاصهٔ بازدیدها، سانس‌های بازی، امانت کتاب، پرداخت‌ها و رزروهای تو در یک نگاه.</p>
    <button id="web-my-activity-load" type="button" class="secondary">نمایش کارنامهٔ فعالیت</button>
    <p id="web-my-activity-status" role="status" aria-live="polite"></p>
    <div id="web-my-activity-list" class="my-program-list"></div></section>
    <section id="web-message-archive" class="reservation-panel" hidden aria-label="آرشیو پیام‌ها">
    <h3>آرشیو پیام‌ها و پیامک‌ها</h3><p>پیام‌ها و اطلاع‌رسانی‌هایی که مرکز برای تو فرستاده، اینجا برای پیگیری نگه داشته می‌شود.</p>
    <button id="web-message-archive-load" type="button" class="secondary">نمایش آرشیو پیام‌ها</button>
    <p id="web-message-archive-status" role="status" aria-live="polite"></p>
    <div id="web-message-archive-list" class="my-program-list"></div></section>
    <section id="web-benefit" class="reservation-panel" hidden aria-label="کارت هدیه و کد">
    <h3>کارت هدیهٔ مرکز</h3><p>کد کارت هدیه را وارد کن تا به اعتبار حساب اضافه شود. کدهای تخفیف هنگام پرداخت فاکتور اعمال می‌شوند و اینجا شارژ نمی‌شوند.</p>
    <form id="web-benefit-form"><label>کد کارت هدیه<input id="web-benefit-code" name="code" autocomplete="off" maxlength="64" minlength="4" dir="ltr" required></label>
    <button type="submit" class="primary">افزودن به اعتبار حساب</button></form>
    <p id="web-benefit-status" role="status" aria-live="polite"></p></section>
    <button id="web-profile-refresh" type="button" class="secondary" hidden>به‌روزرسانی نام و عکس پرونده</button><p id="web-profile-status" role="status" aria-live="polite"></p>
    <button id="web-assistant" type="button" class="secondary" hidden>دستیار شخصی · فعالیت‌ها و مزایای من</button>
    <section id="web-assistant-result" class="reservation-panel" hidden aria-live="polite"></section>
    <label id="web-remember-choice" hidden><input id="web-remember" type="checkbox" checked> در این دستگاه شخصی وارد بمانم (تا ۳۰ روز). در دستگاه مشترک این گزینه را بردار.</label>
    <p id="web-account-status" role="status" aria-live="polite"></p>
    <nav id="web-entry-methods" aria-label="ورود و ثبت‌نام"><button id="web-choose-member" type="button" class="secondary" aria-pressed="true">ورود</button><button id="web-choose-signup" type="button" class="secondary" aria-pressed="false">ثبت‌نام</button></nav>
    <section id="web-phone-panel" hidden aria-label="ثبت‌نام عضو جدید">
    <h3>ثبت‌نام عضو جدید با همراه</h3>
    <p>مشخصات را وارد کن، کد پیامک را تأیید کن و خدمات را ادامه بده. پیامک دسترسی به شماره را تأیید می‌کند، نه مالکیت قانونی سیم‌کارت را.</p>
    <form id="web-phone-start-form">
    <label>نام<input name="first_name" autocomplete="given-name" maxlength="80" required></label>
    <label>نام خانوادگی<input name="last_name" autocomplete="family-name" maxlength="80" required></label>
    <label>نام پدر<input name="father_name" maxlength="100" required></label>
    <label>کد ملی<input name="national_id" inputmode="numeric" minlength="10" maxlength="10" dir="ltr" autocomplete="off" required></label>
    <label>شماره همراه<input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" required dir="ltr"></label>
    <label>کد معرف (اختیاری)<input name="referral" maxlength="64" dir="ltr" autocomplete="off" placeholder="شناسهٔ عضویت دوستت"></label>
    <label><input name="consent" type="checkbox" required> دریافت کد و ذخیره شمارهٔ تأییدشده در حساب و دفتر تلفن مرکز را می‌پذیرم. این انتخاب عضویت کانال یا رضایت پیام تبلیغاتی نیست.</label>
    <button type="submit" class="primary">دریافت کد تأیید</button></form>
    <form id="web-phone-code-form" hidden><label>کد شش‌رقمی پیامک<input name="code" inputmode="numeric" autocomplete="one-time-code" minlength="6" maxlength="6" required dir="ltr"></label>
    <button type="submit" class="primary">تأیید شماره و ادامه</button></form>
    <form id="web-phone-profile-form" hidden><p>شماره تأیید شد. اگر تکمیل ثبت‌نام ناموفق بود، می‌توانی همین ثبت‌نام را دوباره تکمیل کنی.</p>
    <button type="submit" class="primary">تکمیل ثبت‌نام</button></form>
    <button id="web-phone-restart" type="button" class="secondary" hidden>اصلاح مشخصات یا درخواست کد تازه</button>
    </section>
    <section id="web-member-details" aria-label="ورود اعضای مرکز">
    <h3>ورود اعضای مرکز</h3><p>کد ملی و شماره همراه ثبت‌شده در پرونده را وارد کن.</p>
    <form id="web-member-start-form"><label>کد ملی<input name="national_id" inputmode="numeric" minlength="10" maxlength="10" required autocomplete="off" dir="ltr"></label>
    <label>شماره همراه<input name="phone" type="tel" inputmode="tel" maxlength="20" required autocomplete="tel" dir="ltr"></label>
    <label><input name="consent" type="checkbox" required> تطبیق مشخصات و ارسال کد تأیید به همراه خودم را می‌پذیرم.</label>
    <button type="submit" class="primary">دریافت کد تأیید</button></form>
    <form id="web-member-finish-form" hidden><label>کد شش‌رقمی پیامک<input name="code" inputmode="numeric" autocomplete="one-time-code" minlength="6" maxlength="6" required dir="ltr"></label>
    <button type="submit" class="primary">تأیید کد و ورود</button></form>
    <button id="web-member-restart" type="button" class="secondary" hidden>اصلاح مشخصات یا درخواست کد تازه</button></section>
    </section>`;
  const node=name=>document.getElementById("web-"+name);
  const seenStoreKey="jahesh-notifications-seen";
  const readSeenAt=()=>{try{const raw=(durableStorage()||temporaryStorage())?.getItem(seenStoreKey);const parsed=raw?JSON.parse(raw):null;return parsed&&typeof parsed.at==="string"?parsed.at:"";}catch{return "";}};
  const writeSeenAt=value=>{try{(durableStorage()||temporaryStorage())?.setItem(seenStoreKey,JSON.stringify({at:value}));}catch{}};
  const paintNotificationBadge=count=>{const badge=node("notifications-badge");if(!badge)return;if(count>0){badge.textContent=count.toLocaleString("fa-IR");badge.hidden=false;}else{badge.textContent="";badge.hidden=true;}};
  const refreshNotificationBadge=async()=>{
    if(!window.JaheshPublic.hasSession()){paintNotificationBadge(0);return;}
    try{
      const data=await request("/notifications",{});
      const items=Array.isArray(data?.items)?data.items:[];
      const seenAt=Date.parse(readSeenAt());
      const fresh=items.filter(item=>{const at=Date.parse(item.created_at||"");return Number.isFinite(at)&&(!Number.isFinite(seenAt)||at>seenAt);});
      paintNotificationBadge(fresh.length);
    }catch{paintNotificationBadge(0);}
  };
  const reminderStoreKey="jahesh-browser-reminders";
  const browserRemindersOn=()=>{try{return (durableStorage()||temporaryStorage())?.getItem(reminderStoreKey)==="1";}catch{return false;}};
  const setBrowserReminders=value=>{try{const store=durableStorage()||temporaryStorage();if(value)store?.setItem(reminderStoreKey,"1");else store?.removeItem(reminderStoreKey);}catch{}};
  const reminderTimers=new Map();
  const browserNotifyReady=()=>typeof Notification!=="undefined"&&Notification.permission==="granted";
  const scheduleBrowserReminders=async()=>{
    if(!browserRemindersOn()||!browserNotifyReady()||!window.JaheshPublic.hasSession())return;
    try{
      const data=await request("/reservations/list",{});
      const items=Array.isArray(data?.items)?data.items:[];
      for(const item of items){
        const detail=item.details||{},ticket=item.ticket||{};
        const start=Date.parse(detail.starts_at||ticket.starts_at||"");
        const lead=start-Date.now()-30*60000;
        if(!Number.isFinite(start)||lead<=0||lead>24*3600000)continue;
        const key="program:"+item.id;
        if(reminderTimers.has(key))continue;
        const label=detail.film_title||detail.device_name||detail.desk_name||detail.resource_name||detail.competition_title||"رزرو";
        const timer=setTimeout(()=>{reminderTimers.delete(key);try{new Notification("یادآوری رزرو جهش",{body:label,icon:"./icon-192.png"});}catch{}},lead);
        reminderTimers.set(key,timer);
      }
    }catch{}
  };
  const memberMenu=document.getElementById("member-greeting");
  const isSignedIn=()=>Boolean((token&&Date.parse(expires)>Date.now())||profile);
  const setProfileMenu=(open,restoreFocus=false)=>{
    node("profile-menu").hidden=!open;
    node("profile-toggle").setAttribute("aria-expanded",String(open));
    if(restoreFocus)node("profile-toggle").focus?.();
  };
  const memberStatusNode=()=>{
    const existing=node("member-status");
    if(existing)return existing;
    const section=node("member-details");
    if(!section||typeof document.createElement!=="function")return null;
    const status=document.createElement("p");
    status.id="web-member-status";status.setAttribute("role","alert");status.setAttribute("aria-live","assertive");
    const form=node("member-start-form");
    if(form&&form.parentNode)form.parentNode.insertBefore(status,form);else section.append(status);
    return status;
  };
  const message=text=>{
    const status=memberStatusNode(),section=node("member-details");
    (status&&section&&!section.hidden?status:node("account-status")).textContent=text;
  };
  let assistantRevision=0;
  const applyMemberSkin=()=>{
    try{
      const skin=window.JaheshAvatar?.skinFor?.(profile||{})||"";
      window.JaheshTheme?.memberSkin?.(skin);
    }catch{}
  };
  const resetAssistant=()=>{assistantRevision++;node("assistant-result").replaceChildren();node("assistant-result").hidden=true;node("assistant").disabled=false;};
  const clear=()=>{token="";expires="";profile=null;referralInfo={code:"",count:0};lastLoyalty=null;try{window.JaheshTheme?.memberSkinAuto?.();}catch{};applyLibraryMembershipVisibility(null);profileRevision++;resetAssistant();hideReminder();hideHomeSummary();node("profile-refresh").disabled=false;node("profile-status").textContent="";const loyaltyCard=document.getElementById("web-loyalty");if(loyaltyCard){loyaltyCard.hidden=true;loyaltyCard.replaceChildren();}node("my-program-list").replaceChildren();node("my-program-status").textContent="";node("my-notifications-list").replaceChildren();node("my-notifications-status").textContent="";node("my-activity-list").replaceChildren();node("my-activity-status").textContent="";node("message-archive-list").replaceChildren();node("message-archive-status").textContent="";const familyForm=node("family-add-form");if(familyForm){familyForm.hidden=true;familyForm.reset();}const familyStatus=node("family-add-status");if(familyStatus)familyStatus.textContent="";paintNotificationBadge(0);for(const timer of reminderTimers.values())clearTimeout(timer);reminderTimers.clear();for(const storage of [durableStorage(),temporaryStorage()])try{storage?.removeItem("jahesh-public-session");}catch{};render();document.dispatchEvent(new CustomEvent("jahesh-member-session-reset"));};
  const render=()=>{
    const embedded=authMode!=="web"&&Boolean(signed());
    const loggedIn=isSignedIn();
    if(!loggedIn){familyProfiles=[];activeFamilyId="";}
    node("member-details").hidden=loggedIn||entryMode!=="member";
    node("entry-methods").hidden=loggedIn;
    for(const mode of ["member","signup"])node("choose-"+mode).setAttribute("aria-pressed",String(entryMode===mode));
    node("phone-panel").hidden=loggedIn||entryMode!=="signup";
    node("phone-start-form").hidden=phoneStage!=="start";
    node("phone-code-form").hidden=phoneStage!=="code";
    node("phone-profile-form").hidden=phoneStage!=="profile";
    node("phone-restart").hidden=phoneStage==="start";
    node("logout").hidden=!token;
    node("close-embedded").hidden=!loggedIn||!embedded||Boolean(token)||typeof window.Eitaa?.WebApp?.close!=="function";
    node("account-toggle").hidden=loggedIn||accountVisible;
    node("remember-choice").hidden=loggedIn||(entryMode==="member"?!memberChallenge:phoneStage==="start");
    node("my-services").hidden=!loggedIn;
    node("my-program").hidden=!loggedIn;
    node("my-notifications").hidden=!loggedIn;
    node("my-activity").hidden=!loggedIn;
    node("message-archive").hidden=!loggedIn;
    node("family-tree").hidden=!loggedIn;
    node("library-membership").hidden=!loggedIn;
    const membershipPhoneLabel=node("library-membership-phone-label");
    if(membershipPhoneLabel)membershipPhoneLabel.hidden=!(loggedIn&&profile&&profile.has_phone===false);
    if(!loggedIn){const membershipStatus=node("library-membership-status");if(membershipStatus)membershipStatus.textContent="";const membershipResult=node("library-membership-result");if(membershipResult)membershipResult.replaceChildren();}
    const familyAddOpen=node("family-add-open");
    if(familyAddOpen)familyAddOpen.hidden=!loggedIn;
    if(!loggedIn){const form=node("family-add-form");if(form)form.hidden=true;const st=node("family-add-status");if(st)st.textContent="";const tree=node("family-tree-list");if(tree)tree.replaceChildren();const treeSt=node("family-tree-status");if(treeSt)treeSt.textContent="";}
    node("benefit").hidden=!loggedIn;
    node("assistant").hidden=!token&&!embedded;
    node("profile-refresh").hidden=!token&&!signed();
    node("account-toggle").textContent="ورود / ثبت‌نام";
    const homeEntry=document.getElementById("home-account-entry");if(homeEntry)homeEntry.hidden=loggedIn;
    const guestRelease=document.getElementById("guest-release");if(guestRelease)guestRelease.hidden=loggedIn;
    node("profile-card").hidden=!loggedIn;
    node("profile-full-name").textContent=profile?.display_name||"نام پرونده هنوز دریافت نشده است.";
    node("complete-profile").hidden=profile?.incomplete!==true;
    node("profile-completion").hidden=!profileCompleting||profile?.incomplete!==true;
    if(memberMenu){
      memberMenu.hidden=!loggedIn;
      if(!loggedIn){setProfileMenu(false);profileCompleting=false;}
      document.getElementById("member-greeting-name").textContent=profile?.first_name||"حساب من";
      const picture=document.getElementById("member-greeting-photo"),fallback=document.getElementById("member-greeting-initial");
      const preset=!profile?.avatar&&profile?.avatar_key&&window.JaheshAvatar?.has?.(profile.avatar_key)?window.JaheshAvatar.dataUri(profile.avatar_key):"";
      const shownAvatar=profile?.avatar||preset;
      picture.hidden=!shownAvatar;
      if(shownAvatar){if(picture.src!==shownAvatar)picture.src=shownAvatar;}
      else picture.removeAttribute("src");
      fallback.hidden=Boolean(shownAvatar);fallback.textContent=profile?.first_name?.slice(0,1)||"ج";
    }
    applyMemberSkin();
    renderFamilySwitcher();
    node("account-intro").hidden=loggedIn;
    node("account-intro").textContent="عضو هستی؟ با کد ملی و همراه وارد شو. عضو جدیدی؟ ثبت‌نام را انتخاب کن.";
  };
  const show=()=>{
    const dialog=document.getElementById("service-dialog");if(dialog?.open)dialog.close();
    accountVisible=true;document.dispatchEvent(new CustomEvent("jahesh-account-open"));
    render();node("account-panel").hidden=false;mount.scrollIntoView?.({behavior:"smooth",block:"start"});
    if(!profile&&!node("profile-refresh").disabled)loadProfile();
  };
  const canChange=()=>document.dispatchEvent(new CustomEvent("jahesh-before-account-change",{cancelable:true}));
  const identity=()=>{
    if(authMode!=="web"&&signed()){authMode="eitaa";render();return {init_data:signed()};}
    if(token&&Date.parse(expires)>Date.now()){authMode="web";return {};}
    clear();show();throw Object.assign(new Error("برای ادامه وارد حساب خودت شو یا ثبت‌نام کن."),{status:401});
  };
  const request=async(path,payload,{account=false}={})=>{
    if(typeof navigator!=="undefined"&&navigator.onLine===false)throw Object.assign(new Error("اینترنت قطع است؛ درخواست ارسال نشد. پس از اتصال دوباره تلاش کن."),{offline:true});
    const raw=account?"":identity().init_data||"";
    const endpoint=await connectionEndpoint();
    if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw new Error("نشانی امن مرکز آماده نیست؛ اطلاعات ارسال نشد.");
    const body={...payload};delete body.init_data;
    if(raw)body.init_data=raw;
    const headers={"Content-Type":"application/json"};
    if(!account&&!raw)headers.Authorization="Bearer "+token;
    const send=target=>fetch(target.slice(0,-8)+(raw?"":"/web")+path,{method:"POST",headers,
      body:JSON.stringify(body),credentials:"omit",redirect:"error",cache:"no-store",
      ...(typeof AbortSignal!=="undefined"&&AbortSignal.timeout?{signal:AbortSignal.timeout(path.endsWith("/member-link/start")||path.endsWith("/phone/start")?45000:35000)}:{})});
    const freshEndpoint=async()=>{
      if(typeof connectionEndpoint==="function"&&typeof connectionEndpoint.invalidate==="function")connectionEndpoint.invalidate();
      if(typeof discoverGateway==="function"){try{const discovered=await discoverGateway();if(discovered)return discovered;}catch{}}
      return connectionEndpoint();
    };
    const safeForTunnelSwitch=!account&&(path.startsWith("/assistant/")||path.startsWith("/reservations/")||path.startsWith("/cafe/")||path.startsWith("/club/")||path.startsWith("/profile")||path.startsWith("/activity/")||path.startsWith("/messages/")||path.startsWith("/library/")||path==="/reminders");
    let response,data;
    try{
      try{
        response=await send(endpoint);
      }catch(firstError){
        if(!safeForTunnelSwitch)throw firstError;
        const fresh=await freshEndpoint().catch(()=>null);
        if(!fresh||fresh===endpoint)throw firstError;
        response=await send(fresh);
      }
      if(safeForTunnelSwitch&&[502,503,504].includes(response.status)){
        const fresh=await freshEndpoint().catch(()=>null);
        if(fresh&&fresh!==endpoint)response=await send(fresh);
      }
      data=await response.json();
    }catch(err){
      const tag=response?.status?` (کد ${response.status})`:err?.name==="TimeoutError"?" (پایان زمان انتظار)":"";
      throw Object.assign(new Error((account?"ارتباط با مرکز قطع شد؛ کد تازه خودکار ارسال نمی‌شود. پس از اتصال دوباره بررسی کن.":"ارتباط قطع شد؛ نتیجه ممکن است ثبت شده باشد. ابتدا پیگیری کن؛ دوباره پرداخت نکن.")+tag),{unknown:true});
    }
    if(!response.ok){
      if(response.status===401&&!account&&!raw){clear();show();}
      throw Object.assign(new Error(data.message||"درخواست پذیرفته نشد."),{status:response.status,httpStatus:response.status,unknown:response.status>=500});
    }
    return data;
  };
  const usageReported=new Set();
  const reportUsage=(kind,key="")=>{
    try{
      if(typeof navigator!=="undefined"&&navigator.onLine===false)return;
      if(!["search_miss","reservation_start","reservation_done"].includes(kind))return;
      const clean=String(key||"").replace(/\s+/g," ").trim().slice(0,80);
      if(kind!=="reservation_start"&&kind!=="reservation_done"&&!clean)return;
      const signature=kind+":"+clean;
      if(usageReported.has(signature))return;
      usageReported.add(signature);
      connectionEndpoint().then(endpoint=>{
        if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))return null;
        return fetch(endpoint.slice(0,-8)+"/web/usage",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({kind,key:clean}),credentials:"omit",redirect:"error",cache:"no-store",keepalive:true,
          ...(typeof AbortSignal!=="undefined"&&AbortSignal.timeout?{signal:AbortSignal.timeout(15000)}:{})});
      }).catch(()=>{});
    }catch{}
  };
  window.JaheshPublic={identity,call:request,reportUsage,
    hasSession:()=>Boolean((authMode!=="web"&&signed())||(token&&Date.parse(expires)>Date.now()))};
  node("assistant").onclick=async()=>{
    const revision=++assistantRevision;
    const panel=node("assistant-result");
    node("assistant").disabled=true;
    panel.hidden=false;panel.textContent="در حال دریافت فعالیت‌های پروندهٔ خودت…";
    try{
      const data=await request("/assistant/activity",{});
      if(revision!==assistantRevision||!window.JaheshPublic.hasSession())return;
      const add=(tag,text,parent=panel)=>{
        const element=document.createElement(tag);
        element.textContent=text;parent.append(element);
      };
      const number=value=>Number(value).toLocaleString("fa-IR");
      const money=value=>number(value)+" تومان";
      const time=value=>value?new Date(value).toLocaleString("fa-IR"):"—";
      const labels={active:"فعال",confirmed:"تأییدشده",closed:"پایان‌یافته",open:"در جریان",cancelled:"لغوشده",
        used:"مصرف‌شده",expired:"منقضی",delivered:"تحویل‌شده",pending:"در انتظار"};
      const status=value=>labels[value]||"برای جزئیات سوابق را ببین";
      const group=(label,items,format)=>{
        add("h3",label);
        if(!items.length){add("p","موردی ثبت نشده است.");return;}
        const list=document.createElement("ul");panel.append(list);
        for(const item of items)add("li",format(item),list);
      };
      panel.replaceChildren();
      add("h3","مانده حساب و باشگاه");
      add("p",`بدهی: ${money(data.balance.debt)} · اعتبار: ${money(data.balance.credit)} · امتیاز: ${number(data.balance.points)} · سطح: ${data.balance.tier} · تخفیف مراجعهٔ بعد: ${number(data.balance.next_discount_percent)}٪`);
      add("p",`زمان دریافت: ${time(data.as_of)} · حداکثر ۱۵ مورد اخیر در هر گروه`);
      group("جلسه‌های بازیکده",data.games,row=>`${row.device} · ${time(row.started_at)} · ${row.minutes===null?status(row.status):number(row.minutes)+" دقیقه"}`);
      group("رزروهای بازیکده",data.game_reservations,row=>`${row.device} · ${time(row.starts_at)} · ${status(row.status)}`);
      group("پرداخت‌های ثبت‌شده روی فاکتور",data.payments,row=>`${money(row.amount)} · فاکتور ${number(row.invoice)} · ${time(row.recorded_at)}`);
      group("جوایز",data.awards,row=>`${row.name} · مانده ${number(row.remaining)} · ${status(row.status)} · انقضا: ${time(row.expires_at)}`);
      const shortcut=(label,open)=>{
        const button=document.createElement("button");
        button.type="button";button.className="secondary";button.textContent=label;
        button.addEventListener("click",open);panel.append(button);
      };
      shortcut("وضعیت عضویت، امانت و درخواست تمدید",()=>node("my-services").querySelector('[data-service="library"]').click());
      shortcut("رزروها، پرداخت‌ها و بلیت‌های من",()=>node("my-reservations").click());
    }catch{
      if(revision===assistantRevision)panel.textContent="دریافت پرونده ممکن نشد. اتصال یا ورود خودت را بررسی و دوباره تلاش کن.";
    }finally{
      if(revision===assistantRevision)node("assistant").disabled=false;
    }
  };
  const loyaltyBox=()=>document.getElementById("web-loyalty");
  const renderLoyalty=data=>{
    const box=loyaltyBox();if(!box)return;
    if(!data||data.available===false){box.hidden=true;box.replaceChildren();return;}
    const number=value=>Number(value||0).toLocaleString("fa-IR");
    const line=(label,value)=>{const row=document.createElement("div");row.className="loyalty-row";
      const key=document.createElement("span");key.textContent=label;
      const val=document.createElement("strong");val.textContent=value;row.append(key,val);box.append(row);};
    box.replaceChildren();
    const title=document.createElement("h4");title.textContent="باشگاه مشتریان";box.append(title);
    line("سطح",data.tier_name||"—");
    line("امتیاز",number(data.points));
    line("مراجعه در بازه",number(data.visits_in_window));
    line("تخفیف مراجعهٔ بعد",number(data.next_discount_percent)+"٪");
    if(Number(data.debt)>0)line("بدهی",number(data.debt)+" تومان");
    if(Number(data.credit)>0)line("اعتبار",number(data.credit)+" تومان");
    if(Array.isArray(data.history)&&data.history.length){
      const sub=document.createElement("h5");sub.textContent="آخرین مراجعه‌ها";box.append(sub);
      const modules={gamenet:"بازیکده",cinema:"سینما",cafe:"کافه",library:"کتابخانه",mixed:"ترکیبی",other:"سایر"};
      const list=document.createElement("ul");list.className="loyalty-history";box.append(list);
      for(const item of data.history.slice(0,5)){
        const row=document.createElement("li");
        row.textContent=(modules[item.module]||"سایر")+" · "+number(item.amount)+" تومان · "
          +new Date(item.created_at).toLocaleDateString("fa-IR");
        list.append(row);
      }
    }
    if(data.library_active)line("عضویت کتابخانه","فعال");
    if(data.benefits_excluded)line("مزایا","مطابق پرونده محدود شده است");
    if(data.next_tier_name&&Number(data.points_to_next)>0){
      line("سطح بعدی",data.next_tier_name+" · "+number(data.points_to_next)+" امتیاز دیگر");
    }else if(data.tier){
      line("سطح بعدی","بالاترین سطح باشگاه");
    }
    if(Array.isArray(data.awards)&&data.awards.length){
      const sub=document.createElement("h5");sub.textContent="جوایز قابل دریافت";box.append(sub);
      const list=document.createElement("ul");list.className="loyalty-awards";box.append(list);
      for(const award of data.awards.slice(0,6)){
        const row=document.createElement("li");
        const parts=[award.name||"جایزه"];
        if(Number(award.remaining)>1)parts.push("×"+number(award.remaining));
        if(Number(award.value)>0)parts.push(number(award.value)+" تومان");
        if(award.expires_at){
          const expiry=new Date(award.expires_at);
          if(Number.isFinite(expiry.getTime()))parts.push("انقضا: "+expiry.toLocaleDateString("fa-IR"));
        }
        row.textContent=parts.join(" · ");
        list.append(row);
      }
      const hint=document.createElement("p");hint.className="loyalty-awards-hint";
      hint.textContent="هنگام پرداخت در مرکز بگو جایزه داری تا روی فاکتور اعمال شود.";
      box.append(hint);
    }
    if(referralInfo.code){
      const sub=document.createElement("h5");sub.textContent="دعوت از دوستان";
      box.append(sub);
      const note=document.createElement("p");note.className="loyalty-referral";
      note.textContent="کد معرف تو: "+referralInfo.code
        +(referralInfo.count?" · "+number(referralInfo.count)+" دوست تا حالا با کد تو عضو شده‌اند.":" · هر دوستی که با این کد عضو شود، برای هر دو نفر امتیاز می‌آورد.");
      box.append(note);
      const share=document.createElement("button");share.type="button";share.className="secondary";
      share.textContent="اشتراک‌گذاری کد معرف";
      const shareStatus=document.createElement("p");shareStatus.className="loyalty-referral-status";
      shareStatus.setAttribute("role","status");
      share.onclick=()=>shareProgram("برای عضویت در مرکز جهش از این لینک استفاده کن:\n"
        +"https://yunussaba-pixel.github.io/ketabct/connect.html?ref="+encodeURIComponent(referralInfo.code)
        +"\nکد معرف: "+referralInfo.code,shareStatus);
      box.append(share,shareStatus);
    }
    box.hidden=false;
  };
  const loadLoyalty=async()=>{
    const box=loyaltyBox();if(!box)return;
    try{
      const [summary,card]=await Promise.all([
        request("/loyalty",{}),
        request("/profile/card",{}).catch(()=>null)]);
      if(card&&typeof card.referral_code==="string"&&card.referral_code)
        referralInfo={code:card.referral_code.slice(0,64),count:Number(card.referral_count||0)};
      lastLoyalty=summary;
      renderLoyalty(summary);
      applyLibraryMembershipVisibility(summary);
    }catch{lastLoyalty=null;box.hidden=true;box.replaceChildren();applyLibraryMembershipVisibility(null);}
  };
  // Home reminder: one dismissible strip that surfaces the two things a member must not miss —
  // a library due date that is close or past, and a reservation waiting today.
  const reminderBox=()=>node("home-reminder");
  const reminderList=()=>reminderBox()?.querySelector(".home-reminder-list")||null;
  // دادهٔ یادآوری فقط وقتی خوانده می‌شود که عضو واقعاً روی نمای خانه است.
  const homeViewVisible=()=>{
    if(typeof document.querySelector!=="function")return false;
    const section=document.querySelector('[data-view="home"]');
    return Boolean(section)&&!section.hidden;
  };
  const hideReminder=()=>{const box=reminderBox();if(box)box.hidden=true;};
  const openReminderTarget=target=>{
    if(target==="library"){document.dispatchEvent(new CustomEvent("jahesh-library-open"));return;}
    if(target==="reservations"){document.dispatchEvent(new CustomEvent("jahesh-my-reservations-open"));return;}
    const link=document.querySelector('[data-go="home"]');
    if(link)link.click();
  };
  const reminderLine=(icon,text,action,target)=>{
    const list=reminderList();if(!list)return;
    const row=document.createElement("p");row.className="home-reminder-item";
    row.textContent=(icon?icon+" ":"")+text;
    if(action){
      const button=document.createElement("button");button.type="button";button.className="home-reminder-inline";
      button.textContent=action;button.onclick=()=>openReminderTarget(target);row.append(" ",button);
    }
    list.append(row);
  };
  const showReminder=(title,offline)=>{
    const box=reminderBox();if(!box)return;
    const list=reminderList();
    if(!list||!list.childElementCount){hideReminder();return;}
    const heading=box.querySelector(".home-reminder-title");
    if(heading)heading.textContent=title;
    box.classList?.toggle?.("is-offline",Boolean(offline));
    box.hidden=false;
  };
  const paintOfflineSnapshot=()=>{
    if(!reminderList()||!isSignedIn())return;
    let snapshot=null;
    try{snapshot=JSON.parse(readLocal(snapshotStoreKey)||"null");}catch{snapshot=null;}
    if(!snapshot||typeof snapshot!=="object"){hideReminder();return;}
    reminderList().replaceChildren();
    if(Array.isArray(snapshot.loans)&&snapshot.loans.length){
      for(const loan of snapshot.loans.slice(0,3))
        reminderLine("📚","سررسید «"+(loan.book||"کتاب")+"»: "+(loan.due||"—"));
    }
    if(snapshot.reservation)reminderLine("🎫",snapshot.reservation);
    if(snapshot.points!==null&&snapshot.points!==undefined)
      reminderLine("★","امتیاز باشگاه: "+Number(snapshot.points).toLocaleString("fa-IR"));
    showReminder("نسخهٔ آفلاین برنامهٔ تو",true);
  };
  const paintHomeReminder=async()=>{
    if(!reminderBox()||!homeViewVisible())return;
    if(!isSignedIn()){hideReminder();return;}
    if(typeof navigator!=="undefined"&&navigator.onLine===false){paintOfflineSnapshot();return;}
    if(readLocal(homeReminderKey)===dayStamp()){hideReminder();return;}
    let status=null,reservations=null;
    try{status=await request("/reservations/library/status",{force_refresh:false});}catch{}
    try{reservations=await request("/reservations/list",{});}catch{}
    if(!window.JaheshPublic.hasSession()){hideReminder();return;}
    const box=reminderBox();if(!box)return;
    const list=reminderList();if(!list)return;
    list.replaceChildren();
    const loans=Array.isArray(status?.loans)?status.loans:[];
    const overdue=loans.filter(loan=>Number(loan.due_in_days)<0);
    const soon=loans.filter(loan=>Number(loan.due_in_days)>=0&&Number(loan.due_in_days)<=3);
    if(overdue.length)reminderLine("⏰",overdue.length.toLocaleString("fa-IR")+" امانت از موعد گذشته؛ زودتر تمدید یا عودت کن.","امانت‌های من","library");
    else if(soon.length){
      const nearest=soon.reduce((best,loan)=>Number(loan.due_in_days)<Number(best.due_in_days)?loan:best);
      reminderLine("⏳","«"+(nearest.book||"یک کتاب")+"» "+(Number(nearest.due_in_days)===0?"امروز":Number(nearest.due_in_days).toLocaleString("fa-IR")+" روز دیگر")+" سررسید می‌شود.","امانت‌های من","library");
    }
    const items=Array.isArray(reservations?.items)?reservations.items:[];
    const today=tehranDay(Date.now());
    const todays=items.map(item=>{
      const detail=item.details||{},ticket=item.ticket||{};
      const start=detail.starts_at||ticket.starts_at||"";
      return {item,detail,ticket,start,time:Date.parse(start)};
    }).filter(row=>Number.isFinite(row.time)&&tehranDay(row.start)===today
      &&row.item.status!=="cancelled"&&row.ticket.status!=="cancelled")
      .sort((first,second)=>first.time-second.time);
    let reservationLine="";
    if(todays.length){
      const first=todays[0],detail=first.detail;
      const label=detail.film_title||detail.device_name||detail.desk_name||detail.resource_name||detail.competition_title||"رزرو";
      reservationLine="امروز "+new Date(first.start).toLocaleTimeString("fa-IR",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Tehran"})+" نوبت «"+label+"» داری.";
      reminderLine("🎫",reservationLine,todays.length>1?todays.length.toLocaleString("fa-IR")+" نوبت امروز":"رزروهای من","reservations");
    }
    const points=Number(lastLoyalty?.points);
    const snapshot={at:new Date().toISOString(),
      loans:loans.slice(0,3).map(loan=>({book:loan.book,due:loan.due_date})),
      points:Number.isFinite(points)?points:null,reservation:reservationLine};
    writeLocal(snapshotStoreKey,JSON.stringify(snapshot));
    if(!list.childElementCount){hideReminder();return;}
    showReminder("یادآوری‌های امروز تو",false);
  };
  const dismissReminder=()=>{
    writeLocal(homeReminderKey,dayStamp());
    hideReminder();
  };
  // «خلاصهٔ من»: کارت شخصی بالای خانه برای عضو واردشده — امانت نزدیک سررسید با تمدید
  // یک‌کلیکی، نوبت امروز و امتیاز/کیف پول؛ از کش محلی فوری نمایش داده و سپس تازه می‌شود.
  const homeSummaryBox=()=>document.getElementById("web-home-summary");
  const homeSummaryKey="jahesh-home-summary-cache";
  const summaryOwner=()=>String(token||"").slice(-16);
  const hideHomeSummary=()=>{const box=homeSummaryBox();if(box){box.hidden=true;box.replaceChildren();}
    try{(durableStorage()||temporaryStorage())?.removeItem(homeSummaryKey);}catch{}};
  const renewLoanFromHome=async(loan,button,card)=>{
    if(!loan?.barcode||button.disabled)return;
    button.disabled=true;
    const note=document.createElement("p");note.className="home-summary-meta home-summary-renew-note";
    note.setAttribute("role","status");card.append(note);note.textContent="در حال ثبت درخواست تمدید…";
    try{
      const key=(typeof crypto!=="undefined"&&typeof crypto.randomUUID==="function")
        ?crypto.randomUUID():String(Date.now())+"-"+Math.random().toString(36).slice(2);
      const result=await request("/reservations/library/renew-request",
        {request_key:key,barcode:loan.barcode,confirm_submission:true});
      note.textContent=result?.renewal_confirmed
        ?"تمدید رسمی تأیید شد"+(result.due_date?" · سررسید تازه: "+result.due_date:"")
        :(result?.public_reply||"درخواست تمدید ثبت شد؛ نتیجه در «امانت‌های من» پیگیری می‌شود.")
          +(result?.request_key?" · کد پیگیری: "+result.request_key:"");
      button.textContent="درخواست ثبت شد";
      paintHomeSummary(true);
    }catch(error){
      note.textContent=error?.message||"تمدید ممکن نشد؛ دوباره تلاش کن.";
      button.disabled=false;
    }
  };
  const renderHomeSummary=data=>{
    const box=homeSummaryBox();if(!box)return;
    if(!data||!isSignedIn()){hideHomeSummary();return;}
    const number=value=>Number(value||0).toLocaleString("fa-IR");
    box.replaceChildren();
    const head=document.createElement("div");head.className="home-summary-head";
    const name=document.createElement("strong");name.textContent="خلاصهٔ من";
    const refresh=document.createElement("button");refresh.type="button";
    refresh.className="secondary home-summary-refresh";refresh.textContent="به‌روزرسانی";
    refresh.onclick=()=>paintHomeSummary(true);
    head.append(name,refresh);box.append(head);
    const grid=document.createElement("div");grid.className="home-summary-grid";
    const card=(label,value,meta)=>{const item=document.createElement("div");item.className="home-summary-card";
      const key=document.createElement("span");key.className="home-summary-label";key.textContent=label;
      const val=document.createElement("strong");val.textContent=value;
      item.append(key,val);
      if(meta){const line=document.createElement("p");line.className="home-summary-meta";line.textContent=meta;item.append(line);}
      return item;};
    const loans=Array.isArray(data.loans)?data.loans:[];
    const libCard=card("کتاب‌های امانتی",number(loans.length)+" کتاب","");
    if(loans.length){
      const nearest=loans.reduce((best,loan)=>Number(loan.due_in_days)<Number(best.due_in_days)?loan:best);
      const due=document.createElement("p");due.className="home-summary-meta";
      due.textContent="نزدیک‌ترین سررسید: "+(nearest.book||"کتاب")+" · "+(nearest.due_date||"—");
      libCard.append(due);
      if(nearest.barcode){
        const renew=document.createElement("button");renew.type="button";
        renew.className="primary home-summary-renew";renew.textContent="تمدید یک‌کلیکی";
        renew.onclick=()=>renewLoanFromHome(nearest,renew,libCard);
        libCard.append(renew);
      }
    }else{
      const none=document.createElement("p");none.className="home-summary-meta";none.textContent="امانت فعالی نداری.";
      libCard.append(none);
    }
    grid.append(libCard);
    grid.append(card("نوبت امروز",data.todayReservation||"نوبتی برای امروز نیست",""));
    grid.append(card("باشگاه و کیف پول","امتیاز "+number(data.points||0),
      "موجودی کیف پول: "+number(data.wallet||0)+" تومان"));
    box.append(grid);
    box.hidden=false;
  };
  const paintHomeSummary=async(force=false)=>{
    const box=homeSummaryBox();
    if(!box)return;
    if(!isSignedIn()){hideHomeSummary();return;}
    if(!homeViewVisible())return;
    if(!force){
      try{
        const cached=JSON.parse(readLocal(homeSummaryKey)||"null");
        if(cached&&cached.owner===summaryOwner()&&cached.data&&Number(cached.at)
          &&Date.now()-Number(cached.at)<86400000)renderHomeSummary(cached.data);
      }catch{}
    }
    if(typeof navigator!=="undefined"&&navigator.onLine===false)return;
    let status=null,reservations=null;
    try{status=await request("/reservations/library/status",{force_refresh:false});}catch{}
    try{reservations=await request("/reservations/list",{});}catch{}
    if(!isSignedIn()){hideHomeSummary();return;}
    const loans=Array.isArray(status?.loans)?status.loans:[];
    const items=Array.isArray(reservations?.items)?reservations.items:[];
    const today=tehranDay(Date.now());
    const todays=items.map(item=>{
      const detail=item.details||{},ticket=item.ticket||{};
      const start=detail.starts_at||ticket.starts_at||"";
      return {item,detail,start,time:Date.parse(start)};
    }).filter(row=>Number.isFinite(row.time)&&tehranDay(row.start)===today
      &&row.item.status!=="cancelled"&&row.ticket.status!=="cancelled")
      .sort((first,second)=>first.time-second.time);
    let todayReservation="";
    if(todays.length){
      const first=todays[0],detail=first.detail;
      const label=detail.film_title||detail.device_name||detail.desk_name||detail.resource_name||detail.competition_title||"رزرو";
      todayReservation=new Date(first.start).toLocaleTimeString("fa-IR",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Tehran"})
        +" · «"+label+"»"+(todays.length>1?" (+"+Number(todays.length-1).toLocaleString("fa-IR")+" نوبت دیگر)":"");
    }
    const points=Number(lastLoyalty?.points),wallet=Number(lastLoyalty?.credit);
    const data={loans,todayReservation,
      points:Number.isFinite(points)?points:0,wallet:Number.isFinite(wallet)?wallet:0};
    writeLocal(homeSummaryKey,JSON.stringify({at:Date.now(),owner:summaryOwner(),data}));
    renderHomeSummary(data);
  };
  const programLabels={gamenet:"بازیکده",cinema:"سینما",cafe:"کافه",library:"کتابخانه",contest:"مسابقه",study:"میز مطالعه",venue:"فضای گروهی"};
  const programSection=kind=>({cinema:"cinema",gamenet:"games",cafe:"cafe",library:"library"}[kind]||"club");
  // Quick 1-5 rating reused after a finished session, so feedback reaches the desk without the
  // member having to fill the full form on the feedback page.
  const quickRating=(card,section,label)=>{
    const row=document.createElement("div");row.className="quick-rating";
    const caption=document.createElement("span");caption.className="quick-rating-label";
    caption.textContent="امتیاز سریع به "+(label||"این تجربه");
    row.append(caption);
    const status=document.createElement("p");status.className="quick-rating-status";status.setAttribute("role","status");
    for(let value=1;value<=5;value++){
      const star=document.createElement("button");star.type="button";star.className="quick-rating-star";
      star.textContent=value.toLocaleString("fa-IR");
      star.setAttribute("aria-label",value.toLocaleString("fa-IR")+" از ۵");
      star.onclick=async()=>{
        if(row.dataset.busy)return;
        const requestKey=window.crypto?.randomUUID?.();
        if(!requestKey){status.textContent="ثبت امتیاز در این مرورگر ممکن نیست؛ از بخش «نظر شما» استفاده کن.";return;}
        row.dataset.busy="1";
        for(const button of row.querySelectorAll("button"))button.disabled=true;
        status.textContent="در حال ثبت امتیاز…";
        try{
          await request("/service-requests",{request_key:requestKey,section:section||"club",kind:"feedback",
            text:"امتیاز سریع: "+value+" از ۵ · "+(label||"خدمت مرکز"),confirm_submission:true});
          status.textContent="امتیاز "+value.toLocaleString("fa-IR")+" از ۵ ثبت شد؛ ممنون از بازخوردت.";
        }catch(error){
          delete row.dataset.busy;
          for(const button of row.querySelectorAll("button"))button.disabled=false;
          status.textContent=error?.message||"ثبت امتیاز ممکن نشد؛ از بخش «نظر شما» استفاده کن.";
        }
      };
      row.append(star);
    }
    card.append(row,status);
  };
  const programIcsDate=value=>{
    const parsed=new Date(value);return Number.isFinite(parsed.getTime())?parsed.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z"):"";
  };
  const programIcsText=value=>String(value||"").replace(/\\/g,"\\\\").replace(/[;,]/g,match=>"\\"+match).replace(/\r?\n/g,"\\n");
  const programCalendarHref=(item,title,start,end)=>{
    const startText=programIcsDate(start);if(!startText)return "";
    const endText=programIcsDate(end)||programIcsDate(new Date(new Date(start).getTime()+3600000).toISOString());
    const code=item.code||item.ticket?.tracking_code||item.id||"";
    const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Jahesh//Web App//FA","CALSCALE:GREGORIAN","BEGIN:VEVENT",
      "UID:jahesh-"+String(item.kind||"service")+"-"+String(code).replace(/[^A-Za-z0-9_-]/g,"")+"@jahesh",
      "DTSTAMP:"+programIcsDate(new Date().toISOString()),"DTSTART:"+startText,"DTEND:"+endText,
      "SUMMARY:"+programIcsText(title),"DESCRIPTION:"+programIcsText((item.status_label||"")+(item.ticket?.tracking_code?" · کد بلیت: "+item.ticket.tracking_code:"")),
      "LOCATION:مرکز جهش","END:VEVENT","END:VCALENDAR"];
    return "data:text/calendar;charset=utf-8,"+encodeURIComponent(lines.join("\r\n"));
  };
  const shareProgram=async(value,statusNode)=>{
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
  const loadProgram=async()=>{
    const list=node("my-program-list"),status=node("my-program-status"),button=node("my-program-load");
    if(button.disabled)return;
    button.disabled=true;status.textContent="در حال دریافت برنامهٔ پیش‌رو…";list.replaceChildren();list.setAttribute("aria-busy","true");
    try{
      const data=await request("/reservations/list",{});
      const items=Array.isArray(data?.items)?data.items:[];
      const upcoming=items.map(item=>{
        const detail=item.details||{},ticket=item.ticket||{};
        const start=detail.starts_at||ticket.starts_at||"";
        const end=detail.ends_at||ticket.ends_at||"";
        return {item,detail,ticket,start,end,time:Date.parse(start)};
      }).filter(row=>Number.isFinite(row.time)&&row.time>=Date.now()-3600000
        &&row.item.status!=="cancelled"&&row.ticket.status!=="cancelled")
        .sort((first,second)=>first.time-second.time);
      let libraryLoans=[];
      try{const library=await request("/reservations/library/status",{force_refresh:false});libraryLoans=Array.isArray(library?.loans)?library.loans:[];}catch{}
      let tournamentRows=[];
      try{
        const [mine,tournaments]=await Promise.all([request("/tournaments/list",{}),request("/tournaments/catalog",{})]);
        const events=new Map((Array.isArray(tournaments)?tournaments:[]).map(event=>[Number(event.id),event]));
        tournamentRows=(Array.isArray(mine?.items)?mine.items:[]).map(reg=>{const event=events.get(Number(reg.event_id));return event?{reg,event}:null;}).filter(Boolean);
      }catch{}
      const recent=items.map(item=>{
        const detail=item.details||{},ticket=item.ticket||{};
        const start=detail.starts_at||ticket.starts_at||"";
        return {item,detail,start,time:Date.parse(start)};
      }).filter(row=>Number.isFinite(row.time)&&row.time<Date.now()-3600000
        &&row.time>Date.now()-14*86400000&&row.item.status!=="cancelled"&&row.ticket.status!=="cancelled")
        .sort((first,second)=>second.time-first.time).slice(0,3);
      const total=upcoming.length+libraryLoans.length+tournamentRows.length+recent.length;
      if(!total){status.textContent="برنامهٔ پیش‌رویی ثبت نشده است.";return;}
      status.textContent=total.toLocaleString("fa-IR")+" مورد پیش‌رو پیدا شد.";
      for(const row of upcoming){
        const item=row.item,detail=row.detail,ticket=row.ticket;
        const card=document.createElement("article");card.className="my-program-item";
        const heading=document.createElement("strong");
        heading.textContent=(detail.film_title||detail.device_name||detail.desk_name||detail.resource_name||detail.competition_title||programLabels[item.kind]||"رزرو")
          +" · "+(programLabels[item.kind]||"خدمت");
        const when=document.createElement("p");
        when.textContent=new Date(row.start).toLocaleString("fa-IR",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Tehran"});
        const state=document.createElement("p");
        state.textContent=(item.status_label||"وضعیت نامشخص")+(ticket.tracking_code?" · کد بلیت: "+ticket.tracking_code:"")+(item.code?" · کد پیگیری: "+item.code:"");
        card.append(heading,when,state);
        const href=programCalendarHref(item,heading.textContent,row.start,row.end);
        if(href){
          const link=document.createElement("a");link.className="secondary";link.textContent="افزودن به تقویم";
          link.href=href;link.download="jahesh-program-"+String(item.code||ticket.tracking_code||"item").replace(/[^A-Za-z0-9_-]/g,"")+".ics";
          card.append(link);
        }
        const shareText=[heading.textContent,when.textContent,"برنامهٔ من در وب‌اپ جهش"].filter(Boolean).join("\n");
        const shareButton=document.createElement("button");shareButton.type="button";shareButton.className="secondary";shareButton.textContent="اشتراک‌گذاری";
        const shareStatus=document.createElement("p");shareStatus.className="my-program-share-status";shareStatus.setAttribute("role","status");
        shareButton.onclick=()=>shareProgram(shareText,shareStatus);
        card.append(shareButton,shareStatus);
        const reminderButton=document.createElement("button");reminderButton.type="button";reminderButton.className="secondary";reminderButton.textContent="یادآوری در اعلان‌های من";
        const reminderStatus=document.createElement("p");reminderStatus.className="my-program-share-status";reminderStatus.setAttribute("role","status");
        reminderButton.onclick=async()=>{
          reminderButton.disabled=true;reminderStatus.textContent="در حال ثبت یادآوری…";
          try{
            const result=await request("/reminders",{kind:"program",reservation_id:item.id});
            reminderStatus.textContent=result?.message||"یادآوری ثبت شد.";
            reminderButton.textContent="یادآوری ثبت شد";
          }catch(error){reminderStatus.textContent=error?.message||"ثبت یادآوری ممکن نشد.";reminderButton.disabled=false;}
        };
        card.append(reminderButton,reminderStatus);
        list.append(card);
      }
      for(const loan of libraryLoans){
        if(!loan||!loan.book)continue;
        const card=document.createElement("article");card.className="my-program-item";
        const heading=document.createElement("strong");
        heading.textContent=loan.book+" · امانت کتابخانه";
        const when=document.createElement("p");
        when.textContent="سررسید: "+(loan.due_date||"—")+(Number(loan.overdue_days)>0?" · "+Number(loan.overdue_days).toLocaleString("fa-IR")+" روز تأخیر":"");
        card.append(heading,when);
        const reminderButton=document.createElement("button");reminderButton.type="button";reminderButton.className="secondary";reminderButton.textContent="یادآوری سررسید در اعلان‌های من";
        const reminderStatus=document.createElement("p");reminderStatus.className="my-program-share-status";reminderStatus.setAttribute("role","status");
        reminderButton.onclick=async()=>{
          reminderButton.disabled=true;reminderStatus.textContent="در حال ثبت یادآوری…";
          try{
            const result=await request("/reminders",{kind:"library",barcode:loan.barcode,due_date:loan.due_date});
            reminderStatus.textContent=result?.message||"یادآوری ثبت شد.";
            reminderButton.textContent="یادآوری ثبت شد";
          }catch(error){reminderStatus.textContent=error?.message||"ثبت یادآوری ممکن نشد.";reminderButton.disabled=false;}
        };
        card.append(reminderButton,reminderStatus);
        list.append(card);
      }
      for(const row of tournamentRows){
        const reg=row.reg,event=row.event;
        const card=document.createElement("article");card.className="my-program-item";
        const heading=document.createElement("strong");
        heading.textContent=(event.title||"مسابقه")+" · مسابقه";
        const when=document.createElement("p");
        when.textContent=[event.starts_at?new Date(event.starts_at).toLocaleString("fa-IR",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Tehran"}):"",event.location||""].filter(Boolean).join(" · ")||"زمان اعلام‌نشده";
        const state=document.createElement("p");
        state.textContent="ثبت‌نام: "+(reg.status||"در انتظار بررسی")+(reg.created_at?" · ثبت در "+new Date(reg.created_at).toLocaleString("fa-IR",{dateStyle:"medium",timeZone:"Asia/Tehran"}):"");
        card.append(heading,when,state);
        const href=programCalendarHref({kind:"tournament",code:"T"+reg.id},heading.textContent,event.starts_at,event.ends_at);
        if(href){
          const link=document.createElement("a");link.className="secondary";link.textContent="افزودن به تقویم";
          link.href=href;link.download="jahesh-tournament-"+String(reg.id).replace(/[^A-Za-z0-9_-]/g,"")+".ics";
          card.append(link);
        }
        list.append(card);
      }
      if(recent.length){
        const heading=document.createElement("h3");heading.textContent="امتیاز به تجربه‌های اخیر";list.append(heading);
        for(const row of recent){
          const card=document.createElement("article");card.className="my-program-item";
          const detail=row.detail,label=detail.film_title||detail.device_name||detail.desk_name||detail.resource_name
            ||detail.competition_title||programLabels[row.item.kind]||"خدمت";
          const title=document.createElement("strong");
          title.textContent=label+" · "+new Date(row.start).toLocaleDateString("fa-IR",{dateStyle:"medium",timeZone:"Asia/Tehran"});
          card.append(title);
          quickRating(card,programSection(row.item.kind),label);
          list.append(card);
        }
      }
    }catch(error){
      status.textContent=error?.message||"دریافت برنامهٔ من ممکن نشد؛ دوباره تلاش کن.";
    }finally{button.disabled=false;list.setAttribute("aria-busy","false");}
  };
  node("my-program-load").onclick=loadProgram;
  const loadNotifications=async()=>{
    const list=node("my-notifications-list"),status=node("my-notifications-status"),button=node("my-notifications-load");
    if(button.disabled)return;
    button.disabled=true;status.textContent="در حال دریافت اعلان‌ها…";list.replaceChildren();list.setAttribute("aria-busy","true");
    try{
      const data=await request("/notifications",{});
      const items=Array.isArray(data?.items)?data.items:[];
      if(!items.length){status.textContent="اعلانی برای تو ثبت نشده است.";return;}
      status.textContent=items.length.toLocaleString("fa-IR")+" اعلان پیدا شد.";
      for(const item of items){
        const card=document.createElement("article");card.className="my-program-item";
        const heading=document.createElement("strong");
        heading.textContent=item.title||"اعلان مرکز";
        const body=document.createElement("p");
        body.textContent=item.body||"";
        const meta=document.createElement("p");
        const when=item.created_at?new Date(item.created_at).toLocaleString("fa-IR",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Tehran"}):"";
        meta.textContent=(item.status_label||"وضعیت نامشخص")+(when?" · "+when:"");
        card.append(heading,body,meta);
        list.append(card);
      }
      writeSeenAt(new Date().toISOString());paintNotificationBadge(0);
    }catch(error){
      status.textContent=error?.message||"دریافت اعلان‌ها ممکن نشد؛ دوباره تلاش کن.";
    }finally{button.disabled=false;list.setAttribute("aria-busy","false");}
  };
  node("my-notifications-load").onclick=loadNotifications;
  const faWhen=value=>{try{return value?new Date(value).toLocaleString("fa-IR",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Tehran"}):"";}catch{return "";}};
  const faCount=value=>Number(value||0).toLocaleString("fa-IR");
  const archiveItem=(list,title,body,meta)=>{
    const card=document.createElement("article");card.className="my-program-item";
    const heading=document.createElement("strong");heading.textContent=title||"مورد";
    card.append(heading);
    if(body){const line=document.createElement("p");line.textContent=body;card.append(line);}
    if(meta){const line=document.createElement("p");line.textContent=meta;card.append(line);}
    list.append(card);
  };
  const archiveHeading=(list,text)=>{const heading=document.createElement("h4");heading.className="my-program-section";heading.textContent=text;list.append(heading);};
  const loadActivityReport=async()=>{
    const list=node("my-activity-list"),status=node("my-activity-status"),button=node("my-activity-load");
    if(!button||button.disabled)return;
    button.disabled=true;status.textContent="در حال آماده‌سازی کارنامه…";list.replaceChildren();list.setAttribute("aria-busy","true");
    try{
      const data=await request("/activity/report",{});
      const summary=data?.summary||{},balance=data?.balance||{};
      archiveHeading(list,"خلاصهٔ فعالیت");
      archiveItem(list,"یک نگاه","بازدید: "+faCount(summary.visits)+" · سانس بازی: "+faCount(summary.games)+" · امانت کتاب: "+faCount(summary.library_loans)+" · پرداخت: "+faCount(summary.payments)+" · رزرو بازی: "+faCount(summary.rentals)+" · میز مطالعه: "+faCount(summary.study_sessions),
        "اعتبار: "+(balance.credit!==undefined?balance.credit:"")+" · بدهی: "+(balance.debt!==undefined?balance.debt:"")+" · امتیاز: "+faCount(balance.points));
      const visits=Array.isArray(data?.visits)?data.visits:[];
      if(visits.length){archiveHeading(list,"بازدیدهای مرکز");
        for(const row of visits)archiveItem(list,"ورود "+faWhen(row.entered_at)+(row.exited_at?" → خروج "+faWhen(row.exited_at):""),row.purpose?"هدف: "+row.purpose:"",row.status==="inside"?"هم‌اکنون داخل مرکز است":"");}
      const games=Array.isArray(data?.games)?data.games:[];
      if(games.length){archiveHeading(list,"سانس‌های بازی");
        for(const row of games)archiveItem(list,(row.device||"دستگاه بازی")+" · "+faWhen(row.started_at),(row.minutes===null||row.minutes===undefined)?"در حال انجام":"مدت: "+faCount(row.minutes)+" دقیقه",row.player_count?"تعداد نفرات: "+faCount(row.player_count):"");}
      const loans=Array.isArray(data?.library)?data.library:[];
      if(loans.length){archiveHeading(list,"امانت‌های کتابخانه");
        for(const row of loans)archiveItem(list,(row.title||"کتاب")+(row.author?" · "+row.author:""),"امانت: "+faWhen(row.lent_at)+" · سررسید: "+faWhen(row.due_at),row.returned_at?"بازگشت داده شده در "+faWhen(row.returned_at):(row.status==="active"?"در امانت توست":""));}
      const payments=Array.isArray(data?.payments)?data.payments:[];
      if(payments.length){archiveHeading(list,"پرداخت‌ها");
        for(const row of payments)archiveItem(list,"پرداخت "+row.amount+" · "+faWhen(row.recorded_at),row.method?("روش: "+row.method):"","شمارهٔ فاکتور: "+row.invoice);}
      const rentals=Array.isArray(data?.game_reservations)?data.game_reservations:[];
      if(rentals.length){archiveHeading(list,"رزروهای بازی");
        for(const row of rentals)archiveItem(list,(row.device||"دستگاه")+" · "+faWhen(row.starts_at),"پایان: "+faWhen(row.ends_at),row.status||"");}
      const study=Array.isArray(data?.study)?data.study:[];
      if(study.length){archiveHeading(list,"میز مطالعه");
        for(const row of study)archiveItem(list,"میز مطالعه · "+faWhen(row.starts_at),"مدت: "+faCount(row.billed_minutes)+" دقیقه · مبلغ: "+row.amount,row.status||"");}
      if(!list.childElementCount){status.textContent="فعالیتی برای نمایش پیدا نشد.";return;}
      status.textContent="کارنامهٔ فعالیت آماده است.";
    }catch(error){status.textContent=error?.message||"دریافت کارنامه ممکن نشد؛ دوباره تلاش کن.";}
    finally{button.disabled=false;list.setAttribute("aria-busy","false");}
  };
  const loadMessageArchive=async()=>{
    const list=node("message-archive-list"),status=node("message-archive-status"),button=node("message-archive-load");
    if(!button||button.disabled)return;
    button.disabled=true;status.textContent="در حال دریافت آرشیو پیام‌ها…";list.replaceChildren();list.setAttribute("aria-busy","true");
    try{
      const data=await request("/messages/archive",{});
      const notes=Array.isArray(data?.notifications)?data.notifications:[];
      const messages=Array.isArray(data?.messages)?data.messages:[];
      if(notes.length){archiveHeading(list,"اطلاع‌رسانی‌های مرکز");
        for(const item of notes)archiveItem(list,item.title||"اطلاع‌رسانی",item.body||"",(item.status_label?item.status_label+" · ":"")+faWhen(item.created_at||item.sent_at));}
      if(messages.length){archiveHeading(list,"پیام‌های پیام‌رسان‌ها");
        for(const item of messages)archiveItem(list,(item.provider_label||item.provider||"پیام‌رسان")+" · "+faWhen(item.received_at),item.body||"",item.kind_label||"");}
      if(!list.childElementCount){status.textContent="هنوز پیامی برای تو ثبت نشده است.";return;}
      status.textContent=(notes.length+messages.length).toLocaleString("fa-IR")+" مورد پیدا شد.";
    }catch(error){status.textContent=error?.message||"دریافت آرشیو ممکن نشد؛ دوباره تلاش کن.";}
    finally{button.disabled=false;list.setAttribute("aria-busy","false");}
  };
  node("my-activity-load").onclick=loadActivityReport;
  node("message-archive-load").onclick=loadMessageArchive;
  node("my-activity-open").onclick=()=>{node("my-activity").hidden=false;node("my-activity").scrollIntoView?.({behavior:"smooth",block:"start"});loadActivityReport();};
  node("message-archive-open").onclick=()=>{node("message-archive").hidden=false;node("message-archive").scrollIntoView?.({behavior:"smooth",block:"start"});loadMessageArchive();};
  const familyAddForm=node("family-add-form"),familyAddStatus=node("family-add-status");
  const setFamilyAdd=open=>{if(!familyAddForm)return;familyAddForm.hidden=!open;if(open){familyAddStatus.textContent="";const birth=familyAddForm.elements.namedItem("child_birth_date");if(birth&&birth.type==="date"){const now=new Date();birth.max=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;}const field=familyAddForm.elements.namedItem("first_name");if(field&&field.focus)field.focus();}};
  node("family-add-open").onclick=()=>setFamilyAdd(true);
  node("family-add-cancel").onclick=()=>setFamilyAdd(false);
  if(familyAddForm)familyAddForm.addEventListener("submit",async event=>{
    event.preventDefault();
    if(busy)return;
    const fields=familyAddForm.elements;
    const payload={
      first_name:(fields.namedItem("first_name").value||"").trim(),
      last_name:(fields.namedItem("last_name").value||"").trim(),
      father_name:(fields.namedItem("father_name").value||"").trim(),
      national_id:(fields.namedItem("national_id").value||"").trim(),
      birth_date:(fields.namedItem("child_birth_date").value||"").trim(),
      gender:fields.namedItem("gender").value||"unspecified",
      phone:(fields.namedItem("phone").value||"").trim(),
    };
    busy=true;
    const submit=familyAddForm.querySelector('button[type="submit"]');if(submit)submit.disabled=true;
    familyAddStatus.textContent="در حال ثبت فرزند…";
    try{
      const result=await request("/profile/family/add",payload);
      familyProfiles=Array.isArray(result?.profiles)?result.profiles:familyProfiles;
      activeFamilyId=Number(result?.active_customer_id||activeFamilyId||0);
      renderFamilySwitcher();
      familyAddForm.reset();
      setFamilyAdd(false);
      familyAddStatus.textContent="فرزند ثبت شد؛ حالا از نوار بالا می‌توانی پروفایلش را انتخاب کنی.";
    }catch(error){
      familyAddStatus.textContent=error?.message||"ثبت فرزند انجام نشد؛ مشخصات را بررسی کن.";
    }finally{busy=false;if(submit)submit.disabled=false;}
  });
  const loadFamilyTree=async()=>{
    const list=node("family-tree-list"),status=node("family-tree-status"),button=node("family-tree-load");
    if(!button||button.disabled)return;
    button.disabled=true;status.textContent="در حال دریافت شجرهٔ خانواده…";list.replaceChildren();list.setAttribute("aria-busy","true");
    try{
      const data=await request("/profile/family/tree",{});
      const group=(title,items)=>{
        const rows=Array.isArray(items)?items:[];
        if(!rows.length)return;
        archiveHeading(list,title);
        for(const item of rows)archiveItem(list,item.display_name||item.first_name||"عضو",
          (item.relationship_label||"")+(item.age!==null&&item.age!==undefined?" · "+faCount(item.age)+" سال":""),
          item.gender==="female"?"دختر / خانم":item.gender==="male"?"پسر / آقا":"");
      };
      group("والدین",data?.parents);
      group("فرزندان",data?.children);
      group("خواهر و برادر",data?.siblings);
      if(!list.childElementCount){status.textContent="هنوز عضو دیگری به این پرونده متصل نیست.";return;}
      status.textContent="شجرهٔ خانواده آماده است.";
    }catch(error){status.textContent=error?.message||"دریافت شجرهٔ خانواده ممکن نشد؛ دوباره تلاش کن.";}
    finally{button.disabled=false;list.setAttribute("aria-busy","false");}
  };
  node("family-tree-load").onclick=loadFamilyTree;
  const libraryMembershipRequest=async()=>{
    const button=node("library-membership-request"),status=node("library-membership-status"),result=node("library-membership-result");
    if(!button||button.disabled)return;
    const phoneField=node("library-membership-phone");
    const phoneLabel=node("library-membership-phone-label");
    const mobile=phoneField?String(phoneField.value||"").trim():"";
    if(phoneLabel&&!phoneLabel.hidden&&!mobile){status.textContent="شمارهٔ همراه برای ثبت درخواست الزامی است.";return;}
    button.disabled=true;status.textContent="در حال ثبت درخواست عضویت کتابخانه…";result.replaceChildren();
    try{
      const data=await request("/library/membership-request-profile",{mobile,confirm_submission:true});
      const key=data?.request_key||"";
      archiveItem(result,"کد پیگیری درخواست عضویت",key||"ثبت شد",(data?.status_label||"")+" · "+(data?.public_reply||""));
      status.textContent=data?.repeated?"این درخواست قبلاً ثبت شده بود.":"درخواست عضویت کتابخانه ثبت شد.";
      if(phoneField)phoneField.value="";
    }catch(error){status.textContent=error?.message||"ثبت درخواست عضویت کتابخانه انجام نشد؛ دوباره تلاش کن.";}
    finally{button.disabled=false;}
  };
  node("library-membership-request").onclick=libraryMembershipRequest;
  const paintBrowserReminders=()=>{
    const button=node("browser-reminders"),status=node("browser-reminders-status");if(!button)return;
    const supported=typeof Notification!=="undefined";
    const on=browserRemindersOn()&&supported&&Notification.permission==="granted";
    button.textContent=on?"یادآوری مرورگر: روشن":"یادآوری مرورگر: خاموش";
    button.setAttribute("aria-pressed",String(on));
    if(!supported)status.textContent="مرورگر تو اعلان محلی را پشتیبانی نمی‌کند.";
    else if(browserRemindersOn()&&Notification.permission==="denied")status.textContent="اجازهٔ اعلان مرورگر بسته است؛ از تنظیمات مرورگر بازش کن.";
    else if(on)status.textContent="یادآوری رزروهای پیش‌رو ۳۰ دقیقه قبل در همین مرورگر نمایش داده می‌شود.";
    else status.textContent="";
  };
  node("browser-reminders").onclick=async()=>{
    const status=node("browser-reminders-status");
    if(typeof Notification==="undefined"){status.textContent="مرورگر تو اعلان محلی را پشتیبانی نمی‌کند.";return;}
    if(browserRemindersOn()&&Notification.permission==="granted"){setBrowserReminders(false);paintBrowserReminders();return;}
    try{
      const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();
      if(permission==="granted"){setBrowserReminders(true);paintBrowserReminders();scheduleBrowserReminders();}
      else{setBrowserReminders(false);paintBrowserReminders();status.textContent="اجازهٔ اعلان مرورگر داده نشد.";}
    }catch{status.textContent="فعال‌کردن اعلان مرورگر ممکن نشد.";}
  };
  const benefitStatus=text=>{node("benefit-status").textContent=text;};
  const benefitForm=node("benefit-form");
  if(benefitForm)benefitForm.addEventListener("submit",async event=>{
    event.preventDefault();
    if(busy)return;
    const field=node("benefit-code");
    const code=(field.value||"").trim();
    if(code.length<4){benefitStatus("کد کارت هدیه را کامل وارد کن.");return;}
    busy=true;node("benefit-form").querySelector("button[type=submit]").disabled=true;
    benefitStatus("در حال بررسی کد…");
    try{
      const result=await request("/benefits/redeem",{code});
      field.value="";
      const amount=Number(result?.amount||0).toLocaleString("fa-IR");
      benefitStatus((result?.repeated?"این کارت قبلاً هم تسویه شده بود؛ ":"")
        +(result?.name?"«"+result.name+"» ":"")+"مبلغ "+amount+" تومان به اعتبار حساب اضافه شد.");
      loadLoyalty();
    }catch(error){
      benefitStatus(error?.message||"تسویهٔ کد ممکن نشد.");
    }finally{
      busy=false;node("benefit-form").querySelector("button[type=submit]").disabled=false;
    }
  });
  const renderFamilySwitcher=()=>{
    const switcher=node("family-switcher");
    if(!switcher)return;
    if(!isSignedIn()||familyProfiles.length<=1){switcher.hidden=true;switcher.replaceChildren();return;}
    switcher.replaceChildren();
    for(const item of familyProfiles){
      const button=document.createElement("button");
      button.type="button";
      button.className="family-chip"+(item.customer_id===activeFamilyId?" is-active":"");
      button.setAttribute("role","tab");
      button.setAttribute("aria-selected",item.customer_id===activeFamilyId?"true":"false");
      button.textContent=item.is_self?"خودم":(item.first_name||item.display_name||"فرزند");
      if(!item.is_self)button.title=(item.relationship_label||"فرزند")+" · "+(item.display_name||"");
      button.onclick=()=>switchProfile(item.public_id);
      switcher.append(button);
    }
    switcher.hidden=false;
  };
  const loadFamily=async()=>{
    if(!isSignedIn())return;
    try{
      const data=await request("/profile/family",{});
      familyProfiles=Array.isArray(data?.profiles)?data.profiles:[];
      activeFamilyId=Number(data?.active_customer_id||0);
      renderFamilySwitcher();
    }catch{/* keep previous switcher state */}
  };
  const switchProfile=async (publicId)=>{
    if(!publicId||busy)return;
    const current=familyProfiles.find(item=>item.customer_id===activeFamilyId);
    if(current&&current.public_id===publicId)return;
    busy=true;
    try{
      const result=await request("/profile/switch",{public_id:publicId});
      familyProfiles=Array.isArray(result?.profiles)?result.profiles:familyProfiles;
      activeFamilyId=Number(result?.active_customer_id||0);
      renderFamilySwitcher();
      resetAssistant();
      await loadProfile();
      const active=familyProfiles.find(item=>item.customer_id===activeFamilyId);
      message("پروفایل فعال: "+(active?.display_name||active?.first_name||""));
    }catch(error){
      message(error?.message||"تغییر پروفایل انجام نشد.");
    }finally{busy=false;}
  };
  const loadProfile=async()=>{
    if(!window.JaheshPublic.hasSession())return;
    const revision=++profileRevision;
    node("profile-refresh").disabled=true;node("profile-status").textContent="در حال دریافت نام و عکس پرونده…";
    try{
      const data=await request("/profile",{});
      if(revision!==profileRevision)return;
      if(typeof data.first_name!=="string"||!data.first_name.trim()||typeof data.display_name!=="string")throw new Error("پاسخ پروفایل معتبر نیست.");
      profile={first_name:data.first_name.slice(0,100),display_name:data.display_name.slice(0,400),
        incomplete:data.profile_incomplete===true,
        avatar:typeof data.avatar==="string"&&/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(data.avatar)&&data.avatar.length<100000?data.avatar:"",
        avatar_key:typeof data.avatar_key==="string"?data.avatar_key.slice(0,40):"",
        birth_date:typeof data.birth_date==="string"?data.birth_date.slice(0,10):"",
        gender:data.gender==="female"||data.gender==="male"?data.gender:"unspecified",
        age:data.age===null||data.age===undefined?undefined:Number(data.age),
        has_phone:data.has_phone===true,
        has_national_id:data.has_national_id===true};
      render();node("profile-status").textContent="مشخصات پرونده به‌روز است.";
      loadFamily();
      document.dispatchEvent(new CustomEvent("jahesh-profile-ready"));
      loadLoyalty().then(()=>{paintHomeReminder();paintHomeSummary();});
      refreshNotificationBadge();
      paintBrowserReminders();
      scheduleBrowserReminders();
    }catch{
      if(revision===profileRevision){profile=null;render();node("profile-status").textContent="نام و عکس پرونده دریافت نشد؛ اتصال را بررسی و به‌روزرسانی را بزن. ورود دوباره لزوماً لازم نیست.";}
    }finally{if(revision===profileRevision)node("profile-refresh").disabled=false;}
  };
  node("profile-refresh").onclick=()=>loadProfile();
  node("my-reservations").onclick=()=>document.dispatchEvent(new CustomEvent("jahesh-my-reservations-open"));
  const profilePhoto=document.getElementById("member-greeting-photo");
  if(profilePhoto)profilePhoto.onerror=()=>{if(profile?.avatar){profile.avatar="";render();}};
  const resumeProfile=()=>{if(!profile&&!node("profile-refresh").disabled)loadProfile();};
  window.addEventListener?.("online",resumeProfile);
  window.addEventListener?.("pageshow",resumeProfile);
  document.getElementById("eitaa-web-app-sdk")?.addEventListener?.("load",resumeProfile,{once:true});
  const acceptSession=result=>{
    if(!/^[A-Za-z0-9_-]{43}$/.test(result.token)||!(Date.parse(result.expires_at)>Date.now()))throw new Error("پاسخ ورود معتبر نیست.");
    profile=null;lastLoyalty=null;applyLibraryMembershipVisibility(null);profileRevision++;resetAssistant();
    familyProfiles=Array.isArray(result.family)?result.family:[];activeFamilyId=Number(result.family?.[0]?.customer_id||0);
    token=result.token;expires=result.expires_at;authMode="web";memberChallenge="";
    phoneChallenge="";phoneProof="";verifiedPhone="";phoneStage="start";pendingReferral="";
    node("phone-code-form").elements.namedItem("code").value="";
    node("member-finish-form").hidden=true;node("member-start-form").hidden=false;
    node("member-restart").hidden=true;
    for(const storage of [durableStorage(),temporaryStorage()])try{storage?.removeItem("jahesh-public-session");}catch{}
    const savedSession=JSON.stringify({token,expires_at:expires,auth_mode:"web"});
    try{((node("remember").checked?durableStorage():null)||temporaryStorage())?.setItem("jahesh-public-session",savedSession);}catch{try{temporaryStorage()?.setItem("jahesh-public-session",savedSession);}catch{}}
    pendingProfile=null;
    node("phone-start-form").reset();node("member-start-form").reset();node("member-finish-form").reset();
    render();message("ورود موفق بود؛ خدمات مرکز آماده است.");
    loadProfile();
    document.dispatchEvent(new CustomEvent("jahesh-web-session-ready"));
    document.dispatchEvent(new CustomEvent("jahesh-account-return"));
  };
  node("phone-restart").onclick=()=>{
    if(busy)return;
    phoneChallenge="";phoneProof="";verifiedPhone="";phoneStage="start";pendingProfile=null;pendingReferral="";
    node("phone-code-form").elements.namedItem("code").value="";
    render();message("شماره را بررسی کن؛ درخواست دوباره کد حداقل یک دقیقه فاصله لازم دارد.");
  };
  for(const mode of ["member","signup"]){
    node("choose-"+mode).onclick=()=>{
      if(busy||isSignedIn())return;
      entryMode=mode;
      render();message("");
    };
  }
  for(const stage of ["start","code","profile"]){
    const form=node("phone-"+stage+"-form");
    form.onsubmit=async event=>{
      event.preventDefault();if(busy||isSignedIn()||!canChange())return;
      if(stage==="start"&&Date.now()<phoneRetryAt){message("برای دریافت کد تازه حداقل یک دقیقه صبر کن.");return;}
      if((stage==="code"&&!phoneChallenge)||(stage==="profile"&&!phoneProof)){message("ابتدا شماره همراه را تأیید کن.");return;}
      const values=new FormData(form);
      let payload,path;
      if(stage==="start"){
        verifiedPhone=String(values.get("phone")||"").trim();phoneChallenge="";phoneProof="";
        pendingProfile={consent:values.get("consent")==="on"};
        for(const name of ["first_name","last_name","father_name","national_id"])pendingProfile[name]=String(values.get(name)||"").trim();
        if(!pendingProfile.first_name||!pendingProfile.last_name||!pendingProfile.father_name||!pendingProfile.national_id){message("مشخصات ثبت‌نام را کامل کن.");return;}
        pendingReferral=String(values.get("referral")||"").trim()||referralFromLink;
        payload={phone:verifiedPhone,consent:pendingProfile.consent,profile:pendingProfile,referral:pendingReferral||null};path="start";
      }else if(stage==="code"){
        payload={phone:verifiedPhone,challenge:phoneChallenge,code:values.get("code")};path="verify";
      }else{
        payload={...pendingProfile,phone:verifiedPhone,verification:phoneProof,referral:pendingReferral||null};path="finish";
      }
      busy=true;form.querySelector('button[type="submit"]').disabled=true;form.setAttribute("aria-busy","true");
      message(stage==="start"?"در حال ارسال کد…":stage==="code"?"در حال تأیید شماره…":"در حال تکمیل حساب…");
      try{
        const result=await request("/phone/"+path,payload,{account:true});
        if(stage==="start"){
          if(!/^[A-Za-z0-9_-]{43}$/.test(result.challenge))throw new Error("پاسخ دریافت کد معتبر نیست.");
          phoneChallenge=result.challenge;phoneRetryAt=Date.now()+60000;phoneStage="code";
        }else if(stage==="code"){
          if(result.phone_verified!==true||!/^[A-Za-z0-9_-]{43}$/.test(result.verification))throw new Error("تأیید شماره معتبر نیست.");
          phoneProof=result.verification;phoneChallenge="";phoneStage="profile";
          render();message("شماره تأیید شد؛ در حال تکمیل ثبت‌نام…");
          const completed=await request("/phone/finish",{...pendingProfile,phone:verifiedPhone,verification:phoneProof,referral:pendingReferral||null},{account:true});
          acceptSession(completed);return;
        }else{acceptSession(result);return;}
        render();message(result.message);
      }catch(error){
        message(error.message);
        if(phoneStage==="profile"&&[401,409].includes(error.status)){phoneProof="";phoneStage="start";render();}
      }finally{
        busy=false;form.querySelector('button[type="submit"]').disabled=false;form.setAttribute("aria-busy","false");
        if(stage==="code")form.elements.namedItem("code").value="";
      }
    };
  }
  node("member-restart").onclick=()=>{
    if(busy)return;
    memberChallenge="";node("member-finish-form").hidden=true;node("member-start-form").hidden=false;node("member-restart").hidden=true;
    node("member-finish-form").elements.namedItem("code").value="";
    render();
    message("مشخصات را بررسی کن؛ برای ارسال دوباره کد حداقل یک دقیقه فاصله لازم است.");
  };
  for(const stage of ["start","finish"]){
    const form=node("member-"+stage+"-form");
    form.onsubmit=async event=>{
      event.preventDefault();if(busy||isSignedIn()||!canChange())return;
      if(stage==="finish"&&!memberChallenge){message("ابتدا مشخصات پرونده را بررسی کن.");return;}
      const values=new FormData(form);
      const payload=stage==="start"?{national_id:values.get("national_id"),phone:values.get("phone"),consent:values.get("consent")==="on",purpose:"login"}:
        {challenge:memberChallenge,code:values.get("code")};
      busy=true;form.querySelector('button[type="submit"]').disabled=true;form.setAttribute("aria-busy","true");
      message(stage==="start"?"در حال بررسی و ارسال کد…":"در حال تأیید کد و ورود…");
      try{
        if(stage==="start"){
          memberChallenge="";
          const result=await request("/member-link/start",payload,{account:true});
          if(!/^[A-Za-z0-9_-]{43}$/.test(result.challenge))throw new Error("پاسخ بررسی معتبر نیست.");
          memberChallenge=result.challenge;node("member-start-form").hidden=true;node("member-finish-form").hidden=false;
          node("member-restart").hidden=false;
          render();
          message(result.message);
        }else{
          const result=await request("/member-link/login",payload,{account:true});
          acceptSession(result);
        }
      }catch(error){
        message(error.message+(error.unknown?" اگر حساب متصل شده، از فرم ورود استفاده کن؛ ارسال را بی‌بررسی تکرار نکن.":""));
        if(stage==="finish"&&error.httpStatus!==401){memberChallenge="";node("member-finish-form").hidden=true;node("member-start-form").hidden=false;node("member-restart").hidden=true;render();}
      }finally{
        busy=false;form.querySelector('button[type="submit"]').disabled=false;form.setAttribute("aria-busy","false");
        if(stage==="finish")form.elements.namedItem("code").value="";
      }
    };
  }
  node("account-toggle").onclick=()=>show();
  const reminderClose=node("home-reminder-close");
  if(reminderClose)reminderClose.onclick=dismissReminder;
  if(memberMenu){
    setProfileMenu(false);
    node("profile-toggle").onclick=()=>setProfileMenu(node("profile-menu").hidden);
    node("view-profile").onclick=()=>{profileCompleting=false;setProfileMenu(false);show();};
    node("complete-profile").onclick=()=>{profileCompleting=true;setProfileMenu(false);show();};
    node("close-embedded").onclick=()=>window.Eitaa?.WebApp?.close?.();
    document.addEventListener?.("click",event=>{if(!memberMenu.contains(event.target))setProfileMenu(false);});
    document.addEventListener?.("keydown",event=>{if(event.key==="Escape"&&!node("profile-menu").hidden)setProfileMenu(false,true);});
  }
  node("logout").onclick=async()=>{
    if(busy||!token||!canChange())return;busy=true;node("logout").disabled=true;
    try{await request("/logout",{},{account:false});clear();show();message("از حساب خارج شدی.");document.dispatchEvent(new CustomEvent("jahesh-web-session-ended"));}
    catch(error){setProfileMenu(false);show();message(error.message+" خروج سمت مرکز تأیید نشد؛ پس از اتصال دوباره امتحان کن.");}
    finally{busy=false;node("logout").disabled=false;}
  };
  document.addEventListener?.("jahesh-view-changed",event=>{accountVisible=event.detail.view==="account";render();if(accountVisible)node("account-panel").hidden=false;
    if(event.detail?.view==="home"){paintHomeReminder();paintHomeSummary();}});
  document.addEventListener?.("jahesh-web-session-ended",()=>{if(token){clear();}});
  document.addEventListener?.("jahesh-avatar-changed",event=>{
    if(!profile)return;
    profile.avatar_key=event?.detail?.avatar||"";
    render();
  });
  const searchNormalize=value=>String(value||"").replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[۰-۹]/g,digit=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g,digit=>String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).toLowerCase();
  const searchTerms=value=>searchNormalize(value).split(/\s+/).filter(Boolean);
  const searchMatch=(terms,...values)=>{const hay=searchNormalize(values.filter(Boolean).join(" "));return terms.every(term=>hay.includes(term));};
  const searchKindLabels={cinema:"سینما",event:"رویداد",class:"کلاس",tournament:"مسابقه",offer:"پیشنهاد",info:"اطلاعیه"};
  let globalSearchRevision=0;
  let globalSearchFilter="all",lastGlobalSearchGroups=[];
  const openSearchResult=kind=>{
    if(kind==="book"){document.dispatchEvent(new CustomEvent("jahesh-library-open"));return;}
    if(kind==="cinema"){document.dispatchEvent(new CustomEvent("jahesh-booking-service",{detail:{key:"cinema"}}));return;}
    if(kind==="tournament"){document.dispatchEvent(new CustomEvent("jahesh-booking-service",{detail:{key:"tournaments"}}));return;}
    if(kind==="class"){document.dispatchEvent(new CustomEvent("jahesh-booking-service",{detail:{key:"classes"}}));return;}
    if(kind==="cafe"||kind==="games"){document.dispatchEvent(new CustomEvent("jahesh-booking-service",{detail:{key:kind}}));return;}
    const news=document.querySelector('[data-go="news"]');if(news)news.click();
  };
  const paintSearchTabs=()=>{
    const tabs=node("global-search-tabs");if(!tabs)return;
    tabs.hidden=!lastGlobalSearchGroups.length;
    if(typeof document.querySelectorAll==="function"){
      for(const button of document.querySelectorAll("[data-search-tab]"))
        button.setAttribute("aria-pressed",String((button.dataset&&button.dataset.searchTab)===globalSearchFilter));
    }
  };
  const renderGlobalSearch=groups=>{
    lastGlobalSearchGroups=groups;
    const results=node("global-search-results");
    results.replaceChildren();
    const visible=globalSearchFilter==="all"?groups:groups.filter(group=>group.category===globalSearchFilter);
    for(const group of visible){
      const heading=document.createElement("h3");heading.textContent=group.title;results.append(heading);
      const list=document.createElement("div");list.className="my-program-list";
      for(const row of group.items){
        const card=document.createElement("article");card.className="my-program-item";
        const title=document.createElement("strong");title.textContent=row.title;card.append(title);
        if(row.meta){const meta=document.createElement("p");meta.textContent=row.meta;card.append(meta);}
        if(row.hint){const hint=document.createElement("p");hint.textContent=row.hint;card.append(hint);}
        if(row.open){
          const button=document.createElement("button");button.type="button";button.className="secondary";button.textContent=row.open.label;
          button.onclick=()=>row.open.run();card.append(button);
        }
        list.append(card);
      }
      results.append(list);
    }
    paintSearchTabs();
  };
  const runGlobalSearch=async()=>{
    const input=node("global-search-input"),status=node("global-search-status"),button=node("global-search-button");
    const query=String(input?.value||"").trim();
    const terms=searchTerms(query);
    if(!terms.length){status.textContent="عبارتی برای جست‌وجو بنویس.";node("global-search-results").replaceChildren();return;}
    if(button.disabled)return;
    const revision=++globalSearchRevision;
    button.disabled=true;status.textContent="در حال جست‌وجو در برنامه‌ها و کتابخانه…";node("global-search-results").replaceChildren();node("global-search-results").setAttribute("aria-busy","true");
    try{
      const endpoint=await connectionEndpoint();
      const base=endpoint.slice(0,-8);
      const libraryUrl=base+"/library/catalog?query="+encodeURIComponent(query);
      const readPublic=url=>fetch(url,{credentials:"omit",cache:"no-store",redirect:"error"}).then(response=>response.ok?response.json():Promise.reject(new Error("public")));
      const [live,books,tournaments,classes]=await Promise.allSettled([
        request("/live",{}),
        readPublic(libraryUrl),
        readPublic(base+"/tournaments"),
        readPublic(base+"/education/courses")
      ]);
      if(revision!==globalSearchRevision)return;
      const groups=[];
      if(live.status==="fulfilled"){
        const data=live.value||{};
        const calendar=(Array.isArray(data.calendar)?data.calendar:[]).filter(item=>searchMatch(terms,item.title,item.place,item.description,item.date_shamsi,item.time));
        if(calendar.length)groups.push({title:"برنامه‌ها و رویدادها",category:calendar.some(item=>item.kind==="cinema")?"cinema":"programs",items:calendar.slice(0,8).map(item=>({
          title:item.title||"برنامه",
          meta:[searchKindLabels[item.kind]||"برنامه",[item.date_shamsi,item.time].filter(Boolean).join(" "),item.place].filter(Boolean).join(" · "),
          hint:item.hint||"",
          open:item.kind==="cinema"&&item.show_id
            ?{label:"دیدن سانس و رزرو",run:()=>document.dispatchEvent(new CustomEvent("jahesh-cinema-selected",{detail:{show_id:item.show_id,title:item.title}}))}
            :{label:"باز کردن بخش",run:()=>openSearchResult(item.kind)}
        }))});
        const announcements=(Array.isArray(data.announcements)?data.announcements:[]).filter(item=>searchMatch(terms,item.title,item.text));
        if(announcements.length)groups.push({title:"اطلاعیه‌ها",category:"programs",items:announcements.slice(0,6).map(item=>({
          title:item.title||"اطلاعیه",meta:item.text||"",open:{label:"دیدن خبرها",run:()=>openSearchResult("announcement")}
        }))});
      }
      if(books.status==="fulfilled"){
        const data=books.value||{};
        const items=(Array.isArray(data.items)?data.items:[]).slice(0,6);
        if(items.length)groups.push({title:"کتاب‌های کتابخانه شهدای محمودآباد",category:"books",items:items.map(book=>({
          title:book.title||"بدون عنوان",
          meta:[book.author,book.call_number?"رده: "+book.call_number:"",book.availability==="available"?"موجود":book.availability==="borrowed"?"در امانت":""].filter(Boolean).join(" · "),
          open:{label:"جست‌وجو و امانت کتابخانه",run:()=>openSearchResult("book")}
        }))});
      }
      if(tournaments.status==="fulfilled"){
        const rows=(Array.isArray(tournaments.value)?tournaments.value:[]).filter(item=>searchMatch(terms,item.title,item.description,item.location));
        if(rows.length)groups.push({title:"مسابقات بازیکده",category:"games",items:rows.slice(0,6).map(item=>({
          title:item.title||"مسابقه",
          meta:["مسابقه",item.starts_at?new Date(item.starts_at).toLocaleString("fa-IR",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Tehran"}):"",item.location].filter(Boolean).join(" · "),
          open:{label:"ثبت‌نام و جزئیات مسابقه",run:()=>openSearchResult("tournament")}
        }))});
      }
      if(classes.status==="fulfilled"){
        const rows=((classes.value&&Array.isArray(classes.value.items))?classes.value.items:[]).filter(item=>searchMatch(terms,item.title,item.subject,item.room));
        if(rows.length)groups.push({title:"کلاس‌ها و دوره‌ها",category:"services",items:rows.slice(0,6).map(item=>({
          title:item.title||"دوره",
          meta:["دوره",item.subject,item.room,item.first_session].filter(Boolean).join(" · "),
          open:{label:"پیش‌ثبت‌نام دوره",run:()=>openSearchResult("class")}
        }))});
      }
      const guide=window.jaheshGuide;
      if(guide&&typeof guide.menus==="function"){
        const menuHits=(guide.menus()||[]).filter(item=>searchMatch(terms,item.title));
        if(menuHits.length)groups.push({title:"منوی کافه",category:"services",items:menuHits.slice(0,6).map(item=>({
          title:item.title||"نوشیدنی",meta:"منوی کافه · رزرو میز کافه",
          open:{label:"رزرو میز کافه",run:()=>openSearchResult("cafe")}
        }))});
        const gameHits=(typeof guide.games==="function"?guide.games():[]).filter(item=>searchMatch(terms,item.title));
        if(gameHits.length)groups.push({title:"بازی‌های بازیکده",category:"games",items:gameHits.slice(0,6).map(item=>({
          title:item.title||"بازی",meta:"بازیکده · رزرو و زمان‌های آزاد",
          open:{label:"رزرو بازیکده",run:()=>openSearchResult("games")}
        }))});
      }
      renderGlobalSearch(groups);
      if(!groups.length&&query)reportUsage("search_miss",query);
      status.textContent=groups.length?"نتایج جست‌وجو آماده است.":"چیزی با این عبارت پیدا نشد؛ عبارت کوتاه‌تری امتحان کن.";
    }catch(error){
      if(revision!==globalSearchRevision)return;
      status.textContent=error?.message||"جست‌وجو ممکن نشد؛ دوباره تلاش کن.";
    }finally{if(revision===globalSearchRevision){button.disabled=false;node("global-search-results").setAttribute("aria-busy","false");}}
  };
  const globalSearchForm=node("global-search-form");
  if(globalSearchForm)globalSearchForm.onsubmit=event=>{event.preventDefault();runGlobalSearch();};
  if(typeof document.querySelectorAll==="function"){
    for(const tab of document.querySelectorAll("[data-search-tab]")){
      tab.addEventListener("click",()=>{
        globalSearchFilter=(tab.dataset&&tab.dataset.searchTab)||"all";
        renderGlobalSearch(lastGlobalSearchGroups);
      });
    }
  }
  const installButton=node("install-app"),updateButton=node("update-app");
  let installPrompt=null;
  const standalone=()=>{try{return Boolean(window.matchMedia?.("(display-mode: standalone)")?.matches||navigator.standalone===true);}catch{return false;}};
  window.addEventListener?.("beforeinstallprompt",event=>{
    event.preventDefault?.();installPrompt=event;
    if(installButton&&!standalone())installButton.hidden=false;
  });
  window.addEventListener?.("appinstalled",()=>{installPrompt=null;if(installButton)installButton.hidden=true;});
  if(installButton){
    if(standalone())installButton.hidden=true;
    installButton.onclick=async()=>{
      if(!installPrompt){installButton.textContent="از منوی مرورگر «افزودن به صفحهٔ اصلی» را بزن";return;}
      installButton.disabled=true;
      try{
        await installPrompt.prompt();
        const choice=await installPrompt.userChoice;
        if(choice?.outcome==="accepted")installButton.hidden=true;
      }catch{installButton.textContent="نصب از منوی مرورگر ممکن است";}
      finally{installButton.disabled=false;installPrompt=null;}
    };
  }
  const connectivity=node("connectivity");
  const offlineChip=document.getElementById("web-offline-chip");
  const paintConnectivity=()=>{
    if(!connectivity)return;
    const offline=typeof navigator!=="undefined"&&navigator.onLine===false;
    connectivity.hidden=!offline;
    if(offline)connectivity.textContent="اینترنت قطع است؛ بخش‌های ذخیره‌شدهٔ همین صفحه در دسترس‌اند و درخواست‌ها ارسال نمی‌شوند.";
    if(offlineChip)offlineChip.hidden=!offline;
    document.documentElement?.classList?.toggle?.("xp-offline",offline);
    if(offline)paintOfflineSnapshot();
  };
  window.addEventListener?.("offline",paintConnectivity);
  window.addEventListener?.("online",paintConnectivity);
  paintConnectivity();
  if(typeof navigator!=="undefined"&&"serviceWorker" in navigator){
    const hadController=Boolean(navigator.serviceWorker.controller);
    window.addEventListener("load",()=>{
      try{
        navigator.serviceWorker.register("./sw.js").then(registration=>{
          let reloading=false;
          const reloadNow=()=>{if(reloading)return;reloading=true;try{window.location.reload();}catch{}};
          const offerUpdate=worker=>{
            if(!updateButton)return;
            updateButton.hidden=false;
            const applyUpdate=()=>{try{worker?.postMessage?.({type:"SKIP_WAITING"});}catch{}reloadNow();};
            updateButton.onclick=applyUpdate;
            try{window.JaheshExperience?.toast?.("نسخهٔ تازهٔ جهش آماده است.",{icon:"⬆",action:{label:"بازخوانی",run:applyUpdate},timeout:12000});}catch{}
          };
          if(registration.waiting)offerUpdate(registration.waiting);
          registration.addEventListener?.("updatefound",()=>{
            const installing=registration.installing;
            installing?.addEventListener?.("statechange",()=>{
              if(installing.state==="installed"&&navigator.serviceWorker.controller)offerUpdate(installing);
            });
          });
          navigator.serviceWorker.addEventListener?.("controllerchange",()=>{
            if(!hadController||reloading)return;
            offerUpdate(null);
          });
        }).catch(()=>{});
      }catch{}
    });
  }
  render();
  resumeProfile();
})();
/* services.js */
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
/* feedback.js */
"use strict";
(() => {
  const node=id=>document.getElementById(id);
  const form=node("feedback-form");
  if(!form)return;
  const button=form.querySelector('button[type="submit"]');
  const status=node("feedback-status");
  const controls=[node("feedback-text"),node("feedback-section"),node("feedback-rating")];
  let pending=null,busy=false,retryAllowed=false,generation=0;
  const sections={"کل برنامک":"club","بازیکده":"games","سینما":"cinema","کتابخانه":"library","کافه":"cafe","رویدادها":"events"};
  const freeze=locked=>controls.forEach(control=>control.disabled=locked);
  const recover=document.createElement("button");
  recover.type="button";recover.className="secondary";recover.hidden=true;recover.textContent="استعلام نتیجه ثبت نظر";
  form.append(recover);
  const followup=document.createElement("button");
  followup.type="button";followup.className="secondary";followup.textContent="نظرهای من و پاسخ مرکز";
  const history=document.createElement("div");history.setAttribute("aria-live","polite");
  form.append(followup,history);
  const call=(path,payload)=>{
    if(!window.JaheshPublic)throw new Error("اتصال حساب آماده نیست؛ صفحه را تازه کن.");
    return window.JaheshPublic.call(path,payload);
  };
  const valid=item=>item&&item.request_key===pending?.request_key&&item.kind==="feedback"&&typeof item.version==="number";
  const success=item=>{
    if(!valid(item))throw new Error("نتیجه قابل بررسی نیست؛ ابتدا استعلام بگیر.");
    status.textContent="نظر برای مرکز ثبت شد. شناسه پیگیری: "+item.request_key;
    pending=null;retryAllowed=false;recover.hidden=true;button.disabled=false;freeze(false);
    node("feedback-text").value="";
  };
  window.JaheshFeedback={submit:async()=>{
    if(busy||(pending&&!retryAllowed))return;
    const epoch=generation;
    const text=node("feedback-text").value.trim();
    if(text.length<5||text.length>900){status.textContent="لطفاً نظر را بین ۵ تا ۹۰۰ نویسه بنویس.";return;}
    if(!window.JaheshPublic){status.textContent="اتصال حساب آماده نیست؛ صفحه را تازه کن.";return;}
    try{window.JaheshPublic.identity();}catch(error){status.textContent=error.message;return;}
    const section=sections[node("feedback-section").value]||"club",rating=node("feedback-rating").value;
    if(!pending){
      const key=window.crypto?.randomUUID?.();
      if(!key){status.textContent="شناسه امن آماده نیست؛ صفحه را در مرورگر به‌روز و اتصال امن باز کن.";return;}
      pending={request_key:key,section,kind:"feedback",text:(rating?"امتیاز: "+rating+"\n":"")+text,confirm_submission:true};
    }
    retryAllowed=false;
    busy=true;freeze(true);button.disabled=true;node("feedback-result").hidden=true;
    status.textContent="در حال ثبت نظر…";
    try{const result=await call("/service-requests",pending);if(epoch===generation)success(result);}
    catch(error){
      if(epoch!==generation)return;
      if([401,403,422,429].includes(error.httpStatus||error.status)){
        pending=null;freeze(false);button.disabled=false;status.textContent=error.message;
      }else{recover.hidden=false;status.textContent="نتیجه ثبت مشخص نیست؛ نظر را دوباره نفرست. ابتدا استعلام بگیر. شناسه: "+pending.request_key;}
    }finally{if(epoch===generation)busy=false;}
  }};
  recover.onclick=async()=>{
    if(busy||!pending)return;
    const epoch=generation;
    busy=true;recover.disabled=true;
    try{const result=await call("/service-requests/"+pending.request_key+"/status",{});if(epoch===generation)success(result);}
    catch(error){
      if(epoch!==generation)return;
      if(error.httpStatus===404){retryAllowed=true;button.disabled=false;status.textContent="هنوز نظری با این شناسه پیدا نشد؛ می‌توانی با دکمه ثبت، فقط همین نظر را با همان شناسه دوباره پیگیری و ثبت کنی.";}
      else status.textContent=error.message+" شناسه پیگیری: "+pending.request_key;
    }finally{if(epoch===generation){busy=false;recover.disabled=false;}}
  };
  followup.onclick=async()=>{
    if(busy)return;
    const epoch=generation;
    busy=true;followup.disabled=true;
    try{
      const result=await call("/service-requests/list",{});
      if(epoch!==generation)return;
      const cards=result.items.filter(item=>item.kind==="feedback").map(item=>{
        const card=document.createElement("article"),text=document.createElement("p"),reply=document.createElement("p");
        text.textContent=item.text;reply.textContent="پاسخ مرکز: "+(item.public_reply||"هنوز پاسخی ثبت نشده است.");card.append(text,reply);return card;
      });
      history.replaceChildren(...cards);
      if(!cards.length)history.textContent="هنوز نظری در این حساب ثبت نشده است.";
    }catch(error){if(epoch===generation)status.textContent=error.message;}finally{if(epoch===generation){busy=false;followup.disabled=false;}}
  };
  document.addEventListener("jahesh-before-account-change",event=>{
    if(busy||pending){event.preventDefault();status.textContent="ابتدا نتیجه ثبت نظر قبلی را استعلام بگیر.";}
  });
  for(const event of ["jahesh-web-session-ready","jahesh-web-session-ended"]){
    document.addEventListener(event,()=>{
      generation++;pending=null;busy=false;retryAllowed=false;freeze(false);button.disabled=false;
      recover.hidden=true;recover.disabled=false;followup.disabled=false;
      node("feedback-text").value="";node("feedback-section").selectedIndex=0;node("feedback-rating").selectedIndex=0;
      history.replaceChildren();status.textContent="";node("feedback-result").hidden=true;
    });
  }
})();
/* ai_host.js */
"use strict";
(() => {
  if(document.getElementById("jahesh-host"))return;
  const mark='<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M5 10a5 5 0 0 1 5-5h12a5 5 0 0 1 5 5v9a5 5 0 0 1-5 5h-8l-6 4v-4a5 5 0 0 1-3-5z" stroke="currentColor" stroke-width="2"/><path d="M16 8c0 5-2 7-7 7 5 0 7 2 7 7 0-5 2-7 7-7-5 0-7-2-7-7z" fill="currentColor"/></svg>';
  const launch=document.createElement("button");
  launch.type="button";launch.className="jahesh-host-launch";
  launch.innerHTML='<span class="host-mark">'+mark+'</span><span class="host-launch-label">دستیار جهش</span>';
  launch.setAttribute("aria-label","دستیار جهش");
  launch.title="دستیار جهش — برای جابه‌جایی بکشید";
  launch.setAttribute("aria-controls","jahesh-host");launch.setAttribute("aria-expanded","false");
  const panel=document.createElement("aside");panel.id="jahesh-host";panel.className="jahesh-host";panel.hidden=true;
  panel.setAttribute("aria-label","راهنمای خدمات مرکز جهش");
  panel.innerHTML='<div class="host-resize" role="separator" aria-orientation="horizontal" aria-label="تغییر ارتفاع دستیار" title="برای تغییر ارتفاع بکشید؛ دوبار بزنید تا بازنشانی شود"><span></span></div><header class="host-head"><span class="host-mark">'+mark+'</span><div class="host-title"><h2>دستیار جهش</h2><p><span class="host-live-dot" aria-hidden="true"></span>راهنمای هوشمند خدمات مرکز</p></div><button type="button" class="host-clear" aria-label="پاک کردن گفت‌وگو" title="پاک کردن گفت‌وگو">↺</button><button type="button" class="host-close" aria-label="بستن دستیار">×</button></header>'
    +'<div class="host-body"><div class="host-welcome"><span class="host-welcome-mark" aria-hidden="true">✦</span><div><strong>سلام! از کجا شروع کنیم؟</strong><p>یک پرسش آماده را انتخاب کنید یا سؤال خودتان را بنویسید.</p></div></div>'
    +'<div class="host-topics" aria-label="پرسش‌های آماده"></div>'
    +'<div class="host-messages" role="log" aria-live="polite"></div>'
    +'<div class="host-typing" aria-hidden="true"><i></i><i></i><i></i><span>دستیار در حال پاسخ است…</span></div>'
    +'<form><label for="host-question">پرسش شما</label><textarea id="host-question" maxlength="1200" required aria-label="پرسش شما" placeholder="مثلاً: چطور برای سینما بلیت بگیرم؟"></textarea>'
    +'<div class="host-send"><span class="host-quota" aria-live="polite"></span><button type="submit">پرسش از دستیار <span aria-hidden="true">←</span></button></div></form>'
    +'<small class="host-status" role="status"></small><small class="host-note">اطلاعات شخصی نفرستید. در صورت نیاز، فقط موضوع و نوع پرسش برای مدل ارسال می‌شود.</small></div>';
  document.body.append(launch,panel);
  const input=panel.querySelector("textarea"),form=panel.querySelector("form"),messages=panel.querySelector(".host-messages"),status=panel.querySelector(".host-status");
  const quota=panel.querySelector(".host-quota");
  const send=form.querySelector("button"),askModel=document.createElement("button");
  send.textContent="پرسش از دستیار";
  askModel.type="submit";askModel.className="host-quick-guide";askModel.textContent="راهنمای سریع";
  askModel.title="فقط راهنمای محلی مرکز؛ هیچ متنی به مدل نمی‌رود.";
  form.querySelector(".host-send").append(askModel);
  const publicSite=typeof connectionEndpoint==="function";
  let visitor;
  if(publicSite){
    try{visitor=localStorage.getItem("jahesh-host-visitor");}catch{}
    if(!/^[a-f0-9]{32}$/.test(visitor||"")){
      visitor=globalThis.crypto?.randomUUID?.().replaceAll("-","");
      try{if(visitor)localStorage.setItem("jahesh-host-visitor",visitor);}catch{}
    }
  }
  const POS_KEY="jahesh-host-position";
  const clamp=(value,min,max)=>Math.min(Math.max(value,min),Math.max(min,max));
  const place=(left,top)=>{
    if(typeof launch.getBoundingClientRect!=="function")return;
    const rect=launch.getBoundingClientRect();
    const width=rect.width||56,height=rect.height||56;
    const nextLeft=clamp(left,8,innerWidth-width-8);
    const nextTop=clamp(top,8,innerHeight-height-8);
    launch.style.insetInlineEnd="auto";launch.style.bottom="auto";
    launch.style.left=nextLeft+"px";launch.style.top=nextTop+"px";
    return {left:nextLeft,top:nextTop,width,height};
  };
  const positionPanel=()=>{
    if(panel.hidden||typeof launch.getBoundingClientRect!=="function")return;
    if(!panel.style.left||!panel.style.top)return;
    const rect=typeof panel.getBoundingClientRect==="function"?panel.getBoundingClientRect():{width:420,height:520};
    const width=rect.width||420,height=rect.height||520;
    panel.style.left=clamp(parseFloat(panel.style.left),8,innerWidth-width-8)+"px";
    panel.style.top=clamp(parseFloat(panel.style.top),8,innerHeight-height-8)+"px";
  };
  const savePosition=()=>{
    try{localStorage.setItem(POS_KEY,JSON.stringify({left:parseFloat(launch.style.left),top:parseFloat(launch.style.top)}));}catch{}
  };
  const restorePosition=()=>{
    let saved=null;
    try{saved=JSON.parse(localStorage.getItem(POS_KEY)||"null");}catch{}
    if(saved&&Number.isFinite(saved.left)&&Number.isFinite(saved.top))place(saved.left,saved.top);
  };
  let pointerId=null,moved=false,suppressClick=false,startX=0,startY=0,startLeft=0,startTop=0;
  launch.addEventListener("pointerdown",event=>{
    if(event.button!==undefined&&event.button!==0)return;
    const rect=launch.getBoundingClientRect();
    pointerId=event.pointerId;moved=false;suppressClick=false;
    startX=event.clientX;startY=event.clientY;startLeft=rect.left;startTop=rect.top;
    try{launch.setPointerCapture(event.pointerId);}catch{}
  });
  launch.addEventListener("pointermove",event=>{
    if(pointerId===null||event.pointerId!==pointerId)return;
    const dx=event.clientX-startX,dy=event.clientY-startY;
    if(!moved&&Math.hypot(dx,dy)<6)return;
    moved=true;launch.classList.add("dragging");
    place(startLeft+dx,startTop+dy);
  });
  const endDrag=event=>{
    if(pointerId===null||(event&&event.pointerId!==pointerId))return;
    pointerId=null;launch.classList.remove("dragging");
    if(moved){suppressClick=true;savePosition();positionPanel();}
  };
  launch.addEventListener("pointerup",endDrag);
  launch.addEventListener("pointercancel",endDrag);
  const toggle=opened=>{
    panel.hidden=!opened;launch.setAttribute("aria-expanded",String(opened));
    panel.classList.remove("host-in");
    if(opened){
      panel.style.left="";panel.style.top="";panel.style.insetInlineEnd="";panel.style.bottom="";
      void panel.offsetWidth;panel.classList.add("host-in");
      restorePanelHeight();
      if(launch.style.left){const rect=launch.getBoundingClientRect();place(rect.left,rect.top);}
      try{input.focus({preventScroll:true});}catch{input.focus();}
      messages.scrollTop=messages.scrollHeight;
    }else{
      try{launch.focus({preventScroll:true});}catch{launch.focus();}
    }
  };
  launch.onclick=()=>{
    if(suppressClick){suppressClick=false;return;}
    if(panel.hidden){context=null;input.placeholder="مثلاً: چطور برای سینما بلیت بگیرم؟";}
    toggle(panel.hidden);
  };
  restorePosition();
  if(typeof window!=="undefined"&&typeof window.addEventListener==="function")window.addEventListener("resize",()=>{
    if(launch.style.left){const rect=launch.getBoundingClientRect();place(rect.left,rect.top);}
    positionPanel();
    if(!panel.hidden&&panel.style.height)applyPanelHeight(parseInt(panel.style.height,10)||0);
  });
  if(typeof window!=="undefined"&&window.visualViewport&&typeof window.visualViewport.addEventListener==="function")window.visualViewport.addEventListener("resize",()=>{
    if(launch.style.left){const rect=launch.getBoundingClientRect();place(rect.left,rect.top);}
    positionPanel();
    if(!panel.hidden&&panel.style.height)applyPanelHeight(parseInt(panel.style.height,10)||0);
  });
  panel.querySelector(".host-close").onclick=()=>toggle(false);
  const HEIGHT_KEY="jahesh-host-height";
  const maxPanelHeight=()=>{
    const rect=typeof panel.getBoundingClientRect==="function"?panel.getBoundingClientRect():{bottom:0};
    return Math.max(320,(rect.bottom||0)-10);
  };
  const applyPanelHeight=value=>{
    const height=clamp(value,320,maxPanelHeight());
    panel.style.height=height+"px";
    return height;
  };
  const restorePanelHeight=()=>{
    try{const saved=parseInt(localStorage.getItem(HEIGHT_KEY)||"",10);if(Number.isFinite(saved)&&saved>0)applyPanelHeight(saved);}catch{}
  };
  const resizeHandle=panel.querySelector(".host-resize");
  let resizing=null;
  resizeHandle.addEventListener("pointerdown",event=>{
    if(typeof panel.getBoundingClientRect!=="function")return;
    const rect=panel.getBoundingClientRect();
    resizing={y:event.clientY,height:rect.height};
    panel.style.height=rect.height+"px";
    try{resizeHandle.setPointerCapture(event.pointerId);}catch{}
    event.preventDefault?.();
  });
  resizeHandle.addEventListener("pointermove",event=>{
    if(!resizing)return;
    applyPanelHeight(resizing.height+(resizing.y-event.clientY));
  });
  const endResize=()=>{
    if(!resizing)return;
    resizing=null;
    try{localStorage.setItem(HEIGHT_KEY,String(parseInt(panel.style.height,10)||""));}catch{}
  };
  resizeHandle.addEventListener("pointerup",endResize);
  resizeHandle.addEventListener("pointercancel",endResize);
  resizeHandle.addEventListener("dblclick",()=>{panel.style.height="";try{localStorage.removeItem(HEIGHT_KEY);}catch{}});
  const HISTORY_KEY="jahesh-host-history";
  let history=[];
  let lastAsked=null;
  try{const stored=JSON.parse(localStorage.getItem(HISTORY_KEY)||"[]");if(Array.isArray(stored))history=stored.filter(item=>item&&typeof item.t==="string").slice(-20);}catch{history=[];}
  const persistHistory=()=>{try{localStorage.setItem(HISTORY_KEY,JSON.stringify(history.slice(-20)));}catch{}};
  const clearHistory=()=>{
    history=[];
    lastAsked=null;
    if(typeof messages.replaceChildren==="function")messages.replaceChildren();else messages.children.length=0;
    try{localStorage.removeItem(HISTORY_KEY);}catch{}
    panel.classList.remove("has-messages");
  };
  panel.querySelector(".host-clear").onclick=()=>{clearHistory();status.textContent="گفت‌وگو پاک شد.";};
  if(typeof document!=="undefined"&&typeof document.addEventListener==="function"){
    for(const name of ["jahesh-web-session-ready","jahesh-web-session-ended","jahesh-member-session-reset"])document.addEventListener(name,()=>clearHistory());
  }
  const head=panel.querySelector(".host-head");
  let moving=null;
  head.addEventListener("pointerdown",event=>{
    if(event.target.closest?.("button"))return;
    if(typeof panel.getBoundingClientRect!=="function")return;
    const rect=panel.getBoundingClientRect();
    moving={x:event.clientX,y:event.clientY,left:rect.left,top:rect.top};
    panel.style.insetInlineEnd="auto";panel.style.bottom="auto";
    panel.style.left=rect.left+"px";panel.style.top=rect.top+"px";
    head.classList.add("dragging");
    try{head.setPointerCapture?.(event.pointerId);}catch{}
  });
  head.addEventListener("pointermove",event=>{
    if(!moving)return;
    const left=clamp(moving.left+(event.clientX-moving.x),8,innerWidth-(panel.offsetWidth||420)-8);
    const top=clamp(moving.top+(event.clientY-moving.y),8,innerHeight-(panel.offsetHeight||520)-8);
    panel.style.left=left+"px";panel.style.top=top+"px";
  });
  const endMove=()=>{if(!moving)return;moving=null;head.classList.remove("dragging");};
  head.addEventListener("pointerup",endMove);
  head.addEventListener("pointercancel",endMove);
  panel.addEventListener("keydown",event=>{if(event.key==="Escape")toggle(false);});
  const append=(body,question=false,persist=true)=>{
    const item=document.createElement("p");item.className="host-message"+(question?" host-question":"");item.textContent=body;
    messages.append(item);
    while(messages.children.length>20&&messages.firstElementChild)messages.firstElementChild.remove();
    if(persist){history.push({q:!!question,t:String(body)});if(history.length>20)history=history.slice(-20);persistHistory();}
    panel.classList.toggle("has-messages",messages.children.length>0);
    messages.scrollTop=messages.scrollHeight;
    const bodyElement=panel.querySelector(".host-body");if(bodyElement)bodyElement.scrollTop=bodyElement.scrollHeight;
  };
  const openService=service=>{
    if(service==="library"){document.dispatchEvent(new CustomEvent("jahesh-library-open"));return;}
    document.dispatchEvent(new CustomEvent("jahesh-service-open",{detail:{service}}));
  };
  const appendActions=actions=>{
    if(!Array.isArray(actions)||!actions.length)return;
    const row=document.createElement("div");row.className="host-actions";
    for(const action of actions){
      if(!action||typeof action.label!=="string"||typeof action.service!=="string")continue;
      const button=document.createElement("button");button.type="button";button.textContent=action.label;
      button.onclick=()=>openService(action.service);
      row.append(button);
    }
    if(row.children.length){messages.append(row);messages.scrollTop=messages.scrollHeight;}
  };
  const appendRetry=message=>{
    const button=document.createElement("button");button.type="button";button.className="host-retry";
    button.textContent="تلاش دوباره با هوش مصنوعی";
    button.onclick=()=>{
      input.value=message;
      if(typeof form.requestSubmit==="function")form.requestSubmit();
      else form.dispatchEvent(new Event("submit"));
    };
    messages.append(button);messages.scrollTop=messages.scrollHeight;
  };
  for(const item of history)append(item.t,!!item.q,false);
  let context=null;
  if(typeof window!=="undefined")window.JaheshHost={panel,messages,status,append,clear:clearHistory,open:()=>toggle(true),openLibrary:()=>{
    context="library";
    input.placeholder="مثلاً: چه کتاب‌های کمک‌آموزشی دارید؟";
    toggle(true);
  }};
  for(const [label,prompt] of [["سانس بازیکده","چطور سانس بازیکده رزرو کنم؟"],["بلیت سینما","چطور برای سینما بلیت بگیرم؟"],["تمدید کتاب","چطور امانت کتاب را تمدید کنم؟"],["امتیاز باشگاه","دربارهٔ امتیاز باشگاه راهنمایی کن"],["کافه","دربارهٔ کافه راهنمایی کن"],["کلاس‌ها","دربارهٔ کلاس‌ها و کارگاه‌ها راهنمایی کن"]]){
    const button=document.createElement("button");button.type="button";button.textContent=label;button.onclick=()=>{input.value=prompt;input.focus();};panel.querySelector(".host-topics").append(button);
  }
  let busy=false;
  let centreOnline=null,centreCheckedAt=0;
  const checkCentre=async()=>{
    if(!publicSite||Date.now()-centreCheckedAt<60000)return;
    centreCheckedAt=Date.now();
    try{
      const endpoint=await connectionEndpoint();
      centreOnline=/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint);
    }catch{centreOnline=false;}
    if(!centreOnline&&!status.textContent)status.textContent="دستیار آنلاین مرکز در این لحظه در دسترس نیست؛ «راهنمای سریع» محلی کار می‌کند و خدمات از بخش‌های همین صفحه باز است.";
  };
  launch.addEventListener("click",checkCentre);
  const freshEndpoint=async()=>{
    if(typeof connectionEndpoint==="function"&&typeof connectionEndpoint.invalidate==="function")connectionEndpoint.invalidate();
    if(typeof discoverGateway==="function"){
      try{const discovered=await discoverGateway();if(discovered)return discovered;}catch{}
    }
    return connectionEndpoint();
  };
  form.onsubmit=async event=>{
    event.preventDefault();if(busy||!input.value.trim())return;
    const message=input.value.trim(),requestContext=context;
    const preferAI=event.submitter!==askModel;
    busy=true;send.disabled=askModel.disabled=true;panel.classList.add("host-busy");
    status.textContent="در حال دریافت راهنمایی…";
    const watchdog=typeof setTimeout==="function"?setTimeout(()=>{
      if(!busy)return;
      busy=false;send.disabled=askModel.disabled=false;panel.classList.remove("host-busy");
      status.textContent="پاسخ در زمان مقرر نرسید؛ اتصال مرکز را بررسی کن و دوباره بپرس.";
    },75000):0;
    try{
      if(typeof window!=="undefined"&&window.JaheshMemberAssistant){
        let handled=false,failed=false;
        for(let attempt=0;attempt<2&&!handled&&!failed;attempt++){
          try{
            handled=await window.JaheshMemberAssistant.ask(message,{preferAI});
          }catch{
            failed=attempt===1;
          }
        }
        if(handled){input.value="";return;}
        if(failed){
          status.textContent="پاسخ پرونده دریافت نشد؛ ارتباط با مرکز برقرار نشد. اگر درخواست ثبت یا تمدید فرستادی، پیش از تکرار آن، وضعیت را در حساب خودت بررسی کن.";
          return;
        }
      }
      let base="";
      const headers={"Content-Type":"application/json"};
      if(publicSite){
        const endpoint=await freshEndpoint();
        if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw new Error("نشانی امن مرکز در دسترس نیست.");
        base=endpoint.slice(0,-8);
      }else{
        headers["X-Jahesh-Request"]="1";
      }
      const payloadFor=prefer=>JSON.stringify({message,visitor_id:visitor,...(requestContext?{context:requestContext}:{}),...(lastAsked?{previous_message:lastAsked}:{}),...(prefer?{prefer_ai:true}:{})});
      const deliver=prefer=>fetch(base+"/host/chat",{method:"POST",headers,credentials:"omit",redirect:"error",cache:"no-store",
        ...(typeof AbortSignal!=="undefined"&&typeof AbortSignal.timeout==="function"?{signal:AbortSignal.timeout(90000)}:{}),
        body:payloadFor(prefer)});
      const request=async prefer=>{
        try{
          let response=await deliver(prefer);
          if(publicSite&&[502,503,504].includes(response.status)){
            await new Promise(resolve=>setTimeout(resolve,1200));
            const endpoint=await freshEndpoint();
            if(/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint)){
              base=endpoint.slice(0,-8);
              response=await deliver(prefer);
            }
          }
          return response;
        }catch(error){
          if(!publicSite)throw error;
          await new Promise(resolve=>setTimeout(resolve,1200));
          const endpoint=await freshEndpoint();
          if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw error;
          base=endpoint.slice(0,-8);
          return deliver(prefer);
        }
      };
      let response;
      try{
        response=await request(preferAI);
        if(preferAI&&!response.ok&&response.status>=500)response=await request(false).catch(()=>response);
      }catch(error){
        if(!preferAI)throw error;
        response=await request(false);
      }
      if(!response.ok){
        status.textContent=({422:"پرسش را بدون شماره، رمز، کد تأیید و اطلاعات شخصی بنویسید.",429:"تعداد پرسش‌ها به سقف رسیده است؛ بعداً دوباره تلاش کنید."})[response.status]||"دریافت پاسخ از مرکز ممکن نشد؛ دوباره تلاش کنید.";
        return;
      }
      const data=await response.json();
      if(typeof data.answer!=="string"||typeof data.notice!=="string")throw new Error("پاسخ مرکز معتبر نیست.");
      lastAsked=message;
      append(message,true);append(data.answer);appendActions(data.actions);
      if(preferAI&&data.mode==="local_guide"&&/مدل|هوش مصنوعی/.test(data.notice||""))appendRetry(message);
      input.value="";
      status.textContent=(data.mode==="ai"?"هوش مصنوعی · ":"")+data.notice;
      if(publicSite&&data.quota)quota.textContent=data.quota.remaining.toLocaleString("fa-IR")+" پرسش باقی‌مانده امروز";
    }catch{status.textContent="اتصال به دستیار ممکن نشد؛ دوباره تلاش کنید یا از بخش خدمات استفاده کنید.";}
    finally{if(watchdog&&typeof clearTimeout==="function")clearTimeout(watchdog);busy=false;send.disabled=askModel.disabled=false;panel.classList.remove("host-busy");}
  };
})();
/* member_assistant.js */
"use strict";
(() => {
  let revision=0,busy=false,welcomeLoaded=false,approval="";
  const host=()=>window.JaheshHost;
  const active=()=>window.JaheshPublic?.hasSession?.()===true;
  const call=(path,payload={})=>window.JaheshPublic.call("/assistant/"+path,payload);
  const receive=async(path,payload,renderResult)=>{const current=revision;const data=await call(path,payload);if(current===revision&&active())renderResult(data);};
  const number=value=>Number(value||0).toLocaleString("fa-IR");
  const money=value=>number(value)+" تومان";
  const moment=value=>{
    if(!value)return "نامشخص";
    if(!/^\d{4}-\d\d-\d\d/.test(value)||Number(value.slice(0,4))<1900)return String(value);
    const parsed=new Date(value.length===10?value+"T12:00:00+03:30":value);
    return Number.isNaN(parsed.getTime())?"نامشخص":parsed.toLocaleString("fa-IR",{timeZone:"Asia/Tehran",dateStyle:"medium",...(value.length===10?{}:{timeStyle:"short"})});
  };
  const text=(parent,tag,value)=>{const element=document.createElement(tag);element.textContent=value;parent.append(element);return element;};
  const button=(parent,label,action)=>{const element=text(parent,"button",label);element.type="button";element.onclick=()=>perform(action,element);return element;};
  const card=()=>{const element=document.createElement("section");element.className="host-service-card";host().messages.append(element);while(host().messages.children.length>20)host().messages.firstElementChild.remove();return element;};
  async function perform(action,trigger){
    if(busy||!active())return;
    busy=true;trigger.disabled=true;
    try{await action();}catch(error){host().status.textContent=error.message||"دریافت نتیجه ممکن نشد؛ پیش از تکرار، رزروهای من را بررسی کن.";}
    finally{busy=false;trigger.disabled=false;}
  }
  const labelInput=(parent,label,type,value="")=>{
    const wrapper=text(parent,"label",label),input=document.createElement("input");input.type=type;input.value=value;wrapper.append(input);return input;
  };
  const services=()=>document.dispatchEvent(new CustomEvent("jahesh-my-reservations-open"));
  function renderOverview(data){
    const parent=card();text(parent,"h3",data.answer);
    const balance=data.activity?.balance;
    if(balance)text(parent,"p",`بدهی: ${money(balance.debt)} · اعتبار: ${money(balance.credit)} · امتیاز: ${number(balance.points)} · سطح: ${balance.tier}`);
    const library=data.library||{};
    const financial=library.financial||{};
    if(library.fresh){
      const amount=value=>value==null?"نامشخص؛ نیازمند دریافت رسمی":number(value)+" ریال";
      text(parent,"p",`جریمهٔ رسمی: ${amount(financial.unpaid_fines_rial)} · بدهی رسمی: ${amount(financial.total_debt_rial)}`);
      if(library.loan_status==="no_loans")text(parent,"p","طبق آخرین دریافت رسمی، کتابی در امانت شما نیست.");
    }
    button(parent,"درخواست‌های اطلاع‌رسانی بازگشت کتاب من",async()=>{
      const current=revision;
      const result=await window.JaheshPublic.call("/reservations/library/watches/list",{});
      if(current!==revision||!active())return;
      const output=card();text(output,"h3","اطلاع‌رسانی بازگشت کتاب");
      for(const watch of result.items){
        const row=text(output,"div",`${watch.title} · ${{waiting:"منتظر موجودی تازه",notified:"اعلان در مرکز ثبت شده",cancelled:"لغوشده"}[watch.status]||watch.status}`);
        if(watch.status!=="cancelled")button(row,"لغو اطلاع‌رسانی",async()=>{
          await window.JaheshPublic.call(`/reservations/library/watches/${encodeURIComponent(watch.id)}/cancel`,{});
          if(current===revision&&active())text(row,"p","درخواست لغو شد؛ اعلان ارسال‌نشده دیگر قابل ارسال نیست.");
        });
      }
      if(!result.items.length)text(output,"p","درخواستی ثبت نشده است.");
    });
    if(library.fresh){
      text(parent,"p",`${library.membership_status_label} · اعتبار تا ${moment(library.membership_ends_on)} · ${number(library.loans.length)} کتاب امانت`);
      if(data.membership_elapsed_days_local!==null)text(parent,"p",`${number(data.membership_elapsed_days_local)} روز از شروع عضویت ثبت‌شده در جهش گذشته است (اطلاعات محلی).`);
      for(const loan of library.loans){
        const row=text(parent,"div",`${loan.book} · سررسید: ${moment(loan.due_date)}${loan.overdue_days?" · "+number(loan.overdue_days)+" روز دیرکرد":""}`);
        if(library.can_request_renewal)button(row,"درخواست تمدید همین کتاب",()=>receive("renewal-preview",{barcode:loan.barcode},showPreview));
      }
    }
    text(parent,"p",library.notice||"وضعیت کتابخانه هنوز تأیید نشده است.");
    for(const item of data.activity?.game_reservations||[])text(parent,"p",`${item.device} · ${moment(item.starts_at)} · ${item.status==="confirmed"?"تأییدشده":"برای وضعیت دقیق، رزروهای من را بررسی کن"}`);
    text(parent,"small","زمان دریافت: "+moment(data.as_of));
    button(parent,"رزروها، رسید پرداخت و بلیت‌های من",services);
  }
  function showPreview(data){
    approval=data.approval;
    const parent=card();text(parent,"h3",data.title);
    if(data.total!==undefined){
      const total=Number(data.total),amount=Number(data.amount);
      if(amount>0&&amount<total){
        text(parent,"p",`پیشنهاد ما پرداخت کامل است: ${money(total)}`);
        text(parent,"p",`یا اگر الان امکان پرداخت کامل نیست: بیعانه ${money(amount)} همین حالا و تسویهٔ ${money(total-amount)} در محل.`);
      }else{
        text(parent,"p",`هزینه کل: ${money(total)} · مبلغ این مرحله: ${money(amount)}`);
      }
    }
    if(data.starts_at)text(parent,"p",moment(data.starts_at));
    if(data.local_date)text(parent,"p",moment(data.local_date)+" · "+data.local_time);
    if(data.seat_codes?.length)text(parent,"p","صندلی‌ها: "+data.seat_codes.join("، "));
    text(parent,"p",data.notice);
    const accepted=labelInput(parent,"جزئیات و شرایط بالا را خواندم و همین درخواست را تأیید می‌کنم.","checkbox");
    const current=revision;
    button(parent,"تأیید و ثبت همین درخواست",async()=>{
      if(!accepted.checked)throw new Error("برای ثبت، تأیید همین پیش‌نمایش را انتخاب کن.");
      const result=await call("confirm",{approval:data.approval,confirm_submission:true});
      if(current!==revision||!active())return;
      approval="";accepted.disabled=true;
      parent.querySelectorAll("button").forEach(item=>{item.onclick=null;item.disabled=true;});
      const row=result.result;
      text(parent,"p",result.operation==="renew"?(row.public_reply||row.notice||row.message||"درخواست تمدید ثبت شد؛ سررسید رسمی را در بخش کتابخانه پیگیری کن.")+" · کد پیگیری: "+(row.request_key||row.code||"")+(row.renewal_confirmed&&row.due_date?" · سررسید تازه: "+moment(row.due_date):""):`${row.reservation_confirmed?"رزرو قطعی تأیید شد":"درخواست ثبت شد؛ هنوز رزرو قطعی نیست"} · کد پیگیری: ${row.code} · ${row.status_label}`);
      if(row.payment_authorized&&row.amount>0){
        text(parent,"p",`مبلغ قابل پرداخت: ${money(row.amount)} · مهلت: ${moment(row.expires_at)}`);
        if(row.card_number){
          const copy=button(parent,row.card_number,async()=>{
            try{await navigator.clipboard.writeText(row.card_number);host().status.textContent="شماره کارت کپی شد.";}
            catch{host().status.textContent="کپی خودکار ممکن نشد؛ شماره کارت بالا را انتخاب و کپی کن.";}
          });copy.className="host-payment-card";copy.title="لمس برای کپی شماره کارت";
          text(parent,"p",row.card_holder||"");
        }
        text(parent,"p","پس از واریز، در «رزروهای من» تاریخ، ساعت دقیق و شماره پیگیری رسید را ثبت کن. ثبت رسید به معنی تأیید پرداخت نیست؛ وضعیت قطعی و بلیت را همان‌جا ببین.");
      }else if(result.operation==="book")text(parent,"p","تا وقتی مجوز پرداخت و اطلاعات کارت در رزروهای من دیده نشده، واریز نکن.");
      button(parent,result.operation==="renew"?"پیگیری سررسید و تمدید":"پیگیری، ثبت رسید و دریافت بلیت",()=>result.operation==="renew"?document.dispatchEvent(new CustomEvent("jahesh-library-open")):services());
    });
    button(parent,"انصراف از این پیش‌نمایش",()=>{approval="";parent.remove();});
  }
  function renderCatalog(data){
    const parent=card();text(parent,"p",data.answer);
    for(const resource of data.resources.slice(0,30)){
      const item=text(parent,"div","");item.className="host-offering";
      text(item,"h3",resource.label);
      if(resource.kind==="cinema"){
        text(item,"p",`${moment(resource.starts_at)} · ${money(resource.price)} · ${number(resource.remaining)} جای خالی`);
        if(resource.description)text(item,"p",resource.description);
        const quantity=labelInput(item,"تعداد بلیت","number","1");quantity.min="1";quantity.max=String(resource.remaining);
        const selected=[];
        if(resource.seat_mode==="numbered"){
          const seats=text(item,"fieldset","");text(seats,"legend","انتخاب صندلی‌های آزاد");
          for(const seat of resource.seats.filter(seat=>seat.available)){
            const check=labelInput(seats,seat.code,"checkbox");selected.push([seat.code,check]);
          }
        }
        button(item,"بررسی مبلغ و پیش‌نمایش رزرو",()=>receive("preview",{booking:{
          request_key:crypto.randomUUID(),kind:"cinema",resource_id:resource.id,quantity:Number(quantity.value),
          seat_codes:selected.filter(([,check])=>check.checked).map(([code])=>code)}},showPreview));
      }else{
        const unitMinutes=Number(resource.unit_minutes)||60;
        const rate=Number(resource.unit_price!=null?resource.unit_price:resource.hourly_rate||0);
        text(item,"p",`تعرفه ${unitMinutes===60?"هر ساعت":`هر ${unitMinutes} دقیقه`}: ${money(rate)}`);
        const day=labelInput(item,"روز رزرو (شمسی)","date",data.local_date);
        const consent=labelInput(item,"اگر پرونده من بانو است، با حضور در سانس آقایان برای همین درخواست رضایت دارم.","checkbox");
        const slots=text(item,"div","");
        button(item,"دیدن سانس‌های مجاز و بدون تداخل",async()=>{
          const current=revision;
          const result=await call("chat",{message:"سانس بازی",resource_id:resource.id,local_date:day.value,audience_consent:consent.checked});
          if(current!==revision||!active())return;
          slots.replaceChildren();text(slots,"p",result.availability.notice);
          if(result.availability.live_session_notice)text(slots,"p",result.availability.live_session_notice);
          if(!result.availability.items.length)text(slots,"p","در این بازه، سانس مجاز و بدون تداخل پیدا نشد.");
          for(const slot of result.availability.items)button(slots,slot.local_time,()=>receive("preview",{booking:{
            request_key:crypto.randomUUID(),kind:"gamenet",resource_id:resource.id,local_date:result.availability.local_date,
            local_time:slot.local_time,minutes:Number(resource.default_minutes||resource.min_minutes||60),audience_consent:consent.checked}},showPreview));
        });
        if(typeof jalaliPickerScan==="function")jalaliPickerScan(item);
      }
    }
    if(!data.resources.length)text(parent,"p","گزینه قابل رزرو منتشر نشده است.");
  }
  function render(data){
    if(data.kind==="overview"||data.profile){renderOverview(data);return;}
    if(data.kind==="catalog"){renderCatalog(data);return;}
    const parent=card();text(parent,"p",data.answer);
    if(data.kind==="search"||data.kind==="books"){
      const query=labelInput(parent,"موضوع، عنوان یا نویسنده","text");query.maxLength=200;
      button(parent,"جست‌وجو در فهرست دریافت‌شده مرکز",()=>receive("chat",{message:"جستجوی کتاب",query:query.value},render));
      for(const book of data.books?.items||[]){
        const row=text(parent,"section","");
        text(row,"h3",book.title);text(row,"p",book.author||"نویسنده نامشخص");
        text(row,"p",book.fresh?({available:"موجود در زمان گزارش",on_loan:"در امانت",unavailable:"فعلاً قابل امانت نیست"}[book.availability]||"موجودی تأیید نشده"):"اطلاعات قدیمی؛ موجودی تأیید نشده");
        if(book.expected_return&&book.fresh)text(row,"p",`سررسید ثبت‌شده: ${moment(book.expected_return)}؛ بازگشت تضمین نیست.`);
        if(book.subject)text(row,"p","موضوع: "+book.subject);
        if(book.summary)text(row,"p",book.summary);
        for(const heading of book.contents||[])text(row,"p",heading);
        if(/^\d{1,6}:\d{1,12}$/.test(book.record_id))button(row,"بررسی موجودی نسخه در سامانه رسمی",async()=>{
          const current=revision;
          const result=await window.JaheshPublic.call("/reservations/library/watches/check-availability",{record_id:book.record_id});
          if(current!==revision||!active())return;
          if(result.status==="ready")render({kind:"books",answer:result.notice,books:{items:[result.book]}});
          else text(row,"p",result.notice);
        });
        if(book.fresh&&book.availability==="on_loan"){
          const label=text(row,"label","روش اطلاع‌رسانی بازگشت کتاب"),channel=document.createElement("select");label.append(channel);
          for(const [value,title] of [["auto","خودکار: مسیر فعال پرونده؛ در نبود اتصال، داخل برنامه"],["eitaa","ایتا: فقط حساب متصل به پرونده"],["rubika","روبیکا: فقط حساب متصل به پرونده"],["sms","پیامک: شمارهٔ ثبت‌شده در پرونده"]]){
            const option=text(channel,"option",title);option.value=value;
          }
          text(row,"p","با تأیید زیر، دریافت اعلان همین کتاب را درخواست می‌کنی؛ ارسال از مرکز اعلان و طبق تأیید اپراتور است، نه رزرو کتاب.");
          button(row,"تأیید؛ پس از موجودشدن خبرم کن",async()=>{
            const current=revision;
            const result=await window.JaheshPublic.call("/reservations/library/watches",{record_id:book.record_id,channel:channel.value,confirmed:true});
            if(current===revision&&active())text(row,"p",result.repeated?"درخواست قبلاً ثبت شده است.":result.notice);
          });
        }
      }
      button(parent,"جست‌وجوی زنده سامانه کتابخانه مرکزی اصفهان و همه شعب",()=>document.dispatchEvent(new CustomEvent("jahesh-library-open")));
    }
    if(data.kind==="hours"){
      const labels={games:"بازیکده",cinema:"سینما",library:"کتابخانه",cafe:"کافه",classes:"کلاس‌ها",events:"رویدادها",club:"باشگاه",space:"سالن"};
      for(const [key,value] of Object.entries(data.hours||{}))text(parent,"p",labels[key]+": "+value);
      const weekdays=["دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه","شنبه","یکشنبه"];
      for(const window of data.game_windows||[])text(parent,"p",`${weekdays[window.weekday]} ${window.starts.slice(0,5)}–${window.ends.slice(0,5)} · ${{all:"عمومی",female:"بانوان",male:"آقایان"}[window.audience]}`);
    }
  }
  async function welcome(){
    if(!active()||!host()||welcomeLoaded)return;
    welcomeLoaded=true;const current=revision;
    try{const data=await call("overview");if(current===revision&&active())renderOverview(data);}
    catch{if(current===revision)welcomeLoaded=false;}
  }
  window.JaheshMemberAssistant={
    async ask(message, options){
      if(!active()||!host())return false;
      if(busy)return false;
      busy=true;const current=revision;
      try{const data=await call("chat",{message,prefer_ai:options?.preferAI===true});if(data.kind==="guide")return false;if(current===revision&&active()){host().append(message,true);render(data);host().status.textContent="اطلاعات پرونده فقط در مرکز پردازش شد؛ نتیجه عملیات را در حساب خودت پیگیری کن.";}return true;}
      finally{busy=false;}
    },welcome
  };
  document.addEventListener("jahesh-profile-ready",welcome);
  document.addEventListener("jahesh-web-session-ready",()=>{revision++;welcomeLoaded=false;approval="";host()?.messages.replaceChildren();welcome();});
  document.addEventListener("jahesh-web-session-ended",()=>{revision++;welcomeLoaded=false;approval="";host()?.messages.replaceChildren();});
  document.addEventListener("jahesh-member-session-reset",()=>{revision++;welcomeLoaded=false;approval="";host()?.messages.replaceChildren();});
  document.addEventListener("jahesh-before-account-change",event=>{if(busy){event.preventDefault();host().status.textContent="ابتدا نتیجه عملیات دستیار را بررسی کن.";}});
  welcome();
})();
/* requests.js */
"use strict";
(() => {
  const node = name => document.getElementById(name);
  const status = node("service-request-status");
  const controls = ["request-section", "request-kind", "request-text", "request-consent", "submit-service-request"];
  const labels = {pending: "منتظر بررسی", in_review: "در حال بررسی", answered: "پاسخ داده شد", rejected: "پذیرفته نشد", cancelled: "لغو شده"};
  let requestKey = null;
  let available = false;
  let busy = false;
  let displayedItems = [];
  let resolved = false;
  let activeSection = null;
  let privateDate = null;
  const nextRequest = document.createElement("button");
  nextRequest.type = "button";
  nextRequest.className = "secondary";
  nextRequest.textContent = "درخواست جدید";
  nextRequest.hidden = true;
  node("service-request-form").append(nextRequest);
  const freeze = locked => {
    controls.forEach(name => {node(name).disabled = locked || name === "request-section";});
    if(privateDate)privateDate.disabled=locked;
  };
  const resetForm = () => {
    requestKey = null;
    resolved = false;
    freeze(false);
    nextRequest.hidden = true;
    node("request-text").value = "";
    node("request-consent").checked = false;
    node("lookup-service-request").hidden = true;
    if(privateDate){privateDate.parentElement.remove();privateDate=null;}
  };
  nextRequest.addEventListener("click", () => {
    if (busy || !resolved) return;
    resetForm();
    status.textContent = "فرم برای درخواست جدید آماده است؛ درخواست قبلی در فهرست پیگیری حفظ می‌شود.";
    node("request-text").focus?.();
  });
  const signedIdentity = () => {
    if(window.JaheshPublic)return window.JaheshPublic.identity().init_data||"";
    const raw = window.Eitaa?.WebApp?.initData;
    if (!raw) throw new Error("برای ثبت و پیگیری درخواست، این صفحه را از داخل برنامک ایتا باز کن.");
    return raw;
  };
  const call = async (path, payload) => {
    if(payload&&window.JaheshPublic)return window.JaheshPublic.call(path,payload);
    const endpoint = await connectionEndpoint();
    if (!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint)) {
      throw new Error("نشانی معتبر مرکز در دسترس نیست؛ اطلاعات ارسال نشد.");
    }
    const response = await fetch(endpoint.slice(0, -8) + path, {
      method: payload ? "POST" : "GET", credentials: "omit", cache: "no-store", redirect: "error",
      ...(typeof AbortSignal !== "undefined" && AbortSignal.timeout ? {signal: AbortSignal.timeout(20000)} : {}),
      ...(payload ? {headers: {"Content-Type": "application/json"}, body: JSON.stringify(payload)} : {})
    });
    let result;
    try {result = await response.json();} catch {throw new Error("پاسخ مرکز قابل بررسی نیست.");}
    if (!response.ok) {
      const error = new Error(response.status === 404 && path === "/request-policy"
        ? "ثبت درخواست هنوز روی سرور مرکز فعال نشده است."
        : (result.message || "درخواست تکمیل نشد؛ نتیجه را بررسی کن."));
      error.httpStatus = response.status;
      throw error;
    }
    return result;
  };
  const render = items => {
    if (!Array.isArray(items)) throw new Error("فهرست درخواست‌ها معتبر نیست.");
    const cards = items.map(item => {
      if (!item || !/^[0-9a-f-]{36}$/i.test(item.request_key) || !labels[item.status] ||
          typeof item.text !== "string" || typeof item.public_reply !== "string" ||
          !Number.isSafeInteger(item.version) || item.version < 1 ||
          item.reservation_confirmed !== false || item.payment_recorded !== false) {
        throw new Error("پاسخ درخواست معتبر نیست؛ نتیجه را دوباره استعلام بگیر.");
      }
      const card = document.createElement("article");
      card.className = "request-result";
      const heading = document.createElement("strong");
      heading.textContent = labels[item.status] || "نیازمند بررسی";
      const key = document.createElement("p");
      key.textContent = "شناسه پیگیری: " + item.request_key;
      const text = document.createElement("p");
      text.textContent = item.text;
      const reply = document.createElement("p");
      reply.textContent = item.public_reply || "پاسخ مرکز هنوز ثبت نشده است.";
      card.append(heading, key, text, reply);
      if (["pending", "in_review"].includes(item.status)) {
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.textContent = "لغو این درخواست";
        let armed = false;
        cancel.addEventListener("click", async () => {
          if (busy || cancel.disabled) return;
          if (!armed) {
            armed = true;
            cancel.textContent = "تأیید نهایی لغو درخواست";
            status.textContent = "برای لغو همین درخواست دوباره دکمه تأیید را بزن؛ پرداخت یا رزرو قطعی تغییر نمی‌کند.";
            return;
          }
          let raw;
          try {raw = signedIdentity();} catch (error) {status.textContent = error.message; return;}
          busy = true;
          cancel.disabled = true;
          try {
            const result = await call("/service-requests/" + item.request_key + "/cancel",
              {init_data: raw, version: item.version});
            if (result.request_key !== item.request_key || result.status !== "cancelled") {
              throw new Error("نتیجه لغو قابل تأیید نیست.");
            }
            render(displayedItems.map(previous => previous.request_key === item.request_key ? result : previous));
            status.textContent = "درخواست لغو شد؛ هیچ پرداخت یا رزرو قطعی تغییر نکرد.";
          } catch (error) {
            status.textContent = error.httpStatus === 409
              ? "وضعیت درخواست تغییر کرده است؛ فهرست درخواست‌ها را دوباره دریافت کن."
              : "نتیجه لغو قطعی نیست؛ فهرست درخواست‌ها را دوباره دریافت کن و لغو را فعلاً تکرار نکن.";
          } finally {busy = false;}
        });
        card.append(cancel);
      }
      return card;
    });
    displayedItems = items;
    if (requestKey && items.some(item => item.request_key === requestKey)) resolved = true;
    nextRequest.hidden = !resolved;
    node("service-request-list").replaceChildren(...cards);
    if (!items.length) status.textContent = "درخواستی برای حساب شما در این بخش پیدا نشد.";
  };
  node("request-availability").addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    node("request-availability").disabled = true;
    try {
      const policy = await call("/request-policy");
      if (policy.enabled !== true || policy.reservation_confirmed !== false) throw new Error("سیاست درخواست‌های مرکز قابل تأیید نیست.");
      available = true;
      node("request-workspace").hidden = false;
      status.textContent = "ثبت درخواست برای بررسی آماده است؛ رزرو قطعی یا پرداخت انجام نمی‌شود.";
    } catch (error) {
      status.textContent = error.message || "ارتباط با مرکز برقرار نشد.";
    } finally {
      busy = false;
      node("request-availability").disabled = false;
    }
  });
  document.addEventListener("jahesh-private-friday-request",()=>{
    if(busy||requestKey)return;
    const panel=node("service-requests-panel");
    panel.open=true;
    node("request-section").value="games";
    node("request-kind").value="reservation_request";
    if(!privateDate){
      const label=document.createElement("label");
      label.textContent="تاریخ جمعه برای رزرو اختصاصی (میلادی)";
      privateDate=document.createElement("input");privateDate.type="date";privateDate.required=true;
      label.append(privateDate);node("request-kind").after(label);
    }
    if(!available)node("request-availability").click();
    panel.scrollIntoView?.({block:"start"});
  });
  node("request-kind").addEventListener("change",()=>{
    if(privateDate){privateDate.parentElement.remove();privateDate=null;}
  });
  node("service-request-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (!available || busy || requestKey) return;
    const text = node("request-text").value.trim();
    if (text.length < 5 || text.length > 1000 || !node("request-consent").checked) {
      status.textContent = "توضیحات معتبر و تأیید ثبت درخواست لازم است.";
      return;
    }
    let raw;
    try {
      raw = signedIdentity();
      requestKey = crypto.randomUUID();
      resolved = false;
    } catch (error) {
      status.textContent = error.message;
      return;
    }
    busy = true;
    freeze(true);
    node("lookup-service-request").hidden = false;
    status.textContent = "در حال ثبت درخواست؛ لطفاً منتظر بمان…";
    try {
      const result = await call("/service-requests", {init_data: raw, request_key: requestKey,
        section: node("request-section").value, kind: node("request-kind").value, text, confirm_submission: true,
        ...(privateDate?{private_friday:privateDate.value}:{})});
      if (result.request_key !== requestKey) throw new Error("شناسه پاسخ با درخواست یکسان نیست.");
      render([result]);
      status.textContent = "درخواست برای بررسی ثبت شد؛ رزرو قطعی نیست. شناسه: " + requestKey;
    } catch (error) {
      if ([422, 429, 503].includes(error.httpStatus)) {
        requestKey = null;
        freeze(false);
        node("lookup-service-request").hidden = true;
        status.textContent = error.message;
      } else {
        status.textContent = "نتیجه ثبت قطعی نیست؛ ابتدا «استعلام نتیجهٔ همین درخواست» را بزن. شناسه: " + requestKey;
      }
    } finally {busy = false;}
  });
  const query = async currentOnly => {
    if (!available || busy || (currentOnly && !requestKey)) return;
    busy = true;
    try {
      const result = await call(currentOnly ? "/service-requests/" + requestKey + "/status" : "/service-requests/list",
        {init_data: signedIdentity()});
      if (!currentOnly && !Array.isArray(result.items)) throw new Error("فهرست درخواست‌ها معتبر نیست.");
      const items = currentOnly ? [result] : result.items.filter(item => item?.section === node("request-section").value);
      render(items);
      if (items.length) status.textContent = "وضعیت درخواست‌ها دریافت شد؛ ثبت درخواست به معنی رزرو قطعی نیست.";
    } catch (error) {
      status.textContent = error.message || "استعلام تکمیل نشد؛ ثبت را تکرار نکن.";
    } finally {busy = false;}
  };
  node("lookup-service-request").addEventListener("click", () => query(true));
  node("list-service-requests").addEventListener("click", () => query(false));
  for (const event of ["jahesh-booking-section", "jahesh-service-open"]) {
    document.addEventListener(event, () => {
      const section = node("request-section").value;
      if (section === activeSection) return;
      activeSection = section;
      resetForm();
      displayedItems = [];
      node("service-request-list").replaceChildren();
      status.textContent = "";
    });
  }
  document.addEventListener("jahesh-before-account-change",event=>{
    if(busy||(requestKey&&!resolved)){event.preventDefault();status.textContent="ابتدا نتیجه درخواست قبلی را پیگیری کن؛ تغییر حساب فعلاً ممکن نیست.";}
  });
  document.addEventListener("jahesh-before-service-change",event=>{
    if(busy||(requestKey&&!resolved)){event.preventDefault();status.textContent="ابتدا نتیجه درخواست قبلی را پیگیری کن؛ تغییر بخش فعلاً ممکن نیست.";}
  });
  for(const event of ["jahesh-web-session-ready","jahesh-web-session-ended"]){
    document.addEventListener(event,()=>{displayedItems=[];resetForm();node("service-request-list").replaceChildren();status.textContent="";});
  }
})();
/* calendar_core.js */
"use strict";

const calendarMonthNames=["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"];
function calendarNumber(value){return String(value).replace(/[0-9]/g,digit=>"۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);}
function calendarSolarParts(iso){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso||""))return null;
  const value=new Date(`${iso}T00:00:00Z`);
  if(Number.isNaN(value.getTime())||value.toISOString().slice(0,10)!==iso)return null;
  if(typeof toJalali==="function")return toJalali(iso);
  const parts=new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn",{year:"numeric",month:"numeric",day:"numeric",timeZone:"UTC"}).formatToParts(value);
  return Object.fromEntries(parts.filter(part=>["year","month","day"].includes(part.type)).map(part=>[part.type,Number(part.value)]));
}
function calendarToday(){
  const options={year:"numeric",month:"2-digit",day:"2-digit",timeZone:typeof state!=="undefined"?state.settings?.timezone||"Asia/Tehran":typeof portalState!=="undefined"?portalState.catalog?.timezone||"Asia/Tehran":"Asia/Tehran"};
  let formatter;
  try{formatter=new Intl.DateTimeFormat("en-CA",options);}catch{formatter=new Intl.DateTimeFormat("en-CA",{...options,timeZone:"Asia/Tehran"});}
  const parts=formatter.formatToParts(new Date());
  const values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
function calendarIsoInput(value){
  const text=String(value||"").replace(/[۰-۹٠-٩]/g,digit=>String("۰۱۲۳۴۵۶۷۸۹".includes(digit)?"۰۱۲۳۴۵۶۷۸۹".indexOf(digit):"٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
  if(/^\d{4}-\d{2}-\d{2}$/.test(text)&&Number(text.slice(0,4))>=1700)return calendarSolarParts(text)?text:"";
  const digits=text.replace(/\D/g,"");
  return digits.length===8?jalaliPickerGregorian(Number(digits.slice(0,4)),Number(digits.slice(4,6)),Number(digits.slice(6)))||"":"";
}
function calendarDateLabel(value){
  const iso=calendarIsoInput(value),parts=iso?calendarSolarParts(iso):null;
  return parts?calendarNumber(`${parts.day} ${calendarMonthNames[parts.month-1]} ${parts.year}`):"—";
}
function calendarFieldConfig(label,name,value,type,extra){
  if(type==="text"&&["birth_date","date_from","date_to","journal_from","journal_to","due_date","day","valid_from","valid_until","audience_from","audience_to","cash_from","cash_to","start_date","shift_from","shift_to","fund_from","fund_to"].includes(name)){
    value=calendarIsoInput(value);type="date";
    if(name==="birth_date"){label="تاریخ تولد";extra=String(extra||"").replace(/\bmax="[^"]*"/g,"")+` max="${calendarToday()}"`;}
  }
  return {label,value,type,extra};
}
/* jalali_picker.js */
"use strict";

const jalaliPickerStates=new WeakMap();

function jalaliPickerDigits(value){
  return String(value).replace(/[۰-۹٠-٩]/g,char=>String("۰۱۲۳۴۵۶۷۸۹".includes(char)?"۰۱۲۳۴۵۶۷۸۹".indexOf(char):"٠١٢٣٤٥٦٧٨٩".indexOf(char)));
}

function jalaliPickerGregorian(year,month,day){
  if(![year,month,day].every(Number.isInteger)||year<1200||year>1599||month<1||month>12||day<1||day>31)return null;
  const lengths=[31,31,31,31,31,31,30,30,30,30,30,29],relative=year-979;
  let days=365*relative+Math.floor(relative/33)*8+Math.floor(((relative%33)+3)/4)+day-1;
  for(let index=0;index<month-1;index++)days+=lengths[index];
  days+=79;
  let gregorianYear=1600+400*Math.floor(days/146097),leap=true;
  days%=146097;
  if(days>=36525){days--;gregorianYear+=100*Math.floor(days/36524);days%=36524;if(days>=365)days++;else leap=false;}
  gregorianYear+=4*Math.floor(days/1461);days%=1461;
  if(days>=366){leap=false;days--;gregorianYear+=Math.floor(days/365);days%=365;}
  const months=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
  let gregorianMonth=0;
  while(gregorianMonth<12&&days>=months[gregorianMonth]){days-=months[gregorianMonth];gregorianMonth++;}
  const result=`${gregorianYear}-${String(gregorianMonth+1).padStart(2,"0")}-${String(days+1).padStart(2,"0")}`;
  const check=calendarSolarParts(result);
  return check?.year===year&&check.month===month&&check.day===day?result:null;
}

function jalaliPickerParse(text){
  const normalized=jalaliPickerDigits(text).trim().replace(/-/g,"/");
  const parts=/^(1[2-5]\d{2})\/(\d{2})\/(\d{2})$/.exec(normalized);
  return parts?jalaliPickerGregorian(Number(parts[1]),Number(parts[2]),Number(parts[3])):null;
}

function jalaliPickerText(iso){
  const parts=calendarSolarParts(iso);
  return parts?`${parts.year}/${String(parts.month).padStart(2,"0")}/${String(parts.day).padStart(2,"0")}`:"";
}

function jalaliPickerValue(input,iso,time){
  if(!iso)return "";
  if(input.type==="date")return iso;
  const clock=time||input.value.slice(11)||"00:00";
  return `${iso}T${clock}`;
}

function calendarClockControls(input){
  const box=document.createElement("div");box.className="calendar-clock";
  const selects=[];
  for(const [title,limit] of [["ساعت",24],["دقیقه",60],["ثانیه",60]]){
    const label=document.createElement("label");label.textContent=title;
    const select=document.createElement("select");select.setAttribute("aria-label",title);
    for(let value=0;value<limit;value++){const option=document.createElement("option");option.value=String(value).padStart(2,"0");option.textContent=calendarNumber(String(value).padStart(2,"0"));select.append(option);}
    label.append(select);box.append(label);selects.push(select);
  }
  const seconds=Number(input.step||60)%60!==0;
  box.children[2].hidden=!seconds;
  const sync=()=>{
    const parts=(input.value||"00:00").split(":");
    selects.forEach((select,index)=>{select.value=(parts[index]||"00").slice(0,2);select.disabled=input.disabled||input.readOnly;});
  };
  selects.forEach(select=>select.onchange=()=>{
    if(input.disabled||input.readOnly)return;
    const fraction=input.value.split(".")[1];
    input.value=selects.slice(0,seconds||input.value.split(":").length>2?3:2).map(part=>part.value).join(":")+(fraction?"."+fraction:"");
    input.dispatchEvent(new Event("input",{bubbles:true}));input.dispatchEvent(new Event("change",{bubbles:true}));sync();
  });
  return {box,sync};
}

function jalaliPickerEnhance(input){
  if(input.dataset.jalaliPicker||input.dataset.nativeDateOnly!==undefined||!input.parentNode)return;
  input.dataset.jalaliPicker="1";
  const endOfDay=input.dataset.clockEnd!==undefined,timeOnly=input.type==="time"||endOfDay,withTime=input.type==="datetime-local";
  const wrapper=document.createElement("div");wrapper.className="jalali-picker";
  const toggle=document.createElement("button");toggle.type="button";toggle.className="secondary jalali-toggle";
  toggle.setAttribute("aria-expanded","false");toggle.setAttribute("aria-haspopup","dialog");
  const summary=document.createElement("span");summary.className="calendar-summary";summary.setAttribute("aria-live","polite");
  const panel=document.createElement("div");panel.hidden=true;panel.className="jalali-picker-panel";
  const label=input.closest("label")?.firstChild?.textContent?.trim()||(timeOnly?"ساعت":"تاریخ");
  panel.setAttribute("role","dialog");panel.setAttribute("aria-label",timeOnly?`انتخاب ساعت ${label}`:`انتخاب شمسی ${label}`);
  const dateText=document.createElement("input");dateText.type="text";dateText.inputMode="numeric";dateText.placeholder="۱۴۰۵/۰۸/۱۹";
  dateText.setAttribute("aria-label",`تاریخ شمسی ${label}؛ سال/ماه/روز`);dateText.autocomplete="off";dateText.disabled=true;dateText.hidden=timeOnly;
  const timeInput=document.createElement("input");timeInput.type="time";timeInput.dataset.nativeDateOnly="1";
  timeInput.setAttribute("aria-label","ساعت محلی");timeInput.step=input.step||"60";timeInput.hidden=true;timeInput.disabled=true;
  const clock=calendarClockControls(timeInput);clock.box.hidden=!(withTime||timeOnly);
  const header=document.createElement("div");header.className="jalali-month-controls";header.hidden=timeOnly;
  const previous=document.createElement("button");previous.type="button";previous.textContent="‹";previous.setAttribute("aria-label","ماه قبل");
  const next=document.createElement("button");next.type="button";next.textContent="›";next.setAttribute("aria-label","ماه بعد");
  const monthTitle=document.createElement("span");monthTitle.className="jalali-month-selectors";
  const monthSelect=document.createElement("select");monthSelect.setAttribute("aria-label","ماه شمسی");
  calendarMonthNames.forEach((title,index)=>{const option=document.createElement("option");option.value=String(index+1);option.textContent=title;monthSelect.append(option);});
  const yearSelect=document.createElement("select");yearSelect.setAttribute("aria-label","سال شمسی");
  for(let year=1200;year<=1599;year++){const option=document.createElement("option");option.value=String(year);option.textContent=calendarNumber(year);yearSelect.append(option);}
  monthTitle.append(monthSelect,yearSelect);header.append(previous,monthTitle,next);
  const grid=document.createElement("div");grid.className="jalali-day-grid";grid.hidden=timeOnly;
  const message=document.createElement("p");message.className="small";message.setAttribute("role","status");
  const footer=document.createElement("div");footer.className="toolbar";
  const today=document.createElement("button");today.type="button";today.textContent="امروز";today.hidden=timeOnly;
  const clear=document.createElement("button");clear.type="button";clear.textContent="پاک‌کردن";
  const close=document.createElement("button");close.type="button";close.textContent="تأیید و بستن";
  footer.append(today,clear,close);panel.append(dateText,timeInput,header,grid,message,footer,clock.box);
  let endButton=null;
  if(endOfDay){
    endButton=document.createElement("button");endButton.type="button";endButton.textContent="پایان روز — ۲۴:۰۰";
    endButton.onclick=()=>{if(!editable())return;input.value="24:00";input.dispatchEvent(new Event("input",{bubbles:true}));input.dispatchEvent(new Event("change",{bubbles:true}));shut();};
    footer.append(endButton);
  }
  const english=document.createElement("button");english.type="button";english.className="calendar-language";english.textContent=timeOnly?"ورود مستقیم":"میلادی / EN";english.setAttribute("aria-label",timeOnly?"تغییر روش ورود ساعت":"تغییر بین تقویم شمسی و میلادی");
  wrapper.append(toggle,summary,panel,english);
  const ownerLabel=input.closest("label");
  if(ownerLabel)ownerLabel.append(wrapper);else input.after(wrapper);
  input.classList.add("calendar-canonical");input.tabIndex=-1;input.setAttribute("aria-hidden","true");
  let view=null,lastNative=null,nativeMode=false;
  const editable=()=>!input.disabled&&!input.readOnly;
  const clockValue=()=>timeOnly?input.value:input.value.slice(11);
  const editableClock=()=>clockValue()==="24:00"?"00:00":clockValue();
  const sync=()=>{
    if(lastNative!==input.value){
      lastNative=input.value;dateText.value=!timeOnly&&input.value?jalaliPickerText(input.value.slice(0,10)):"";
      timeInput.value=editableClock();dateText.setCustomValidity("");timeInput.setCustomValidity("");
      if(!panel.hidden&&!timeOnly&&input.value){view=calendarSolarParts(input.value.slice(0,10));if(view.year>=1200&&view.year<=1599)draw();}
    }
    toggle.disabled=!editable();english.disabled=!editable();toggle.setAttribute("aria-required",String(input.required));
    summary.textContent=!timeOnly&&input.value?jalaliPickerText(input.value.slice(0,10)):"";
    const display=timeOnly?calendarNumber(input.value):[calendarNumber(summary.textContent),withTime?calendarNumber(clockValue()):""].filter(Boolean).join(" — ");
    toggle.textContent=(timeOnly?"◷ ":"▦ ")+(display||(timeOnly?"انتخاب ساعت":"انتخاب تاریخ شمسی"));
    toggle.setAttribute("aria-label",`${label}؛ ${display||(timeOnly?"انتخاب ساعت":"انتخاب تاریخ شمسی")}`);
    if(panel.hidden){dateText.value=summary.textContent;timeInput.value=editableClock();}
    if(endButton)endButton.setAttribute("aria-pressed",String(input.value==="24:00"));
    clock.sync();
    if(!editable()&&!panel.hidden)shut();
  };
  const draw=()=>{
    if(timeOnly)return;
    monthSelect.value=String(view.month);yearSelect.value=String(view.year);
    previous.disabled=view.year===1200&&view.month===1;next.disabled=view.year===1599&&view.month===12;
    grid.replaceChildren();
    for(const title of ["ش","ی","د","س","چ","پ","ج"]){const item=document.createElement("span");item.textContent=title;grid.append(item);}
    const first=jalaliPickerGregorian(view.year,view.month,1);
    const offset=(new Date(`${first}T00:00:00Z`).getUTCDay()+1)%7;
    for(let index=0;index<offset;index++)grid.append(document.createElement("span"));
    for(let day=1;day<=31;day++){
      const iso=jalaliPickerGregorian(view.year,view.month,day);if(!iso)break;
      const button=document.createElement("button");button.type="button";button.textContent=calendarNumber(day);
      button.setAttribute("aria-label",`${calendarNumber(day)} ${calendarMonthNames[view.month-1]} ${calendarNumber(view.year)}`);
      button.setAttribute("aria-pressed",String(input.value.slice(0,10)===iso));
      const lower=input.min?.slice(0,10),upper=input.max?.slice(0,10);
      button.disabled=Boolean(lower&&iso<lower||upper&&iso>upper);
      button.onclick=()=>{dateText.value=jalaliPickerText(iso);commit();if(!withTime)shut();};grid.append(button);
    }
  };
  const commit=()=>{
    if(!editable())return false;
    const iso=timeOnly?"":dateText.value.trim()?jalaliPickerParse(dateText.value):"";
    const error=iso===null?"تاریخ شمسی معتبر با سال/ماه/روز وارد کنید؛ روز کبیسه نیز بررسی می‌شود.":"";
    dateText.setCustomValidity(error);message.textContent=error;if(error)return false;
    if(withTime&&iso&&timeInput.value===""){timeInput.setCustomValidity("ساعت را وارد کنید.");message.textContent="ساعت را وارد کنید.";return false;}
    timeInput.setCustomValidity("");input.value=timeOnly?timeInput.value:jalaliPickerValue(input,iso,timeInput.value);
    input.dispatchEvent(new Event("input",{bubbles:true}));input.dispatchEvent(new Event("change",{bubbles:true}));
    if(iso){view=calendarSolarParts(iso);draw();}
    message.textContent=input.validity.valid?"انتخاب شما اعمال شد.":input.validationMessage;
    return true;
  };
  function shut(){
    panel.hidden=true;dateText.disabled=true;timeInput.disabled=true;dateText.setCustomValidity("");timeInput.setCustomValidity("");toggle.setAttribute("aria-expanded","false");sync();
  }
  function open(){
    if(!editable())return;
    document.dispatchEvent(new Event("calendar-close"));
    panel.hidden=false;dateText.disabled=timeOnly;timeInput.disabled=!(withTime||timeOnly);
    dateText.value=!timeOnly&&input.value?jalaliPickerText(input.value.slice(0,10)):"";timeInput.value=editableClock()||"00:00";
    view=calendarSolarParts(!timeOnly&&input.value?input.value.slice(0,10):calendarToday());
    if(view.year<1200||view.year>1599)view=calendarSolarParts(calendarToday());
    message.textContent=endOfDay&&input.value==="24:00"?"پایان روز (۲۴:۰۰) انتخاب شده است؛ انتخاب ساعت دیگر این مقدار را عوض می‌کند.":timeOnly?"ساعت و دقیقه را انتخاب کنید.":"روز، ماه و سال را انتخاب کنید؛ تاریخ در فرم به‌صورت شمسی نمایش داده می‌شود.";
    toggle.setAttribute("aria-expanded","true");draw();clock.sync();
    position();
    if(typeof window==="undefined"||window.innerWidth>540){
      if(timeOnly)clock.box.querySelector("select").focus({preventScroll:true});else dateText.focus({preventScroll:true});
    }
  }
  function position(){
    if(panel.hidden)return;
    if(typeof window!=="undefined"&&window.innerWidth>540){
      const bounds=wrapper.getBoundingClientRect(),below=window.innerHeight-bounds.bottom,above=bounds.top;
      const upwards=below<panel.scrollHeight&&above>below;
      panel.classList.toggle("calendar-above",upwards);
      const centered=Math.max(above,below)<Math.min(panel.scrollHeight,420);
      panel.style.maxHeight=`${Math.max(160,Math.min(window.innerHeight*.75,centered?window.innerHeight-32:(upwards?above:below)-16))}px`;
      panel.style.position="fixed";panel.style.right="auto";
      panel.style.left=`${Math.max(12,Math.min(window.innerWidth-panel.offsetWidth-12,bounds.right-panel.offsetWidth))}px`;
      panel.style.top=centered?`${Math.max(16,(window.innerHeight-panel.offsetHeight)/2)}px`:upwards?"auto":`${bounds.bottom+6}px`;
      panel.style.bottom=centered?"auto":upwards?`${window.innerHeight-bounds.top+6}px`:"auto";
    }else if(typeof window!=="undefined"){
      for(const property of ["position","right","left","top","bottom","maxHeight"])panel.style[property]="";
    }
  }
  toggle.onclick=()=>{if(panel.hidden)open();else shut();};
  previous.onclick=()=>{if(view.year===1200&&view.month===1)return;if(view.month===1){view.year--;view.month=12;}else view.month--;draw();};
  next.onclick=()=>{if(view.year===1599&&view.month===12)return;if(view.month===12){view.year++;view.month=1;}else view.month++;draw();};
  monthSelect.onchange=()=>{view.month=Number(monthSelect.value);draw();};
  yearSelect.onchange=()=>{view.year=Number(yearSelect.value);draw();};
  dateText.oninput=commit;timeInput.addEventListener("input",commit);timeInput.oninput=commit;
  today.onclick=()=>{dateText.value=jalaliPickerText(calendarToday());commit();};
  clear.onclick=()=>{dateText.value="";timeInput.value="";commit();};close.onclick=shut;
  english.onclick=()=>{
    if(!editable())return;
    shut();nativeMode=!nativeMode;input.classList.toggle("calendar-native-visible",nativeMode);input.tabIndex=nativeMode?0:-1;
    input.setAttribute("aria-hidden",String(!nativeMode));input.lang="en-GB";
    english.textContent=nativeMode?(timeOnly?"بازگشت به انتخاب ساعت":"بازگشت به شمسی"):timeOnly?"ورود مستقیم":"میلادی / EN";
    if(nativeMode)input.focus();
  };
  input.addEventListener("input",()=>{if(!panel.hidden){dateText.value=!timeOnly&&input.value?jalaliPickerText(input.value.slice(0,10)):"";timeInput.value=editableClock();dateText.setCustomValidity("");timeInput.setCustomValidity("");}sync();});
  input.addEventListener("change",sync);input.addEventListener("focus",sync);
  input.addEventListener("invalid",event=>{if(!nativeMode){event.preventDefault();open();message.textContent=input.validationMessage;}});
  wrapper.addEventListener("keydown",event=>{if(event.key==="Escape"){event.preventDefault();event.stopPropagation();shut();toggle.focus();}});
  jalaliPickerStates.set(input,{sync,shut,position,wrapper,panel});
  sync();
}

function jalaliPickerScan(root){
  if(root.nodeType!==1&&root.nodeType!==9)return;
  const selector='input[type="date"],input[type="datetime-local"],input[type="time"],input[data-clock-end]';
  if(root.matches?.(selector))jalaliPickerEnhance(root);
  root.querySelectorAll(selector).forEach(jalaliPickerEnhance);
}

document.addEventListener("DOMContentLoaded",()=>{
  jalaliPickerScan(document);
  new MutationObserver(records=>{
    for(const record of records){
      if(record.type==="attributes")jalaliPickerStates.get(record.target)?.sync();
      else for(const added of record.addedNodes)jalaliPickerScan(added);
    }
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["disabled","readonly","min","max","value"]});
  const all=()=>Array.from(document.querySelectorAll('input[data-jalali-picker]')).map(input=>jalaliPickerStates.get(input)).filter(Boolean);
  const refresh=()=>all().forEach(picker=>picker.sync());
  for(const name of ["change","click","focusin"])document.addEventListener(name,refresh);
  document.addEventListener("calendar-close",()=>all().forEach(picker=>picker.shut()));
  document.addEventListener("pointerdown",event=>all().forEach(picker=>{if(!picker.panel.hidden&&!picker.wrapper.contains(event.target))picker.shut();}));
  document.addEventListener("reset",event=>{const form=event.target;setTimeout(()=>form.querySelectorAll('input[data-jalali-picker]').forEach(input=>jalaliPickerStates.get(input)?.shut()),0);});
  if(typeof window!=="undefined")window.addEventListener("resize",()=>all().forEach(picker=>picker.position()));
});
/* game_art.js */
"use strict";
/* نقش‌های برداری بازی‌ها برای وب‌اپ جهش؛ همه درون‌خطی تا بدون درخواست اضافه و در هر تمی خوانا بمانند. */
(() => {
  const ART = {
    ps5: {tone: "#4f46e5", path: '<path d="M11 10h10c4.2 0 6.6 10.6 5.2 13.2-1.7 3.2-6.3-3.6-8.2-3.6h-4c-1.9 0-6.5 6.8-8.2 3.6C4.4 20.6 6.8 10 11 10Z"/><path d="M11 13.5v5M8.5 16h5"/><circle cx="20.5" cy="14.5" r="1"/><circle cx="23" cy="17.5" r="1"/>'},
    ps4: {tone: "#4338ca", path: '<path d="M11 10h10c4.2 0 6.6 10.6 5.2 13.2-1.7 3.2-6.3-3.6-8.2-3.6h-4c-1.9 0-6.5 6.8-8.2 3.6C4.4 20.6 6.8 10 11 10Z"/><path d="M11 13.5v5M8.5 16h5"/><circle cx="20.5" cy="14.5" r="1"/><circle cx="23" cy="17.5" r="1"/>'},
    xbox: {tone: "#15803d", path: '<circle cx="16" cy="16" r="10.5"/><path d="M11.5 11.5c3 2.4 6 5.4 9 9M20.5 11.5c-3 2.4-6 5.4-9 9"/>'},
    ps4_projector: {tone: "#6d28d9", path: '<rect x="3.5" y="7" width="15" height="10.5" rx="2"/><path d="M11 17.5v4m-3.5 0h7"/><path d="M20 12.5l8-3.2v9.4l-8-3.2"/>'},
    kinect: {tone: "#0f766e", path: '<rect x="4" y="12.5" width="24" height="7" rx="3.5"/><circle cx="10.5" cy="16" r="1.5"/><circle cx="16" cy="16" r="1.5"/><path d="M9 24.5h14"/>'},
    racing: {tone: "#b91c1c", path: '<circle cx="16" cy="15" r="9.5"/><circle cx="16" cy="15" r="3"/><path d="M6.8 19.5h6.4m5.6 0h6.4M16 18v6.5"/>'},
    foosball: {tone: "#b45309", path: '<rect x="3.5" y="8.5" width="25" height="15" rx="3"/><path d="M3.5 16h25M10 8.5v15m6-15v15m6-15v15"/><path d="M10 8.5V6m6 2.5V6m6 2.5V6"/>'},
    airhockey: {tone: "#0369a1", path: '<circle cx="12.5" cy="12.5" r="6"/><path d="M17 17l8 8"/><ellipse cx="24" cy="8.5" rx="4" ry="2.4"/>'},
    tennis: {tone: "#4d7c0f", path: '<circle cx="12.5" cy="12" r="6.5"/><path d="M17 16.5l8.5 8.5"/><circle cx="24.5" cy="7.5" r="2.6"/>'},
    billiards: {tone: "#047857", path: '<circle cx="16" cy="16" r="10"/><circle cx="16" cy="16" r="4.2"/>'},
    darts: {tone: "#be123c", path: '<circle cx="15" cy="17" r="9.5"/><circle cx="15" cy="17" r="4.5"/><path d="M15 7.5v3m0 13v3M5.5 17h3m13 0h3"/><path d="M20 12l7-7m0 0h-3.5M27 5v3.5"/>'},
    trampoline: {tone: "#a21caf", path: '<ellipse cx="16" cy="11" rx="11" ry="4.5"/><path d="M6.5 13.5 4 24m21.5-10.5L28 24M11 24h10"/><path d="M13 20.5l3-3 3 3"/>'},
    mafia: {tone: "#3f4a5a", path: '<path d="M6.5 15c0-4.4 4.3-7.5 9.5-7.5s9.5 3.1 9.5 7.5v5c0 3-4.3 5-9.5 5s-9.5-2-9.5-5Z"/><path d="M11 15.5h3.5m3 0H21"/>'},
    vr: {tone: "#0e7490", path: '<path d="M4.5 14a4 4 0 0 1 4-4h15a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4h-3.2L16 20.6 11.7 23H8.5a4 4 0 0 1-4-4Z"/><circle cx="11.5" cy="16" r="1.8"/><circle cx="20.5" cy="16" r="1.8"/>'},
    pc: {tone: "#1d4ed8", path: '<rect x="4.5" y="6" width="15" height="10.5" rx="2"/><path d="M9.5 20.5h5m-2.5-4v4"/><rect x="22.5" y="9" width="5" height="11.5" rx="1.5"/><path d="M24 12h2"/>'},
    board: {tone: "#c2410c", path: '<rect x="5" y="5" width="22" height="22" rx="4.5"/><circle cx="11.5" cy="11.5" r="1.5"/><circle cx="20.5" cy="20.5" r="1.5"/><circle cx="16" cy="16" r="1.5"/>'},
    seat: {tone: "#7e22ce", path: '<path d="M8 6.5v11h16v-11"/><path d="M8 17.5h16l-1.8 8H9.8Z"/>'},
    desk: {tone: "#92400e", path: '<path d="M4.5 12h23M8 12v12m16-12v12M4.5 12l3-5.5h17l3 5.5"/>'},
    table: {tone: "#a16207", path: '<ellipse cx="16" cy="10.5" rx="11" ry="4"/><path d="M16 14.5v11m-5.5 0h11"/>'},
    other: {tone: "#a5264d", path: '<path d="M16 5l2.6 6.4L25 14l-6.4 2.6L16 23l-2.6-6.4L7 14l6.4-2.6Z"/>'},
    menu: {tone: "#9d3f6a", path: '<path d="M7 11h15v6.5A7.5 7.5 0 0 1 14.5 25 7.5 7.5 0 0 1 7 17.5Z"/><path d="M22 12.5h2.5a3.5 3.5 0 0 1 0 7H22M6 27h18"/>'},
    clock: {tone: "#a5264d", path: '<circle cx="16" cy="16" r="10.5"/><path d="M16 10v6.5l4 2.5"/>'},
    tag: {tone: "#a5264d", path: '<path d="M16.5 5H26v9.5L14.5 26 6 17.5Z"/><circle cx="21.5" cy="10.5" r="1.6"/>'},
    film: {tone: "#9d174d", path: '<rect x="4.5" y="9.5" width="23" height="15" rx="3"/><path d="M4.5 13.5h23M10 9.5 7.5 5.5m9 4-2.5-4m9 4-2.5-4"/><path d="M13.5 17.5l5.5 3-5.5 3Z"/>'},
    trophy: {tone: "#b45309", path: '<path d="M11 5h10v5.5a5 5 0 0 1-10 0Z"/><path d="M11 7.5H7.5A3.5 3.5 0 0 0 11 11m10-3.5h3.5A3.5 3.5 0 0 1 21 11"/><path d="M16 15.5V20m-4.5 7h9m-7.5 0 .9-4.5h4.2l.9 4.5"/>'},
    football: {tone: "#15803d", path: '<circle cx="16" cy="16" r="10.5"/><path d="M16 10.5l4.6 3.3-1.8 5.4h-5.6l-1.8-5.4Z"/><path d="M16 5.5v5M6.6 12.4l5 1.2M25.4 12.4l-5 1.2M9.6 25.2l2.4-4.6M22.4 25.2l-2.4-4.6"/>'},
    basketball: {tone: "#c2410c", path: '<circle cx="16" cy="16" r="10.5"/><path d="M5.5 16h21M16 5.5v21M9 9c4 3.6 4 10.4 0 14M23 9c-4 3.6-4 10.4 0 14"/>'},
    volleyball: {tone: "#0e7490", path: '<circle cx="16" cy="16" r="10.5"/><path d="M16 5.5c4.2 3.4 6.2 8 6.2 10.5M16 5.5c-4.2 3.4-6.2 8-6.2 10.5M9.7 26c1-5.2 3.9-8.8 6.3-10.2M22.3 26c-1-5.2-3.9-8.8-6.3-10.2"/>'},
    chess: {tone: "#475569", path: '<path d="M11 26h10M12.5 22h7l-1-5h-5Z"/><path d="M13.5 17v-4a2.5 2.5 0 0 1 5 0v4"/><circle cx="16" cy="7.5" r="2"/>'},
    book: {tone: "#0f766e", path: '<path d="M16 9.5C12 6.5 7 7.5 5 8.5v15c3-1 7-1.5 11 1 4-2.5 8-2 11-1v-15c-2-1-7-2-11 1Z"/><path d="M16 9.5v15"/>'}
  };
  const LABELS = {
    ps5: "پلی‌استیشن ۵", ps4: "پلی‌استیشن ۴", xbox: "ایکس‌باکس", ps4_projector: "پلی‌استیشن روی پرده",
    kinect: "کینکت", racing: "ریس‌نت", foosball: "فوتبال دستی", airhockey: "ایرهاکی", tennis: "تنیس روی میز",
    billiards: "بیلیارد", darts: "دارت", trampoline: "ترامپولین", mafia: "مافیا", vr: "واقعیت مجازی",
    pc: "رایانه بازی", board: "بازی رومیزی", seat: "صندلی تماشا", desk: "میز مطالعه", table: "میز کافه",
    other: "بازی", menu: "بوفه و منو", clock: "زمان", tag: "تعرفه",
    film: "سینما", trophy: "مسابقه", football: "فوتبال", basketball: "بسکتبال", volleyball: "والیبال", chess: "شطرنج",
    book: "کتاب"
  };
  const ALIASES = {
    controller: "ps5", playstation5: "ps5", playstation4: "ps4", "ps4_projection": "ps4_projector",
    projector: "ps4_projector", "racing_sim": "racing", "racing_simulator": "racing",
    pingpong: "tennis", "ping_pong": "tennis", "table_tennis": "tennis", "air_hockey": "airhockey",
    "billiard": "billiards", "pool": "billiards", "trampolin": "trampoline", "console": "ps5",
    "gamepad": "ps5", "food": "menu", "cafe": "menu", "buffet": "menu"
  };
  const GUESS = [
    ["foosball", ["فوتبال دستی", "فوتبال‌دستی", "foosball"]],
    ["airhockey", ["ایرهاکی", "ایر هاکی", "air hockey", "airhockey"]],
    ["ps5", ["پلی استیشن 5", "پلی‌استیشن 5", "پلی‌استیشن5", "ps5", "پلی استیشن پنج"]],
    ["ps4", ["پلی استیشن 4", "پلی‌استیشن 4", "ps4"]],
    ["xbox", ["ایکس باکس", "ایکس‌باکس", "xbox"]],
    ["kinect", ["کینکت", "kinect"]],
    ["football", ["فوتبال", "فیفا", "fifa", "football", "ساکر"]],
    ["basketball", ["بسکتبال", "basketball"]],
    ["volleyball", ["والیبال", "volleyball"]],
    ["tennis", ["تنیس", "پینگ پنگ", "پینگ‌پنگ", "table tennis"]],
    ["billiards", ["بیلیارد", "اسنوکر", "snooker", "billiard"]],
    ["darts", ["دارت", "dart"]],
    ["trampoline", ["ترامپولین", "ترامپلین", "trampoline"]],
    ["mafia", ["مافیا", "mafia", "گرگ نما"]],
    ["vr", ["واقعیت مجازی", "vr"]],
    ["racing", ["ریس", "مسابقه ماشین", "racing", "ماشین سواری"]],
    ["chess", ["شطرنج", "chess"]],
    ["pc", ["رایانه", "کامپیوتر", "pc", "گیم نت"]],
    ["board", ["رومیزی", "برد گیم", "بردگیم", "board game"]],
    ["film", ["فیلم", "سینما", "film", "movie"]]
  ];
  const guessKind = value => {
    const text = String(value || "").toLowerCase().replace(/\u064a/g, "ی").replace(/\u0643/g, "ک")
      .replace(/\u200c/g, " ").replace(/\s+/g, " ");
    for (const [kind, words] of GUESS) if (words.some(word => text.includes(word))) return kind;
    return "trophy";
  };
  const normalize = value => {
    const key = String(value || "").trim().toLowerCase().replace(/[-\s]+/g, "_");
    return ALIASES[key] || (ART[key] ? key : "other");
  };
  const icon = (kind, className) => {
    const key = normalize(kind);
    return `<svg class="game-art-icon${className ? " " + className : ""}" viewBox="0 0 32 32" fill="none" `
      + `stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ART[key].path}</svg>`;
  };
  window.jaheshGameArt = {
    kind: normalize,
    icon,
    tone: kind => ART[normalize(kind)].tone,
    label: kind => LABELS[normalize(kind)] || LABELS.other,
    guessKind
  };
})();
/* catalog_guide.js */
"use strict";
/* صفحهٔ معرفی بازی‌ها و منوی کافه در وب‌اپ جهش.
   محتوای پایه به‌صورت همراه برنامه می‌آید تا بدون درخواست شبکه هم نمایش داده شود
   و مسئول مرکز بتواند بعداً با توضیح برنامه و تعرفهٔ زنده کاملش کند. */
(() => {
  const GAMES = {
    ps5: {title: "پلی‌استیشن ۵", tone: "#4f46e5",
      tagline: "کنسول نسل نهم سونی؛ گرافیک سنگین، لودینگ تقریباً صفر و صدای فضایی",
      about: "پلی‌استیشن ۵ قوی‌ترین کنسول خانگی سونی است. پردازندهٔ گرافیکی نسل جدید و درایو SSD پرسرعت باعث می‌شود بازی‌ها در چند ثانیه بالا بیایند و حرکت‌های روی صفحه روان و واقعی باشد. دستهٔ DualSense با لرزش تطبیقی و ماشه‌های مقاومتی، حس شلیک و رانندگی را به دست شما منتقل می‌کند.",
      specs: [["نوع", "کنسول خانگی نسل ۹"], ["تعداد بازیکن", "۱ تا ۴ نفر بر اساس بازی"],
        ["دستگاه‌های همراه", "۲ دستهٔ بی‌سیم DualSense"], ["تصویر", "۴K با نرخ ۱۲۰ فریم بر ثانیه"],
        ["مناسب برای", "نوجوان و بزرگسال"], ["اینترنت", "برای بازی آنلاین لازم است"]],
      benefits: ["انتخاب گستردهٔ بازی‌های ورزشی، اکشن، ماشین‌سواری و بازی‌های خانوادگی",
        "تجربهٔ گروهی و رقابتی؛ دو یا چند نفره پشت یک صفحه", "کنترل والدین و امکان تعیین مدت بازی توسط مرکز"],
      howto: ["دسته را روشن کنید و بازی دلخواه را از منوی کنسول انتخاب کنید.", "برای بازی دونفره، دستهٔ دوم را با دکمهٔ PS وصل کنید.", "وقت بازی را با مسئول مرکز هماهنگ کنید و پایان وقت دستگاه را تحویل دهید."],
      tips: ["برای بازی چهارتکه از دسته‌های اضافه استفاده کنید.", "در بازی‌های رقابتی، هر نفر نصف وقت را انتخاب کند.",
        "اگر تازه‌کار هستید، بازی‌های مسابقه‌ای و ورزشی شروع راحت‌تری دارند."]},
    ps4: {title: "پلی‌استیشن ۴", tone: "#4338ca",
      tagline: "کنسول محبوب و همه‌پسند با بزرگ‌ترین کتابخانهٔ بازی",
      about: "پلی‌استیشن ۴ هنوز پرطرفدارترین کنسول بازی در دورهمی‌هاست. کتابخانهٔ بازی آن بسیار گسترده است؛ از فوتبال و بسکتبال تا ماشین‌سواری، مبارزه‌ای و بازی‌های خانوادگی. راه‌اندازی ساده و کنترل راحت، آن را برای گروه‌های تازه‌کار هم مناسب می‌کند.",
      specs: [["نوع", "کنسول خانگی نسل ۸"], ["تعداد بازیکن", "۱ تا ۴ نفر بر اساس بازی"],
        ["دسته همراه", "۲ دستهٔ بی‌سیم"], ["تصویر", "Full HD"],
        ["مناسب برای", "کودک، نوجوان و بزرگسال"]],
      benefits: ["تنوع بالای بازی با حداقل هزینه", "شروع سریع برای کسانی که تجربهٔ بازی ندارند",
        "مناسب دورهمی‌های خانوادگی و رقابت دوستانه"],
      howto: ["بازی موردعلاقه را انتخاب کنید و دسته را روشن کنید.", "برای بازی گروهی، دسته‌های اضافه را از مسئول بخواهید.", "پس از پایان، دسته‌ها را در جای خود قرار دهید."],
      tips: ["قبل از شروع، بازی موردعلاقه را با مسئول هماهنگ کنید.", "برای چهار نفر، دسته‌های اضافه را از قبل بخواهید."]},
    ps4_projector: {title: "پلی‌استیشن روی پرده", tone: "#6d28d9",
      tagline: "بازی روی پردهٔ بزرگ؛ مناسب گروه‌های چندنفره و تماشا",
      about: "در این گزینه، تصویر بازی روی پردهٔ بزرگ مرکز اکران می‌شود. تجربهٔ بازی حالت تماشاگر و بازیکن را هم‌زمان می‌سازد؛ برای مسابقات گروهی، شب‌های بازی و دورهمی‌های پرجمعیت انتخاب اول است.",
      specs: [["نمایش", "پروژکتور و پردهٔ بزرگ"], ["تعداد بازیکن", "۱ تا ۴ نفر"],
        ["حالت مناسب", "مسابقهٔ گروهی و تماشای جمعی"], ["صدا", "سیستم صوتی مرکز"]],
      benefits: ["هیجان مسابقه با تصویر بزرگ", "مناسب جمع‌های ۵ نفر و بیشتر",
        "امکان برگزاری دورهٔ بازی بین دو تیم"],
      howto: ["نور سالن را کم کنید و پرده را آماده کنید.", "دستگاه را روشن کنید و بازی را روی پرده بیاورید.", "برای مسابقهٔ گروهی، نوبت‌ها را از قبل تعیین کنید."],
      tips: ["برای مسابقه، جدول بازی را با مسئول مرکز تنظیم کنید.", "نور سالن هنگام نمایش پرده‌ای کمتر باشد تا تصویر واضح‌تر دیده شود."]},
    xbox: {title: "ایکس‌باکس", tone: "#15803d",
      tagline: "کنسول مایکروسافت با تمرکز بر بازی‌های ورزشی و آنلاین",
      about: "ایکس‌باکس برای طرفداران بازی‌های ورزشی و ماشین‌سواری انتخاب خوبی است. خدمات آنلاین و بازی‌های اشتراکی این کنسول، تجربهٔ سریع و روانی می‌سازد و برای رقابت‌های چندنفره گزینهٔ مناسبی است.",
      specs: [["نوع", "کنسول خانگی"], ["تعداد بازیکن", "۱ تا ۴ نفر"],
        ["تمرکز", "ورزشی، ماشین‌سواری و آنلاین"], ["مناسب برای", "نوجوان و بزرگسال"]],
      benefits: ["بازی‌های ورزشی روان و دقیق", "مناسب مسابقات دو نفره", "راه‌اندازی سریع"],
      howto: ["کنسول و دسته را روشن کنید.", "بازی ورزشی یا مسابقه‌ای دلخواه را از منو انتخاب کنید.", "برای بازی آنلاین، حساب کاربری لازم است."],
      tips: ["برای بازی آنلاین، حساب کاربری لازم است.", "بازی‌های مسابقه‌ای را با دستهٔ دوم بازی کنید."]},
    kinect: {title: "کینکت", tone: "#0f766e",
      tagline: "بازی حرکتی بدون دسته؛ بدن شما کنترلر است",
      about: "کینکت با دوربین حرکتی خود، حرکت بدن شما را تشخیص می‌دهد و بدون دسته بازی می‌کنید. بازی‌های ورزشی، رقص و ماجراجویی حرکتی، این گزینه را برای گروه‌های پرانرژی و برنامه‌های خانوادگی بسیار جذاب می‌کند.",
      specs: [["نوع", "بازی حرکتی با دوربین"], ["تعداد بازیکن", "۱ تا ۴ نفر"],
        ["فعالیت بدنی", "متوسط تا زیاد"], ["مناسب برای", "کودک و نوجوان و خانواده"]],
      benefits: ["فعالیت بدنی همراه بازی", "مناسب گروه‌های پرشور و جشن تولد", "بدون نیاز به یادگیری دسته"],
      howto: ["در مقابل دوربین کینکت بایستید تا بدن شما شناسایی شود.", "بازی حرکتی دلخواه را انتخاب کنید.", "برای بازی دونفره، فضای کافی اطراف خود را خالی نگه دارید."],
      tips: ["برای هر بازیکن حداقل یک قدم فاصله از دوربین لازم است.", "کفش ورزشی و لباس راحت بازی را بهتر می‌کند."]},
    racing: {title: "شبیه‌ساز رانندگی (ریس‌نت)", tone: "#b91c1c",
      tagline: "فرمان، پدال و دندهٔ واقعی؛ مسابقهٔ ماشین با حس نزدیک به واقعیت",
      about: "در شبیه‌ساز رانندگی، فرمان و پدال‌های واقعی و صندلی مخصوص، تجربهٔ رانندگی مسابقه‌ای را به شما می‌دهد. برای علاقه‌مندان ماشین و مسابقات سرعتی، این بخش جذاب‌ترین انتخاب بازیکده است.",
      specs: [["تجهیزات", "فرمان، پدال، دنده و صندلی مسابقه"], ["تعداد بازیکن", "۱ نفر در هر نوبت"],
        ["حالت", "مسابقهٔ زمانی و رقابت دو نفره به‌نوبت"], ["مناسب برای", "نوجوان و بزرگسال"]],
      benefits: ["تجربهٔ نزدیک به رانندگی واقعی", "مناسب مسابقات زمانی و رکوردگیری",
        "یادگیری اصول کنترل خودرو در شرایط ایمن"],
      howto: ["روی صندلی بنشینید و فرمان و پدال را تنظیم کنید.", "مسیر یا خودرو را انتخاب کنید.", "برای رقابت دونفره، نوبت‌ها را با مسئول هماهنگ کنید."],
      tips: ["برای مقایسهٔ رکوردها، مسیر و ماشین یکسان انتخاب کنید.", "برای مسابقهٔ دوستانه، هر نفر سه دور زمان‌گیری کند."]},
    trampoline: {title: "ترامپولین", tone: "#a21caf",
      tagline: "پرش، تعادل و انرژی؛ بازی حرکتی محبوب بچه‌ها",
      about: "ترامپولین یک فعالیت حرکتی شاد و پرانرژی است که تعادل، هماهنگی و عضلات پا را تقویت می‌کند. برای تخلیهٔ انرژی بچه‌ها و برنامه‌های جشن تولد گزینهٔ بسیار مناسبی است.",
      specs: [["نوع", "بازی حرکتی"], ["تعداد نفر", "۱ نفر در هر نوبت"],
        ["مدت پیشنهادی", "۱۰ تا ۱۵ دقیقه برای هر نفر"], ["مناسب برای", "کودک و نوجوان"]],
      benefits: ["تقویت تعادل و هماهنگی بدن", "تخلیهٔ انرژی و افزایش شادی گروهی", "مناسب برنامه‌های تولد و اردو"],
      howto: ["کفش و اشیای تیز را دربیاورید.", "در هر نوبت یک نفر روی ترامپولین بپرد.", "برای ایمنی، از حرکات خطرناک و پرش بیش از حد خودداری کنید."],
      tips: ["همیشه با جوراب یا کفش ورزشی و بدون جواهرات استفاده شود.",
        "برای ایمنی، هر نوبت فقط یک نفر روی ترامپولین باشد."]},
    foosball: {title: "فوتبال دستی", tone: "#b45309",
      tagline: "رقابت سریع دو یا چهار نفره روی میز",
      about: "فوتبال دستی بازی تیمی و سریعی است که روی میز انجام می‌شود. هر بازیکن با میله‌های خود توپ را کنترل می‌کند. مناسب رقابت‌های کوتاه، دورهمی گروهی و مسابقات دو به دو.",
      specs: [["تعداد بازیکن", "۲ یا ۴ نفر"], ["مدت هر بازی", "۵ تا ۱۰ دقیقه"],
        ["نوع", "بازی تیمی رومیزی"], ["مناسب برای", "نوجوان و بزرگسال"]],
      benefits: ["رقابت سریع و هیجانی", "تقویت واکنش و هماهنگی چشم و دست", "مناسب مسابقات حذفی کوتاه"],
      howto: ["میز را آماده کنید و توپ را از سوراخ کنار میز وارد کنید.", "هر تیم دو یا چهار میله را کنترل می‌کند.", "با دسته‌ها توپ را به سمت دروازهٔ حریف بزنید."],
      tips: ["قبل از شروع، تعداد گل مسابقه را مشخص کنید (مثلاً ۵ گل).",
        "برای رقابت چهارنفره، کنار هر میله یک نفر بایستد."]},
    airhockey: {title: "ایرهاکی", tone: "#0369a1",
      tagline: "بازی سریع و پرصدا روی میز هوا؛ واکنش شما تعیین‌کننده است",
      about: "ایرهاکی با میز هوا و پوک سبک، بازی سریعی می‌سازد که روی سرعت واکنش و دقت تمرکز دارد. برای بازی‌های دو نفرهٔ کوتاه و پرهیجان انتخاب عالی‌ای است.",
      specs: [["تعداد بازیکن", "۲ نفر"], ["مدت هر بازی", "۵ تا ۱۰ دقیقه"],
        ["نوع", "بازی رقابتی سریع"], ["مناسب برای", "نوجوان و بزرگسال"]],
      benefits: ["افزایش سرعت واکنش", "رقابت کوتاه و پرنشاط", "مناسب مسابقات سریع بین دوستان"],
      howto: ["دسته‌ها را بردارید و پاکت را روی میز قرار دهید.", "هر بازیکن یک دروازه را دفاع می‌کند.", "توپ را با دسته به سمت دروازهٔ حریف بزنید."],
      tips: ["مالک میز را محکم بگیرید و مچ را شل نگه دارید.",
        "برای مسابقه، تعداد گل هدف را از قبل تعیین کنید."]},
    tennis: {title: "تنیس روی میز", tone: "#4d7c0f",
      tagline: "پینگ‌پنگ؛ ورزش سبک و رقابتی برای دو یا چهار نفر",
      about: "تنیس روی میز یکی از محبوب‌ترین بازی‌های مرکز است. نسخهٔ عادی برای بازی تفریحی و نسخهٔ حرفه‌ای با راکت و میز مسابقه‌ای برای بازیکنان جدی‌تر آماده است. بازی دو نفره (انفرادی) یا چهار نفره (دوبل) انجام می‌شود.",
      specs: [["حالت‌ها", "عادی (تفریحی) و حرفه‌ای (مسابقه‌ای)"], ["تعداد بازیکن", "۲ یا ۴ نفر"],
        ["هر ست", "تا ۱۱ امتیاز"], ["مناسب برای", "کودک، نوجوان و بزرگسال"]],
      benefits: ["افزایش تمرکز، سرعت واکنش و تحرک", "مناسب همهٔ سنین", "امکان برگزاری مسابقهٔ حذفی"],
      howto: ["راکت و توپ را از مسئول بگیرید.", "برای بازی دونفره، دو طرف میز بایستید.", "امتیازها را تا عدد توافقی (مثلاً ۱۱) بشمارید."],
      tips: ["حالت حرفه‌ای را برای بازی جدی و راکت استاندارد انتخاب کنید.",
        "برای دوبل، توپ را به‌نوبت بین هم‌تیمی‌ها بزنید."]},
    billiards: {title: "بیلیارد", tone: "#047857",
      tagline: "دقت، تمرکز و آرامش؛ بازی میز سبز",
      about: "بیلیارد بازی دقت و تمرکز است؛ توپ‌ها را با چوب به سمت هدف می‌فرستید. برای جمع‌های آرام، رقابت دوستانه و تمرین تمرکز گزینهٔ خوبی است.",
      specs: [["تعداد بازیکن", "۲ نفر (یا ۴ نفر تیمی)"], ["نوع", "بازی دقت و تمرکز"],
        ["مدت هر دست", "۱۵ تا ۳۰ دقیقه"], ["مناسب برای", "نوجوان و بزرگسال"]],
      benefits: ["تقویت تمرکز و صبر", "بازی آرام و کم‌هیاهو برای گفت‌وگو",
        "مناسب رقابت دوستانهٔ طولانی"],
      howto: ["چوب و توپ‌ها را آماده کنید و توپ‌ها را مثلثی بچینید.", "توپ سفید را با چوب به سمت توپ‌های رنگی بزنید.", "برای شروع، قوانین سادهٔ ۸ توپ یا ۹ توپ را انتخاب کنید."],
      tips: ["قبل از ضربه، مسیر توپ را کامل ببینید.", "برای بازی تیمی، نوبت‌ها را از قبل تعیین کنید."]},
    darts: {title: "دارت", tone: "#be123c",
      tagline: "هدف‌گیری دقیق و امتیازشماری سریع",
      about: "دارت بازی هدف‌گیری است که با پرتاب‌های دقیق به سمت صفحهٔ امتیاز انجام می‌شود. بازی سریع، ساده و مناسب رقابت‌های کوتاه بین دوستان است.",
      specs: [["تعداد بازیکن", "۱ تا ۴ نفر"], ["نوع", "هدف‌گیری و امتیازشماری"],
        ["مناسب برای", "نوجوان و بزرگسال"]],
      benefits: ["افزایش دقت و تمرکز", "بازی سریع و کم‌جا", "مناسب مسابقهٔ امتیازی کوتاه"],
      howto: ["دارت‌ها را از مسئول بگیرید و از خط پرتاب بایستید.", "هر بازیکن سه دارت پرتاب می‌کند.", "امتیازها را از روی تخته بشمارید و نوبت را عوض کنید."],
      tips: ["قبل از پرتاب، خط پرتاب را رعایت کنید.", "برای مسابقه، مجموع امتیاز هدف را مشخص کنید."]},
    mafia: {title: "مافیا و بازی‌های گروهی", tone: "#3f4a5a",
      tagline: "بازی نقش‌محور گروهی؛ گفت‌وگو، استدلال و حدس",
      about: "مافیا بازی گروهی نقش‌محور است که در آن بازیکنان با گفت‌وگو و استدلال باید هم‌تیمی‌های پنهان را پیدا کنند. این بازی پرطرفدارترین گزینهٔ دورهمی‌های بزرگ است و گردانندهٔ حرفه‌ای مرکز آن را هدایت می‌کند.",
      specs: [["تعداد بازیکن", "۶ تا ۱۵ نفر"], ["مدت هر دور", "۳۰ تا ۶۰ دقیقه"],
        ["نیازمندی", "گرداننده (از طرف مرکز)"], ["مناسب برای", "نوجوان و بزرگسال"]],
      benefits: ["تقویت مهارت گفت‌وگو، استدلال و اعتماد گروهی", "مناسب جمع‌های بزرگ و اردوها",
        "بدون نیاز به تجهیزات؛ فضای مرکز کافی است"],
      howto: ["تعداد بازیکنان و نقش‌ها را مشخص کنید.", "کارت نقش‌ها را پخش کنید و گردانندهٔ بازی را انتخاب کنید.", "بازی را با توضیح قوانین توسط گرداننده شروع کنید."],
      tips: ["برای شروع، مافیا با تعداد ۸ تا ۱۲ نفر از همه شادتر است.",
        "گردانندهٔ مرکز قوانین را قبل از شروع توضیح می‌دهد."]},
    vr: {title: "واقعیت مجازی", tone: "#0e7490",
      tagline: "دنیای مجازی با هدست؛ تجربه‌ای متفاوت از بازی",
      about: "با هدست واقعیت مجازی، خودتان داخل بازی قرار می‌گیرید. تصویر سه‌بعدی و حرکت سر، تجربهٔ غوطه‌وری می‌سازد که با بازی‌های معمولی قابل مقایسه نیست.",
      specs: [["تجهیزات", "هدست و دستهٔ مخصوص"], ["تعداد نفر", "۱ نفر در هر نوبت"],
        ["مدت پیشنهادی", "۱۰ تا ۲۰ دقیقه"], ["مناسب برای", "نوجوان و بزرگسال"]],
      benefits: ["تجربهٔ کاملاً متفاوت و به‌یادماندنی", "مناسب جشن تولد و برنامه‌های ویژه",
        "قابل استفاده برای آموزش و شبیه‌سازی"],
      howto: ["هدست را روی سر قرار دهید و بندها را محکم کنید.", "دسته‌ها را در دست بگیرید و بازی را انتخاب کنید.", "برای جلوگیری از سرگیجه، جلسه‌های کوتاه ۱۰ تا ۱۵ دقیقه‌ای بازی کنید."],
      tips: ["برای ایمنی، فضای خالی اطراف بازیکن لازم است.",
        "کسانی که سرگیجه می‌گیرند، از نوبت‌های کوتاه شروع کنند."]},
    pc: {title: "رایانهٔ بازی", tone: "#1d4ed8",
      tagline: "بازی رایانه‌ای روی سیستم قدرتمند",
      about: "رایانهٔ بازی مرکز برای بازی‌های آنلاین و رقابتی آماده است. مناسب کسانی که با صفحه‌کلید و ماوس راحت‌ترند یا می‌خواهند بازی‌های تیمی آنلاین انجام دهند.",
      specs: [["تجهیزات", "سیستم بازی، مانیتور، صفحه‌کلید و ماوس"], ["تعداد نفر", "۱ نفر در هر سیستم"],
        ["مناسب برای", "نوجوان و بزرگسال"]],
      benefits: ["بازی‌های آنلاین و رقابتی", "امکان تمرین و مسابقهٔ تیمی", "دقت بالا با ماوس"],
      howto: ["کیبورد و ماوس را آماده کنید.", "بازی دلخواه را از میان بازی‌های نصب‌شده انتخاب کنید.", "برای بازی دونفره، دستهٔ دوم را وصل کنید."],
      tips: ["برای بازی گروهی آنلاین، چند سیستم را هم‌زمان رزرو کنید.", "هدست صوتی برای هماهنگی تیمی مفید است."]},
    board: {title: "بازی‌های فکری رومیزی", tone: "#c2410c",
      tagline: "شطرنج، ریسک، کاتان و ده‌ها بازی رومیزی",
      about: "مجموعهٔ بازی‌های فکری و رومیزی مرکز شامل شطرنج، ریسک، کاتان و ده‌ها عنوان دیگر است. این بازی‌ها ذهن را درگیر می‌کنند، بدون صفحه و نمایشگر و مناسب دورهمی‌های آرام و طولانی هستند.",
      specs: [["تنوع", "بیش از ۵۰ عنوان بازی"], ["تعداد بازیکن", "۲ تا ۶ نفر بر اساس بازی"],
        ["مدت هر دست", "۲۰ تا ۹۰ دقیقه"], ["مناسب برای", "کودک، نوجوان و بزرگسال"]],
      benefits: ["تقویت تفکر راهبردی و حل مسئله", "بدون نیاز به نمایشگر؛ مناسب گفت‌وگوی گروهی",
        "امکان آموزش قواعد بازی توسط راهنمای مرکز"],
      howto: ["بازی رومیزی دلخواه را از قفسه انتخاب کنید.", "جعبه را باز کنید و قطعات را روی میز بچینید.", "قوانین بازی را از برگهٔ راهنمای داخل جعبه بخوانید یا از مسئول بپرسید."],
      tips: ["برای شروع، بازی با قواعد ساده‌تر را انتخاب کنید.", "راهنمای مرکز قواعد بازی را آموزش می‌دهد."]},
    chess: {title: "شطرنج", tone: "#475569",
      tagline: "بازی فکری کلاسیک؛ تمرکز، نقشه و بردباری",
      about: "شطرنج بازی فکری کلاسیک است که در آن هر حرکت نیاز به نقشه و محاسبه دارد. مرکز میزهای شطرنج و امکان برگزاری مسابقهٔ دوستانه را فراهم می‌کند.",
      specs: [["تعداد بازیکن", "۲ نفر"], ["مدت هر بازی", "۱۰ تا ۶۰ دقیقه"],
        ["ساعت شطرنج", "بر اساس توافق"], ["مناسب برای", "کودک، نوجوان و بزرگسال"]],
      benefits: ["تقویت تمرکز و حافظه", "آموزش گام‌به‌گام برای شروع‌کنندگان",
        "مناسب مسابقات دوره‌ای"],
      howto: ["مهره‌ها را در جای خود بچینید؛ سفید و سیاه.", "سفید شروع می‌کند؛ هر حرکت را نوبتی انجام دهید.", "برای بازی رسمی، ساعت شطرنج را تنظیم کنید."],
      tips: ["برای بازی رسمی، ساعت شطرنج را تنظیم کنید.", "شروع‌کنندگان از آموزش پایهٔ مرکز استفاده کنند."]}
  };
  const MENU = {
    "قهوه تک": {title: "قهوه تک", tone: "#5c4028",
      tagline: "یک شات اسپرسوی خالص؛ تلخ، پرعطر و پرانرژی",
      about: "قهوهٔ تک یک شات اسپرسوی خالص است که بدون شیر و افزودنی سرو می‌شود. عطر تازهٔ قهوه و کرمای روی آن نشانهٔ عصاره‌گیری درست است و برای کسانی مناسب است که طعم اصیل و پررنگ قهوه را دوست دارند.",
      specs: [["ترکیبات", "یک شات اسپرسو (حدود ۹ گرم قهوه)"], ["حجم", "حدود ۳۰ میلی‌لیتر"],
        ["دما", "گرم"], ["زمان آماده‌سازی", "حدود ۱ تا ۲ دقیقه"], ["شدت کافئین", "زیاد"]],
      benefits: ["طعم خالص و پررنگ قهوه", "بدون شیر و شکر؛ مناسب رژیم کم‌کالری", "سریع و مناسب شروع روز"],
      howto: ["دانه‌های قهوه را تازه و در حد اسپرسو آسیاب کنید.", "قهوه را یکنواخت در پرتافیلتر بریزید و تمپر کنید.",
        "یک شات اسپرسو با فشار مناسب بگیرید.", "بلافاصله در فنجان کوچک گرم سرو کنید."],
      serve: "در فنجان کوچک و گرم سرو می‌شود؛ در صورت تمایل همراه با یک تکه شکلات تلخ یا خرما."},
    "قهوه دوبل": {title: "قهوه دوبل", tone: "#4a3324",
      tagline: "دو شات اسپرسو؛ قوی‌تر و پرمایه‌تر برای روزهای پرکار",
      about: "قهوهٔ دوبل دو شات اسپرسو در یک فنجان است؛ غلیظ‌تر و کافئین‌دارتر از قهوهٔ تک. برای کسانی مناسب است که به قهوهٔ قوی نیاز دارند یا نوشیدنی‌های شیری مثل لته و موکا را با پایهٔ دوبل دوست دارند.",
      specs: [["ترکیبات", "دو شات اسپرسو (حدود ۱۸ گرم قهوه)"], ["حجم", "حدود ۶۰ میلی‌لیتر"],
        ["دما", "گرم"], ["زمان آماده‌سازی", "حدود ۲ دقیقه"], ["شدت کافئین", "خیلی زیاد"]],
      benefits: ["بیداری و تمرکز بیشتر", "طعم غلیظ و پرمایه", "مناسب قبل از مطالعه یا کار طولانی"],
      howto: ["دانهٔ قهوه را تازه آسیاب کنید.", "دو شات اسپرسو را پشت سر هم بگیرید.",
        "فنجان را از قبل گرم کنید تا طعم حفظ شود.", "بدون شیر یا با کمی شکر سرو کنید."],
      serve: "در فنجان کوچک سرو می‌شود؛ بهتر است عصر و شب مصرف نشود تا خواب مختل نشود."},
    "کاپوچینو کلاسیک": {title: "کاپوچینو کلاسیک", tone: "#8a5a34",
      tagline: "تعادل کلاسیک اسپرسو، شیر گرم و کف شیر",
      about: "کاپوچینو کلاسیک یکی از محبوب‌ترین نوشیدنی‌های قهوه است؛ ترکیبی متعادل از اسپرسو، شیر گرم و لایه‌ای از کف شیر. غلظت قهوه و ملایمت شیر در آن هم‌زمان حس می‌شود.",
      specs: [["ترکیبات", "یک شات اسپرسو + شیر گرم + کف شیر"], ["حجم", "حدود ۱۵۰ تا ۱۸۰ میلی‌لیتر"],
        ["دما", "گرم"], ["زمان آماده‌سازی", "حدود ۳ دقیقه"], ["شدت کافئین", "متوسط"]],
      benefits: ["طعمی متعادل و ملایم", "حجم مناسب برای عصرانه", "قابل تنظیم بودن مقدار شیر"],
      howto: ["اسپرسو را در فنجان بریزید.", "شیر را تا حدود ۶۵ درجه گرم و کف‌دار کنید.",
        "شیر را آرام در فنجان بریزید تا لایه‌ها جدا بماند.", "روی آن کمی پودر کاکائو یا دارچین بپاشید."],
      serve: "در فنجان متوسط و گرم سرو می‌شود؛ معمولاً همراه با کیک و دسر."},
    "کاپوچینو پودری": {title: "کاپوچینو پودری", tone: "#8a5a34",
      tagline: "کاپوچینوی آماده با پودر مخصوص؛ سریع و خوش‌طعم",
      about: "کاپوچینو پودری از پودر آمادهٔ کاپوچینو (شیرخشک، قهوهٔ فوری و شکر) تهیه می‌شود و در چند لحظه با آب گرم آماده می‌شود. طعمی ملایم و شیرین دارد و گزینه‌ای سریع برای عصرانه است.",
      specs: [["ترکیبات", "پودر کاپوچینو (شیرخشک، قهوهٔ فوری، شکر) + آب گرم"], ["حجم", "حدود ۱۸۰ میلی‌لیتر"],
        ["دما", "گرم"], ["زمان آماده‌سازی", "حدود ۱ دقیقه"], ["شدت کافئین", "متوسط"]],
      benefits: ["آماده‌سازی در یک دقیقه", "طعم شیرین و ملایم", "مناسب پذیرایی سریع"],
      howto: ["دو قاشق پودر کاپوچینو را در فنجان بریزید.", "آب گرم (نه جوش) را اضافه کنید.",
        "خوب هم بزنید تا کف ایجاد شود.", "در صورت تمایل روی آن دارچین بپاشید."],
      serve: "در فنجان متوسط سرو می‌شود؛ همراه با بیسکویت یا کیک مناسب است."},
    "لته": {title: "لته", tone: "#a0714a",
      tagline: "شیر فراوان و قهوهٔ ملایم؛ انتخابی نرم و دلچسب",
      about: "لته از اسپرسو و شیر بخارپز شده تهیه می‌شود و سهم شیر در آن بیشتر از کاپوچینو است. طعم ملایم و حجم بیشتر، آن را برای کسانی که قهوهٔ غلیظ دوست ندارند مناسب می‌کند.",
      specs: [["ترکیبات", "یک شات اسپرسو + شیر بخارپز"], ["حجم", "حدود ۲۴۰ میلی‌لیتر"],
        ["دما", "گرم"], ["زمان آماده‌سازی", "حدود ۳ دقیقه"], ["شدت کافئین", "کم تا متوسط"]],
      benefits: ["طعم نرم و ملایم", "حجم بیشتر و دلچسب‌تر", "مناسب کسانی که قهوهٔ تلخ نمی‌خواهند"],
      howto: ["اسپرسو را در لیوان بلند آماده کنید.", "شیر را گرم و کمی کف‌دار کنید.",
        "شیر را از کنار لیوان بریزید تا لایهٔ قهوه بالا بیاید.", "در صورت تمایل، روی آن نقش ساده بکشید."],
      serve: "در لیوان بلند سرو می‌شود؛ همراه با شکلات تلخ یا بیسکویت عالی است."},
    "موکا": {title: "موکا", tone: "#4d3426",
      tagline: "قهوه و شکلات در یک فنجان؛ لذیذ و پرانرژی",
      about: "موکا ترکیبی از اسپرسو، شکلات و شیر گرم است. طعم قهوه در آن با شکلات تلطیف می‌شود و نوشیدنی‌ای دلچسب و کمی شیرین به وجود می‌آورد. برای کسانی مناسب است که هم طعم قهوه و هم شکلات را دوست دارند.",
      specs: [["ترکیبات", "اسپرسو + شکلات + شیر"], ["حجم", "حدود ۲۴۰ میلی‌لیتر"],
        ["دما", "گرم"], ["زمان آماده‌سازی", "حدود ۴ دقیقه"], ["شدت کافئین", "متوسط تا زیاد"]],
      benefits: ["طعم هم‌زمان قهوه و شکلات", "پرانرژی و دلچسب", "محبوب در سروهای کافه‌ای"],
      howto: ["شکلات را در فنجان آماده کنید.", "یک شات اسپرسو روی آن بریزید.",
        "شیر گرم و کمی کف‌دار اضافه کنید.", "در صورت تمایل روی آن کاکائو بپاشید."],
      serve: "در فنجان متوسط سرو می‌شود؛ معمولاً با خامه یا کف شیر تزئین می‌شود."},
    "ماکیاتو": {title: "ماکیاتو", tone: "#7c4a2d",
      tagline: "اسپرسوی قوی با لایه‌ای نازک از کف شیر",
      about: "ماکیاتو در اصل اسپرسو با نشانه‌ای از شیر است. غلظت قهوه در آن حفظ می‌شود و کف شیر فقط طعم را کمی نرم می‌کند. برای کسانی مناسب است که قهوهٔ پررنگ و بدون شیر زیاد دوست دارند.",
      specs: [["ترکیبات", "یک شات اسپرسو + یک قاشق کف شیر"], ["حجم", "حدود ۳۰ تا ۶۰ میلی‌لیتر"],
        ["دما", "گرم"], ["زمان آماده‌سازی", "حدود ۲ دقیقه"], ["شدت کافئین", "زیاد"]],
      benefits: ["قهوهٔ پررنگ با طعم قوی", "شیر بسیار کم؛ مناسب رژیم کم‌چربی", "سریع و مناسب شروع روز"],
      howto: ["دانهٔ قهوه را تازه آسیاب کنید.", "یک شات اسپرسو با فشار مناسب بگیرید.",
        "شیر را فقط تا حد کف‌کردن بخارپز کنید، نه بیشتر.", "یک قاشق کف شیر را روی اسپرسو بریزید و بی‌هم‌زدن سرو کنید."],
      serve: "در فنجان کوچک و گرم سرو می‌شود؛ بدون هم‌زدن نوشیده شود تا لایهٔ کف حفظ شود."},
    "آیس چاکلت": {title: "آیس چاکلت", tone: "#2f6b7a",
      tagline: "شکلات سرد و خنک با شیر و یخ؛ محبوب بچه‌ها و بزرگ‌ترها",
      about: "آیس چاکلت نوشیدنی سرد و شیرینی است که با شیر، کاکائو و یخ تهیه می‌شود. نسخهٔ خنک هات چاکلت است و در روزهای گرم انتخاب دلچسبی برای بچه‌ها و بزرگ‌ترهاست.",
      specs: [["ترکیبات", "شیر، کاکائو، یخ"], ["حجم", "حدود ۳۰۰ میلی‌لیتر"],
        ["دما", "سرد"], ["زمان آماده‌سازی", "حدود ۳ دقیقه"], ["کافئین", "خیلی کم"]],
      benefits: ["خنک و نشاط‌آور", "بدون کافئین زیاد؛ مناسب کودکان", "طعم شکلاتی دلچسب"],
      howto: ["کاکائو را در کمی شیر گرم حل کنید.", "شیر سرد را اضافه کنید.",
        "لیوان را تا نیمه با یخ پر کنید و مخلوط را بریزید.", "هم بزنید و با نی سرو کنید."],
      serve: "در لیوان بلند و سرد سرو می‌شود؛ با خامه یا پودر کاکائو تزئین می‌شود."},
    "آیس موکا": {title: "آیس موکا", tone: "#4d3426",
      tagline: "موکای سرد با قهوه، شکلات و یخ؛ خنک و پرانرژی",
      about: "آیس موکا نسخهٔ سرد موکاست؛ ترکیبی از اسپرسو، شکلات و شیر سرد روی یخ. هم طعم قهوه را دارد و هم شکلات، و برای بعدازظهرهای گرم انتخابی پرانرژی است.",
      specs: [["ترکیبات", "اسپرسو + شکلات + شیر سرد + یخ"], ["حجم", "حدود ۳۰۰ میلی‌لیتر"],
        ["دما", "سرد"], ["زمان آماده‌سازی", "حدود ۴ دقیقه"], ["شدت کافئین", "متوسط تا زیاد"]],
      benefits: ["خنک و پرانرژی", "طعم هم‌زمان قهوه و شکلات", "مناسب فصل گرم"],
      howto: ["شکلات را در اسپرسو حل کنید.", "شیر سرد را اضافه کنید.",
        "لیوان را با یخ پر کنید و مخلوط را بریزید.", "روی آن کمی خامه یا پودر کاکائو بگذارید."],
      serve: "در لیوان بلند سرو می‌شود؛ با نی و خامه تزئین می‌شود."},
    "آیس ماکیاتو": {title: "آیس ماکیاتو", tone: "#7c4a2d",
      tagline: "اسپرسو و شیر سرد روی یخ؛ سبک و خنک",
      about: "آیس ماکیاتو ترکیبی از اسپرسو و شیر سرد روی یخ است. سهم شیر در آن کم است و طعم قهوه غالب می‌ماند؛ برای کسانی مناسب است که قهوهٔ خنک و نه‌چندان شیرین دوست دارند.",
      specs: [["ترکیبات", "اسپرسو + شیر سرد + یخ"], ["حجم", "حدود ۲۵۰ میلی‌لیتر"],
        ["دما", "سرد"], ["زمان آماده‌سازی", "حدود ۳ دقیقه"], ["شدت کافئین", "زیاد"]],
      benefits: ["قهوهٔ خنک با طعم پررنگ", "شیر کم و سبک", "مناسب روزهای گرم"],
      howto: ["لیوان را با یخ پر کنید.", "شیر سرد را روی یخ بریزید.",
        "اسپرسوی تازه را آرام روی شیر بریزید.", "بدون هم‌زدن سرو کنید تا لایه‌ها دیده شود."],
      serve: "در لیوان بلند سرد سرو می‌شود؛ بدون هم‌زدن نوشیده شود."},
    "آیس لته": {title: "آیس لته", tone: "#a0714a",
      tagline: "لاتهٔ سرد با شیر فراوان و یخ؛ نرم و دلچسب",
      about: "آیس لته نسخهٔ سرد لته است؛ اسپرسو با شیر سرد فراوان و یخ. طعم ملایم و حجم بیشتر آن را برای کسانی که قهوهٔ غلیظ دوست ندارند مناسب می‌کند.",
      specs: [["ترکیبات", "اسپرسو + شیر سرد + یخ"], ["حجم", "حدود ۳۰۰ میلی‌لیتر"],
        ["دما", "سرد"], ["زمان آماده‌سازی", "حدود ۳ دقیقه"], ["شدت کافئین", "کم تا متوسط"]],
      benefits: ["طعم نرم و ملایم", "خنک و دلچسب", "مناسب کسانی که قهوهٔ تلخ نمی‌خواهند"],
      howto: ["لیوان بلند را با یخ پر کنید.", "شیر سرد را تا حدود دو سوم لیوان بریزید.",
        "اسپرسو را روی آن اضافه کنید.", "در صورت تمایل شربت وانیل یا کارامل بیفزایید."],
      serve: "در لیوان بلند سرو می‌شود؛ با نی و نقش سادهٔ شیر تزئین می‌شود."},
    "موهیتو": {title: "موهیتو", tone: "#2f7a5a",
      tagline: "نعناع تازه، لیمو و یخ؛ خنک و نشاط‌آور",
      about: "موهیتو نوشیدنی خنک و بی‌کافئینی است که با نعناع تازه، لیمو و یخ تهیه می‌شود. عطر نعناع و ترشی لیمو آن را برای روزهای گرم و بعد از بازی یا مطالعه دلچسب می‌کند.",
      specs: [["ترکیبات", "نعناع تازه، لیمو، سودا، یخ"], ["حجم", "حدود ۳۰۰ میلی‌لیتر"],
        ["دما", "سرد"], ["زمان آماده‌سازی", "حدود ۳ دقیقه"], ["کافئین", "بدون کافئین"]],
      benefits: ["بدون کافئین و خنک", "تازه‌کننده و نشاط‌آور", "مناسب بعد از فعالیت و بازی"],
      howto: ["برگ‌های نعناع را با کمی شربت در لیوان بکوبید.", "آب‌لیمو و تکه‌های لیمو را اضافه کنید.",
        "لیوان را با یخ پر کنید.", "سودا را آرام بریزید و هم بزنید."],
      serve: "در لیوان بلند سرو می‌شود؛ با شاخهٔ نعناع و برش لیمو تزئین می‌شود."},
    "لیموناد": {title: "لیموناد", tone: "#b58a1e",
      tagline: "لیموی تازه و یخ؛ ترش، شیرین و خنک",
      about: "لیموناد نوشیدنی سرد و بی‌کافئینی است که با آب‌لیموی تازه، شربت و یخ تهیه می‌شود. طعم ترش و شیرین آن برای رفع تشنگی در روزهای گرم عالی است.",
      specs: [["ترکیبات", "آب‌لیموی تازه، شربت، آب، یخ"], ["حجم", "حدود ۳۰۰ میلی‌لیتر"],
        ["دما", "سرد"], ["زمان آماده‌سازی", "حدود ۲ دقیقه"], ["کافئین", "بدون کافئین"]],
      benefits: ["رفع تشنگی و خنک‌کننده", "بدون کافئین؛ مناسب کودکان", "سرشار از ویتامین C"],
      howto: ["آب‌لیموی تازه را بگیرید.", "شربت را با آب سرد مخلوط کنید.",
        "آب‌لیمو را اضافه کنید و هم بزنید.", "روی یخ سرو کنید."],
      serve: "در لیوان بلند سرد سرو می‌شود؛ با برش لیمو تزئین می‌شود."},
    "اسموتی لواشک": {title: "اسموتی لواشک", tone: "#8a3a4a",
      tagline: "اسموتی سرد با طعم ترش‌وشیرین لواشک؛ خاص و خوش‌طعم",
      about: "اسموتی لواشک نوشیدنی سرد و غلیظی است که با لواشک، شیر یا ماست و یخ تهیه می‌شود. طعم ترش‌وشیرین لواشک به آن شخصیتی متفاوت و ایرانی می‌دهد و میان‌وعده‌ای مقوی است.",
      specs: [["ترکیبات", "لواشک، شیر یا ماست، یخ"], ["حجم", "حدود ۳۰۰ میلی‌لیتر"],
        ["دما", "سرد"], ["زمان آماده‌سازی", "حدود ۴ دقیقه"], ["کافئین", "بدون کافئین"]],
      benefits: ["طعم ایرانی و متفاوت", "مقوی و سیرکننده", "بدون کافئین"],
      howto: ["لواشک را در کمی آب گرم حل کنید.", "شیر یا ماست و یخ را اضافه کنید.",
        "همه را در مخلوط‌کن یکدست کنید.", "در لیوان سرد سرو کنید."],
      serve: "در لیوان بلند سرو می‌شود؛ بهترین زمان مصرف، میان‌وعده است."},
    "چای دمی": {title: "چای دمی", tone: "#8a6a3a",
      tagline: "چای سیاه دم‌کردهٔ تازه؛ ساده و آرام‌بخش",
      about: "چای دمی از برگ‌های چای سیاه با آب جوش تازه دم می‌شود. نوشیدنی گرم و ساده‌ای است که همراه با قند، خرما یا شیرینی در هر ساعت از روز دلچسب است.",
      specs: [["ترکیبات", "برگ چای سیاه + آب جوش"], ["حجم", "حدود ۲۰۰ میلی‌لیتر"],
        ["دما", "گرم"], ["زمان آماده‌سازی", "حدود ۵ دقیقه"], ["کافئین", "متوسط"]],
      benefits: ["ساده و اقتصادی", "آرام‌بخش و مناسب دورهمی", "قابل سرو با قند، خرما یا هل"],
      howto: ["چای را در قوری بریزید.", "آب جوش تازه اضافه کنید.",
        "بگذارید ۵ دقیقه آرام دم بکشد.", "در استکان بریزید و در صورت تمایل با هل یا دارچین سرو کنید."],
      serve: "در استکان یا فنجان سرو می‌شود؛ همراه با قند، خرما یا شیرینی."},
    "چای ماسالا": {title: "چای ماسالا", tone: "#8a4a2a",
      tagline: "چای شیر و ادویه‌های هندی؛ معطر و گرم",
      about: "چای ماسالا ترکیبی از چای پررنگ، شیر و ادویه‌هایی مانند هل، دارچین، زنجبیل و میخک است. نوشیدنی گرم و معطری که در روزهای سرد حس آرامش و گرمی می‌دهد.",
      specs: [["ترکیبات", "چای، شیر، هل، دارچین، زنجبیل، میخک"], ["حجم", "حدود ۲۰۰ میلی‌لیتر"],
        ["دما", "گرم"], ["زمان آماده‌سازی", "حدود ۵ دقیقه"], ["کافئین", "متوسط"]],
      benefits: ["معطر و گرم‌کننده", "طعمی متفاوت و خاص", "مناسب فصل سرد"],
      howto: ["چای و ادویه‌ها را با هم دم کنید.", "شیر را جدا گرم کنید.",
        "چای و شیر را با نسبت دلخواه ترکیب کنید.", "در صورت تمایل کمی شکر یا عسل اضافه کنید."],
      serve: "در استکان یا فنجان متوسط سرو می‌شود؛ همراه با خرما و شیرینی."},
    "دمنوش‌های آرامش": {title: "دمنوش‌های آرامش", tone: "#6a7a4a",
      tagline: "دمنوش گیاهی آرام‌بخش؛ بدون کافئین و مناسب شب",
      about: "دمنوش‌های آرامش ترکیبی از گیاهان معطر مانند بابونه، به‌لیمو و گل‌گاوزبان است که آرام‌بخش و خواب‌آور طبیعی‌اند. بدون کافئین است و برای پایان روز و آرام‌کردن اعصاب مناسب است.",
      specs: [["ترکیبات", "بابونه، به‌لیمو، گل‌گاوزبان و گیاهان معطر"], ["حجم", "حدود ۲۰۰ میلی‌لیتر"],
        ["دما", "گرم"], ["زمان آماده‌سازی", "حدود ۵ دقیقه"], ["کافئین", "بدون کافئین"]],
      benefits: ["آرام‌بخش و کمک‌کننده به خواب", "بدون کافئین", "گیاهی و طبیعی"],
      howto: ["گیاهان را در قوری یا فنجان بریزید.", "آب جوش تازه اضافه کنید.",
        "بگذارید ۵ تا ۷ دقیقه دم بکشد.", "در صورت تمایل با کمی عسل سرو کنید."],
      serve: "در فنجان یا قوری سرو می‌شود؛ بهترین زمان مصرف، عصر و قبل از خواب است."},
    "شیک موز و گردو": {title: "شیک موز و گردو", tone: "#8a6a2e",
      tagline: "شیک مغذی با موز و گردو؛ سیرکننده و پرانرژی",
      about: "شیک موز و گردو نوشیدنی سرد و مقوی است که با موز، گردو و شیر تهیه می‌شود. ترکیب موز و گردو آن را سیرکننده و پرانرژی می‌کند و میان‌وعده‌ای عالی برای بچه‌ها و بزرگ‌ترهاست.",
      specs: [["ترکیبات", "موز، گردو، شیر، یخ"], ["حجم", "حدود ۳۰۰ میلی‌لیتر"],
        ["دما", "سرد"], ["زمان آماده‌سازی", "حدود ۴ دقیقه"], ["کافئین", "بدون کافئین"]],
      benefits: ["مقوی و سیرکننده", "منبع انرژی و امگا ۳", "بدون کافئین؛ مناسب کودکان"],
      howto: ["موز و گردو را در مخلوط‌کن بریزید.", "شیر را اضافه کنید.",
        "تا یکدست شدن مخلوط کنید.", "روی یخ سرو کنید."],
      serve: "در لیوان بلند سرو می‌شود؛ بهترین زمان مصرف، میان‌وعده است."},
    "شیک بیسکویت": {title: "شیک بیسکویت", tone: "#8a6a4a",
      tagline: "شیک خامه‌ای با بیسکویت؛ شیرین و دلچسب",
      about: "شیک بیسکویت نوشیدنی سرد و شیرینی است که با بیسکویت، شیر و بستنی یا خامه تهیه می‌شود. طعم کاراملی بیسکویت آن را محبوب بچه‌ها و عاشقان دسر کرده است.",
      specs: [["ترکیبات", "بیسکویت، شیر، بستنی وانیلی یا خامه"], ["حجم", "حدود ۳۰۰ میلی‌لیتر"],
        ["دما", "سرد"], ["زمان آماده‌سازی", "حدود ۴ دقیقه"], ["کافئین", "بدون کافئین"]],
      benefits: ["طعم شیرین و دلچسب", "مناسب دسر بعد از غذا", "محبوب کودکان"],
      howto: ["بیسکویت‌ها را خرد کنید.", "با شیر و بستنی در مخلوط‌کن بریزید.",
        "تا یکدست شدن مخلوط کنید.", "روی آن خرده‌بیسکویت بپاشید."],
      serve: "در لیوان بلند سرو می‌شود؛ با خامه و خرده‌بیسکویت تزئین می‌شود."},
    "شیک نوتلا": {title: "شیک نوتلا", tone: "#4d3426",
      tagline: "شیک شکلاتی با نوتلا؛ غلیظ، شیرین و لذیذ",
      about: "شیک نوتلا نوشیدنی سرد و غلیظی است که با نوتلا، شیر و بستنی تهیه می‌شود. طعم شکلات و فندق آن بسیار دلچسب است و برای دسر یا میان‌وعده‌ای پرانرژی عالی است.",
      specs: [["ترکیبات", "نوتلا، شیر، بستنی وانیلی"], ["حجم", "حدود ۳۰۰ میلی‌لیتر"],
        ["دما", "سرد"], ["زمان آماده‌سازی", "حدود ۴ دقیقه"], ["کافئین", "بدون کافئین"]],
      benefits: ["طعم غنی شکلات و فندق", "پرانرژی و سیرکننده", "محبوب کودکان و نوجوانان"],
      howto: ["نوتلا را در مخلوط‌کن بریزید.", "شیر و بستنی را اضافه کنید.",
        "تا یکدست و غلیظ شدن مخلوط کنید.", "با خامه یا نوتلا تزئین کنید."],
      serve: "در لیوان بلند سرو می‌شود؛ با خامه و نوتلا تزئین می‌شود."},
    "شیرقهوه": {title: "شیرقهوه", tone: "#946b4a",
      tagline: "شیر و قهوه با نسبت ملایم؛ سبک و خوش‌طعم",
      about: "شیرقهوه نوشیدنی ملایمی است که شیر در آن نقش اصلی را دارد و قهوه فقط طعم می‌دهد. برای کسانی که قهوهٔ پررنگ دوست ندارند گزینهٔ خوبی است.",
      specs: [["ترکیبات", "شیر + قهوهٔ ملایم"], ["حجم", "حدود ۲۲۰ میلی‌لیتر"],
        ["دما", "گرم"], ["زمان آماده‌سازی", "حدود ۲ دقیقه"], ["شدت کافئین", "کم"]],
      benefits: ["کافئین کم و مناسب عصر", "طعم ملایم و شیرین طبیعی", "قابل سرو گرم یا سرد"],
      howto: ["شیر را گرم کنید.", "قهوهٔ ملایم را اضافه کنید.",
        "آرام هم بزنید.", "در صورت تمایل با کمی شکر یا دارچین سرو کنید."],
      serve: "در لیوان بلند سرو می‌شود؛ برای فصل گرم نسخهٔ سرد پیشنهاد می‌شود."},
    "شیرکاکائو": {title: "شیرکاکائو", tone: "#8a5c2e",
      tagline: "شیر و کاکائوی سرد یا گرم؛ محبوب بچه‌ها",
      about: "شیرکاکائو نوشیدنی ملایم و شیرینی است که با شیر و کاکائو تهیه می‌شود. بدون کافئین است و برای بچه‌ها و کسانی که نوشیدنی گرم یا سرد ملایم می‌خواهند انتخاب اول است.",
      specs: [["ترکیبات", "شیر + کاکائو"], ["حجم", "حدود ۲۵۰ میلی‌لیتر"],
        ["دما", "گرم یا سرد"], ["زمان آماده‌سازی", "حدود ۳ دقیقه"], ["کافئین", "بدون کافئین"]],
      benefits: ["بدون کافئین؛ مناسب کودکان", "سرشار از کلسیم", "طعم شیرین و دلچسب"],
      howto: ["کاکائو را در کمی شیر گرم حل کنید.", "بقیهٔ شیر را اضافه کنید.",
        "آرام هم بزنید تا یکدست شود.", "گرم یا روی یخ سرو کنید."],
      serve: "در لیوان یا فنجان سرو می‌شود؛ گرم یا خنک هر دو دلچسب است."},
    "هات چاکلت": {title: "هات چاکلت", tone: "#4e2a1a",
      tagline: "شکلات گرم و فنجانی؛ محبوب بچه‌ها و بزرگ‌ترها",
      about: "هات چاکلت از شکلات و شیر گرم تهیه می‌شود و نوشیدنی ملایم و شیرینی است. برای بچه‌ها و کسانی که قهوه نمی‌نوشند انتخاب اول است.",
      specs: [["ترکیبات", "شکلات تلخ یا شیری + شیر"], ["حجم", "حدود ۲۲۰ میلی‌لیتر"],
        ["دما", "گرم"], ["زمان آماده‌سازی", "حدود ۴ دقیقه"], ["کافئین", "خیلی کم"]],
      benefits: ["بدون کافئین زیاد؛ مناسب بچه‌ها", "طعم شیرین و دلچسب",
        "سرشار از انرژی و مناسب فصل سرد"],
      howto: ["شکلات را در شیر گرم حل کنید.", "آرام هم بزنید تا یکدست شود.",
        "از جوشاندن پرهیز کنید تا شیر طعمش را از دست ندهد.", "روی آن کمی پودر کاکائو بپاشید."],
      serve: "در فنجان بزرگ سرو می‌شود؛ همراه با کیک شکلاتی یا بیسکویت."},
    "آفوگاتو": {title: "آفوگاتو", tone: "#4e2a1a",
      tagline: "بستنی وانیلی با اسپرسوی داغ؛ دسری ایتالیایی",
      about: "آفوگاتو دسر نوشیدنی ایتالیایی است؛ یک اسکوپ بستنی وانیلی که روی آن اسپرسوی داغ ریخته می‌شود. ترکیب بستنی سرد و قهوهٔ گرم طعمی خاص و دلچسب می‌سازد.",
      specs: [["ترکیبات", "یک اسکوپ بستنی وانیلی + یک شات اسپرسو"], ["حجم", "حدود ۱۵۰ میلی‌لیتر"],
        ["دما", "سرد و گرم"], ["زمان آماده‌سازی", "حدود ۲ دقیقه"], ["شدت کافئین", "متوسط"]],
      benefits: ["دسر و قهوه در یک فنجان", "طعم خاص و متفاوت", "مناسب عصرانه"],
      howto: ["یک اسکوپ بستنی وانیلی را در فنجان بگذارید.", "اسپرسوی تازه را آرام روی آن بریزید.",
        "بلافاصله و با قاشق سرو کنید.", "در صورت تمایل کمی پودر کاکائو بپاشید."],
      serve: "در فنجان یا جام کوچک سرو می‌شود؛ باید بلافاصله بعد از آماده‌سازی خورده شود."},
    "کوکی": {title: "کوکی", tone: "#8a6a3a",
      tagline: "کوکی تازه و ترد؛ همراه همیشگی قهوه و چای",
      about: "کوکی شیرینی کوچک و تردی است که با آرد، کره، شکر و شکلات تهیه می‌شود. همراهی عالی برای قهوه، چای و دمنوش است و میان‌وعده‌ای سبک محسوب می‌شود.",
      specs: [["ترکیبات", "آرد، کره، شکر، شکلات"], ["تعداد", "۲ عدد"],
        ["زمان آماده‌سازی", "آماده"], ["مناسب برای", "همراه قهوه و چای"]],
      benefits: ["ترد و خوش‌طعم", "همراه عالی قهوه و چای", "میان‌وعدهٔ سبک"],
      howto: ["کوکی را همراه نوشیدنی گرم سرو کنید.", "برای طعم بهتر، آن را در قهوه یا شیر گرم فرو ببرید.",
        "در ظرف دربسته نگهداری کنید تا ترد بماند."],
      serve: "روی بشقاب کوچک سرو می‌شود؛ همراه با قهوه، چای یا شیر."},
    "کیک هویج و گردو": {title: "کیک هویج و گردو", tone: "#a0622e",
      tagline: "کیک خانگی هویج و گردو؛ مرطوب و خوش‌عطر",
      about: "کیک هویج و گردو کیکی خانگی و مرطوب است که با هویج رنده‌شده، گردو و ادویه‌هایی مثل دارچین پخته می‌شود. طعمی گرم و دلچسب دارد و همراه چای یا قهوه عالی است.",
      specs: [["ترکیبات", "آرد، هویج، گردو، تخم‌مرغ، شکر، دارچین"], ["تعداد", "یک برش"],
        ["زمان آماده‌سازی", "آماده"], ["مناسب برای", "عصرانه و صبحانه"]],
      benefits: ["مرطوب و خوش‌عطر", "مناسب عصرانه", "همراه چای و قهوه"],
      howto: ["کیک را در دمای محیط سرو کنید.", "همراه چای دمی یا قهوهٔ تک میل کنید.",
        "در صورت تمایل با کمی خامه یا پودر قند تزئین کنید."],
      serve: "به‌صورت برش روی بشقاب سرو می‌شود؛ همراه با چای یا قهوه."},
    "کیک شکلاتی": {title: "کیک شکلاتی", tone: "#4e2a1a",
      tagline: "کیک شکلاتی نرم و لذیذ؛ محبوب همه",
      about: "کیک شکلاتی با کاکائو و شکلات پخته می‌شود و بافتی نرم و طعمی پررنگ دارد. برای عاشقان شکلات و دسرهای شیرین انتخاب اول است و با قهوه یا شیر عالی می‌شود.",
      specs: [["ترکیبات", "آرد، کاکائو، شکلات، تخم‌مرغ، شکر"], ["تعداد", "یک برش"],
        ["زمان آماده‌سازی", "آماده"], ["مناسب برای", "دسر و عصرانه"]],
      benefits: ["بافت نرم و طعم شکلاتی", "محبوب کودکان", "مناسب دسر بعد از غذا"],
      howto: ["کیک را در دمای محیط سرو کنید.", "همراه قهوه، شیر یا هات چاکلت میل کنید.",
        "در صورت تمایل با خامه یا شکلات رنده‌شده تزئین کنید."],
      serve: "به‌صورت برش روی بشقاب سرو می‌شود؛ گرم‌کردن مختصر طعم آن را بهتر می‌کند."},
    "تیرامیسو": {title: "تیرامیسو", tone: "#4d3426",
      tagline: "دسر ایتالیایی قهوه و ماسکارپونه؛ لایه‌لایه و دلچسب",
      about: "تیرامیسو دسر ایتالیایی است که از لایه‌های بیسکویت خیسانده در قهوه، خامهٔ ماسکارپونه و پودر کاکائو تهیه می‌شود. طعم قهوه و خامه در آن متعادل است و دسری مجلسی محسوب می‌شود.",
      specs: [["ترکیبات", "بیسکویت، قهوه، ماسکارپونه، خامه، کاکائو"], ["تعداد", "یک ظرف"],
        ["زمان آماده‌سازی", "آماده"], ["شدت کافئین", "کم"]],
      benefits: ["دسر مجلسی و خوش‌طعم", "تعادل قهوه و خامه", "محبوب عاشقان قهوه"],
      howto: ["تیرامیسو را سرد سرو کنید.", "با قاشق از لایه‌ها میل کنید.",
        "همراه قهوهٔ تک یا چای دمی عالی است."],
      serve: "در ظرف کوچک سرو می‌شود؛ بهتر است قبل از سرو در یخچال بماند."},
    "ساندویچ سرد": {title: "ساندویچ سرد", tone: "#6a7a4a",
      tagline: "ساندویچ سبک و خنک؛ مناسب میان‌وعده",
      about: "ساندویچ سرد با نان تازه، پنیر یا مرغ، سبزیجات و سس تهیه می‌شود. سبک و خوش‌طعم است و برای میان‌وعده یا ناهار سریع در مرکز مناسب است.",
      specs: [["ترکیبات", "نان تازه، پنیر یا مرغ، سبزیجات، سس"], ["تعداد", "یک عدد"],
        ["زمان آماده‌سازی", "حدود ۵ دقیقه"], ["مناسب برای", "میان‌وعده و ناهار سبک"]],
      benefits: ["سبک و سیرکننده", "تازه و خوش‌طعم", "مناسب میان‌وعده"],
      howto: ["ساندویچ را تازه سرو کنید.", "در صورت تمایل با نوشیدنی سرد یا چای میل کنید.",
        "برای طعم بهتر، سس را جدا درخواست کنید."],
      serve: "روی بشقاب با کمی سبزیجات سرو می‌شود؛ بهتر است تازه مصرف شود."}
  };
  const normalize = value => String(value || "").trim().toLowerCase()
    .replace(/[\u064a]/g, "ی").replace(/[\u0643]/g, "ک")
    .replace(/[\u200c\u200e\u200f]/g, "").replace(/[-\s]+/g, " ").replace(/[()]/g, "");
  const packed = new Map();
  for (const [key, value] of Object.entries(MENU)) packed.set(normalize(key), {...value, key, kind: "menu"});
  const games = new Map();
  for (const [key, value] of Object.entries(GAMES)) games.set(key, {...value, key, kind: "game"});
  const menuFor = name => packed.get(normalize(name)) || null;
  const gameFor = (kind, label) => {
    const normalized = window.jaheshGameArt ? window.jaheshGameArt.kind(kind) : String(kind || "").toLowerCase();
    if (games.has(normalized)) return games.get(normalized);
    const guessed = window.jaheshGameArt?.guessKind ? window.jaheshGameArt.guessKind(label || kind) : null;
    return guessed && games.has(guessed) ? games.get(guessed) : null;
  };
  let dialog = null;
  const node = name => dialog?.querySelector("[data-" + name + "]");
  const text = (parent, tag, value, className) => {
    const element = document.createElement(tag);
    element.textContent = value;
    if (className) element.className = className;
    parent.append(element);
    return element;
  };
  const build = () => {
    if (dialog) return dialog;
    dialog = document.createElement("dialog");
    dialog.className = "guide-sheet";
    dialog.setAttribute("aria-labelledby", "guide-sheet-title");
    dialog.innerHTML = `
      <form method="dialog" class="guide-sheet-close"><button type="submit" aria-label="بستن جزئیات">×</button></form>
      <header class="guide-sheet-head">
        <span class="guide-sheet-art" data-art aria-hidden="true"></span>
        <div class="guide-sheet-heading">
          <h2 id="guide-sheet-title" data-title>جزئیات</h2>
          <p data-tagline class="guide-sheet-tagline"></p>
          <div data-badges class="guide-sheet-badges"></div>
        </div>
      </header>
      <section class="guide-sheet-about" data-about hidden></section>
      <dl class="guide-sheet-facts" data-facts hidden></dl>
      <section class="guide-sheet-list is-benefits" data-benefits hidden></section>
      <section class="guide-sheet-list is-howto" data-howto hidden></section>
      <section class="guide-sheet-list is-tips" data-tips hidden></section>
      <p data-status class="guide-sheet-status" role="status" aria-live="polite"></p>
      <div data-actions class="guide-sheet-actions"></div>
      <p data-note class="guide-sheet-note"></p>`;
    dialog.addEventListener("close", () => {
      if (history.state?.guide) history.back();
    });
    document.body.append(dialog);
    return dialog;
  };
  const section = (name, title, items, tag = "li") => {
    const box = node(name);
    box.replaceChildren();
    box.hidden = !items?.length;
    if (!items?.length) return;
    text(box, "h3", title);
    const list = document.createElement(name === "facts" ? "div" : "ul");
    for (const item of items) text(list, tag, item);
    box.append(list);
  };
  const open = ({kind = "game", key = "", label = "", price = "", source = ""} = {}) => {
    const local = kind === "menu" ? menuFor(label || key) : gameFor(key, label);
    const sheet = build();
    const art = node("art");
    const tone = local?.tone || (window.jaheshGameArt ? window.jaheshGameArt.tone(key) : "#a5264d");
    art.style.setProperty("--guide-tone", tone);
    art.innerHTML = window.jaheshGameArt ? window.jaheshGameArt.icon(kind === "menu" ? "menu" : (local?.key || key)) : "";
    node("title").textContent = local?.title || label || (kind === "menu" ? "منوی کافه" : "بازی");
    node("tagline").textContent = local?.tagline || "";
    const badges = node("badges");
    badges.replaceChildren();
    const badge = (value, className) => {
      if (!value) return;
      const span = document.createElement("span");
      span.className = "guide-sheet-badge" + (className ? " " + className : "");
      span.textContent = value;
      badges.append(span);
    };
    badge(kind === "menu" ? "منوی کافه" : "بازیکده");
    badge(price);
    badge(source);
    const about = node("about");
    about.replaceChildren();
    about.hidden = !local?.about;
    if (local?.about) {
      text(about, "h3", kind === "menu" ? "این نوشیدنی چیست؟" : "این بازی چیست؟");
      text(about, "p", local.about);
    }
    const facts = node("facts");
    facts.replaceChildren();
    const rows = local?.specs || [];
    facts.hidden = !rows.length;
    for (const [term, value] of rows) {
      const row = document.createElement("div");
      text(row, "dt", term);
      text(row, "dd", value);
      facts.append(row);
    }
    section("benefits", kind === "menu" ? "مزایا و ویژگی‌ها" : "مزایا", local?.benefits);
    section("howto", kind === "menu" ? "روش تهیه و آموزش" : "آموزش گام‌به‌گام",
      local?.howto || (kind === "menu" ? local?.tips : null), "li");
    section("tips", "نکات بازی", kind === "menu" ? null : local?.tips);
    node("status").textContent = "";
    const note = node("note");
    note.textContent = local ? (local.serve || "") : "برای این مورد توضیح ثبت نشده است؛ جزئیات را از مسئول مرکز بپرسید.";
    const actions = node("actions");
    actions.replaceChildren();
    const book = document.createElement("button");
    book.type = "button";
    book.className = "primary";
    book.textContent = kind === "menu" ? "رزرو میز کافه" : "رزرو و مشاهدهٔ زمان‌های آزاد";
    const target = kind === "menu" ? {kind: "cafe", key: local?.key || ""} : {kind: "gamenet", key: local?.key || key};
    book.onclick = () => {
      sheet.close();
      document.dispatchEvent(new CustomEvent("jahesh-guide-book", {detail: target}));
    };
    const ask = document.createElement("button");
    ask.type = "button";
    ask.className = "secondary";
    ask.textContent = "پرسیدن از دستیار";
    ask.onclick = () => {
      sheet.close();
      document.dispatchEvent(new CustomEvent("jahesh-guide-ask", {detail: {
        prompt: kind === "menu" ? `دربارهٔ ${node("title").textContent} در کافه بگو` : `دربارهٔ ${node("title").textContent} در بازیکده توضیح بده`}}));
    };
    actions.append(book, ask);
    if (typeof sheet.showModal === "function" && !sheet.open) sheet.showModal();
    else sheet.setAttribute("open", "");
    return sheet;
  };
  window.jaheshGuide = {
    open,
    has: (kind, key, label) => Boolean(kind === "menu" ? menuFor(label || key) : gameFor(key, label)),
    menuFor,
    gameFor,
    games: () => Array.from(games.values()).map(item => ({key: item.key, title: item.title})),
    menus: () => Array.from(packed.values()).map(item => ({key: item.key, title: item.title})),
    count: () => ({games: games.size, menu: packed.size})
  };
})();
/* reservations.js */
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
/* library_detail.js */
"use strict";
(()=>{
  const number=new Intl.NumberFormat("fa-IR");
  const availabilityTone={available:"is-available",on_loan:"is-loan",unavailable:"is-off",unknown:"is-unknown"};
  const availabilityLabel={available:"آمادهٔ امانت",on_loan:"در امانت",unavailable:"فعلاً قابل امانت نیست",unknown:"نامشخص"};
  let dialog=null,revision=0,current=null;
  const node=name=>dialog?.querySelector("[data-"+name+"]");
  const text=(parent,tag,value,className)=>{
    const element=document.createElement(tag);
    element.textContent=value;
    if(className)element.className=className;
    parent.append(element);
    return element;
  };
  const endpoint=async()=>{
    if(typeof connectionEndpoint!=="function")throw new Error("اتصال مرکز در دسترس نیست.");
    const value=await connectionEndpoint();
    if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(value))
      throw new Error("نشانی امن مرکز در دسترس نیست.");
    return value.slice(0,-8);
  };
  const readDetail=async recordId=>{
    if(typeof jaheshPreviewRead==="function")return jaheshPreviewRead("library/catalog/book",{record_id:recordId});
    const root=await endpoint();
    const url=new URL("/library/catalog/book",root);
    url.search=new URLSearchParams({record_id:recordId});
    const response=await fetch(url,{credentials:"omit",cache:"no-store",redirect:"error",
      ...(typeof AbortSignal!=="undefined"&&AbortSignal.timeout?{signal:AbortSignal.timeout(15000)}:{})});
    const data=await response.json().catch(()=>null);
    if(!response.ok)throw new Error(data?.message||"دریافت اطلاعات این کتاب ممکن نشد.");
    return data;
  };
  const hasSession=()=>window.JaheshPublic?window.JaheshPublic.hasSession?.()===true:Boolean(window.Eitaa?.WebApp?.initData);
  const call=async(path,payload)=>{
    if(!window.JaheshPublic)throw new Error("این بخش فقط از داخل وب‌اپ مرکز کار می‌کند.");
    return window.JaheshPublic.call(path,payload);
  };
  const build=()=>{
    if(dialog)return dialog;
    dialog=document.createElement("dialog");
    dialog.className="library-sheet";
    dialog.setAttribute("aria-labelledby","library-sheet-title");
    dialog.innerHTML=`
      <form method="dialog" class="library-sheet-close"><button type="submit" aria-label="بستن جزئیات کتاب">×</button></form>
      <header class="library-sheet-head">
        <span class="library-sheet-art" aria-hidden="true"></span>
        <div class="library-sheet-heading">
          <h2 id="library-sheet-title" data-title>جزئیات کتاب</h2>
          <p data-author class="library-sheet-author"></p>
          <div data-badges class="library-sheet-badges"></div>
        </div>
      </header>
      <dl data-facts class="library-sheet-facts"></dl>
      <section data-about class="library-sheet-about" hidden></section>
      <section data-contents class="library-sheet-contents" hidden></section>
      <p data-status class="library-sheet-status" role="status" aria-live="polite"></p>
      <div data-actions class="library-sheet-actions"></div>
      <p data-note class="library-sheet-note"></p>`;
    dialog.querySelector(".library-sheet-art").innerHTML=
      '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 16C23 8 10 11 6 13v36c10-4 18-3 26 3 8-6 16-7 26-3V13c-4-2-17-5-26 3Zm0 0v36M14 22l10 2M14 32l10 2m16-10 10-2m-10 12 10-2"/></svg>';
    dialog.addEventListener("close",()=>{revision++;current=null;});
    document.body.append(dialog);
    return dialog;
  };
  const fact=(label,value)=>{
    if(!value)return;
    const row=document.createElement("div");
    text(row,"dt",label);
    text(row,"dd",value);
    node("facts").append(row);
  };
  const shownLabels=new Set();
  const factOnce=(label,value)=>{
    const key=String(label||"").replace(/[\s:\u200c\u200e\u200f]/g,"").replace(/ي/g,"ی").replace(/ك/g,"ک");
    if(!value||shownLabels.has(key))return;
    shownLabels.add(key);
    fact(label,value);
  };
  const render=(book)=>{
    node("title").textContent=book.title||"بدون عنوان";
    node("author").textContent=book.author?("نویسنده: "+book.author):"نویسنده در فهرست ثبت نشده است.";
    node("badges").replaceChildren();
    const badge=document.createElement("span");
    badge.className="library-sheet-badge "+(availabilityTone[book.availability]||"is-unknown");
    badge.textContent=book.availability_label||availabilityLabel[book.availability]||"نامشخص";
    node("badges").append(badge);
    if(book.audience_label){
      const audience=document.createElement("span");
      audience.className="library-sheet-badge is-plain";
      audience.textContent="گروه سنی: "+book.audience_label;
      node("badges").append(audience);
    }
    if(book.fiction){
      const fiction=document.createElement("span");
      fiction.className="library-sheet-badge is-plain";
      fiction.textContent=book.fiction==="persian-fiction"?"رمان فارسی":"داستان";
      node("badges").append(fiction);
    }
    node("facts").replaceChildren();
    shownLabels.clear();
    factOnce("ناشر",book.publisher);
    factOnce("سال انتشار",book.published_year);
    const pageCount=String(book.pages||"").replace(/[۰-۹]/g,digit=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
    factOnce("تعداد صفحه",pageCount?(/^\d+$/.test(pageCount)?number.format(Number(pageCount))+" صفحه":book.pages):"");
    factOnce("نوبت چاپ",book.edition);
    factOnce("زبان",book.language);
    factOnce("شابک",book.isbn);
    factOnce("کتابخانه",book.library_name);
    factOnce("رده",book.shelf_label||book.main_class||book.category);
    factOnce("شمارهٔ راهنما",book.call_number);
    factOnce("سررسید ثبت‌شده",book.expected_return);
    factOnce("آخرین بررسی موجودی",book.availability_captured_at?new Intl.DateTimeFormat("fa-IR",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Tehran"}).format(new Date(book.availability_captured_at)):"");
    for(const field of (book.extra_fields||[]).slice(0,60))factOnce(field.label,field.value);
    const about=node("about");
    about.replaceChildren();
    const description=book.summary||book.subject||book.category||"";
    about.hidden=!description;
    if(description)text(about,"p",description);
    const contents=node("contents");
    contents.replaceChildren();
    contents.hidden=!book.contents?.length;
    if(book.contents?.length){
      text(contents,"h3","سرفصل‌ها");
      const list=document.createElement("ul");
      for(const heading of book.contents.slice(0,12))text(list,"li",heading);
      contents.append(list);
    }
    node("note").textContent=book.notice||"";
    renderActions(book);
  };
  const action=(label,className,handler)=>{
    const button=document.createElement("button");
    button.type="button";
    button.className=className;
    button.textContent=label;
    button.onclick=handler;
    return button;
  };
  const renderActions=(book)=>{
    const actions=node("actions");
    actions.replaceChildren();
    const status=node("status");
    status.textContent="";
    const recordId=book.record_id;
    const guard=async handler=>{
      if(!hasSession()){
        status.textContent="برای این کار ابتدا با کد ملی و همراه خودت وارد حساب شو.";
        try{window.JaheshPublic?.identity?.();}catch{}
        return;
      }
      try{
        await handler();
      }catch(error){
        status.textContent=error.message||"درخواست انجام نشد.";
      }
    };
    actions.append(action("بررسی موجودی الان","secondary",()=>guard(async()=>{
      status.textContent="در حال ثبت بررسی موجودی در سامانهٔ کتابخانه…";
      const result=await call("/reservations/library/watches/check-availability",
        {record_id:recordId,channel:"auto",confirmed:true});
      if(result.status==="ready"&&result.book){
        const parts=["وضعیت تازه: "+(result.book.availability_label||result.book.availability)];
        if(result.book.expected_return)parts.push("سررسید: "+result.book.expected_return);
        if(result.notice)parts.push(result.notice);
        status.textContent=parts.join(" · ");
        render({...book,...result.book});
      }else{
        status.textContent=result.notice||"درخواست بررسی ثبت شد؛ کمی بعد دوباره باز کن.";
      }
    })));
    actions.append(action("اطلاع بده وقتی موجود شد","secondary",()=>guard(async()=>{
      status.textContent="در حال ثبت درخواست اطلاع‌رسانی…";
      const result=await call("/reservations/library/watches",
        {record_id:recordId,channel:"auto",confirmed:true});
      status.textContent=result.repeated?"این کتاب از قبل در فهرست اطلاع‌رسانی تو ثبت شده است.":
        (result.notice||"درخواست اطلاع‌رسانی ثبت شد؛ وقتی نسخه آزاد شد به تو خبر می‌دهیم.");
    })));
    const hold=action("درخواست امانت / رزرو","primary",()=>guard(async()=>{
      if(!hold.dataset.confirmed){
        hold.dataset.confirmed="1";
        hold.textContent="تأیید و ثبت درخواست";
        status.textContent="این درخواست برای میز کتابخانه ثبت می‌شود؛ رزرو رسمی پس از بررسی مسئول کتابخانه انجام می‌شود.";
        return;
      }
      hold.disabled=true;
      status.textContent="در حال ثبت درخواست برای میز کتابخانه…";
      const result=await call("/reservations/library/hold-request",
        {record_id:recordId,request_key:crypto.randomUUID(),note:"",confirm_submission:true});
      status.textContent=(result.public_reply||"درخواست ثبت شد.")+(result.request_key?" کد پیگیری: "+result.request_key:"");
      hold.textContent=result.repeated?"درخواست قبلی باز است":"درخواست ثبت شد";
    }));
    actions.append(hold);
  };
  const open=async(book,preloaded)=>{
    build();
    const ticket=++revision;
    current=book;
    render({availability:"unknown",availability_label:"در حال دریافت…",...book});
    node("status").textContent="در حال دریافت مشخصات کامل کتاب…";
    if(!dialog.open)dialog.showModal();
    try{
      const detail=preloaded&&preloaded.record_id===book.record_id?preloaded:await readDetail(book.record_id);
      if(ticket!==revision||!dialog.open)return;
      render({...book,...detail});
      if(detail===preloaded)node("status").textContent="";
      if(!detail.info_ready&&detail.enrichment&&detail.enrichment.queued){
        node("status").textContent="مشخصات کامل (ناشر، سال، فروست، یادداشت، مندرجات و…) در حال خواندن از سامانهٔ کتابخانه است؛ چند لحظه بعد خودکار تکمیل می‌شود.";
        for(const delay of [12000,18000]){
          setTimeout(async()=>{
            if(ticket!==revision||!dialog.open)return;
            try{
              const fresh=await readDetail(book.record_id);
              if(ticket!==revision||!dialog.open)return;
              if(fresh.info_ready){
                render({...book,...fresh});
                node("status").textContent="مشخصات کامل از سامانهٔ کتابخانه خوانده شد.";
              }
            }catch{}
          },delay);
        }
      }
    }catch(error){
      if(ticket!==revision)return;
      renderActions({...book,availability:"unknown",availability_label:"نامشخص"});
      node("status").textContent=(error.message||"دریافت مشخصات کامل ممکن نشد.")+
        " اطلاعات همین کارت معتبر است.";
    }
  };
  window.jaheshLibraryDetail={open};
})();
/* library_search.js */
"use strict";
(()=>{
  let revision=0,timer=null,controller=null;
  const node=name=>document.getElementById("reservation-library-"+name);
  const clear=()=>{revision++;clearTimeout(timer);controller?.abort();timer=null;controller=null;};
  document.addEventListener("jahesh-library-search-clear",clear);
  document.addEventListener("jahesh-library-search",async event=>{
    clear();
    const current=revision;
    const output=document.createElement("section");
    output.setAttribute("aria-label","نتایج جست‌وجوی کتاب");
    output.className="library-search-results";
    node("books").append(output);
    const status=node("catalog-status");
    status.textContent="در حال جست‌وجوی مستقیم و دریافت نتایج از سامانه کتابخانه مرکزی اصفهان…";
    controller=new AbortController();
    const activeController=controller;
    let root="";
    const request=async(path,payload)=>{
      const timeout=setTimeout(()=>activeController.abort(),12000);
      try{
        const response=await fetch(root+path,{method:payload?"POST":"GET",credentials:"omit",cache:"no-store",redirect:"error",
          headers:payload?{"Content-Type":"application/json"}:{},body:payload?JSON.stringify(payload):undefined,signal:activeController.signal});
        const result=await response.json();
        if(!response.ok)throw new Error(result.message||"دریافت نتیجه ممکن نشد.");
        return result;
      }finally{clearTimeout(timeout);}
    };
    const failed=error=>{
      if(current!==revision)return;
      status.textContent=(error.name==="AbortError"?"پاسخ جست‌وجو در مهلت مقرر نرسید.":error.message)+" این وضعیت به معنی نبود کتاب نیست.";
    };
    const poll=async(identifier,attempt=0)=>{
      if(current!==revision)return;
      try{
        const result=await request("/library/search/"+identifier);
        if(current!==revision)return;
        if(result.status==="pending"){
          if(attempt>=30)throw new Error("دریافت نتیجه طول کشید.");
          timer=setTimeout(()=>poll(identifier,attempt+1),3000);return;
        }
        if(result.status!=="ready"||!Array.isArray(result.items))throw new Error(result.notice||"نتیجهٔ معتبر دریافت نشد.");
        for(const book of result.items){
          const card=document.createElement("article");
          card.className="book-card library-search-result is-openable";
          card.setAttribute("style","--kind-tone:#0f766e");
          card.tabIndex=0;card.setAttribute("role","button");
          card.setAttribute("aria-label","جزئیات کتاب "+(book.title||"بدون عنوان"));
          const showDetail=()=>window.jaheshLibraryDetail?.open({...book,availability:"unknown"});
          card.onclick=showDetail;
          card.onkeydown=event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();showDetail();}};
          const title=document.createElement("h4");title.className="book-title";title.textContent=book.title;card.append(title);
          for(const [value,kind] of [[book.author,"book-author"],[book.category,"book-category"],
            [book.publisher?("ناشر: "+book.publisher+(book.published_year?" · "+book.published_year:"")):"","book-publisher"],
            [book.call_number?"شماره راهنما: "+book.call_number:"","book-call"]]){
            if(!value)continue;
            const line=document.createElement("p");line.className=kind;line.textContent=value;card.append(line);
          }
          if(/[\[(]ج[\])]/.test(book.call_number||"")){
            const tag=document.createElement("strong");tag.className="book-chip is-teen";tag.textContent="ردهٔ نوجوان";card.append(tag);
          }
          output.append(card);
        }
        status.textContent=((result.scope||event.detail.scope)==="all"?"همه شعب":"شهدای محمودآباد")+" · "+
          new Intl.NumberFormat("fa-IR").format(result.items.length)+" نتیجه از "+new Intl.NumberFormat("fa-IR").format(result.total)+
          " نتیجه در پایگاه "+result.database+" · برای دیدن مشخصات کامل و وضعیت امانت، روی هر کتاب بزن. "+result.notice;
        if(!result.items.length&&event.detail?.query)window.JaheshPublic?.reportUsage?.("search_miss",String(event.detail.query));
      }catch(error){failed(error);}
    };
    try{
      const endpoint=await connectionEndpoint();
      if(current!==revision)return;
      if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw new Error("نشانی معتبر مرکز در دسترس نیست.");
      root=endpoint.slice(0,-8);
      const job=await request("/library/search",event.detail);
      if(current!==revision)return;
      if(!/^[a-f0-9]{48}$/.test(job.id))throw new Error("پاسخ جست‌وجو معتبر نیست.");
      await poll(job.id);
    }catch(error){failed(error);}
  });
})();
/* pager.js */
"use strict";

/*
 * صفحه‌بندی مشترک جهش.
 * دکمه‌های قبلی/بعدی هر ماژول حفظ می‌شوند و کنترل‌های شماره صفحه، پرش،
 * اولین/آخرین و خلاصه «صفحه X از Y» در همان ظرف صفحه‌بندی ساخته می‌شوند.
 */

const PAGER_CONTAINER_SELECTOR = ".pagination, .toolbar, .pager, .bconsult-pager, .game-actions, .actions, .library-browse-pages";

function pagerNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function pagerFa(value) {
  try {
    return Number(value).toLocaleString("fa-IR");
  } catch (error) {
    return String(value);
  }
}

function pagerPages(current, totalPages, windowSize) {
  const total = Math.max(1, Math.floor(pagerNumber(totalPages, 1)));
  const page = Math.min(total, Math.max(1, Math.floor(pagerNumber(current, 1))));
  const radius = Math.max(1, Math.floor(pagerNumber(windowSize, 2)));
  if (total <= 7) {
    return Array.from({length: total}, (_, index) => index + 1);
  }
  const pages = [1];
  const start = Math.max(2, page - radius);
  const end = Math.min(total - 1, page + radius);
  if (start > 2) pages.push("…");
  for (let number = start; number <= end; number += 1) pages.push(number);
  if (end < total - 1) pages.push("…");
  pages.push(total);
  return pages;
}

function pagerFind(id) {
  if (!id) return null;
  if (typeof id === "object" && id.nodeType) return id;
  if (typeof byId === "function") {
    const found = byId(id);
    if (found) return found;
  }
  if (typeof document !== "undefined" && typeof document.getElementById === "function") {
    return document.getElementById(id);
  }
  return null;
}

function pagerResolve(value) {
  if (!value) return null;
  if (typeof value === "object" && value.nodeType) return value;
  const text = String(value);
  const looksSelector = /^[.#\[]/.test(text) || /[\s,>+~]/.test(text);
  if (looksSelector && typeof document !== "undefined" && typeof document.querySelector === "function") {
    try {
      const found = document.querySelector(text);
      if (found) return found;
    } catch (error) {
      /* selector نامعتبر؛ با شناسه امتحان می‌شود */
    }
  }
  const byIdFound = pagerFind(text);
  if (byIdFound) return byIdFound;
  if (!looksSelector && typeof document !== "undefined" && typeof document.querySelector === "function") {
    try {
      return document.querySelector(text);
    } catch (error) {
      return null;
    }
  }
  return null;
}

function pagerClosest(element, selector) {
  if (!element) return null;
  if (typeof element.closest === "function") return element.closest(selector);
  let parent = element.parentElement;
  while (parent) {
    if (typeof parent.matches === "function" && parent.matches(selector)) return parent;
    parent = parent.parentElement;
  }
  return null;
}

function pagerDirectChild(container, className) {
  if (!container || !container.children) return null;
  for (const child of container.children) {
    if (child && child.classList && child.classList.contains(className)) return child;
  }
  return null;
}

function pagerCreate(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function pagerTextNode(text) {
  if (typeof document.createTextNode === "function") return document.createTextNode(text);
  const span = document.createElement("span");
  span.textContent = text;
  return span;
}

function pagerIsLegacySummary(text) {
  const value = String(text || "").replace(/\s+/g, " ").trim();
  if (!value) return false;
  const digit = "[۰-۹0-9]";
  const patterns = [
    new RegExp(`صفحه\\s*${digit}`),
    new RegExp(`${digit}+\\s*[–\\-—]\\s*${digit}+\\s*از\\s*${digit}+`),
    new RegExp(`${digit}+\\s*(تا|از)\\s*${digit}+`),
    new RegExp(`از\\s*${digit}+`),
    new RegExp(`${digit}+\\s*(مورد|رکورد|نتیجه|مخاطب|پیام|سند|لغو|شیفت|دوره|پرونده|عضو|کد|فاکتور|مسابقه|شماره|تحویل|امانت|رزرو|وسیله|تغییر|قاعده|درخواست|ردیف)`)
  ];
  return patterns.some(pattern => pattern.test(value));
}

function pagerAttach(prevOrId, nextOrId, options) {
  if (typeof document === "undefined" || typeof document.createElement !== "function") return null;
  let opts = options || {};
  let prev = null;
  let next = null;
  if (prevOrId && typeof prevOrId === "object" && !prevOrId.nodeType) {
    opts = prevOrId;
    prev = pagerResolve(opts.prevId || opts.prev);
    next = pagerResolve(opts.nextId || opts.next);
  } else {
    prev = pagerResolve(prevOrId);
    if (nextOrId && typeof nextOrId === "object" && !nextOrId.nodeType) {
      opts = nextOrId;
      next = pagerResolve(opts.nextId || opts.next);
    } else {
      next = pagerResolve(nextOrId);
    }
  }
  if (!prev && !next) return null;

  let container = opts.container ? pagerResolve(opts.container) : null;
  if (!container) {
    container = pagerClosest(prev || next, PAGER_CONTAINER_SELECTOR);
  }
  if (!container) return null;

  const offset = Math.max(0, Math.floor(pagerNumber(opts.offset, 0)));
  const limit = Math.max(1, Math.floor(pagerNumber(opts.limit, 1)));
  const hasTotal = opts.total !== undefined && opts.total !== null && Number.isFinite(Number(opts.total));
  const total = hasTotal ? Math.max(0, Math.floor(Number(opts.total))) : null;
  const totalPages = hasTotal ? Math.max(1, Math.ceil(total / limit)) : null;
  const currentPage = totalPages
    ? Math.min(totalPages, Math.floor(offset / limit) + 1)
    : Math.floor(offset / limit) + 1;
  const hasMore = opts.hasMore === true || (totalPages ? currentPage < totalPages : false);
  const label = String(opts.label || "مورد");
  const onGo = typeof opts.onGo === "function" ? opts.onGo : null;
  const preservePrevNext = opts.preservePrevNext === true;
  const lastOffset = totalPages ? Math.max(0, (totalPages - 1) * limit) : null;

  const go = targetOffset => {
    let target = Math.max(0, Math.floor(pagerNumber(targetOffset, 0)));
    if (lastOffset !== null) target = Math.min(lastOffset, target);
    if (target === offset) return;
    if (onGo) onGo(target);
  };

  if (!opts.keepLegacySummary) {
    const direct = container.children ? [...container.children] : [];
    direct.forEach(child => {
      if (!child || child === prev || child === next) return;
      if (child.classList && (child.classList.contains("pager-bar") || child.classList.contains("pager-summary") ||
          child.classList.contains("bconsult-pager-note"))) return;
      if (typeof child.hasAttribute === "function" && child.hasAttribute("data-pager-keep")) return;
      if (child.tagName === "SPAN" && pagerIsLegacySummary(child.textContent)) {
        child.hidden = true;
        if (typeof child.setAttribute === "function") child.setAttribute("data-pager-legacy-summary", "1");
      }
    });
  }

  let bar = pagerDirectChild(container, "pager-bar");
  let summary = null;
  let nav = null;
  let first = null;
  let pagesHost = null;
  let last = null;
  let jump = null;
  let select = null;

  if (bar) {
    summary = bar.querySelector ? bar.querySelector("[data-pager-summary]") : null;
    nav = bar.querySelector ? bar.querySelector(".pager-nav") : null;
    first = bar.querySelector ? bar.querySelector("[data-pager-first]") : null;
    pagesHost = bar.querySelector ? bar.querySelector("[data-pager-pages]") : null;
    last = bar.querySelector ? bar.querySelector("[data-pager-last]") : null;
    select = bar.querySelector ? bar.querySelector("[data-pager-select]") : null;
    if (!summary || !nav || !first || !pagesHost || !last || !select) {
      if (prev && prev.parentElement === bar) container.appendChild(prev);
      if (next && next.parentElement === bar) container.appendChild(next);
      if (bar.parentElement === container) container.removeChild(bar);
      bar = null;
    }
  }

  if (!bar) {
    bar = pagerCreate("div", "pager-bar");
    summary = pagerCreate("span", "pager-summary");
    summary.setAttribute("data-pager-summary", "1");
    summary.setAttribute("role", "status");
    nav = pagerCreate("div", "pager-nav");
    nav.setAttribute("role", "navigation");
    nav.setAttribute("aria-label", "صفحه‌بندی");
    first = pagerCreate("button", "pager-btn pager-edge", "اولین");
    first.type = "button";
    first.setAttribute("data-pager-first", "1");
    pagesHost = pagerCreate("div", "pager-pages");
    pagesHost.setAttribute("data-pager-pages", "1");
    last = pagerCreate("button", "pager-btn pager-edge", "آخرین");
    last.type = "button";
    last.setAttribute("data-pager-last", "1");
    nav.appendChild(first);
    if (prev) nav.appendChild(prev);
    nav.appendChild(pagesHost);
    if (next) nav.appendChild(next);
    nav.appendChild(last);
    jump = pagerCreate("label", "pager-jump");
    jump.appendChild(pagerTextNode("رفتن به صفحه"));
    select = pagerCreate("select", "pager-select");
    select.setAttribute("data-pager-select", "1");
    select.setAttribute("aria-label", "رفتن به صفحه");
    jump.appendChild(select);
    bar.appendChild(summary);
    bar.appendChild(nav);
    bar.appendChild(jump);
    container.appendChild(bar);
  } else {
    jump = bar.querySelector ? bar.querySelector(".pager-jump") : null;
  }

  if (prev && prev.parentElement !== nav) nav.insertBefore(prev, pagesHost);
  if (next && next.parentElement !== nav) nav.insertBefore(next, last);

  const summaryText = total !== null
    ? `صفحه ${pagerFa(currentPage)} از ${pagerFa(totalPages)} · ${pagerFa(total)} ${label}`
    : `صفحه ${pagerFa(currentPage)}${hasMore ? " · صفحات بیشتری وجود دارد" : ""}`;
  summary.textContent = summaryText;

  first.hidden = !totalPages || !onGo;
  last.hidden = !totalPages || !onGo;
  pagesHost.hidden = !totalPages || !onGo;
  if (jump) jump.hidden = !totalPages || !onGo;

  first.disabled = totalPages ? currentPage <= 1 : offset <= 0;
  last.disabled = totalPages ? currentPage >= totalPages : true;
  first.onclick = () => go(0);
  last.onclick = () => { if (lastOffset !== null) go(lastOffset); };

  if (prev) {
    prev.disabled = totalPages ? currentPage <= 1 : offset <= 0;
    if (!prev.onclick && onGo && !preservePrevNext) prev.onclick = () => go(Math.max(0, offset - limit));
  }
  if (next) {
    next.disabled = totalPages ? currentPage >= totalPages : !hasMore;
    if (!next.onclick && onGo && !preservePrevNext) next.onclick = () => go(offset + limit);
  }

  pagesHost.innerHTML = "";
  if (totalPages && onGo) {
    pagerPages(currentPage, totalPages, 2).forEach(page => {
      if (page === "…") {
        const dots = pagerCreate("span", "pager-ellipsis", "…");
        dots.setAttribute("aria-hidden", "true");
        pagesHost.appendChild(dots);
        return;
      }
      const button = pagerCreate("button", "pager-btn", pagerFa(page));
      button.type = "button";
      button.setAttribute("data-pager-page", String(page));
      if (page === currentPage) {
        button.classList.add("pager-current");
        button.setAttribute("aria-current", "page");
      }
      button.onclick = () => go((page - 1) * limit);
      pagesHost.appendChild(button);
    });
  }

  select.innerHTML = "";
  if (totalPages) {
    for (let page = 1; page <= totalPages; page += 1) {
      const option = pagerCreate("option", "", pagerFa(page));
      option.value = String(page);
      if (page === currentPage) option.selected = true;
      select.appendChild(option);
    }
    select.value = String(currentPage);
  }
  select.disabled = !totalPages || !onGo;
  select.onchange = () => {
    if (!totalPages || !onGo) return;
    const page = Math.max(1, Math.min(totalPages, Number(select.value) || 1));
    go((page - 1) * limit);
  };

  return bar;
}

if (typeof window !== "undefined") {
  window.JaheshPager = {attach: pagerAttach, enhance: pagerAttach, pages: pagerPages};
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = {attach: pagerAttach, enhance: pagerAttach, pages: pagerPages};
}
/* library_browse.js */
"use strict";
(()=>{
  const search=document.getElementById("reservation-library-search");
  if(!search)return;
  const panel=document.createElement("section");
  panel.className="library-browse";
  panel.setAttribute("aria-labelledby","library-browse-title");
  panel.innerHTML=`
    <h4 id="library-browse-title">فهرست کتاب‌های مرکز</h4>
    <p>گروه سنی و ردهٔ قفسه را انتخاب کن، یا در فهرست همین کتابخانه بگرد.</p>
    <button type="button" class="primary" data-browse-open aria-expanded="false" aria-controls="library-browse-filters">مشاهدهٔ فهرست کتاب‌ها</button>
    <div id="library-browse-filters" data-browse-filters hidden>
      <div class="library-browse-audiences" role="group" aria-label="گروه قفسه"></div>
      <div class="library-browse-quickfilters" role="group" aria-label="فیلترهای سریع فهرست"></div>
      <form><label>جست‌وجو در فهرست محلی<input type="search" maxlength="200" placeholder="عنوان، نویسنده یا شمارهٔ رده"></label><button type="submit" class="secondary">جست‌وجو</button></form>
      <details open><summary>رده‌های کتاب</summary><div class="library-browse-shelves" role="group" aria-label="رده‌های کتاب"></div></details>
      <ol class="library-browse-results" aria-label="کتاب‌های ردهٔ انتخاب‌شده"></ol>
      <div class="library-browse-pages" hidden><button type="button" class="secondary" data-previous>صفحهٔ قبل</button><span data-page></span><button type="button" class="secondary" data-next>صفحهٔ بعد</button></div>
      <button type="button" class="secondary library-browse-close" data-browse-close>بستن فهرست کتاب‌ها</button>
    </div>
    <p data-browse-status role="status"></p>`;
  search.parentNode.insertBefore(panel,search);
  const select=selector=>panel.querySelector(selector);
  const browseToggle=select("[data-browse-open]"), filters=select("[data-browse-filters]"), status=select("[data-browse-status]");
  const closeButton=select("[data-browse-close]");
  const ageList=select(".library-browse-audiences"), shelves=select(".library-browse-shelves"), results=select("ol");
  const quickFilters=select(".library-browse-quickfilters");
  const pages=select(".library-browse-pages"), previous=select("[data-previous]"), next=select("[data-next]");
  const ages={all:"همهٔ کتاب‌ها",child:"کودک",teen:"نوجوان",adult:"بزرگسال",study:"کمک‌آموزشی",foreign:"مجموعهٔ لاتین",general:"جامع (در انتظار تفکیک)"};
  const number=new Intl.NumberFormat("fa-IR");
  let audience="all",shelf="all",query="",offset=0,limit=24,active,availableOnly=false,newestFirst=false;
  const setBrowseOpen=open=>{
    filters.hidden=!open;
    browseToggle.setAttribute("aria-expanded",String(open));
    browseToggle.textContent=open?"بستن فهرست کتاب‌ها":"مشاهدهٔ فهرست کتاب‌ها";
  };
  function filterButton(label,selected,action){
    const button=document.createElement("button");
    button.type="button";button.className="secondary";
    button.textContent=label;button.setAttribute("aria-pressed",String(selected));button.onclick=action;
    return button;
  }
  const paintQuickFilters=()=>{
    quickFilters.replaceChildren(
      filterButton("فقط موجود روی قفسه",availableOnly,()=>{availableOnly=!availableOnly;paintQuickFilters();load(0);}),
      filterButton("تازه‌ترین سال انتشار",newestFirst,()=>{newestFirst=!newestFirst;paintQuickFilters();load(0);}));
  };
  const availabilityChip=book=>{
    if(!book.availability||!book.availability_captured_at)return null;
    const chip=document.createElement("span");
    chip.className="library-browse-availability"+(book.availability==="available"?" is-available":
      book.availability==="on_loan"?" is-on-loan":"");
    const when=book.availability_captured_at
      ?new Intl.DateTimeFormat("fa-IR",{dateStyle:"short",timeZone:"Asia/Tehran"}).format(new Date(book.availability_captured_at))
      :"";
    chip.textContent=(book.availability_fresh?"الان: ":"آخرین وضعیت ثبت‌شده: ")+(book.availability_label||"نامشخص")
      +(when?" · "+when:"");
    return chip;
  };
  function render(data){
    if(!data.ready){
      status.textContent="هنوز گزارشی از فهرست مرکز در دسترس نیست. می‌توانی از جست‌وجوی زنده استفاده کنی.";
      return;
    }
    setBrowseOpen(true);
    ageList.replaceChildren(...Object.entries(ages).filter(([key])=>["all","child","teen","adult"].includes(key)||data.audiences[key]>0).map(([key,label])=>filterButton(
      label+" · "+number.format(data.audiences[key]),key===audience,()=>{audience=key;shelf="all";load(0);}
    )));
    shelves.replaceChildren(filterButton("همهٔ رده‌ها",shelf==="all",()=>{shelf="all";load(0);}),
      ...data.classes.filter(row=>/^[0-9]$/.test(row.key)||row.count>0).map(row=>filterButton(
        (/^[0-9]$/.test(row.key)?number.format(Number(row.key))+" · ":"")+row.label+" · "+number.format(row.count),
        row.key===shelf,()=>{shelf=row.key;load(0);}
      )));
    const art=(typeof window!=="undefined"&&window.jaheshGameArt)||{icon:()=>"",tone:()=>"#0f766e"};
    for(const book of data.items){
      const item=document.createElement("li");
      item.className="book-card is-openable";
      item.setAttribute("style","--kind-tone:"+art.tone("book"));
      item.tabIndex=0;item.setAttribute("role","button");
      item.setAttribute("aria-label","جزئیات کتاب "+(book.title||"بدون عنوان"));
      const showDetail=()=>window.jaheshLibraryDetail?.open({...book,availability:"unknown"});
      item.onclick=showDetail;
      item.onkeydown=event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();showDetail();}};
      const cover=document.createElement("span");cover.className="book-art";
      cover.insertAdjacentHTML("afterbegin",art.icon("book"));
      const body=document.createElement("span");body.className="book-body";
      const title=document.createElement("strong");title.className="book-title";
      title.textContent=book.title||"بدون عنوان";body.append(title);
      if(book.author){const author=document.createElement("small");author.className="book-author";author.textContent=book.author;body.append(author);}
      const chips=document.createElement("span");chips.className="book-chips";
      const shelf=book.main_class||book.category;
      if(shelf){const chip=document.createElement("span");chip.className="book-chip";chip.textContent="رده "+shelf;chips.append(chip);}
      if(book.call_number){const chip=document.createElement("span");chip.className="book-chip is-call";chip.textContent="نشانه "+book.call_number;chips.append(chip);}
      const status=availabilityChip(book);if(status)chips.append(status);
      if(chips.childElementCount)body.append(chips);
      item.append(cover,body);
      results.append(item);
    }
    limit=data.limit;
    pages.hidden=data.total<=limit;
    previous.disabled=offset===0;next.disabled=offset+limit>=data.total;
    select("[data-page]").textContent=number.format(Math.floor(offset/limit)+1)+" از "+number.format(Math.ceil(data.total/limit));
    if(typeof window!=="undefined"&&window.JaheshPager)window.JaheshPager.attach({prev:previous,next:next,container:pages,offset,limit,total:data.total,label:"کتاب",onGo:target=>load(target)});
    const date=data.captured_at?new Intl.DateTimeFormat("fa-IR",{dateStyle:"medium",timeZone:"Asia/Tehran"}).format(new Date(data.captured_at)):"";
    status.textContent=(data.total?number.format(data.total)+" رکورد در این انتخاب. ":"در گزارش فعلی کتابی برای این انتخاب ثبت نشده است. ")+
      (date?"تاریخ گزارش: "+date+". ":"")+(data.complete_report?"":"گزارش فعلی بخشی از فهرست مرکز است. ")+
      (data.available_filter?"فقط کتاب‌هایی که آخرین بررسی نسخه‌شان «آمادهٔ امانت» بوده نمایش داده می‌شود؛ هر بررسی تازه ممکن است این وضعیت را عوض کند. ":"")+
      (data.newest_first?"مرتب‌سازی بر اساس جدیدترین سال انتشار. ":"")+
      (data.classes.some(row=>row.key==="unclassified"&&row.count>0)?"شمارهٔ ردهٔ بعضی کتاب‌ها هنوز از گزارش اصلی وارد نشده؛ این کتاب‌ها در «همهٔ رده‌ها» قابل جست‌وجو هستند. ":"")+
      "برای اطلاع از وضعیت امانت، از جست‌وجوی زنده استفاده کن.";
  }
  async function load(start){
    active?.abort();
    const request=new AbortController();active=request;
    offset=start;
    const timeout=setTimeout(()=>request.abort(),12000);
    status.textContent="در حال دریافت فهرست کتاب‌ها…";
    browseToggle.disabled=true;results.replaceChildren();pages.hidden=true;
    try{
      const data=typeof jaheshPreviewRead==="function"?await jaheshPreviewRead("library/catalog/browse",{audience,shelf,query,offset,available:availableOnly,newest:newestFirst}):await (async()=>{
      const endpoint=await connectionEndpoint();
      if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw new Error();
      const url=new URL("/library/catalog/browse",endpoint);
      url.search=new URLSearchParams({audience,shelf,query,offset,available:availableOnly?1:0,newest:newestFirst?1:0});
      const response=await fetch(url,{credentials:"omit",cache:"no-store",redirect:"error",signal:request.signal});
      if(!response.ok)throw new Error();
      return response.json();
      })();
      if(active===request&&!request.signal.aborted)render(data);
    }catch{
      if(active===request)status.textContent="دریافت فهرست ممکن نشد. دوباره تلاش کن؛ این پیام به معنی نبود کتاب نیست.";
    }finally{
      clearTimeout(timeout);
      if(active===request){
        browseToggle.disabled=false;
      }
    }
  }
  browseToggle.onclick=()=>{
    if(!filters.hidden){active?.abort();setBrowseOpen(false);return;}
    setBrowseOpen(true);load(0);
  };
  closeButton.onclick=()=>{
    active?.abort();setBrowseOpen(false);
    browseToggle.scrollIntoView?.({behavior:"smooth",block:"center"});
    browseToggle.focus?.({preventScroll:true});
  };
  previous.onclick=()=>load(Math.max(0,offset-limit));
  next.onclick=()=>load(offset+limit);
  select("[data-browse-filters] form").onsubmit=event=>{event.preventDefault();query=select("[data-browse-filters] input").value.trim();load(0);};
  paintQuickFilters();
})();
/* content.js */
"use strict";
(() => {
  const host=document.querySelector('[data-view="booking"]');
  if(!host)return;
  const section=document.createElement("section");section.className="reservation-panel";
  const button=document.createElement("button"),status=document.createElement("p"),shows=document.createElement("div");
  const heading=document.createElement("h2");heading.textContent="فیلم‌ها و سانس‌های سینما جهش";
  button.type="button";button.className="secondary";button.textContent="به‌روزرسانی فیلم‌ها و سانس‌ها";
  status.setAttribute("role","status");shows.className="public-films";section.classList.add("cinema-program");
  section.append(heading,button,status,shows);
  const choices=host.querySelector?.(".booking-choices");
  if(choices)choices.after(section);else host.prepend(section);
  section.hidden=host.dataset?.bookingTheme!=="cinema";
  const syncSection=kind=>{
    const theme=host.dataset?.bookingTheme;
    section.hidden=theme?theme!=="cinema":kind!=="cinema";
  };
  document.addEventListener("jahesh-booking-section",event=>{
    const kind=event.detail?.kind;
    if(!host.dataset){syncSection(kind);return;}
    if(typeof queueMicrotask==="function")queueMicrotask(()=>syncSection(kind));else syncSection(kind);
  });
  document.addEventListener("jahesh-view-changed",event=>{if(event.detail?.view==="booking")syncSection();});
  let previous=null;
  let posterOrigin="";
  const SHOWS_CACHE="jahesh-cache-cinema-shows";
  const readShowsCache=()=>{try{const raw=localStorage.getItem(SHOWS_CACHE);if(!raw)return null;const parsed=JSON.parse(raw);if(parsed&&Array.isArray(parsed.shows))return {at:Number(parsed.at)||0,shows:parsed.shows};return null;}catch{return null;}};
  const writeShowsCache=list=>{try{localStorage.setItem(SHOWS_CACHE,JSON.stringify({at:Date.now(),shows:list}));}catch{}};
  const showsStamp=at=>{try{return at?new Intl.DateTimeFormat("fa-IR",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Tehran"}).format(new Date(at)):"";}catch{return "";}};
  const posterSource=value=>{
    if(typeof value!=="string"||!value)return "";
    return value.startsWith("/")?posterOrigin+value:value;
  };
  const paintShows=list=>{
    shows.replaceChildren();
    const films=new Map();
    for(const show of list){
      if(!Number.isSafeInteger(show.id)||!Number.isFinite(Date.parse(show.starts_at)))continue;
      const key=show.film_id||show.id;
      if(!films.has(key))films.set(key,[]);
      films.get(key).push(show);
    }
    for(const screenings of films.values()){
      screenings.sort((first,second)=>Date.parse(first.starts_at)-Date.parse(second.starts_at));
      const show=screenings[0];
      const card=document.createElement("article");card.className="public-screening";
      const title=document.createElement("h3"),description=document.createElement("p"),price=document.createElement("p");
      title.textContent=show.title;description.textContent=show.description;
      price.textContent=show.duration_minutes?new Intl.NumberFormat("fa-IR").format(show.duration_minutes)+" دقیقه":"سانس‌های قابل انتخاب";
      card.append(title,description,price);
      const poster=posterSource(show.poster);
      if(/^data:image\/(png|jpeg|webp);base64,/.test(poster)||/^https:\/\//.test(poster)){
        const image=document.createElement("img");image.src=poster;image.alt=show.title;image.width=112;image.height=160;image.decoding="async";image.loading="lazy";card.append(image);
      }
      if(typeof show.trailer_url==="string"){
        try{
          const address=new URL(show.trailer_url);
          if(address.protocol==="https:"&&address.hostname.includes(".")&&!address.username&&!address.password){
            const trailer=document.createElement("a");trailer.href=address.href;trailer.target="_blank";
            trailer.rel="noopener noreferrer";trailer.referrerPolicy="no-referrer";
            trailer.className="secondary public-trailer";trailer.textContent="تماشای تیزر فیلم ↗";
            card.append(trailer);
            if(/\.(mp4|webm|ogg|ogv|mov|m4v)$/i.test(address.pathname)){
              const video=document.createElement("video");video.className="public-trailer-video";
              video.controls=true;video.preload="none";video.playsInline=true;video.src=address.href;
              video.setAttribute("referrerpolicy","no-referrer");card.append(video);
            }
          }
        }catch{}
      }
      const slots=document.createElement("div");slots.className="public-showtimes";
      for(const screening of screenings){
        const row=document.createElement("div");row.className="public-showtime";
        const label=document.createElement("p");
        const time=document.createElement("strong"),detail=document.createElement("small");
        time.textContent=new Intl.DateTimeFormat("fa-IR",{dateStyle:"full",timeStyle:"short",timeZone:"Asia/Tehran"}).format(new Date(screening.starts_at));
        detail.textContent=(screening.hall||"سالن مرکز")+" · هر بلیت "+new Intl.NumberFormat("fa-IR").format(screening.price)+" تومان · "+new Intl.NumberFormat("fa-IR").format(screening.remaining)+" جای باقی‌مانده";
        label.append(time,detail);
        const select=document.createElement("button");select.type="button";select.className="primary";
        select.disabled=!screening.booking_enabled||screening.remaining<=0;
        select.textContent=screening.remaining<=0?"ظرفیت تکمیل":screening.booking_enabled?"انتخاب این سانس و ادامه رزرو":"رزرو این سانس فعال نیست";
        select.addEventListener("click",()=>document.dispatchEvent(new CustomEvent("jahesh-cinema-selected",{detail:{show_id:screening.id,title:screening.title}})));
        row.append(label,select);slots.append(row);
      }
      card.append(slots);
      shows.append(card);
    }
    return films.size;
  };
  const load=async(background=false)=>{
    if(button.disabled)return;
    button.disabled=true;
    let usedCache=false;
    if(!background&&!previous){
      const cached=readShowsCache();
      if(cached&&cached.shows.length){
        paintShows(cached.shows);
        usedCache=true;
        const stamp=showsStamp(cached.at);
        status.textContent="نمایش نسخهٔ ذخیره‌شده"+(stamp?" ("+stamp+")":"")+"؛ در حال به‌روزرسانی…";
      }else status.textContent="در حال دریافت برنامه اکران…";
    }else if(!background)status.textContent="در حال دریافت برنامه اکران…";
    const fetchContent=async()=>{
      const endpoint=await connectionEndpoint();
      if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw new Error("نشانی مرکز معتبر نیست.");
      posterOrigin=endpoint.slice(0,-8);
      const response=await fetch(posterOrigin+"/center-content",{credentials:"omit",redirect:"error",cache:"no-store",
        ...(typeof AbortSignal!=="undefined"&&typeof AbortSignal.timeout==="function"?{signal:AbortSignal.timeout(30000)}:{})});
      if(!response.ok)throw new Error("دریافت اطلاعات تازه مرکز ممکن نشد.");
      return response.json();
    };
    try{
      const data=typeof jaheshPreviewRead==="function"?await jaheshPreviewRead("center-content"):await (async()=>{
        try{return await fetchContent();}
        catch(first){
          if(typeof connectionEndpoint==="function"&&typeof connectionEndpoint.invalidate==="function")connectionEndpoint.invalidate();
          return fetchContent();
        }
      })();
      if(!data.sections||!Array.isArray(data.shows))throw new Error("پاسخ مرکز معتبر نیست.");
      const snapshot={sections:JSON.stringify(data.sections),builder:JSON.stringify(data.builder||{}),shows:JSON.stringify(data.shows),branding:JSON.stringify(data.branding||{})};
      if(snapshot.sections!==previous?.sections)document.dispatchEvent(new CustomEvent("jahesh-center-content",{detail:data.sections}));
      if(snapshot.branding!==previous?.branding)document.dispatchEvent(new CustomEvent("jahesh-center-branding",{detail:data.branding||{}}));
      if(typeof jaheshPreviewRead!=="function"&&(snapshot.builder!==previous?.builder||snapshot.sections!==previous?.sections))document.dispatchEvent(new CustomEvent("jahesh-center-builder",{detail:data.builder||{}}));
      if(background&&snapshot.shows===previous?.shows){previous=snapshot;return;}
      writeShowsCache(data.shows);
      const count=paintShows(data.shows);
      status.textContent=count?"":"فعلاً فیلم و سانسی برای رزرو عمومی منتشر نشده است؛ پس از انتشار برنامه توسط مرکز همین‌جا نمایش داده می‌شود.";
      previous=snapshot;
    }catch(error){
      if(!background||!previous){
        if(!usedCache)shows.replaceChildren();
        if(previous)previous.shows=null;
        status.textContent=error.message+" دریافت برنامه ناموفق بود؛ این خطا به معنی نبودن اکران نیست.";
      }
    }
    finally{button.disabled=false;}
  };
  button.addEventListener("click",()=>load());
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)void load(true);});
  if(typeof setInterval==="function")setInterval(()=>{if(!document.hidden)void load(true);},60000);
  load();
})();
/* feedback_motion.js */
"use strict";
(() => {
  let lastButton = null;
  const floating = target => {
    try { return typeof getComputedStyle === "function" && getComputedStyle(target).position === "fixed"; } catch { return false; }
  };
  document.addEventListener("click", event => {
    const button = event.target?.closest?.("button, a.primary, a.secondary, .link-button");
    if (button && !button.disabled && !floating(button)) lastButton = button;
  }, true);
  const original = window.fetch;
  if (typeof original !== "function") return;
  window.fetch = function (...args) {
    const button = lastButton;
    if (button && !button.classList.contains("is-busy")) {
      button.classList.add("is-busy");
      button.setAttribute("aria-busy", "true");
    }
    return original.apply(this, args).finally(() => {
      if (button) {
        button.classList.remove("is-busy");
        button.removeAttribute("aria-busy");
      }
    });
  };
})();
/* profile_center.js */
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
/* club.js */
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
/* branding.js */
"use strict";
(() => {
  const image=value=>typeof value==="string"&&/^data:image\/(png|jpeg|webp);base64,/.test(value)?value:"";
  const text=(value,limit)=>typeof value==="string"?value.slice(0,limit):"";
  const link=value=>{const raw=String(value||"");if(raw.startsWith("#managed-"))return raw;if(raw.startsWith("https://"))return raw;return "";};
  const tones=new Set(["info","celebration","birthday","condolence"]);
  let state={};

  const bannerHost=()=>document.getElementById("center-brand-banner");
  function renderBanner(data){
    const banner=data.banner&&typeof data.banner==="object"?data.banner:{};
    const active=data.banner_window?.active===true&&Boolean(banner.enabled);
    let host=bannerHost();
    if(!active){if(host)host.remove();return;}
    if(!host){
      host=document.createElement("aside");
      host.id="center-brand-banner";
      host.className="brand-banner";
      host.setAttribute("role","status");
      const main=document.getElementById("main");
      if(main&&main.firstChild)main.insertBefore(host,main.firstChild);else if(main)main.append(host);else return;
    }
    host.className="brand-banner brand-banner-"+(tones.has(banner.tone)?banner.tone:"info");
    host.replaceChildren();
    const art=image(banner.image);
    if(art){const node=document.createElement("img");node.src=art;node.alt="";node.decoding="async";node.loading="lazy";node.className="brand-banner-art";host.append(node);}
    const body=document.createElement("div");
    body.className="brand-banner-text";
    const strong=document.createElement("strong");strong.textContent=text(banner.text,160);body.append(strong);
    const note=text(banner.subtext,300);
    if(note){const small=document.createElement("small");small.textContent=note;body.append(small);}
    host.append(body);
    const href=link(banner.link);
    if(href){
      const anchor=document.createElement("a");
      anchor.className="brand-banner-link";anchor.href=href;anchor.textContent="بیشتر ببین ←";
      if(/^https:/.test(href)){anchor.target="_blank";anchor.rel="noopener noreferrer";anchor.referrerPolicy="no-referrer";}
      host.append(anchor);
    }
  }

  function renderHero(data){
    const hero=document.querySelector('[data-view="home"] .showcase-hero');
    if(!hero)return;
    const art=image(data.hero_image);
    if(art){hero.dataset.brandHero="true";hero.style.setProperty("--brand-hero-image",'url("'+art+'")');}
    else{delete hero.dataset.brandHero;hero.style.removeProperty("--brand-hero-image");}
    const badge=text(data.hero_badge,60);
    if(badge){const node=hero.querySelector(":scope > span");if(node)node.textContent=badge;}
    const title=text(data.hero_title,120);
    if(title){const node=hero.querySelector("h1");if(node){node.textContent=title;node.classList.add("brand-hero-title");}}
    const intro=text(data.hero_intro,400);
    if(intro){const node=hero.querySelector("p");if(node)node.textContent=intro;}
  }

  function renderLogo(data){
    const mark=document.querySelector(".topbar .brand-mark");
    if(!mark)return;
    const art=image(data.logo_image);
    if(!art){const existing=mark.querySelector("img");if(existing)existing.remove();mark.classList.remove("brand-mark-image");mark.textContent="ج";return;}
    mark.classList.add("brand-mark-image");
    let node=mark.querySelector("img");
    if(!node){node=document.createElement("img");node.alt="";mark.replaceChildren(node);}
    node.src=art;node.decoding="async";node.width=34;node.height=34;
  }

  function renderPoster(data){
    const home=document.querySelector('[data-view="home"]');
    if(!home)return;
    const existing=home.querySelector("#center-brand-poster");
    const art=image(data.poster_image);
    const caption=text(data.poster_caption,200);
    if(!art&&!caption){if(existing)existing.remove();return;}
    let card=existing;
    if(!card){
      card=document.createElement("article");
      card.id="center-brand-poster";
      card.className="brand-poster";
      const anchor=home.querySelector(".showcase-shortcuts")||home.querySelector(".showcase-hero");
      if(anchor&&anchor.after)anchor.after(card);else home.append(card);
    }
    card.replaceChildren();
      if(art){const node=document.createElement("img");node.src=art;node.alt=caption||"پوستر مرکز";node.decoding="async";node.loading="lazy";node.className="brand-poster-art";card.append(node);}
    if(caption){const node=document.createElement("p");node.className="brand-poster-caption";node.textContent=caption;card.append(node);}
    const href=link(data.poster_link);
    if(href){
      const anchor=document.createElement("a");
      anchor.className="primary link-button brand-poster-link";anchor.href=href;anchor.textContent="دیدن جزئیات ←";
      if(/^https:/.test(href)){anchor.target="_blank";anchor.rel="noopener noreferrer";anchor.referrerPolicy="no-referrer";}
      card.append(anchor);
    }
  }

  function apply(data){
    state=data&&typeof data==="object"?data:{};
    renderBanner(state);
    renderHero(state);
    renderLogo(state);
    renderPoster(state);
  }

  window.JaheshWebBranding=Object.freeze({apply,state:()=>state,banner:()=>bannerHost()});
  document.addEventListener("jahesh-center-branding",event=>apply(event.detail));
  document.addEventListener("jahesh-center-builder",()=>{
    if(globalThis.Promise&&typeof Promise.resolve==="function")Promise.resolve().then(()=>apply(state));
  });
})();
/* home_design.js */
"use strict";
(() => {
  if(typeof Object.hasOwn!=="function")Object.hasOwn=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const fields={
    brand:["نام مرکز",".brand strong"],subtitle:["نام مجموعه",".brand small"],
    eyebrow:["متن بالای عنوان",'.welcome > span'],title:["عنوان اصلی","#home-title"],
    intro:["معرفی اصلی",".welcome p"],feature_label:["نام بازیکده",".feature small"],
    feature_title:["عنوان کارت بازیکده",".feature strong"],feature_link:["متن دکمه بازیکده",".feature-link"],
    services_title:["عنوان خدمات",".section-heading h2"],services_link:["دکمه همه خدمات",".section-heading button"],
    channel_title:["عنوان کانال",".channel-card strong"],channel_intro:["توضیح کانال",".channel-card small"],
    channel_button:["دکمه کانال",".channel-card b"],account_button:["دکمه ورود","#home-account-entry"],
    notice:["توضیح پایین صفحه",'[data-view="home"] > .notice']
  };
  for(const [section,label] of Object.entries({cinema:"سینما",library:"کتابخانه",cafe:"کافه",events:"رویدادها",tournaments:"مسابقات"})){
    fields[section+"_title"]=["عنوان کارت "+label,`.tile[data-service="${section}"] strong`];
    fields[section+"_intro"]=["توضیح کارت "+label,`.tile[data-service="${section}"] small`];
  }
  const apply=values=>{
    for(const [key,value] of Object.entries(values||{})){
      if(!Object.hasOwn(fields,key)||typeof value!=="string"||value.length>2000)continue;
      const node=document.querySelector(fields[key][1]);
      if(node)node.textContent=value;
    }
  };
  const destinations={home:"خانه",services:"خدمات",booking:"رزرو",news:"خبرها",feedback:"نظر شما",account:"حساب من",tournaments:"مسابقات",games:"بازیکده",cinema:"سینما",cafe:"کافه",library:"کتابخانه",events:"رویدادها",classes:"کلاس‌ها",club:"باشگاه",space:"فضای مطالعه"};
  const bookingKeys=["games","cinema","cafe"];
  const definitions={
    home:[
      ["welcome","معرفی صفحه",".welcome","sections"],["feature","کارت بازیکده",".feature","sections"],
      ["services_heading","سربرگ خدمات",".section-heading","sections"],["tiles","شبکهٔ خدمات",".service-grid","sections"],
      ["channel","کارت کانال",".channel-card","sections"],["account_button","ورود و ثبت‌نام","#home-account-entry","sections",true],
      ["notice","توضیح پایانی",'.notice',"sections",true],
      ...["cinema","library","cafe","events","tournaments"].map(key=>["tile_"+key,destinations[key],'.tile[data-service="'+key+'"]',"tiles"]),
      ...Object.entries(fields).filter(([key])=>!["brand","subtitle","account_button","notice"].includes(key)).map(([key,[label,selector]])=>[key,label,selector,"",true])
    ],
    services:[["heading","سربرگ",".page-heading","sections"],["list","فهرست خدمات","#all-services","sections"]],
    booking:[["heading","سربرگ رزرو",".page-heading",""],["form","گزینه‌های رزرو",".service-list",""]],
    news:[["heading","سربرگ",".page-heading","sections"],["calendar","کارت تقویم",".news-card","sections"]],
    feedback:[["heading","سربرگ",".page-heading",""]],
    account:[["return","دکمهٔ بازگشت",'[data-go="home"]',"",true]],
    tournaments:[["title","عنوان","h1","sections",true],["intro","معرفی","p:not([id])","sections",true]],
    dialog:[["art","نشان خدمت","#dialog-art","sections"],["title","عنوان","#dialog-title","sections",true],["intro","معرفی","#dialog-description","sections",true],["features","امکانات","#dialog-features","sections"],["status","وضعیت","#dialog-state","sections",true]]
  };
  const liveStyles=new WeakMap();
  const mediaPath=/^\/api\/public-center\/media\/[0-9a-f-]{36}$/;
  const backgroundUrl=value=>{
    const text=typeof value==="string"?value:"";
    if(/^https:\/\//.test(text))return text;
    if(mediaPath.test(text))return typeof window.JaheshMediaUrl==="function"?window.JaheshMediaUrl(text):location.origin+text;
    return "";
  };
  function styleElement(node,style={}){
    const background=backgroundUrl(style.bg_image);
    const bgImage=background?'url("'+background.replace(/["\\\n\r]/g,"")+'")':null;
    const properties={color:style.color,"background-color":style.background,"font-size":style.font_size&&style.font_size+"px",
      "font-weight":style.weight,"font-family":style.font,"text-align":style.align,"direction":style.dir,
      "line-height":style.line_height,
      "inline-size":style.width&&style.width+"%","min-block-size":style.height&&style.height+"px",
      "border-radius":style.radius!=null?style.radius+"px":null,"padding":style.padding!=null?style.padding+"px":null,
      "background-image":bgImage||(style.effect==="none"||style.background?"none":null),
      "background-size":bgImage?"cover":null,"background-position":bgImage?"center":null,
      "box-shadow":style.effect==="shadow"?"0 8px 24px #350d2840":style.effect==="none"?"none":null,
      "outline":style.effect==="outline"?"2px solid currentColor":style.effect==="none"?"none":null,
      display:style.hidden?"none":null};
    if(!liveStyles.has(node))liveStyles.set(node,new Map());
    const originals=liveStyles.get(node);
    for(const [property,value] of Object.entries(properties)){
      if(value){
        if(!originals.has(property))originals.set(property,[node.style.getPropertyValue(property),node.style.getPropertyPriority(property)]);
        node.style.setProperty(property,String(value),"important");
      }else if(originals.has(property)){
        const [original,priority]=originals.get(property);node.style.setProperty(property,original,priority);originals.delete(property);
      }
    }
  }
  let pages=[],serviceScope=null;
  const slots=new WeakMap(),originalText=new WeakMap();
  function surface(key){
    const builtin=document.querySelector('[data-view="'+(bookingKeys.includes(key)?"booking":key)+'"]');
    if(builtin)return builtin;
    if(Object.hasOwn(destinations,key))return document.getElementById("service-dialog");
    return document.getElementById("managed-page-"+key);
  }
  function elements(key){
    const root=surface(key);
    if(!root)return [];
    const kind=bookingKeys.includes(key)?"booking":Object.hasOwn(definitions,key)?key:Object.hasOwn(destinations,key)?"dialog":"custom";
    const entries=[...(definitions[kind]||[["title","عنوان صفحه","h1","",true]])];
    if(["services","booking","news","feedback"].includes(kind)){
      for(const [id,label,tag] of [["title","عنوان صفحه","h1"],["intro","معرفی صفحه","p"],["eyebrow","متن بالای عنوان","span"]])
        entries.push([id,label,".page-heading "+tag,"",true]);
    }
    const nodes=entries.map(([id,label,selector,group,editable])=>({id,label,group,editable,node:root.querySelector(selector)})).filter(item=>item.node);
    if(key==="home")for(const id of ["brand","subtitle"]){
      const [label,selector]=fields[id],node=document.querySelector(selector);
      if(node)nodes.push({id,label,group:"",editable:true,node});
    }
    if(key==="services")for(const service of Object.keys(destinations)){
      const node=root.querySelector('#all-services [data-service="'+service+'"]');
      if(node)nodes.push({id:"row_"+service,label:destinations[service],group:"rows",node});
    }
    return nodes;
  }
  function applyPage(key){
    if(!key)return;
    const page=pages.find(item=>item.id===key);
    const nodes=elements(key),groups={};
    for(const item of nodes){
      const style=page?.elements?.[item.id]||{};
      styleElement(item.node,style);
      if(item.editable){
        if(typeof style.text==="string"){
          if(!originalText.has(item.node))originalText.set(item.node,item.node.textContent);
          if(item.node.textContent!==style.text)item.node.textContent=style.text;
        }else if(originalText.has(item.node)){
          item.node.textContent=originalText.get(item.node);originalText.delete(item.node);
        }
      }
      if(item.group)(groups[item.group]||=[]).push(item);
    }
    for(const [group,items] of Object.entries(groups)){
      if(!items.every(item=>item.node.parentNode===items[0].node.parentNode))continue;
      for(const {node} of items)if(!slots.has(node)){
        const slot=document.createComment("design-slot");node.before(slot);slots.set(node,slot);
      }
      const order=page?.order?.[group]||[];
      const sorted=[...order.map(id=>items.find(item=>item.id===id)).filter(Boolean),...items.filter(item=>!order.includes(item.id))];
      items.forEach(({node},index)=>{const slot=slots.get(node);if(slot.nextSibling!==sorted[index].node)slot.after(sorted[index].node);});
    }
  }
  function activate(key){
    if(serviceScope!==key){
      for(const shared of ["booking","dialog"])for(const {node} of elements(shared))if(originalText.has(node))originalText.delete(node);
      serviceScope=key;
    }
    applyPage(key);
  }
  function reset(key){
    for(const {node} of elements(key)){
      if(originalText.has(node)){
        node.textContent=originalText.get(node);originalText.delete(node);
      }
    }
  }
  window.JaheshHomeDesign=Object.freeze({fields,apply,destinations,elements,activate,applyPage,reset,styleElement,surface});
  document.addEventListener("jahesh-center-builder",event=>{
    apply(event.detail?.home);
    pages=(event.detail?.pages||[]).filter(page=>page.published!==false);
    for(const key of ["home","services","news","feedback","account","tournaments"])applyPage(key);
    const theme=event.detail?.theme||{},root=document.documentElement;
    applyPage(serviceScope||root.dataset.designScope||"booking");
    root.dataset.homeDesignTheme="true";
    for(const key of ["accent","background","surface","text","heading_weight","font_family"]){
      if(theme[key])root.style.setProperty("--home-"+key.replaceAll("_","-"),String(theme[key]));
      else root.style.removeProperty("--home-"+key.replaceAll("_","-"));
    }
  });
})();
/* builder.js */
"use strict";
(() => {
  if(typeof Object.hasOwn!=="function")Object.hasOwn=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const mediaPath=/^\/api\/public-center\/media\/[0-9a-f-]{36}$/;
  let mediaOrigin="";
  const mediaUrl=value=>{
    const text=String(value||"");
    if(!mediaPath.test(text))return "";
    return (mediaOrigin||location.origin)+text;
  };
  const safeUrl=value=>{const text=String(value||"");if(text.startsWith("#"))return text;if(mediaPath.test(text))return mediaUrl(text);try{const url=new URL(text,location.href);return url.protocol==="https:"?url.href:"";}catch{return "";}};
  window.JaheshMediaUrl=mediaUrl;
  const blockNode=block=>{const text=String(block.text||"");if(block.type==="heading"){const node=document.createElement(block.level==="h3"?"h3":"h2");node.textContent=text;return node;}if(block.type==="text"){const node=document.createElement("p");node.textContent=text;return node;}if(block.type==="divider"){const node=document.createElement("hr");node.style.borderColor=block.color||"#d8e7e0";return node;}if(block.type==="shape"){const node=document.createElement("div");node.className="managed-shape managed-shape-"+(block.shape||"circle");node.style.background=block.color||"#177667";return node;}if(block.type==="button"){const node=document.createElement("a");node.className=(block.variant==="secondary"?"secondary":block.variant==="outline"?"managed-button-outline":"primary")+" link-button";node.textContent=text||"مشاهده";node.href=safeUrl(block.href)||"#home";if(/^https:/.test(node.href)){node.target="_blank";node.rel="noopener noreferrer";}return node;}if(block.type==="image"){const node=document.createElement("img");const url=safeUrl(block.href);if(url)node.src=url;node.alt=String(block.alt||"");node.loading="lazy";return node;}if(block.type==="gallery"){const node=document.createElement("div");node.className="managed-gallery";for(const line of text.split("\n").map(item=>item.trim()).filter(Boolean)){const [rawUrl,...rest]=line.split("|");const url=safeUrl(rawUrl);if(!url)continue;const img=document.createElement("img");img.src=url;img.alt=rest.join("|").trim();img.loading="lazy";node.append(img);}return node;}if(block.type==="faq"){const node=document.createElement("div");node.className="managed-faq";for(const line of text.split("\n").map(item=>item.trim()).filter(Boolean)){const [question,...rest]=line.split("|");const details=document.createElement("details");const summary=document.createElement("summary");summary.textContent=question.trim();const answer=document.createElement("p");answer.textContent=rest.join("|").trim();details.append(summary,answer);node.append(details);}return node;}if(block.type==="list"){const node=document.createElement("ul");node.className="managed-list";for(const line of text.split("\n").map(item=>item.trim().replace(/^[-*•]\s*/,"")).filter(Boolean)){const li=document.createElement("li");li.textContent=line;node.append(li);}return node;}if(block.type==="quote"){const node=document.createElement("blockquote");node.className="managed-quote";const lines=text.split("\n").map(item=>item.trim()).filter(Boolean);const paragraph=document.createElement("p");paragraph.textContent=lines.shift()||"";node.append(paragraph);if(lines.length){const cite=document.createElement("cite");cite.textContent=lines.join(" ");node.append(cite);}return node;}if(block.type==="spacer"){const node=document.createElement("div");node.className="managed-spacer";return node;}if(block.type==="columns"){const node=document.createElement("div");node.className="managed-columns";for(const line of text.split("\n").map(item=>item.trim()).filter(Boolean)){const [title,...rest]=line.split("|");const column=document.createElement("div");column.className="managed-column";const heading=document.createElement("h3");heading.textContent=title.trim();const paragraph=document.createElement("p");paragraph.textContent=rest.join("|").trim();column.append(heading,paragraph);node.append(column);}return node;}if(block.type==="table"){const node=document.createElement("table");node.className="managed-table";const lines=text.split("\n").map(item=>item.trim()).filter(Boolean);const head=document.createElement("thead");const headRow=document.createElement("tr");for(const cell of (lines.shift()||"").split("|")){const th=document.createElement("th");th.textContent=cell.trim();headRow.append(th);}head.append(headRow);node.append(head);const body=document.createElement("tbody");for(const line of lines){const row=document.createElement("tr");for(const cell of line.split("|")){const td=document.createElement("td");td.textContent=cell.trim();row.append(td);}body.append(row);}node.append(body);return node;}if(block.type==="video"){const url=safeUrl(block.href);if(url&&/\.(mp4|webm|ogg)(\?|$)/i.test(url)){const node=document.createElement("video");node.controls=true;node.preload="metadata";node.src=url;node.className="managed-video";return node;}const node=document.createElement("a");node.className="primary link-button";node.textContent=text||"تماشای ویدیو";node.href=url||"#home";if(/^https:/.test(node.href)){node.target="_blank";node.rel="noopener noreferrer";}return node;}const node=document.createElement("article");node.className="managed-section";node.style.background=block.background||"#eef6f2";const lines=text.split("\n");if(lines[0]){const title=document.createElement("h2");title.textContent=lines.shift();node.append(title);}if(lines.join("\n")){const paragraph=document.createElement("p");paragraph.textContent=lines.join("\n");node.append(paragraph);}return node;};
  const design=window.JaheshHomeDesign;
  let pages=[];
  function renderScope(key){
    const root=design.surface(key);
    if(!root)return;
    for(const mount of root.querySelectorAll(".managed-builder-content"))mount.remove();
    const mounts=new Map();
    const anchors=design.elements(key);
    for(const [index,block] of (pages.find(page=>page.id===key)?.blocks||[]).entries()){if(block.hidden)continue;
      const anchor=anchors.find(item=>item.group==="sections"&&item.id===block.before)?.node;
      if(!mounts.has(anchor)){
        const mount=document.createElement("div");
        mount.className="managed-builder-content";
        if(anchor)anchor.before(mount);else root.append(mount);
        mounts.set(anchor,mount);
      }
      const node=blockNode(block);
      if(block.anchor&&/^[A-Za-z0-9_-]{1,40}$/.test(block.anchor))node.id=block.anchor;
      node.dataset.designBlock=String(index);
      if(["heading","text","button","section"].includes(block.type))node.dataset.designBlockEdit=block.type==="section"?"section":"text";else if(["list","quote","faq","columns","video","table"].includes(block.type))node.dataset.designBlockEdit=block.type;
      node.style.textAlign=block.align||"right";
      design.styleElement(node,block.style);
      mounts.get(anchor).append(node);
    }
  }
  document.addEventListener("jahesh-design-scope",event=>renderScope(event.detail.key));
  let lastBuilder=null,mediaResolved=false;
  function applyBuilder(data){
    lastBuilder=data;
    const theme=data.theme||{},root=document.documentElement;
    for(const [key,property] of Object.entries({font_family:"--builder-font",accent:"--builder-accent",background:"--builder-background",surface:"--builder-surface",text:"--builder-text",heading_weight:"--builder-heading-weight"})){
      if(theme[key])root.style.setProperty(property,theme[key]);else root.style.removeProperty(property);
    }
    pages=(data.pages||[]).filter(page=>page&&/^[A-Za-z0-9_-]{1,80}$/.test(page.id)&&page.published!==false);
    const custom=pages.filter(page=>!Object.hasOwn(design.destinations,page.id));
    for(const node of document.querySelectorAll("[data-builder-custom]"))if(!custom.some(page=>page.id===node.dataset.builderCustom))node.remove();
    for(const page of custom){
      let view=document.getElementById("managed-page-"+page.id);
      if(!view){
        view=document.createElement("section");
        view.id="managed-page-"+page.id;
        view.dataset.builderCustom=page.id;
        view.dataset.view="managed-"+page.id;
        view.hidden=true;
        view.className="managed-builder-page";
        view.innerHTML='<button type="button" class="secondary" data-go="home">بازگشت به خانه</button><h1></h1>';
        document.getElementById("main")?.append(view);
      }
      view.querySelector("h1").textContent=page.title||"صفحهٔ مرکز";
      design.applyPage(page.id);
      renderScope(page.id);
    }
    for(const key of ["home","services","news","feedback","account","tournaments"])renderScope(key);
    renderScope(document.documentElement.dataset.designScope||"booking");
  }
  async function resolveMediaOrigin(){
    if(mediaResolved||typeof connectionEndpoint!=="function")return;
    mediaResolved=true;
    try{
      const endpoint=String(await connectionEndpoint()||"");
      if(/^https:\/\/[a-z0-9.-]+\/connect$/i.test(endpoint)){mediaOrigin=endpoint.slice(0,-8);if(lastBuilder)applyBuilder(lastBuilder);}
    }catch{}
  }
  document.addEventListener("jahesh-center-builder",event=>{
    applyBuilder(event.detail||{});
    resolveMediaOrigin();
  });
  window.addEventListener("hashchange",openLinkedPage);
  document.addEventListener("click",event=>{
    const link=event.target.closest('a[href^="#"]');
    if(link&&!link.closest("[data-view]")&&!link.matches(".brand"))return;
    if(link&&link.hash===location.hash&&link.hash.startsWith("#managed-"))openLinkedPage();
  });
  function openLinkedPage(){
    const key=location.hash.slice(1);
    if(pages.some(page=>"managed-"+page.id===key)&&document.getElementById("managed-page-"+key.slice(8)))
      document.dispatchEvent(new CustomEvent("jahesh-open-designed-page",{detail:{key}}));
  }
  document.addEventListener("jahesh-center-builder",openLinkedPage);
})();
/* tournaments.js */
"use strict";
(() => {
  const host=document.getElementById("public-tournaments-list");
  if(!host)return;
  const status=document.getElementById("public-tournaments-status");
  const refresh=document.getElementById("public-tournaments-refresh");
  const filtersBar=document.getElementById("public-tournaments-filters");
  const formatFilter=document.getElementById("public-tournaments-format");
  const audienceFilter=document.getElementById("public-tournaments-audience");
  const ageFilter=document.getElementById("public-tournaments-age");
  const stages={registration:"ثبت‌نام و قرعه‌کشی",groups:"مرحله گروهی",knockout:"مرحله حذفی",final:"فینال",awards:"اختتامیه و جوایز"};
  let revision=0,currentId=null,loaded=false,loadedAt=0;
  const deepId=()=>{
    try{
      if(typeof URLSearchParams==="undefined"||typeof location==="undefined")return null;
      const value=new URLSearchParams(location.search||"").get("tournament");
      const parsed=Number(value);
      return Number.isFinite(parsed)&&parsed>0?parsed:null;
    }catch{return null;}
  };
  const syncUrl=id=>{
    try{
      if(typeof history==="undefined"||typeof history.replaceState!=="function"||typeof URLSearchParams==="undefined"||typeof location==="undefined")return;
      const params=new URLSearchParams(location.search||"");
      if(id)params.set("tournament",String(id));else params.delete("tournament");
      const query=params.toString();
      history.replaceState(null,"",location.pathname+(query?"?"+query:"")+(location.hash||""));
    }catch{}
  };
  const initialId=deepId();
  const CACHE_KEY="jahesh-cache-tournaments";
  const readCache=()=>{try{const raw=localStorage.getItem(CACHE_KEY);if(!raw)return null;const parsed=JSON.parse(raw);if(Array.isArray(parsed))return {at:0,items:parsed};if(parsed&&Array.isArray(parsed.items))return {at:Number(parsed.at)||0,items:parsed.items};return null;}catch{return null;}};
  const writeCache=items=>{try{localStorage.setItem(CACHE_KEY,JSON.stringify({at:Date.now(),items}));}catch{}};
  const cacheStamp=at=>{try{return at?new Intl.DateTimeFormat("fa-IR",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Tehran"}).format(new Date(at)):"";}catch{return "";}};
  const number=value=>new Intl.NumberFormat("fa-IR").format(Number(value||0));
  const audiences={mixed:"مختلط",male:"پسران / آقایان",female:"دختران / بانوان"};
  const ages={open:"آزاد",kids:"کودکان (تا ۹ سال)",teens:"نوجوانان (۱۰ تا ۱۷ سال)",youth:"جوانان (۱۸ تا ۲۹ سال)",adults:"بزرگسالان (۳۰ تا ۴۹ سال)",seniors:"پیشکسوتان (۵۰ سال به بالا)",custom:"بازهٔ سنی سفارشی"};
  const formats={roundrobin:"دوره‌ای (لیگ)",groups:"مرحله گروهی",gko:"گروهی + حذفی",worldcup:"جام جهانی ۲۰۲۶",swiss:"سوئیسی",single:"تک‌حذفی",double:"دوحذفی",ladder:"سفارشی / نردبانی"};
  const ageLabel=(key,low,high)=>{
    if(key==="custom"){
      const hasLow=low!==null&&low!==undefined&&low!=="";
      const hasHigh=high!==null&&high!==undefined&&high!=="";
      if(hasLow&&hasHigh)return "بازهٔ سنی "+number(low)+" تا "+number(high)+" سال";
      if(hasLow)return "از "+number(low)+" سال به بالا";
      if(hasHigh)return "تا "+number(high)+" سال";
    }
    return ages[key]||key||"";
  };
  let filtersReady=false,lastItems=[],lastDetail=false,lastMine=new Set();
  const FILTER_KEY="jahesh-tournament-filters";
  const readFilters=()=>{try{const raw=localStorage.getItem(FILTER_KEY);return raw?JSON.parse(raw):null;}catch{return null;}};
  const writeFilters=()=>{try{localStorage.setItem(FILTER_KEY,JSON.stringify({format:filterValue(formatFilter),audience:filterValue(audienceFilter),age:filterValue(ageFilter)}));}catch{}};
  const restoreFilter=(node,value)=>{if(!node||!value)return;try{if(Array.from(node.children||[]).some(option=>option.value===value))node.value=value;}catch{}};
  const fillFilter=(node,map)=>{
    if(!node||typeof node.append!=="function")return;
    for(const [key,label] of Object.entries(map)){
      const option=document.createElement("option");
      option.value=key;option.textContent=label;
      node.append(option);
    }
  };
  const prepareFilters=()=>{
    if(filtersReady)return;
    filtersReady=true;
    fillFilter(formatFilter,formats);
    fillFilter(audienceFilter,audiences);
    fillFilter(ageFilter,ages);
    const saved=readFilters();
    if(saved){restoreFilter(formatFilter,saved.format);restoreFilter(audienceFilter,saved.audience);restoreFilter(ageFilter,saved.age);}
  };
  const filterValue=node=>node&&node.value?String(node.value):"all";
  const element=(tag,text,className)=>{
    const node=document.createElement(tag);
    if(text!==undefined)node.textContent=String(text);
    if(className)node.className=className;
    return node;
  };
  const when=value=>new Intl.DateTimeFormat("fa-IR",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Tehran"}).format(new Date(value));
  const skeleton=(count=3)=>{
    const list=[];
    for(let i=0;i<count;i++){
      const card=element("div",undefined,"xp-skeleton-card skeleton");
      card.setAttribute?.("aria-hidden","true");
      list.push(card);
    }
    return list;
  };
  const icsDate=value=>{const parsed=new Date(value);return Number.isFinite(parsed.getTime())?parsed.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z"):"";};
  const icsText=value=>String(value||"").replace(/\\/g,"\\\\").replace(/[;,]/g,match=>"\\"+match).replace(/\r?\n/g,"\\n");
  const calendarHref=item=>{
    const start=icsDate(item.starts_at);if(!start)return "";
    const end=icsDate(item.ends_at)||icsDate(new Date(new Date(item.starts_at).getTime()+3600000).toISOString());
    const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Jahesh//Web App//FA","CALSCALE:GREGORIAN","BEGIN:VEVENT",
      "UID:jahesh-tournament-"+String(item.id||0)+"-"+start+"@jahesh","DTSTAMP:"+icsDate(new Date().toISOString()),
      "DTSTART:"+start,"DTEND:"+end,
      "SUMMARY:"+icsText(item.title||"مسابقهٔ بازیکده"),
      "DESCRIPTION:"+icsText(item.description||""),
      "LOCATION:"+icsText(item.location||"مرکز جهش"),"END:VEVENT","END:VCALENDAR"];
    return "data:text/calendar;charset=utf-8,"+encodeURIComponent(lines.join("\r\n"));
  };
  const inviteUrl=item=>{
    try{
      if(typeof URLSearchParams==="undefined"||typeof location==="undefined")return "";
      const params=new URLSearchParams(location.search||"");
      params.set("section","tournaments");params.set("tournament",String(item.id||""));
      return location.origin+location.pathname+"?"+params.toString();
    }catch{return "";}
  };
  let inviteTimer=0;
  const closeInvite=()=>{
    document.documentElement?.classList?.remove("tournament-invite-mode");
    if(inviteTimer&&typeof clearTimeout==="function"){clearTimeout(inviteTimer);inviteTimer=0;}
  };
  const printInvite=(item,registration)=>{
    const host=document.getElementById("tournament-invite");
    if(!host)return;
    host.textContent="";
    const head=element("div",undefined,"tournament-invite-head");
    head.append(element("span","کتابخانه شهدای محمودآباد · جهش","tournament-invite-kicker"));
    head.append(element("h2",item.title||"مسابقهٔ بازیکده","tournament-invite-title"));
    host.append(head);
    if(item.description)host.append(element("p",item.description,"tournament-invite-desc"));
    const facts=element("ul",undefined,"tournament-invite-facts");
    facts.append(element("li","زمان: "+when(item.starts_at)+" تا "+when(item.ends_at)));
    facts.append(element("li","مکان: "+(item.location||"مرکز جهش")));
    if(item.format)facts.append(element("li","قالب: "+(formats[item.format]||item.format)));
    if(registration){
      facts.append(element("li","ثبت‌نام: "+number(registration.confirmed)+" نفر از حدنصاب "+number(registration.minimum)+" نفر"));
      if(registration.status_label)facts.append(element("li","وضعیت: "+registration.status_label));
    }
    host.append(facts);
    const foot=element("div",undefined,"tournament-invite-foot");
    const qr=element("img");qr.src="./qr-tournaments.svg";qr.alt="QR مسابقات بازیکده";qr.width=150;qr.height=150;
    foot.append(qr);
    const side=element("div",undefined,"tournament-invite-side");
    side.append(element("p","برای دیدن برنامه و ثبت‌نام، این کد را اسکن کن یا نشانی را در مرورگر بزن:","tournament-invite-hint"));
    side.append(element("p",inviteUrl(item),"tournament-invite-url"));
    foot.append(side);
    host.append(foot);
    document.documentElement?.classList?.add("tournament-invite-mode");
    try{
      if(typeof window!=="undefined"&&typeof window.print==="function")window.print();
      else if(typeof print==="function")print();
    }catch{}
    if(typeof window!=="undefined"&&typeof window.addEventListener==="function"){
      window.addEventListener("afterprint",closeInvite,{once:true});
    }
    if(typeof setTimeout==="function")inviteTimer=setTimeout(closeInvite,30000);
  };
  const account=()=>typeof window!=="undefined"&&Boolean(window.JaheshPublic&&window.JaheshPublic.hasSession());
  async function myRegistrations(){
    if(!account())return new Set();
    try{
      const data=await window.JaheshPublic.call("/tournaments/list",{});
      return new Set(((data&&data.items)||[]).filter(row=>row&&row.status!=="cancelled").map(row=>Number(row.event_id)));
    }catch{return new Set();}
  }
  async function register(item){
    if(!account()){
      document.getElementById("web-account-toggle")?.click();
      status.textContent="ابتدا وارد حساب شوید؛ سپس ثبت‌نام مسابقه را بزنید.";
      return;
    }
    try{
      status.textContent="در حال ثبت‌نام مسابقه…";
      const result=await window.JaheshPublic.call("/tournaments/register",{event_id:item.id,confirm_submission:true,notes:"ثبت‌نام اولیه از وب‌اپ"});
      status.textContent=result.already_registered?"این پرونده قبلاً در مسابقه ثبت شده است.":"ثبت‌نام اولیه شما ثبت شد.";
      await load(item.id);
    }catch(error){status.textContent=error.message||"ثبت‌نام مسابقه انجام نشد.";}
  }
  const image=(value,title)=>{
    if(typeof value!=="string"||!/^data:image\/(?:jpeg|png|webp);base64,/.test(value))return null;
    const node=element("img");node.src=value;node.alt=title;node.loading="lazy";node.decoding="async";
    node.style.maxWidth="100%";node.style.maxHeight="320px";node.style.objectFit="contain";
    return node;
  };
  const art=(typeof window!=="undefined"&&window.jaheshGameArt)||{icon:()=>"",tone:()=>"#b45309",label:()=>"مسابقه",guessKind:()=>"trophy"};
  const chip=(text,extra)=>element("span",text,"tournament-chip"+(extra?" "+extra:""));
  const artBox=kind=>{
    const box=element("div",undefined,"tournament-art");
    box.style.cssText="--kind-tone:"+art.tone(kind);
    box.innerHTML=art.icon(kind);
    return box;
  };
  function render(items,detail,mine){
    lastItems=items;lastDetail=Boolean(detail);lastMine=mine||new Set();
    prepareFilters();
    const format=filterValue(formatFilter);
    const audience=filterValue(audienceFilter);
    const age=filterValue(ageFilter);
    const visible=detail?items:items.filter(item=>{
      const matchFormat=format==="all"||String(item.format||"")===format;
      const matchAudience=audience==="all"||String(item.audience||"mixed")===audience;
      const matchAge=age==="all"||String(item.age_category||"open")===age;
      return matchFormat&&matchAudience&&matchAge;
    });
    if(filtersBar)filtersBar.hidden=Boolean(detail)||!items.length;
    if(!detail&&items.length)status.textContent=visible.length?number(visible.length)+" مسابقه با این فیلتر نمایش داده شد.":"مسابقه‌ای با این فیلتر پیدا نشد.";
    host.replaceChildren();
    host.className="service-list "+(detail?"tournament-detail":"tournament-grid");
    if(detail){
      const back=element("button","همه مسابقات","secondary");back.type="button";
      back.onclick=()=>load(null);host.append(back);
    }
    for(const item of visible){
      const registration=item.registration;
      const registered=Boolean(mine&&mine.has(Number(item.id)));
      const kind=art.guessKind((item.title||"")+" "+(item.description||""));
      const card=element("article",undefined,detail?"tournament-card is-detail":"tournament-card");
      card.style.cssText="--kind-tone:"+art.tone(kind);
      const head=element("div",undefined,"tournament-head");
      head.append(artBox(kind));
      const body=element("div",undefined,"tournament-body");
      body.append(element("h2",item.title,"tournament-title"));
      if(item.description)body.append(element("p",item.description,"tournament-desc"));
      body.append(element("p",when(item.starts_at)+" تا "+when(item.ends_at)+" · "+(item.location||"مرکز"),"tournament-when"));
      const chips=element("div",undefined,"tournament-chips");
      if(registration){
        chips.append(chip(number(registration.confirmed)+" نفر ثبت‌نام کرده‌اند"));
        chips.append(chip("حدنصاب "+number(registration.minimum)+" نفر"));
        chips.append(chip(registration.status_label,"is-status"));
      }
      if(registered)chips.append(chip("شما ثبت‌نام کرده‌اید","is-status"));
      if(item.audience&&item.audience!=="mixed")chips.append(chip(audiences[item.audience]||item.audience));
      if(item.age_category&&item.age_category!=="open")chips.append(chip(ageLabel(item.age_category,item.min_age,item.max_age)));
      if(item.format)chips.append(chip(formats[item.format]||item.format));
      if(detail)chips.append(chip(item.finalized?"نتایج نهایی":"نتایج موقت","is-status"));
      if(chips.children.length)body.append(chips);
      head.append(body);card.append(head);
      const poster=image(item.poster,item.title);if(poster)card.append(poster);
      if(!detail){
        if(registration&&registration.can_register&&!registered){
          const join=element("button","ثبت‌نام اولیه در مسابقه","primary");join.type="button";
          join.onclick=()=>register(item);card.append(join);
        }
        const open=element("button","مراحل، جدول و گزارش تصویری","secondary");open.type="button";
        open.onclick=()=>load(item.id);card.append(open);host.append(card);continue;
      }
      const detailBody=element("div",undefined,"tournament-detail-body");
      if(registration&&registration.can_register&&!registered){
        const join=element("button","ثبت‌نام اولیه در مسابقه","primary");join.type="button";
        join.onclick=()=>register(item);detailBody.append(join);
      }
      const share=element("button","اشتراک‌گذاری این مسابقه","secondary");share.type="button";
      share.onclick=async()=>{
        const link=(()=>{
          try{
            if(typeof URLSearchParams==="undefined"||typeof location==="undefined")return "";
            const params=new URLSearchParams(location.search||"");
            params.set("section","tournaments");params.set("tournament",String(item.id||""));
            return location.origin+location.pathname+"?"+params.toString();
          }catch{return "";}
        })();
        const text=[item.title,item.description,when(item.starts_at)+" تا "+when(item.ends_at),item.location||"مرکز جهش",link].filter(Boolean).join("\n");
        try{
          if(typeof navigator!=="undefined"&&typeof navigator.share==="function"){await navigator.share({title:item.title||"مسابقه",text});status.textContent="پنجرهٔ اشتراک‌گذاری باز شد.";return;}
          if(typeof navigator!=="undefined"&&navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);status.textContent="متن مسابقه رونوشت شد.";return;}
          status.textContent=text;
        }catch(error){if(error?.name!=="AbortError")status.textContent="اشتراک‌گذاری انجام نشد.";}
      };
      detailBody.append(share);
      const invite=element("button","چاپ کارت دعوت","secondary");invite.type="button";
      invite.onclick=()=>printInvite(item,registration);
      detailBody.append(invite);
      const ics=calendarHref(item);
      if(ics){
        const add=document.createElement("a");
        add.className="secondary";add.href=ics;add.download="jahesh-tournament-"+String(item.id||0)+".ics";add.textContent="افزودن به تقویم";
        detailBody.append(add);
      }
      const names=new Map((item.teams||[]).map(team=>[team.id,team.name]));
      if(item.bracket){
        detailBody.append(element("h3","جدول مسابقات","tournament-section-title"));
        for(const round of item.bracket.rounds||[]){
          detailBody.append(element("h4","دور "+new Intl.NumberFormat("fa-IR").format(round.number),"tournament-round"));
          for(const match of round.matches){
            const first=names.get(match.first_id)||"در انتظار تعیین تیم";
            const second=names.get(match.second_id)||"در انتظار تعیین تیم";
            const score=match.bye?"استراحت":match.score?.kind==="forfeit"?"باخت فنی":
              match.score?match.score.first_score+" — "+match.score.second_score:"در انتظار نتیجه";
            detailBody.append(element("p",first+" / "+second+" · "+score,"tournament-match"));
          }
        }
      }
      const leaders=item.bracket?.standings?.length?item.bracket.standings:item.leaderboard||[];
      if(leaders.length){
        detailBody.append(element("h3","رتبه‌بندی","tournament-section-title"));
        const list=element("ol",undefined,"tournament-ranks");
        for(const team of leaders)list.append(element("li","رتبه "+team.rank+" · "+team.name+" · "+(team.net_points??team.points)+" امتیاز"));
        detailBody.append(list);
      }
      detailBody.append(element("h3","گزارش مراحل و تصاویر","tournament-section-title"));
      if(!item.reports?.length)detailBody.append(element("p","هنوز گزارشی برای این مسابقه منتشر نشده است.","tournament-empty"));
      for(const report of item.reports||[]){
        const article=element("article",undefined,"tournament-report");
        article.append(element("small",(stages[report.stage]||report.stage)+" · "+when(report.created_at),"tournament-report-meta"),
          element("h4",report.title),element("p",report.text));
        const photo=image(report.image,report.title);if(photo)article.append(photo);
        detailBody.append(article);
      }
      card.append(detailBody);
      if(detail&&typeof window!=="undefined"){
        try{window.scrollTo({top:0,behavior:document.documentElement?.dataset?.motion==="reduce"?"auto":"smooth"});}catch{}
        const title=card.querySelector?.(".tournament-title");
        if(title){title.setAttribute?.("tabindex","-1");try{title.focus?.({preventScroll:true});}catch{}}
      }
      host.append(card);
    }
  }
  async function load(id){
    currentId=id;
    syncUrl(id);
    const request=++revision;refresh.disabled=true;
    const cached=!id&&!loaded?readCache():null;
    if(cached&&cached.items.length){
      render(cached.items,false,null);loaded=true;
      const stamp=cacheStamp(cached.at);
      status.textContent="نمایش نسخهٔ ذخیره‌شده"+(stamp?" ("+stamp+")":"")+"؛ در حال به‌روزرسانی…";
    }else{
      status.textContent="در حال دریافت تازه‌ترین اطلاعات مسابقات…";
    }
    host?.setAttribute?.("aria-busy","true");
    if(!host.children?.length)host.replaceChildren(...skeleton());
    try{
      const data=typeof jaheshPreviewRead==="function"?await jaheshPreviewRead("tournaments",id?{event_id:id}:{}):await (async()=>{
      const endpoint=await connectionEndpoint();
      if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw new Error("نشانی مرکز معتبر نیست.");
      const response=await fetch(endpoint.slice(0,-8)+"/tournaments"+(id?"?event_id="+id:""),{
        credentials:"omit",redirect:"error",cache:"no-store",
        ...(typeof AbortSignal!=="undefined"&&typeof AbortSignal.timeout==="function"?{signal:AbortSignal.timeout(20000)}:{})});
      if(!response.ok)throw new Error("دریافت مسابقات ناموفق بود؛ دوباره تلاش کنید.");
      return response.json();
      })();
      if(request!==revision)return;
      if(!Array.isArray(data.items))throw new Error("پاسخ مسابقات معتبر نیست.");
      if(!id)writeCache(data.items);
      const mine=await myRegistrations();
      if(request!==revision)return;
      render(data.items,Boolean(id),mine);loaded=true;
      loadedAt=Date.now();
      if(!data.items.length)status.textContent=id?"این مسابقه منتشر نشده یا نمایش آن متوقف شده است.":"هنوز مسابقه‌ای برای نمایش عمومی منتشر نشده است.";
    }catch(error){
      if(request===revision){
        const cached=!id?readCache():null;
        if(cached&&cached.items.length){
          let mine=null;try{mine=await myRegistrations();}catch{}
          if(request!==revision)return;
          render(cached.items,false,mine);loaded=true;
          const stamp=cacheStamp(cached.at);
          status.textContent="آفلاین — آخرین فهرست ذخیره‌شدهٔ مسابقات"+(stamp?" ("+stamp+")":"")+" نمایش داده می‌شود.";
        }else{host.replaceChildren();status.textContent=error.message;loaded=false;}
      }
    }
    finally{if(request===revision){refresh.disabled=false;host?.setAttribute?.("aria-busy","false");}}
  }
  refresh.onclick=()=>load(currentId);
  for(const node of [formatFilter,audienceFilter,ageFilter]){
    if(node)node.onchange=()=>{writeFilters();render(lastItems,lastDetail,lastMine);};
  }
  document.addEventListener("jahesh-view-changed",event=>{
    if(event.detail.view==="tournaments"&&!loaded)load(currentId??initialId);
  });
  document.addEventListener("keydown",event=>{
    if(event.key!=="Escape"||!currentId)return;
    try{if(typeof document.querySelector==="function"&&document.querySelector("dialog[open], .theme-sheet:not([hidden])"))return;}catch{}
    load(null);
  });
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden||!loaded)return;
    if(Date.now()-loadedAt>300000)load(currentId);
  });
})();
/* classes.js */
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
/* member_avatar.js */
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
/* theme_switch.js */
"use strict";
/* انتخابگر پوستهٔ وب‌اپ جهش: هفت پوستهٔ آماده، تم خودکار سیستم، اندازهٔ نوشته‌ها،
   کاهش انیمیشن و بازگشت امن در هر شرایط. */
(() => {
  const KEY = "jahesh-theme";
  const AUTO_KEY = "jahesh-theme-auto";
  const FONT_KEY = "jahesh-font-scale";
  const MOTION_KEY = "jahesh-motion";
  const CONTRAST_KEY = "jahesh-contrast";
  const THEMES = [
    {key:"rose", name:"جهش", note:"رز و طلایی", colors:["#a5264d","#fff0f4","#2b1421"], meta:"#2b1421"},
    {key:"midnight", name:"شبانه", note:"تیره و آرام", colors:["#ff7fb0","#1e1529","#0d0812"], meta:"#0d0812"},
    {key:"neon", name:"نئون", note:"بازی و انرژی", colors:["#35e0c8","#16223a","#070b14"], meta:"#070b14"},
    {key:"noir", name:"سینما", note:"نوار و طلایی", colors:["#e6bb5c","#1b1622","#0b090e"], meta:"#0b090e"},
    {key:"emerald", name:"کتابخانه", note:"سبز آرام", colors:["#0f766e","#e8f3ef","#fbfdfb"], meta:"#e8f3ef"},
    {key:"latte", name:"کافه", note:"گرم و دنج", colors:["#a4552a","#f9efe4","#fffaf4"], meta:"#f4ece2"},
    {key:"ocean", name:"دریا", note:"آبی خنک", colors:["#0e7490","#e6f2f8","#fbfdff"], meta:"#eaf2f8"}
  ];
  const byKey = key => THEMES.find(item => item.key === key) || THEMES[0];
  const store = () => { try { return window.localStorage; } catch { return null; } };
  const readRaw = key => { const storage = store(); try { return storage ? storage.getItem(key) : null; } catch { return null; } };
  const writeRaw = (key, value) => { const storage = store(); try { if (storage) { if (value === null) storage.removeItem(key); else storage.setItem(key, value); } } catch {} };
  const saved = () => readRaw(KEY);
  const remember = key => writeRaw(KEY, key);
  const systemDark = () => { try { return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches; } catch { return false; } };
  const autoTheme = () => systemDark() ? "midnight" : "rose";
  const autoOn = () => readRaw(AUTO_KEY) === "1";
  const fromUrl = () => { try { return new URLSearchParams(location.search).get("theme"); } catch { return null; } };

  const contrastOn = () => readRaw(CONTRAST_KEY) === "1";
  let contrastButton = null;
  function paintContrast() {
    if (!contrastButton) return;
    const on = document.documentElement.dataset.contrast === "high";
    contrastButton.textContent = on ? "کنتراست بالا: روشن" : "کنتراست بالا: خاموش";
    contrastButton.setAttribute("aria-pressed", String(on));
  }
  function applyContrast(on, options) {
    if (on) document.documentElement.dataset.contrast = "high";
    else delete document.documentElement.dataset.contrast;
    if (options && options.persist) writeRaw(CONTRAST_KEY, on ? "1" : null);
    paintContrast();
  }

  /* --- اندازهٔ نوشته‌ها: مقیاس --font-scale روی ریشه --- */
  const FONT_MIN = 0.9, FONT_MAX = 1.35, FONT_STEP = 0.05;
  const clampFont = value => Math.min(FONT_MAX, Math.max(FONT_MIN, Math.round(value * 100) / 100));
  const savedFont = () => { const raw = parseFloat(readRaw(FONT_KEY)); return Number.isFinite(raw) ? clampFont(raw) : 1; };
  let fontScale = savedFont();
  let fontLabel = null;
  function paintFont() {
    if (!fontLabel) return;
    fontLabel.textContent = Math.round(fontScale * 100) + "٪";
  }
  function applyFont(value, options) {
    fontScale = clampFont(Number(value) || 1);
    try { document.documentElement.style.setProperty("--font-scale", String(fontScale)); } catch {}
    if (options && options.persist) writeRaw(FONT_KEY, String(fontScale));
    paintFont();
    return fontScale;
  }

  /* --- کاهش انیمیشن: داده‌نمای data-motion روی ریشه --- */
  const motionOn = () => readRaw(MOTION_KEY) === "1";
  let motionButton = null;
  let simpleButton = null;
  function paintMotion() {
    if (!motionButton) return;
    const on = document.documentElement.dataset.motion === "reduce";
    motionButton.textContent = on ? "کاهش انیمیشن: روشن" : "کاهش انیمیشن: خاموش";
    motionButton.setAttribute("aria-pressed", String(on));
  }
  function applyMotion(on, options) {
    if (on) document.documentElement.dataset.motion = "reduce";
    else delete document.documentElement.dataset.motion;
    if (options && options.persist) writeRaw(MOTION_KEY, on ? "1" : null);
    paintMotion();
  }

  let autoMode = autoOn() || (!saved() && !fromUrl());
  let systemButton = null;

  function apply(key, options) {
    const theme = byKey(key);
    document.documentElement.dataset.theme = theme.key;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme.meta);
    document.dispatchEvent(new CustomEvent("jahesh-theme-changed", {detail:{key:theme.key}}));
    if (options && options.persist) {
      remember(theme.key);
      writeRaw(SKIN_OVERRIDE_KEY, "1");
      applyMemberSkin("");
    }
    paint();
    return theme.key;
  }

  function setAuto(on) {
    autoMode = Boolean(on);
    writeRaw(AUTO_KEY, autoMode ? "1" : null);
    if (autoMode) { writeRaw(KEY, null); apply(autoTheme()); }
    paint();
  }

  let fab = null, sheet = null, grid = null;
  const MEMBER_SKINS = ["girl-child", "boy-child", "girl-teen", "boy-teen", "woman", "man", "neutral"];
  const SKIN_OVERRIDE_KEY = "jahesh-member-skin-off";
  const skinOverride = () => readRaw(SKIN_OVERRIDE_KEY) === "1";
  function applyMemberSkin(key) {
    if (skinOverride()) { delete document.documentElement.dataset.memberSkin; return ""; }
    const value = MEMBER_SKINS.includes(key) ? key : "";
    if (value) document.documentElement.dataset.memberSkin = value;
    else delete document.documentElement.dataset.memberSkin;
    document.dispatchEvent(new CustomEvent("jahesh-member-skin-changed", { detail: { skin: value } }));
    return value;
  }
  function paint() {
    if (grid) {
      const current = document.documentElement.dataset.theme || "rose";
      for (const button of grid.querySelectorAll("[data-theme-key]")) {
        button.setAttribute("aria-pressed", String(!autoMode && button.dataset.themeKey === current));
      }
    }
    if (systemButton) systemButton.setAttribute("aria-pressed", String(autoMode));
    if (simpleButton) simpleButton.setAttribute("aria-pressed", String(Boolean(document.documentElement.classList?.contains?.("xp-simple"))));
  }

  function close() {
    if (!sheet) return;
    sheet.hidden = true;
    if (fab) fab.focus();
  }

  function open() {
    if (!sheet) return;
    sheet.hidden = false;
    paint();
    const active = grid && grid.querySelector('[aria-pressed="true"]');
    (active || grid)?.focus?.();
  }

  function build() {
    if (document.querySelector(".theme-fab")) return;
    fab = document.createElement("button");
    fab.type = "button";
    fab.className = "theme-fab";
    fab.setAttribute("aria-label", "تغییر پوستهٔ وب‌اپ");
    fab.setAttribute("aria-haspopup", "dialog");
    fab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/>'
      + '<circle cx="9" cy="9.5" r="1.3"/><circle cx="15" cy="9.5" r="1.3"/><circle cx="9.5" cy="15" r="1.3"/>'
      + '<path d="M15 14.2c1.4.6 2.2 1.7 2.2 3"/></svg>';
    fab.onclick = open;

    sheet = document.createElement("div");
    sheet.className = "theme-sheet";
    sheet.hidden = true;
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-label", "انتخاب پوسته");
    const card = document.createElement("section");
    card.className = "theme-sheet-card";
    const head = document.createElement("div");
    head.className = "theme-sheet-head";
    const titles = document.createElement("div");
    const title = document.createElement("h2");
    title.textContent = "پوستهٔ دلخواهت را انتخاب کن";
    const note = document.createElement("p");
    note.textContent = "هر پوسته همهٔ بخش‌ها را هم‌رنگ می‌کند و انتخاب تو همین‌جا می‌ماند.";
    titles.append(title, note);
    const done = document.createElement("button");
    done.type = "button";
    done.className = "secondary";
    done.textContent = "بستن";
    done.onclick = close;
    head.append(titles, done);

    systemButton = document.createElement("button");
    systemButton.type = "button";
    systemButton.className = "secondary theme-system";
    systemButton.textContent = "تم خودکار سیستم (روشن/تیره)";
    systemButton.onclick = () => setAuto(true);
    systemButton.setAttribute("aria-pressed", String(autoMode));

    grid = document.createElement("div");
    grid.className = "theme-grid";
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "پوسته‌های آماده");
    for (const theme of THEMES) {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "theme-option";
      option.dataset.themeKey = theme.key;
      option.setAttribute("aria-pressed", "false");
      const swatch = document.createElement("span");
      swatch.className = "theme-swatch";
      swatch.setAttribute("aria-hidden", "true");
      for (const color of theme.colors) {
        const chip = document.createElement("i");
        chip.style.background = color;
        swatch.append(chip);
      }
      const name = document.createElement("strong");
      name.textContent = theme.name;
      const sub = document.createElement("small");
      sub.textContent = theme.note;
      option.append(swatch, name, sub);
      option.onclick = () => { autoMode = false; writeRaw(AUTO_KEY, null); apply(theme.key, {persist:true}); close(); };
      grid.append(option);
    }
    card.append(head, systemButton, grid);

    const fontRow = document.createElement("div");
    fontRow.className = "theme-font";
    const fontTitle = document.createElement("strong");
    fontTitle.textContent = "اندازهٔ نوشته‌ها";
    const fontControls = document.createElement("div");
    fontControls.className = "theme-font-controls";
    const smaller = document.createElement("button");
    smaller.type = "button"; smaller.className = "secondary"; smaller.textContent = "A−";
    smaller.setAttribute("aria-label", "کوچک‌تر کردن نوشته‌ها");
    smaller.onclick = () => applyFont(fontScale - FONT_STEP, {persist:true});
    fontLabel = document.createElement("span");
    fontLabel.className = "theme-font-label";
    fontLabel.setAttribute("aria-live", "polite");
    const bigger = document.createElement("button");
    bigger.type = "button"; bigger.className = "secondary"; bigger.textContent = "A+";
    bigger.setAttribute("aria-label", "بزرگ‌تر کردن نوشته‌ها");
    bigger.onclick = () => applyFont(fontScale + FONT_STEP, {persist:true});
    const reset = document.createElement("button");
    reset.type = "button"; reset.className = "secondary theme-font-reset"; reset.textContent = "پیش‌فرض";
    reset.onclick = () => applyFont(1, {persist:true});
    fontControls.append(smaller, fontLabel, bigger, reset);
    fontRow.append(fontTitle, fontControls);
    card.append(fontRow);

    contrastButton = document.createElement("button");
    contrastButton.type = "button";
    contrastButton.className = "secondary theme-contrast";
    contrastButton.onclick = () => applyContrast(document.documentElement.dataset.contrast !== "high", {persist:true});
    card.append(contrastButton);
    paintContrast();

    motionButton = document.createElement("button");
    motionButton.type = "button";
    motionButton.className = "secondary theme-motion";
    motionButton.onclick = () => applyMotion(!motionOn(), {persist:true});
    card.append(motionButton);
    paintMotion();
    paintFont();

    const a11y = document.createElement("div");
    a11y.className = "theme-a11y";
    const a11yTitle = document.createElement("strong");
    a11yTitle.textContent = "دسترس‌پذیری و راهنما";
    simpleButton = document.createElement("button");
    simpleButton.type = "button";
    simpleButton.className = "secondary theme-simple";
    simpleButton.textContent = "نمای ساده (فقط خدمات اصلی)";
    simpleButton.onclick = () => { try { window.JaheshExperience?.toggleSimple?.(); } catch {} paint(); };
    const shortcutsButton = document.createElement("button");
    shortcutsButton.type = "button";
    shortcutsButton.className = "secondary theme-shortcuts";
    shortcutsButton.textContent = "راهنمای میان‌برها";
    shortcutsButton.onclick = () => { close(); try { window.JaheshExperience?.openShortcuts?.(); } catch {} };
    const tourButton = document.createElement("button");
    tourButton.type = "button";
    tourButton.className = "secondary theme-tour";
    tourButton.textContent = "تور آشنایی جهش";
    tourButton.onclick = () => { close(); try { window.JaheshExperience?.openTour?.(); } catch {} };
    a11y.append(a11yTitle, simpleButton, shortcutsButton, tourButton);
    card.append(a11y);

    sheet.append(card);
    sheet.addEventListener("click", event => { if (event.target === sheet) close(); });
    document.addEventListener("keydown", event => { if (event.key === "Escape" && sheet && !sheet.hidden) close(); });
    document.body.append(fab, sheet);
  }

  const initial = autoMode ? autoTheme() : (saved() || fromUrl() || "rose");
  apply(initial);
  applyContrast(contrastOn());
  applyFont(savedFont());
  applyMotion(motionOn());
  try {
    if (typeof matchMedia === "function") {
      const mq = matchMedia("(prefers-color-scheme: dark)");
      const onChange = () => { if (autoMode) apply(autoTheme()); };
      if (mq && typeof mq.addEventListener === "function") mq.addEventListener("change", onChange);
      else if (mq && typeof mq.addListener === "function") mq.addListener(onChange);
    }
  } catch {}
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();

  window.JaheshTheme = Object.freeze({
    apply: key => { autoMode = false; writeRaw(AUTO_KEY, null); return apply(key, {persist:true}); },
    current: () => document.documentElement.dataset.theme || "rose",
    list: () => THEMES.map(theme => ({...theme})),
    contrast: on => applyContrast(Boolean(on), {persist:true}),
    contrastOn: () => document.documentElement.dataset.contrast === "high",
    auto: () => autoMode,
    setAuto,
    fontScale: () => fontScale,
    setFontScale: value => applyFont(value, {persist:true}),
    motion: on => applyMotion(Boolean(on), {persist:true}),
    motionOn: () => document.documentElement.dataset.motion === "reduce",
    open: () => open(),
    close: () => close(),
    memberSkin: key => applyMemberSkin(key),
    memberSkinValue: () => document.documentElement.dataset.memberSkin || "",
    memberSkins: () => MEMBER_SKINS.slice(),
    memberSkinAuto: () => { writeRaw(SKIN_OVERRIDE_KEY, null); return true; }
  });
})();
/* experience.js */
"use strict";
/* لایهٔ تجربهٔ وب‌اپ جهش: میان‌برهای حال‌ومحور، نشان‌شده‌ها، نشان‌های کاوش،
   جست‌وجوی سریع، تور آشنایی، پیام‌های زنده و جزئیات امروز. بدون وابستگی بیرونی. */
(() => {
  if(document.querySelector('script[src*="design_preview"]'))return;
  if(document.documentElement?.dataset?.designPreview==="true")return;
  if(document.getElementById("xp-root"))return;

  const doc=document;
  if(typeof Object.hasOwn!=="function")Object.hasOwn=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const reduceMotion=()=>{try{return typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches;}catch{return false;}};
  const storage={
    read(key,fallback){try{const raw=localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw);}catch{return fallback;}},
    write(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{}}
  };
  const normalize=value=>String(value||"").toLowerCase().replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[‌‍\s]+/g," ").trim();
  const el=(tag,className,text)=>{const node=doc.createElement(tag);if(className)node.className=className;if(text!=null)node.textContent=text;return node;};
  const svgNS="http://www.w3.org/2000/svg";
  const icon=name=>{
    const svg=typeof doc.createElementNS==="function"?doc.createElementNS(svgNS,"svg"):doc.createElement("svg");
    svg.setAttribute("aria-hidden","true");
    const use=typeof doc.createElementNS==="function"?doc.createElementNS(svgNS,"use"):doc.createElement("use");
    use.setAttribute("href","#"+name);
    svg.append(use);
    return svg;
  };
  const dispatch=(name,detail)=>{try{doc.dispatchEvent(new CustomEvent(name,detail===undefined?undefined:{detail}));}catch{}};
  const raf=typeof requestAnimationFrame==="function"?requestAnimationFrame:callback=>setTimeout(callback,16);
  const idle=typeof requestIdleCallback==="function"?(fn,timeout=1200)=>requestIdleCallback(fn,{timeout}):fn=>fn();
  const placeAfter=(node,reference)=>{
    if(!node||!reference)return;
    if(typeof reference.after==="function"){reference.after(node);return;}
    if(reference.parentNode)reference.parentNode.insertBefore(node,reference.nextSibling);
  };

  const SERVICES={
    library:{label:"کتابخانه",note:"جست‌وجوی کتاب، امانت و تمدید",icon:"book"},
    games:{label:"بازیکده جهش",note:"بازی، کنسول و هیجان",icon:"game"},
    cinema:{label:"سینما جهش",note:"اکران‌ها و بلیت",icon:"film"},
    cafe:{label:"کافه و دورهمی",note:"منو و رزرو دورهمی",icon:"cafe"},
    space:{label:"میز مطالعه",note:"ساعت آرام درس و کار",icon:"space"},
    classes:{label:"کلاس‌ها و کارگاه‌ها",note:"دوره‌های ثبت‌نام‌باز",icon:"class"},
    tournaments:{label:"مسابقات بازیکده",note:"ثبت‌نام، جدول و نتایج",icon:"game"},
    contests:{label:"مسابقات کتاب‌خوانی",note:"ثبت‌نام و گروه سنی",icon:"book"},
    venue:{label:"رزرو کل بازیکده",note:"تولد، اردو و دورهمی",icon:"game"},
    events:{label:"رویدادها",note:"برنامه‌ها و مناسبت‌ها",icon:"calendar"}
  };
  const openService=key=>{
    if(!SERVICES[key])return;
    if(key==="library"){dispatch("jahesh-library-open");return;}
    dispatch("jahesh-booking-service",{key,trigger:null});
  };

  const FAV_KEY="jahesh-xp-favorites",EXPLORE_KEY="jahesh-xp-explore",LAST_KEY="jahesh-xp-last",
    TOUR_KEY="jahesh-xp-tour",WELCOME_KEY="jahesh-xp-welcome",SOUND_KEY="jahesh-xp-sound",
    HISTORY_KEY="jahesh-xp-history",VISIT_KEY="jahesh-xp-lastvisit",TASTE_KEY="jahesh-xp-taste",SIMPLE_KEY="jahesh-xp-simple";
  let favorites=storage.read(FAV_KEY,[]);
  if(!Array.isArray(favorites))favorites=[];
  favorites=favorites.filter(key=>Object.hasOwn(SERVICES,key));
  let explore=storage.read(EXPLORE_KEY,{days:[],seen:[],badges:[]});
  if(!explore||typeof explore!=="object")explore={days:[],seen:[],badges:[]};
  explore.days=Array.isArray(explore.days)?explore.days:[];
  explore.seen=Array.isArray(explore.seen)?explore.seen:[];
  explore.badges=Array.isArray(explore.badges)?explore.badges:[];
  explore.weekKey=typeof explore.weekKey==="string"?explore.weekKey:"";
  explore.weekSeen=Array.isArray(explore.weekSeen)?explore.weekSeen:[];
  explore.todayKey=typeof explore.todayKey==="string"?explore.todayKey:"";
  explore.todaySeen=Array.isArray(explore.todaySeen)?explore.todaySeen:[];
  explore.bonusXp=Number.isFinite(explore.bonusXp)?explore.bonusXp:0;
  explore.checkinDay=typeof explore.checkinDay==="string"?explore.checkinDay:"";
  const dayKey=(date=new Date())=>date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
  const streak=()=>{
    const days=new Set(explore.days);
    let count=0;const cursor=new Date();
    if(!days.has(dayKey(cursor)))cursor.setDate(cursor.getDate()-1);
    while(days.has(dayKey(cursor))){count++;cursor.setDate(cursor.getDate()-1);}
    return count;
  };
  const recordDay=()=>{
    const key=dayKey();
    if(!explore.days.includes(key)){
      explore.days.push(key);explore.days.sort();
      if(explore.days.length>90)explore.days=explore.days.slice(-90);
      storage.write(EXPLORE_KEY,explore);
    }
  };

  /* ---------- صدا، پیام و جشن ---------- */
  let audioContext=null;
  const soundEnabled=()=>storage.read(SOUND_KEY,false)===true;
  const chime=()=>{
    if(!soundEnabled())return;
    try{
      const Ctx=window.AudioContext||window.webkitAudioContext;
      if(!Ctx)return;
      audioContext=audioContext||new Ctx();
      const osc=audioContext.createOscillator(),gain=audioContext.createGain();
      osc.type="sine";osc.frequency.value=880;
      gain.gain.value=.0001;
      osc.connect(gain);gain.connect(audioContext.destination);
      const now=audioContext.currentTime;
      gain.gain.exponentialRampToValueAtTime(.06,now+.02);
      gain.gain.exponentialRampToValueAtTime(.0001,now+.35);
      osc.start(now);osc.stop(now+.4);
    }catch{}
  };
  const toastHost=el("div","xp-toasts");
  toastHost.setAttribute("aria-live","polite");
  toastHost.setAttribute("role","status");
  doc.body.append(toastHost);
  const toast=(text,{icon:iconText="✦",action=null,timeout=4200}={})=>{
    const node=el("div","xp-toast");
    const mark=el("span","xp-toast-icon",iconText);mark.setAttribute("aria-hidden","true");
    const label=el("span","xp-toast-text",text);
    node.append(mark,label);
    const remove=()=>{try{if(typeof node.remove==="function")node.remove();else node.parentNode?.removeChild?.(node);}catch{}};
    if(action&&action.label){
      const button=el("button","xp-toast-action",action.label);button.type="button";
      button.addEventListener("click",()=>{remove();try{action.run?.();}catch{}});
      node.append(button);
    }
    const close=el("button","xp-toast-close","×");close.type="button";close.setAttribute("aria-label","بستن پیام");
    close.addEventListener("click",remove);
    node.append(close);
    toastHost.append(node);
    while(toastHost.children.length>3){const first=toastHost.firstElementChild;if(first&&typeof first.remove==="function")first.remove();else break;}
    let timer=null,remaining=timeout,startedAt=0;
    const arm=()=>{if(!(remaining>0))return;startedAt=Date.now();timer=setTimeout(remove,remaining);timer?.unref?.();};
    const pause=()=>{if(!timer)return;clearTimeout(timer);timer=null;remaining=Math.max(0,remaining-(Date.now()-startedAt));};
    const resume=()=>{if(!timer&&remaining>0)arm();};
    if(timeout>0){
      arm();
      node.addEventListener("pointerenter",pause);
      node.addEventListener("pointerleave",resume);
      node.addEventListener("focusin",pause);
      node.addEventListener("focusout",resume);
    }
    return {node,remove,clear:()=>{if(timer)clearTimeout(timer);}};
  };
  const celebrate=()=>{
    if(reduceMotion())return;
    const layer=el("div","xp-confetti");layer.setAttribute("aria-hidden","true");
    const colors=["var(--theme-accent,#a5264d)","var(--theme-gold,#e7b85f)","#ff7fb0","#35e0c8","#ffd166"];
    for(let index=0;index<26;index++){
      const bit=el("i");
      bit.style.setProperty("--x",(Math.random()*100).toFixed(1)+"%");
      bit.style.setProperty("--d",(Math.random()*.5).toFixed(2)+"s");
      bit.style.setProperty("--r",Math.round(Math.random()*360)+"deg");
      bit.style.background=colors[index%colors.length];
      layer.append(bit);
    }
    doc.body.append(layer);
    const timer=setTimeout(()=>{try{if(typeof layer.remove==="function")layer.remove();else layer.parentNode?.removeChild?.(layer);}catch{}},1700);
    timer?.unref?.();
  };

  /* ---------- جزئیات امروز در هیرو ---------- */
  const hero=doc.querySelector(".showcase-hero");
  if(hero){
    const glow=el("div","xp-hero-glow");glow.setAttribute("aria-hidden","true");hero.append(glow);
    const meta=el("div","xp-hero-meta");
    const greet=el("span","xp-greeting");
    const spark=el("i","xp-spark","✦");spark.setAttribute("aria-hidden","true");
    const greetText=el("b");
    const greetName=el("span","xp-greet-name");
    greet.append(spark,greetText,greetName);
    const date=el("span","xp-date");
    const clock=el("span","xp-clock");
    meta.append(greet,date,clock);
    hero.append(meta);
    const paint=()=>{
      const hour=new Date().getHours();
      greetText.textContent=hour<5?"شب‌زنده‌دار":hour<12?"صبح بخیر":hour<17?"وقت بخیر":hour<20?"عصر بخیر":"شب بخیر";
      try{date.textContent=new Intl.DateTimeFormat("fa-IR-u-ca-persian",{weekday:"long",day:"numeric",month:"long"}).format(new Date());}
      catch{try{date.textContent=new Date().toLocaleDateString("fa-IR");}catch{date.textContent="";}}
      try{clock.textContent=new Intl.DateTimeFormat("fa-IR",{hour:"2-digit",minute:"2-digit"}).format(new Date());}catch{clock.textContent="";}
      const nameNode=doc.getElementById("member-greeting-name");
      const menu=doc.getElementById("member-greeting");
      const name=nameNode&&nameNode.textContent?nameNode.textContent.trim():"";
      const signed=menu&&!menu.hidden&&name&&name!=="حساب من";
      greetName.textContent=signed?"، "+name:"";
    };
    paint();
    const clockTimer=setInterval(paint,30000);clockTimer?.unref?.();
    for(const name of ["jahesh-profile-ready","jahesh-web-session-ready","jahesh-web-session-ended","jahesh-member-session-reset"])doc.addEventListener(name,paint);
    if(typeof MutationObserver==="function"){
      const nameNode=doc.getElementById("member-greeting-name");
      if(nameNode)new MutationObserver(paint).observe(nameNode,{childList:true,characterData:true,subtree:true});
    }
    if(!reduceMotion()){
      let pending=false,pointerX=0,pointerY=0;
      hero.addEventListener("pointermove",event=>{
        if(event.pointerType==="touch")return;
        pointerX=event.clientX;pointerY=event.clientY;
        if(pending)return;pending=true;
        raf(()=>{
          pending=false;
          const rect=hero.getBoundingClientRect();
          if(!rect.width||!rect.height)return;
          hero.style.setProperty("--xp-x",((pointerX-rect.left)/rect.width*100).toFixed(1)+"%");
          hero.style.setProperty("--xp-y",((pointerY-rect.top)/rect.height*100).toFixed(1)+"%");
        });
      });
    }
  }

  /* ---------- «امروز چه حالی داری؟» ---------- */
  const mood=el("section","xp-mood");
  mood.setAttribute("aria-label","امروز چه حالی داری؟");
  const moodHead=el("div","xp-mood-head");
  moodHead.append(el("strong",null,"امروز چه حالی داری؟"),el("span",null,"یک انتخاب سریع"));
  const moodChips=el("div","xp-mood-chips");
  const suggestion=()=>{
    const hour=new Date().getHours();
    if(hour>=5&&hour<11)return {key:"library",label:"صبح‌ها با کتاب"};
    if(hour>=11&&hour<16)return {key:"cafe",label:"عصرانه در کافه"};
    if(hour>=16&&hour<20)return {key:"games",label:"یک دست بازی"};
    if(hour>=20)return {key:"cinema",label:"شب سینما"};
    return {key:"space",label:"مطالعهٔ شبانه"};
  };
  const suggested=suggestion();
  const suggestedChip=el("button","xp-mood-chip is-suggested");suggestedChip.type="button";
  suggestedChip.append(el("i","xp-spark","✦"),el("span",null,"پیشنهاد همین حالا: "+suggested.label));
  suggestedChip.addEventListener("click",()=>openService(suggested.key));
  moodChips.append(suggestedChip);
  for(const [key,label,iconName] of [["games","حوصله‌ام سر رفته","game"],["library","می‌خوام بخونم","book"],["cinema","فیلم می‌بینم","film"],["cafe","یه قهوه می‌خوام","cafe"],["space","باید تمرکز کنم","space"]]){
    const chip=el("button","xp-mood-chip");chip.type="button";
    chip.append(icon(iconName),el("span",null,label));
    chip.addEventListener("click",()=>openService(key));
    moodChips.append(chip);
  }
  const surprise=()=>{
    const keys=Object.keys(SERVICES);
    const last=storage.read(LAST_KEY,null);
    const pool=keys.filter(key=>!last||key!==last.key);
    const choices=pool.length?pool:keys;
    const pick=choices[Math.floor(Math.random()*choices.length)];
    toast("امروز برو: "+SERVICES[pick].label+" ✦",{icon:"🎲"});
    openService(pick);
  };
  const surpriseChip=el("button","xp-mood-chip xp-surprise");surpriseChip.type="button";
  surpriseChip.append(el("i","xp-surprise-die","🎲"),el("span",null,"سورپرایز من"));
  surpriseChip.addEventListener("click",surprise);
  moodChips.append(surpriseChip);
  const lastButton=el("button","xp-last");lastButton.type="button";lastButton.hidden=true;
  mood.append(moodHead,moodChips,lastButton);
  const shortcuts=doc.querySelector(".showcase-shortcuts");
  if(shortcuts&&shortcuts.parentNode)shortcuts.parentNode.insertBefore(mood,shortcuts);
  else if(hero&&typeof hero.after==="function")hero.after(mood);
  const renderLast=()=>{
    const saved=storage.read(LAST_KEY,null);
    if(saved&&Object.hasOwn(SERVICES,saved.key)){
      lastButton.hidden=false;
      lastButton.textContent="ادامهٔ آخرین مسیر: "+SERVICES[saved.key].label+" ←";
      lastButton.onclick=()=>openService(saved.key);
    }else{
      lastButton.hidden=true;lastButton.textContent="";lastButton.onclick=null;
    }
  };
  const recordLast=key=>{if(!Object.hasOwn(SERVICES,key))return;storage.write(LAST_KEY,{key,at:Date.now()});renderLast();};

  /* ---------- نشان‌شده‌ها ---------- */
  const favSection=el("section","xp-favorites");favSection.hidden=true;
  const favHead=el("div","xp-fav-head");
  const favTitle=el("strong",null,"نشان‌شده‌های من");
  const favClear=el("button","xp-fav-clear","پاک‌کردن همه");favClear.type="button";
  favClear.addEventListener("click",()=>{favorites=[];storage.write(FAV_KEY,favorites);paintStars();renderFavorites();toast("فهرست نشان‌شده‌ها خالی شد.",{icon:"☆"});});
  favHead.append(favTitle,favClear);
  const favList=el("div","xp-fav-list");
  favSection.append(favHead,favList);
  const serviceGrid=doc.querySelector(".service-grid");
  if(serviceGrid&&serviceGrid.parentNode)serviceGrid.parentNode.insertBefore(favSection,serviceGrid);
  const starFor=key=>{
    const button=el("button","xp-star");button.type="button";button.dataset.xpStar=key;
    button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.7 6.3.9-4.6 4.4 1.1 6.2L12 17.3 6.5 20.2l1.1-6.2L3 9.6l6.3-.9Z"/></svg>';
    button.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();toggleFavorite(key);});
    return button;
  };
  const paintStars=()=>{
    for(const button of doc.querySelectorAll(".xp-star")){
      const key=button.dataset.xpStar,on=favorites.includes(key),label=SERVICES[key]?.label||"";
      button.setAttribute("aria-pressed",String(on));
      button.setAttribute("aria-label",(on?"برداشتن نشان ":"نشان‌کردن ")+label);
      button.title=on?"برداشتن از نشان‌شده‌ها":"نشان‌کردن در علاقه‌مندی‌ها";
    }
  };
  const toggleFavorite=key=>{
    if(!Object.hasOwn(SERVICES,key))return;
    const index=favorites.indexOf(key);
    if(index>=0){favorites.splice(index,1);toast("از نشان‌شده‌ها برداشته شد: "+SERVICES[key].label,{icon:"☆"});}
    else{favorites.push(key);toast("به نشان‌شده‌های تو اضافه شد: "+SERVICES[key].label,{icon:"★"});chime();}
    storage.write(FAV_KEY,favorites);
    logEvent("fav",SERVICES[key].label);
    paintStars();renderFavorites();renderForyou();renderExplore();
  };
  const renderFavorites=()=>{
    favList.replaceChildren();
    favSection.hidden=favorites.length===0;
    for(const key of favorites){
      const item=SERVICES[key];if(!item)continue;
      const chip=el("div","xp-fav-chip");
      const open=el("button","xp-fav-open");open.type="button";
      open.append(icon(item.icon),el("span",null,item.label));
      open.addEventListener("click",()=>openService(key));
      const remove=el("button","xp-fav-remove","×");remove.type="button";
      remove.setAttribute("aria-label","حذف "+item.label+" از نشان‌شده‌ها");
      remove.addEventListener("click",()=>toggleFavorite(key));
      chip.append(open,remove);favList.append(chip);
    }
  };
  const decorateStars=()=>{
    for(const node of doc.querySelectorAll(".tile[data-service],.service-row[data-service],.feature[data-service]")){
      const key=node.dataset.service;
      if(!Object.hasOwn(SERVICES,key)||node.querySelector(".xp-star"))continue;
      node.classList.add("xp-star-host");
      node.append(starFor(key));
    }
    paintStars();
  };

  /* ---------- نشان‌های کاوش ---------- */
  const BADGES=[
    {id:"first",label:"اولین قدم",icon:"✦",hint:"وارد جهش شدی",test:()=>true},
    {id:"reader",label:"کتاب‌دوست",icon:"📚",hint:"کتابخانه را باز کن",test:state=>state.seen.includes("library")},
    {id:"gamer",label:"بازی‌باز",icon:"🎮",hint:"بازیکده را باز کن",test:state=>state.seen.includes("games")||state.seen.includes("venue")},
    {id:"cinema",label:"سینمادوست",icon:"🎬",hint:"سینما را باز کن",test:state=>state.seen.includes("cinema")},
    {id:"cafe",label:"کافه‌نشین",icon:"☕",hint:"کافه را باز کن",test:state=>state.seen.includes("cafe")},
    {id:"explorer",label:"کاوشگر",icon:"🧭",hint:"۵ بخش را ببین",test:state=>state.seen.length>=5},
    {id:"loyal",label:"همراه وفادار",icon:"🔥",hint:"۳ روز پیاپی سر بزن",test:()=>streak()>=3},
    {id:"night",label:"ستارهٔ شب",icon:"🌙",hint:"شبانه سر بزن",test:()=>{const hour=new Date().getHours();return hour>=22||hour<5;}},
    {id:"weekly",label:"چالش‌هفته",icon:"🎯",hint:"۳ بخش را در یک هفته ببین",test:state=>(state.weekSeen||[]).length>=3},
    {id:"yalda",label:"شب یلدا",icon:"🍉",hint:"شب یلدا سر بزن",seasonal:true,test:()=>{const d=new Date();return d.getMonth()===11&&(d.getDate()===20||d.getDate()===21);}},
    {id:"nowruz",label:"عید نوروز",icon:"🌱",hint:"نوروز را در جهش بگذران",seasonal:true,test:()=>{const d=new Date(),m=d.getMonth(),day=d.getDate();return (m===2&&day>=20)||(m===3&&day<=2);}},
    {id:"allrounder",label:"همه‌فن‌حریف",icon:"🏆",hint:"همهٔ بخش‌ها را ببین",test:state=>Object.keys(SERVICES).every(key=>state.seen.includes(key))},
    {id:"pro",label:"کاوشگر حرفه‌ای",icon:"🌟",hint:"به سطح ۳ برس",test:()=>levelInfo().level>=3},
    {id:"streak10",label:"ده روز پیاپی",icon:"💎",hint:"۱۰ روز پیاپی سر بزن",test:()=>streak()>=10},
    {id:"nightowl",label:"شب‌خوان",icon:"📖",hint:"شب کتابخانه را باز کن",test:state=>{const h=new Date().getHours();return state.seen.includes("library")&&(h>=22||h<5);}},
    {id:"taste",label:"سلیقه‌شناس",icon:"♥",hint:"سلیقه‌ات را در نظرسنجی بگو",test:()=>!!taste},
    {id:"daily",label:"چالش‌باز",icon:"✅",hint:"چالش امروز را کامل کن",test:state=>(state.todaySeen||[]).length>=2},
    {id:"secret",label:"کاشف راز",icon:"🗝",hint:"راز جهش را پیدا کن",secret:true,test:()=>false}
  ];
  const exploreCard=el("section","xp-explore");exploreCard.setAttribute("aria-label","سفر تو در جهش");
  const exploreHead=el("div","xp-explore-head");
  const exploreMark=el("span","xp-explore-mark","✦");exploreMark.setAttribute("aria-hidden","true");
  const exploreTitle=el("div","xp-explore-title");
  const exploreTitleStrong=el("strong",null,"سفر تو در جهش");
  const exploreTitleSmall=el("small");
  exploreTitle.append(exploreTitleStrong,exploreTitleSmall);
  const exploreStreak=el("span","xp-streak");
  exploreHead.append(exploreMark,exploreTitle,exploreStreak);
  const exploreBadges=el("div","xp-badges");
  const exploreHint=el("p","xp-explore-hint");
  exploreCard.append(exploreHead,exploreBadges,exploreHint);
  if(serviceGrid){
    if(typeof serviceGrid.after==="function")serviceGrid.after(exploreCard);
    else if(serviceGrid.parentNode)serviceGrid.parentNode.insertBefore(exploreCard,serviceGrid.nextSibling);
  }
  const renderExplore=()=>{
    const currentStreak=streak();
    const visible=BADGES.filter(badge=>!badge.secret);
    const earned=BADGES.filter(badge=>explore.badges.includes(badge.id));
    const earnedVisible=earned.filter(badge=>!badge.secret);
    const next=visible.find(badge=>!explore.badges.includes(badge.id)&&(!badge.seasonal||badge.test(explore)));
    exploreTitleSmall.textContent=currentStreak>1?currentStreak.toLocaleString("fa-IR")+" روز پیاپی همراه جهش":"امروز اولین روز تو در جهش است";
    exploreStreak.textContent=earnedVisible.length.toLocaleString("fa-IR")+" از "+visible.length.toLocaleString("fa-IR")+" نشان";
    exploreStreak.hidden=earnedVisible.length===0;
    exploreBadges.replaceChildren();
    const badgeChip=(badge,isEarned)=>{
      const chip=el("span","xp-badge "+(isEarned?"is-earned":"is-next"));
      chip.setAttribute("role","button");chip.tabIndex=0;
      chip.append(el("i",null,badge.icon),el("span",null,badge.label));
      const announce=()=>toast(isEarned?"نشان «"+badge.label+"» را گرفتی ✦":"برای گرفتن نشان «"+badge.label+"»: "+badge.hint,{icon:badge.icon,timeout:3600});
      chip.addEventListener("click",announce);
      chip.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();announce();}});
      return chip;
    };
    for(const badge of earned)exploreBadges.append(badgeChip(badge,true));
    if(next)exploreBadges.append(badgeChip(next,false));
    exploreHint.textContent=next?"نشان بعدی: «"+next.label+"» — "+next.hint:"همهٔ نشان‌ها را گرفتی؛ تو یک کاوشگر واقعی جهشی!";
    renderLevel();renderChallenge();renderDailyChallenge();renderCheckin();paintHeatmap();
  };
  const evaluateBadges=({announce=true}={})=>{
    const fresh=[];
    for(const badge of BADGES){
      if(explore.badges.includes(badge.id))continue;
      let passed=false;try{passed=badge.test(explore);}catch{}
      if(passed){explore.badges.push(badge.id);fresh.push(badge);}
    }
    if(fresh.length){
      storage.write(EXPLORE_KEY,explore);renderExplore();
      logEvent("badge",fresh[0].label);
      if(announce){toast("نشان تازه: "+fresh[0].label+" "+fresh[0].icon,{icon:"🏅",timeout:5200});celebrate();chime();}
    }
    return fresh;
  };
  const markSeen=key=>{
    if(!key)return;
    if(!explore.seen.includes(key)){explore.seen.push(key);storage.write(EXPLORE_KEY,explore);}
    ensureWeek();
    if(!explore.weekSeen.includes(key)){explore.weekSeen.push(key);storage.write(EXPLORE_KEY,explore);}
    ensureToday();
    if(!explore.todaySeen.includes(key)){explore.todaySeen.push(key);storage.write(EXPLORE_KEY,explore);}
    logEvent("visit",SERVICES[key]?.label||key);
    evaluateBadges();
    renderExplore();
    renderForyou();
  };

  /* ---------- هفته، سطح و تجربهٔ کاوش ---------- */
  const weekKeyOf=(date=new Date())=>{
    const cursor=new Date(date.getFullYear(),date.getMonth(),date.getDate());
    const sinceSaturday=(cursor.getDay()+1)%7;
    cursor.setDate(cursor.getDate()-sinceSaturday);
    return dayKey(cursor);
  };
  const ensureWeek=()=>{
    const key=weekKeyOf();
    if(explore.weekKey!==key){explore.weekKey=key;explore.weekSeen=[];storage.write(EXPLORE_KEY,explore);}
    if(!Array.isArray(explore.weekSeen))explore.weekSeen=[];
  };
  const levelName=level=>level<=1?"تازه‌وارد":level===2?"کاوشگر":level===3?"همراه":level===4?"ستاره":"افسانه";
  const xpTotal=()=>explore.seen.length*10+favorites.length*5+explore.badges.length*20+explore.days.length*3+(explore.bonusXp||0);
  const levelInfo=()=>{const xp=xpTotal(),step=50,level=Math.floor(xp/step)+1;return {xp,level,name:levelName(level),into:xp%step,need:step};};
  const levelBox=el("div","xp-level");
  const levelLabel=el("span","xp-level-label");
  const levelBar=el("div","xp-level-bar");const levelFill=el("i");levelBar.append(levelFill);
  levelBox.append(levelLabel,levelBar);
  if(exploreHint&&exploreHint.parentNode)exploreHint.parentNode.insertBefore(levelBox,exploreHint);
  const renderLevel=()=>{
    const info=levelInfo();
    levelLabel.textContent="سطح "+info.level.toLocaleString("fa-IR")+" · "+info.name+" · "+info.xp.toLocaleString("fa-IR")+" امتیاز";
    levelFill.style.width=Math.round(info.into/info.need*100)+"%";
  };

  /* ---------- چالش هفته ---------- */
  const CHALLENGE_TARGET=3;
  const challengeBox=el("div","xp-challenge");
  const challengeHead=el("div","xp-challenge-head");
  const challengeTitle=el("strong",null,"چالش این هفته");
  const challengeCount=el("span","xp-challenge-count");
  challengeHead.append(challengeTitle,challengeCount);
  const challengeBar=el("div","xp-challenge-bar");const challengeFill=el("i");challengeBar.append(challengeFill);
  challengeBox.append(challengeHead,challengeBar);
  if(exploreHint&&exploreHint.parentNode)exploreHint.parentNode.insertBefore(challengeBox,exploreHint);
  const renderChallenge=()=>{
    const count=Math.min(CHALLENGE_TARGET,(explore.weekSeen||[]).length);
    challengeCount.textContent=count.toLocaleString("fa-IR")+" از "+CHALLENGE_TARGET.toLocaleString("fa-IR")+" بخش";
    challengeFill.style.width=Math.round(count/CHALLENGE_TARGET*100)+"%";
    challengeBox.classList?.toggle?.("is-done",count>=CHALLENGE_TARGET);
    challengeTitle.textContent=count>=CHALLENGE_TARGET?"چالش این هفته کامل شد! 🎉":"چالش این هفته";
  };

  /* ---------- تقویم حضور ۱۲ هفته ---------- */
  const heatBox=el("div","xp-heatmap-wrap");
  const heatTitle=el("span","xp-heatmap-title","۱۲ هفتهٔ اخیر");
  const heatmap=el("div","xp-heatmap");heatmap.setAttribute("aria-label","تقویم حضور ۱۲ هفتهٔ اخیر");
  heatBox.append(heatTitle,heatmap);
  if(exploreHint&&exploreHint.parentNode)exploreHint.parentNode.insertBefore(heatBox,exploreHint);
  const paintHeatmap=()=>{
    const visited=new Set(explore.days);
    heatmap.replaceChildren();
    const today=new Date();
    for(let offset=83;offset>=0;offset--){
      const day=new Date(today.getFullYear(),today.getMonth(),today.getDate()-offset);
      const key=dayKey(day);
      const cell=el("i","xp-heat-cell"+(visited.has(key)?" is-on":""));
      cell.title=key;
      heatmap.append(cell);
    }
  };

  /* ---------- «برای تو»: پیشنهادهای شخصی ---------- */
  const RELATED={library:"contests",games:"tournaments",cinema:"cafe",cafe:"library",space:"classes",classes:"tournaments",tournaments:"games",contests:"library",venue:"games",events:"cinema"};
  const foryou=el("section","xp-foryou");foryou.setAttribute("aria-label","پیشنهادهای شخصی برای تو");
  const foryouHead=el("div","xp-foryou-head");
  foryouHead.append(el("strong",null,"برای تو"),el("span",null,"پیشنهادهای شخصی"));
  const foryouList=el("div","xp-foryou-list");
  foryou.append(foryouHead,foryouList);
  placeAfter(foryou,mood);
  const recommendations=()=>{
    const out=[],picked=new Set();
    const add=(key,reason)=>{if(!key||!Object.hasOwn(SERVICES,key)||picked.has(key))return;picked.add(key);out.push({key,reason});};
    for(const key of favorites)add(key,"از نشان‌شده‌های تو");
    if(taste)add(taste,"چون سلیقه‌ات را گفتی");
    const last=storage.read(LAST_KEY,null);
    if(last&&Object.hasOwn(SERVICES,last.key))add(RELATED[last.key],"چون "+SERVICES[last.key].label+" را دیدی");
    add(suggestion().key,"پیشنهاد همین ساعت");
    add("library","همیشه خواندنی");
    add("games","یک دست بازی");
    add("cinema","اکران‌های تازه");
    add("cafe","یک فنجان آرامش");
    return out.slice(0,4);
  };
  const renderForyou=()=>{
    foryouList.replaceChildren();
    for(const item of recommendations()){
      const service=SERVICES[item.key];
      const card=el("button","xp-foryou-card");card.type="button";
      const iconBox=el("span","xp-foryou-icon");iconBox.append(icon(service.icon));
      const textBox=el("span","xp-foryou-text");
      textBox.append(el("strong",null,service.label),el("small",null,item.reason));
      card.append(iconBox,textBox,el("span","xp-foryou-go","←"));
      card.addEventListener("click",()=>openService(item.key));
      foryouList.append(card);
    }
  };

  /* ---------- راهنمای میان‌برها ---------- */
  let shortcutsDialog=null;
  const closeShortcuts=()=>{try{if(typeof shortcutsDialog?.close==="function")shortcutsDialog.close();else shortcutsDialog?.removeAttribute?.("open");}catch{}};
  const buildShortcuts=()=>{
    if(shortcutsDialog)return shortcutsDialog;
    shortcutsDialog=doc.createElement("dialog");shortcutsDialog.className="xp-shortcuts";
    shortcutsDialog.setAttribute("aria-label","راهنمای میان‌برها");
    const box=el("div","xp-shortcuts-box");
    box.append(el("h3",null,"میان‌برهای جهش"));
    const list=el("ul","xp-shortcuts-list");
    for(const [keys,desc] of [["Ctrl + K","جست‌وجوی سریع"],["/","جست‌وجوی سریع"],["?","همین راهنما"],["1 – 9","باز کردن سریع خدمات"],["F","تمام‌صفحه"],["S","نمای ساده"],["Esc","بستن پنجره‌ها"],["↑ ↓","جابه‌جایی در فهرست"],["Enter","باز کردن گزینه"]]){const row=el("li");row.append(el("kbd",null,keys),el("span",null,desc));list.append(row);}
    const close=el("button","xp-shortcuts-close","بستن");close.type="button";close.addEventListener("click",closeShortcuts);
    box.append(list,close);
    shortcutsDialog.append(box);doc.body.append(shortcutsDialog);
    shortcutsDialog.addEventListener("click",event=>{if(event.target===shortcutsDialog)closeShortcuts();});
    return shortcutsDialog;
  };
  const openShortcuts=()=>{buildShortcuts();try{if(typeof shortcutsDialog.showModal==="function")shortcutsDialog.showModal();else shortcutsDialog.setAttribute("open","");}catch{}};

  /* ---------- تخم‌مرغ عید پاک: راز جهش ---------- */
  const KONAMI=["arrowup","arrowup","arrowdown","arrowdown","arrowleft","arrowright","arrowleft","arrowright","b","a"];
  let konamiIndex=0;
  const awardSecret=()=>{
    if(explore.badges.includes("secret")){toast("راز جهش را قبلاً کشف کرده‌ای ✦",{icon:"🗝"});return;}
    explore.badges.push("secret");storage.write(EXPLORE_KEY,explore);
    renderExplore();toast("راز جهش را کشف کردی! ✦",{icon:"🗝",timeout:6000});celebrate();chime();
  };
  doc.addEventListener("keydown",event=>{
    const key=String(event.key||"").toLowerCase();
    const target=event.target;
    const typing=target&&(target.tagName==="INPUT"||target.tagName==="TEXTAREA"||target.tagName==="SELECT"||target.isContentEditable);
    if(key==="?"&&!typing){event.preventDefault();openShortcuts();return;}
    if(typing)return;
    if(key===KONAMI[konamiIndex]){konamiIndex++;if(konamiIndex===KONAMI.length){konamiIndex=0;awardSecret();}}
    else{konamiIndex=key===KONAMI[0]?1:0;}
  });

  /* ---------- «کارت امروز» ---------- */
  const DAILY_LINES=[
    "امروز یک صفحه کتاب، یک قدم به آرامش نزدیک‌تر است.",
    "بهترین زمان برای شروع، همین حالاست.",
    "یک بازی خوب، ذهن را تازه می‌کند.",
    "قرار نیست همیشه بدوی؛ گاهی یک فنجان قهوه هم کافی است.",
    "کنجکاوی، اولین قدمِ کشف است.",
    "هر روز یک فرصت تازه برای یادگیری است.",
    "سکوتِ میز مطالعه، بلندترین صدای رشد است."
  ];
  const dayHash=key=>{let hash=0;for(let i=0;i<key.length;i++)hash=(hash*31+key.charCodeAt(i))>>>0;return hash;};
  const dailyCard=el("section","xp-daily");dailyCard.setAttribute("aria-label","کارت امروز");
  const dailyHead=el("div","xp-daily-head");
  dailyHead.append(el("strong",null,"کارت امروز"),el("span",null,"هر روز یک تازه"));
  const dailyText=el("p","xp-daily-text");
  const dailyCta=el("button","xp-daily-cta");dailyCta.type="button";
  let dailyPick="library";
  dailyCta.addEventListener("click",()=>openService(dailyPick));
  dailyCard.append(dailyHead,dailyText,dailyCta);
  placeAfter(dailyCard,hero);
  const renderDaily=()=>{
    const key=dayKey(),hash=dayHash(key);
    dailyText.textContent=DAILY_LINES[hash%DAILY_LINES.length];
    const keys=Object.keys(SERVICES);
    dailyPick=keys[(hash>>3)%keys.length];
    const service=SERVICES[dailyPick];
    dailyCta.replaceChildren();
    const iconBox=el("span","xp-daily-icon");iconBox.append(icon(service.icon));
    dailyCta.append(iconBox,el("span",null,"برو به "+service.label+" ←"));
  };

  /* ---------- «چی کار کنم؟» تصمیم‌یار ---------- */
  let decideDialog=null,decideMood=null,decideStep=1;
  const DECIDE_MOODS=[["energy","سرحال و پرانرژی","⚡"],["calm","آرام و بی‌حوصله","🌿"],["focus","دنبال تمرکز","🎯"],["thrill","دنبال هیجان","🔥"]];
  const DECIDE_TIMES=[["short","تا نیم ساعت","⏱"],["medium","حدود یک ساعت","🕐"],["long","بیشتر از یک ساعت","🕒"]];
  const DECIDE_MAP={
    "energy|short":"games","energy|medium":"games","energy|long":"tournaments",
    "calm|short":"cafe","calm|medium":"library","calm|long":"cinema",
    "focus|short":"space","focus|medium":"space","focus|long":"library",
    "thrill|short":"games","thrill|medium":"cinema","thrill|long":"venue"
  };
  const closeDecide=()=>{try{if(typeof decideDialog?.close==="function")decideDialog.close();else decideDialog?.removeAttribute?.("open");}catch{}};
  const buildDecide=()=>{
    if(decideDialog)return decideDialog;
    decideDialog=doc.createElement("dialog");decideDialog.className="xp-decide";
    decideDialog.setAttribute("aria-label","چی کار کنم؟");
    const box=el("div","xp-decide-box");
    decideDialog.append(box);doc.body.append(decideDialog);
    decideDialog.addEventListener("click",event=>{if(event.target===decideDialog)closeDecide();});
    return decideDialog;
  };
  const paintDecide=()=>{
    const box=decideDialog.querySelector(".xp-decide-box");
    box.replaceChildren();
    const head=el("div","xp-decide-head");
    const title=el("h3",null,decideStep===1?"الان چه حالی داری؟":"چقدر وقت داری؟");
    const close=el("button","xp-decide-close","×");close.type="button";close.setAttribute("aria-label","بستن");close.addEventListener("click",closeDecide);
    head.append(title,close);
    box.append(head);
    const options=el("div","xp-decide-options");
    const list=decideStep===1?DECIDE_MOODS:DECIDE_TIMES;
    for(const [value,label,emoji] of list){
      const button=el("button","xp-decide-option");button.type="button";
      button.append(el("i",null,emoji),el("span",null,label));
      button.addEventListener("click",()=>{
        if(decideStep===1){decideMood=value;decideStep=2;paintDecide();}
        else{showDecideResult(decideMood,value);}
      });
      options.append(button);
    }
    box.append(options);
    if(decideStep===2){
      const back=el("button","xp-decide-back","→ سؤال قبلی");back.type="button";
      back.addEventListener("click",()=>{decideStep=1;paintDecide();});
      box.append(back);
    }
  };
  const showDecideResult=(moodKey,timeKey)=>{
    const key=DECIDE_MAP[moodKey+"|"+timeKey]||"library";
    const service=SERVICES[key];
    const box=decideDialog.querySelector(".xp-decide-box");
    box.replaceChildren();
    const head=el("div","xp-decide-head");
    const title=el("h3",null,"پیشنهاد ما برای تو");
    const close=el("button","xp-decide-close","×");close.type="button";close.setAttribute("aria-label","بستن");close.addEventListener("click",closeDecide);
    head.append(title,close);
    const card=el("div","xp-decide-result");
    const iconBox=el("span","xp-decide-result-icon");iconBox.append(icon(service.icon));
    const textBox=el("div","xp-decide-result-text");
    textBox.append(el("strong",null,service.label),el("small",null,service.note));
    card.append(iconBox,textBox);
    const actions=el("div","xp-decide-actions");
    const go=el("button","xp-decide-go","همین را باز کن ←");go.type="button";
    go.addEventListener("click",()=>{closeDecide();openService(key);});
    const again=el("button","xp-decide-again","دوباره");again.type="button";
    again.addEventListener("click",()=>{decideStep=1;decideMood=null;paintDecide();});
    actions.append(go,again);
    box.append(head,card,actions);
  };
  const openDecide=()=>{
    buildDecide();decideStep=1;decideMood=null;paintDecide();
    try{if(typeof decideDialog.showModal==="function")decideDialog.showModal();else decideDialog.setAttribute("open","");}catch{}
  };
  const decideChip=el("button","xp-mood-chip xp-decide-chip");decideChip.type="button";
  decideChip.append(el("i",null,"🤔"),el("span",null,"نمی‌دونم چی کار کنم"));
  decideChip.addEventListener("click",openDecide);
  moodChips.append(decideChip);

  /* ---------- خاطره‌های من (تاریخچهٔ فعالیت) ---------- */
  let history=storage.read(HISTORY_KEY,[]);
  if(!Array.isArray(history))history=[];
  const logEvent=(kind,label)=>{
    if(!label)return;
    history.unshift({at:Date.now(),kind,label});
    if(history.length>12)history=history.slice(0,12);
    storage.write(HISTORY_KEY,history);
  };
  const relativeTime=ms=>{
    const diff=Date.now()-ms,minute=60000,hour=3600000,day=86400000;
    if(diff<minute)return "همین حالا";
    if(diff<hour)return Math.floor(diff/minute).toLocaleString("fa-IR")+" دقیقه پیش";
    if(diff<day)return Math.floor(diff/hour).toLocaleString("fa-IR")+" ساعت پیش";
    if(diff<day*7)return Math.floor(diff/day).toLocaleString("fa-IR")+" روز پیش";
    return "چند وقت پیش";
  };
  let historyDialog=null;
  const closeHistory=()=>{try{if(typeof historyDialog?.close==="function")historyDialog.close();else historyDialog?.removeAttribute?.("open");}catch{}};
  const buildHistory=()=>{
    if(historyDialog)return historyDialog;
    historyDialog=doc.createElement("dialog");historyDialog.className="xp-history";
    historyDialog.setAttribute("aria-label","خاطره‌های من");
    const box=el("div","xp-history-box");
    historyDialog.append(box);doc.body.append(historyDialog);
    historyDialog.addEventListener("click",event=>{if(event.target===historyDialog)closeHistory();});
    return historyDialog;
  };
  const paintHistory=()=>{
    const box=historyDialog.querySelector(".xp-history-box");
    box.replaceChildren();
    const head=el("div","xp-history-head");
    const title=el("h3",null,"خاطره‌های من");
    const close=el("button","xp-history-close","×");close.type="button";close.setAttribute("aria-label","بستن");close.addEventListener("click",closeHistory);
    head.append(title,close);
    box.append(head);
    const list=el("ul","xp-history-list");
    if(!history.length)list.append(el("li","xp-history-empty","هنوز چیزی ثبت نشده؛ یک بخش را باز کن تا اینجا بیاید."));
    else for(const item of history){
      const row=el("li","xp-history-item");
      row.append(el("span","xp-history-dot","✦"),el("span","xp-history-label",item.label),el("small","xp-history-time",relativeTime(item.at)));
      list.append(row);
    }
    box.append(list);
  };
  const openHistory=()=>{buildHistory();paintHistory();try{if(typeof historyDialog.showModal==="function")historyDialog.showModal();else historyDialog.setAttribute("open","");}catch{}};

  /* ---------- ساعت طلایی ---------- */
  const goldenPill=el("span","xp-golden","✨ ساعت طلایی");
  goldenPill.title="ساعت طلایی: بهترین وقت برای یک تجربهٔ تازه";
  goldenPill.hidden=true;
  const heroMeta=doc.querySelector(".xp-hero-meta");
  if(heroMeta)heroMeta.append(goldenPill);
  const paintGolden=()=>{const hour=new Date().getHours();goldenPill.hidden=!(hour>=19&&hour<21);};
  paintGolden();
  const goldenTimer=setInterval(paintGolden,60000);goldenTimer?.unref?.();

  /* ---------- چالش امروز ---------- */
  const ensureToday=()=>{
    const key=dayKey();
    if(explore.todayKey!==key){explore.todayKey=key;explore.todaySeen=[];storage.write(EXPLORE_KEY,explore);}
    if(!Array.isArray(explore.todaySeen))explore.todaySeen=[];
  };
  const DAILY_TARGET=2;
  const dailyChallenge=el("div","xp-daily-challenge");
  const dcMark=el("span","xp-dc-mark","○");
  const dcText=el("span","xp-dc-text","چالش امروز: ۲ بخش تازه را ببین");
  const dcCount=el("span","xp-dc-count");
  dailyChallenge.append(dcMark,dcText,dcCount);
  if(exploreHint&&exploreHint.parentNode)exploreHint.parentNode.insertBefore(dailyChallenge,heatBox);
  const renderDailyChallenge=()=>{
    const count=Math.min(DAILY_TARGET,(explore.todaySeen||[]).length);
    const done=count>=DAILY_TARGET;
    dcMark.textContent=done?"✓":"○";
    dcCount.textContent=count.toLocaleString("fa-IR")+" از "+DAILY_TARGET.toLocaleString("fa-IR");
    dailyChallenge.classList?.toggle?.("is-done",done);
  };

  /* ---------- گالری دستاوردها ---------- */
  let achDialog=null;
  const closeAch=()=>{try{if(typeof achDialog?.close==="function")achDialog.close();else achDialog?.removeAttribute?.("open");}catch{}};
  const buildAch=()=>{
    if(achDialog)return achDialog;
    achDialog=doc.createElement("dialog");achDialog.className="xp-achievements";
    achDialog.setAttribute("aria-label","دستاوردهای من");
    const box=el("div","xp-ach-box");
    achDialog.append(box);doc.body.append(achDialog);
    achDialog.addEventListener("click",event=>{if(event.target===achDialog)closeAch();});
    return achDialog;
  };
  const paintAch=()=>{
    const box=achDialog.querySelector(".xp-ach-box");
    box.replaceChildren();
    const earned=BADGES.filter(badge=>explore.badges.includes(badge.id));
    const head=el("div","xp-ach-head");
    const titleWrap=el("div","xp-ach-title");
    titleWrap.append(el("h3",null,"دستاوردهای من"),el("small",null,earned.length.toLocaleString("fa-IR")+" از "+BADGES.length.toLocaleString("fa-IR")+" نشان"));
    const close=el("button","xp-ach-close","×");close.type="button";close.setAttribute("aria-label","بستن");close.addEventListener("click",closeAch);
    head.append(titleWrap,close);
    const grid=el("div","xp-ach-grid");
    for(const badge of BADGES){
      const on=explore.badges.includes(badge.id);
      const card=el("div","xp-ach-card "+(on?"is-earned":"is-locked"));
      card.append(el("i","xp-ach-icon",badge.icon),el("strong",null,badge.label),el("small",null,on?"گرفته شد ✓":badge.hint));
      grid.append(card);
    }
    box.append(head,grid);
  };
  const openAchievements=()=>{buildAch();paintAch();try{if(typeof achDialog.showModal==="function")achDialog.showModal();else achDialog.setAttribute("open","");}catch{}};
  const achOpen=el("button","xp-ach-open","دیدن همهٔ دستاوردها ←");achOpen.type="button";
  achOpen.addEventListener("click",openAchievements);
  if(exploreHint&&exploreHint.parentNode)exploreHint.parentNode.insertBefore(achOpen,levelBox);

  /* ---------- چرخ پیشنهاد ---------- */
  let wheelDialog=null,wheelEl=null,wheelResultEl=null,wheelRotation=0,wheelLastKey=null,wheelTimer=null;
  const closeWheel=()=>{try{if(typeof wheelDialog?.close==="function")wheelDialog.close();else wheelDialog?.removeAttribute?.("open");}catch{}};
  const buildWheel=()=>{
    if(wheelDialog)return wheelDialog;
    wheelDialog=doc.createElement("dialog");wheelDialog.className="xp-wheel-dialog";
    wheelDialog.setAttribute("aria-label","چرخ پیشنهاد");
    const box=el("div","xp-wheel-box");
    const head=el("div","xp-wheel-head");
    const title=el("h3",null,"چرخ پیشنهاد");
    const close=el("button","xp-wheel-close","×");close.type="button";close.setAttribute("aria-label","بستن");close.addEventListener("click",closeWheel);
    head.append(title,close);
    const stage=el("div","xp-wheel-stage");
    const pointer=el("span","xp-wheel-pointer","▼");pointer.setAttribute("aria-hidden","true");
    wheelEl=el("div","xp-wheel");
    const keys=Object.keys(SERVICES),slice=360/keys.length;
    const colors=["var(--theme-accent,var(--public-accent,#a5264d))","color-mix(in srgb,var(--theme-gold,#e7b85f) 70%,var(--theme-surface-2,#fff))"];
    const stops=[];
    for(let i=0;i<keys.length;i++)stops.push(colors[i%2]+" "+(i*slice)+"deg "+((i+1)*slice)+"deg");
    wheelEl.style.background="conic-gradient("+stops.join(",")+")";
    for(let i=0;i<keys.length;i++){
      const angle=(i*slice+slice/2-90)*Math.PI/180;
      const label=el("span","xp-wheel-label",SERVICES[keys[i]].label);
      label.style.left=(50+Math.cos(angle)*33)+"%";
      label.style.top=(50+Math.sin(angle)*33)+"%";
      wheelEl.append(label);
    }
    stage.append(wheelEl,pointer);
    wheelResultEl=el("div","xp-wheel-result");
    const spin=el("button","xp-wheel-spin","بچرخون 🎲");spin.type="button";spin.addEventListener("click",spinWheel);
    box.append(head,stage,wheelResultEl,spin);
    wheelDialog.append(box);doc.body.append(wheelDialog);
    wheelDialog.addEventListener("click",event=>{if(event.target===wheelDialog)closeWheel();});
    return wheelDialog;
  };
  const openWheel=()=>{buildWheel();try{if(typeof wheelDialog.showModal==="function")wheelDialog.showModal();else wheelDialog.setAttribute("open","");}catch{}};
  const spinWheel=()=>{
    const keys=Object.keys(SERVICES),slice=360/keys.length;
    const index=Math.floor(Math.random()*keys.length);
    const targetCenter=index*slice+slice/2;
    wheelRotation=wheelRotation-(wheelRotation%360)+4*360+(360-targetCenter);
    if(wheelEl)wheelEl.style.transform="rotate("+wheelRotation+"deg)";
    wheelLastKey=keys[index];
    const service=SERVICES[wheelLastKey];
    if(wheelResultEl){
      wheelResultEl.replaceChildren();
      const iconBox=el("span","xp-wheel-result-icon");iconBox.append(icon(service.icon));
      const text=el("span","xp-wheel-result-text");
      text.append(el("strong",null,"پیشنهاد چرخ: "+service.label),el("small",null,service.note));
      const go=el("button","xp-wheel-go","باز کن ←");go.type="button";go.addEventListener("click",()=>{closeWheel();openService(wheelLastKey);});
      wheelResultEl.append(iconBox,text,go);
    }
    if(wheelTimer)clearTimeout(wheelTimer);
    wheelTimer=setTimeout(()=>{wheelResultEl?.classList?.add?.("is-shown");},1600);wheelTimer?.unref?.();
    return wheelLastKey;
  };

  /* ---------- مناسبت فصلی (یلدا / نوروز) ---------- */
  const currentOccasion=()=>{
    const d=new Date(),m=d.getMonth(),day=d.getDate();
    if(m===11&&(day===20||day===21))return {text:"🍉 شب یلدا مبارک! امشب یک دورهمی گرم در جهش بساز.",cta:"کافه و دورهمی ←",service:"cafe"};
    if((m===2&&day>=20)||(m===3&&day<=2))return {text:"🌱 عید نوروز مبارک! سال تازه را با یک کتاب شروع کن.",cta:"کتابخانه ←",service:"library"};
    return null;
  };
  const occasion=el("div","xp-occasion");occasion.hidden=true;
  const occasionText=el("span","xp-occasion-text");
  const occasionBtn=el("button","xp-occasion-btn");occasionBtn.type="button";
  occasion.append(occasionText,occasionBtn);
  placeAfter(occasion,dailyCard);
  let occasionService="cafe";
  occasionBtn.addEventListener("click",()=>openService(occasionService));
  const paintOccasion=()=>{
    const info=currentOccasion();
    if(info){occasion.hidden=false;occasionText.textContent=info.text;occasionBtn.textContent=info.cta;occasionService=info.service;}
    else{occasion.hidden=true;}
  };
  paintOccasion();

  /* ---------- ثبت حضور روزانه ---------- */
  const checkinBtn=el("button","xp-checkin");checkinBtn.type="button";
  if(exploreHint&&exploreHint.parentNode)exploreHint.parentNode.insertBefore(checkinBtn,levelBox);
  const renderCheckin=()=>{
    const done=explore.checkinDay===dayKey();
    checkinBtn.classList?.toggle?.("is-done",done);
    checkinBtn.textContent=done?"✓ حضور امروز ثبت شد":"ثبت حضور امروز (+۱۰ امتیاز)";
  };
  checkinBtn.addEventListener("click",()=>{
    if(explore.checkinDay===dayKey()){toast("امروز ثبت کرده‌ای؛ فردا هم سر بزن ✦",{icon:"✓"});return;}
    explore.checkinDay=dayKey();explore.bonusXp=(explore.bonusXp||0)+10;storage.write(EXPLORE_KEY,explore);
    renderExplore();toast("حضور امروز ثبت شد! +۱۰ امتیاز ✦",{icon:"✓"});celebrate();chime();
  });

  /* ---------- آمار من ---------- */
  let statsDialog=null;
  const closeStats=()=>{try{if(typeof statsDialog?.close==="function")statsDialog.close();else statsDialog?.removeAttribute?.("open");}catch{}};
  const buildStats=()=>{
    if(statsDialog)return statsDialog;
    statsDialog=doc.createElement("dialog");statsDialog.className="xp-stats";
    statsDialog.setAttribute("aria-label","آمار من");
    const box=el("div","xp-stats-box");
    statsDialog.append(box);doc.body.append(statsDialog);
    statsDialog.addEventListener("click",event=>{if(event.target===statsDialog)closeStats();});
    return statsDialog;
  };
  const paintStats=()=>{
    const box=statsDialog.querySelector(".xp-stats-box");
    box.replaceChildren();
    const info=levelInfo();
    const earned=BADGES.filter(badge=>explore.badges.includes(badge.id));
    const head=el("div","xp-stats-head");
    const title=el("h3",null,"آمار من");
    const close=el("button","xp-stats-close","×");close.type="button";close.setAttribute("aria-label","بستن");close.addEventListener("click",closeStats);
    head.append(title,close);
    const grid=el("div","xp-stats-grid");
    const stat=(label,value)=>{const card=el("div","xp-stat");card.append(el("strong",null,value),el("small",null,label));return card;};
    grid.append(
      stat("سطح",info.level.toLocaleString("fa-IR")+" · "+info.name),
      stat("امتیاز",info.xp.toLocaleString("fa-IR")),
      stat("زنجیره",streak().toLocaleString("fa-IR")+" روز"),
      stat("روزهای حضور",explore.days.length.toLocaleString("fa-IR")),
      stat("نشان‌ها",earned.length.toLocaleString("fa-IR")+" از "+BADGES.length.toLocaleString("fa-IR")),
      stat("بخش‌های دیده‌شده",explore.seen.length.toLocaleString("fa-IR"))
    );
    const tasteLine=el("p","xp-stats-taste","سلیقهٔ تو: "+(taste&&SERVICES[taste]?SERVICES[taste].label:"هنوز ثبت نشده"));
    box.append(head,grid,tasteLine);
  };
  const openStats=()=>{buildStats();paintStats();try{if(typeof statsDialog.showModal==="function")statsDialog.showModal();else statsDialog.setAttribute("open","");}catch{}};
  const statsOpen=el("button","xp-ach-open xp-stats-open","آمار من ←");statsOpen.type="button";
  statsOpen.addEventListener("click",openStats);
  if(exploreHint&&exploreHint.parentNode)exploreHint.parentNode.insertBefore(statsOpen,checkinBtn);

  /* ---------- میان‌بر عددی ۱ تا ۹ ---------- */
  doc.addEventListener("keydown",event=>{
    if(event.ctrlKey||event.metaKey||event.altKey)return;
    const target=event.target;
    const typing=target&&(target.tagName==="INPUT"||target.tagName==="TEXTAREA"||target.tagName==="SELECT"||target.isContentEditable);
    if(typing)return;
    const key=String(event.key||"");
    if(key>="1"&&key<="9"){
      const keys=Object.keys(SERVICES),index=Number(key)-1;
      if(index<keys.length){event.preventDefault();openService(keys[index]);}
    }
  });

  /* ---------- نظرسنجی سلیقه ---------- */
  let taste=storage.read(TASTE_KEY,"");
  if(!Object.hasOwn(SERVICES,taste))taste="";
  let pollDialog=null;
  const closePoll=()=>{try{if(typeof pollDialog?.close==="function")pollDialog.close();else pollDialog?.removeAttribute?.("open");}catch{}};
  const buildPoll=()=>{
    if(pollDialog)return pollDialog;
    pollDialog=doc.createElement("dialog");pollDialog.className="xp-poll";
    pollDialog.setAttribute("aria-label","سلیقهٔ من");
    const box=el("div","xp-poll-box");
    pollDialog.append(box);doc.body.append(pollDialog);
    pollDialog.addEventListener("click",event=>{if(event.target===pollDialog)closePoll();});
    return pollDialog;
  };
  const paintPoll=()=>{
    const box=pollDialog.querySelector(".xp-poll-box");
    box.replaceChildren();
    const head=el("div","xp-poll-head");
    const title=el("h3",null,"کدام بخش را بیشتر دوست داری؟");
    const close=el("button","xp-poll-close","×");close.type="button";close.setAttribute("aria-label","بستن");close.addEventListener("click",closePoll);
    head.append(title,close);
    const options=el("div","xp-poll-options");
    for(const key of ["library","games","cinema","cafe","space"]){
      const service=SERVICES[key];
      const button=el("button","xp-poll-option"+(taste===key?" is-active":""));button.type="button";
      const iconBox=el("span","xp-poll-icon");iconBox.append(icon(service.icon));
      button.append(iconBox,el("span",null,service.label));
      button.addEventListener("click",()=>{
        taste=key;storage.write(TASTE_KEY,taste);
        closePoll();renderForyou();evaluateBadges();
        toast("سلیقه‌ات ثبت شد: "+service.label+" ✦ پیشنهادهای «برای تو» به‌روز شد.",{icon:"♥",timeout:5200});
        chime();
      });
      options.append(button);
    }
    box.append(head,options);
  };
  const openPoll=()=>{buildPoll();paintPoll();try{if(typeof pollDialog.showModal==="function")pollDialog.showModal();else pollDialog.setAttribute("open","");}catch{}};
  const tasteBtn=el("button","xp-taste-open","سلیقه‌ات را بگو تا پیشنهادها دقیق‌تر شود ←");tasteBtn.type="button";
  tasteBtn.addEventListener("click",openPoll);
  foryou.append(tasteBtn);

  /* ---------- تمام‌صفحه ---------- */
  const toggleFullscreen=()=>{
    try{
      if(doc.fullscreenElement){doc.exitFullscreen?.();}
      else{doc.documentElement?.requestFullscreen?.();}
    }catch{}
  };
  doc.addEventListener("keydown",event=>{
    if(event.ctrlKey||event.metaKey||event.altKey)return;
    const target=event.target;
    const typing=target&&(target.tagName==="INPUT"||target.tagName==="TEXTAREA"||target.tagName==="SELECT"||target.isContentEditable);
    if(typing)return;
    const combo=String(event.key||"").toLowerCase();
    if(combo==="f"){event.preventDefault();toggleFullscreen();}
    else if(combo==="s"){event.preventDefault();toggleSimple();}
  });

  /* ---------- شمارهٔ میان‌بر روی کارت‌ها ---------- */
  const decorateKeyHints=()=>{
    const keys=Object.keys(SERVICES);
    for(const node of doc.querySelectorAll(".tile[data-service],.service-row[data-service],.feature[data-service]")){
      const key=node.dataset.service;
      if(!Object.hasOwn(SERVICES,key)||node.querySelector(".xp-keyhint"))continue;
      const index=keys.indexOf(key);
      if(index<0||index>8)continue;
      const hint=el("span","xp-keyhint",(index+1).toLocaleString("fa-IR"));
      hint.setAttribute("aria-hidden","true");
      node.append(hint);
    }
  };

  /* ---------- راز پنهان دوم: جرقهٔ کنجکاوی ---------- */
  let sparkClicks=0;
  const greeting=doc.querySelector(".xp-greeting");
  const sparkNode=greeting?greeting.querySelector(".xp-spark"):null;
  if(sparkNode){
    sparkNode.style.cursor="pointer";
    sparkNode.addEventListener("click",()=>{
      sparkClicks++;
      if(sparkClicks>=5){
        sparkClicks=0;
        toast("چه جرقه‌ای! ✦ راز کوچک جهش را پیدا کردی.",{icon:"✨",timeout:5000});
        celebrate();
      }else{
        toast("جرقهٔ جهش ✦",{icon:"✨",timeout:1400});
      }
    });
  }

  /* ---------- نمای ساده ---------- */
  let simple=storage.read(SIMPLE_KEY,false)===true;
  const applySimple=()=>{doc.documentElement.classList?.toggle?.("xp-simple",simple);};
  const toggleSimple=()=>{
    simple=!simple;storage.write(SIMPLE_KEY,simple);applySimple();
    toast(simple?"نمای ساده روشن شد؛ فقط خدمات اصلی دیده می‌شوند.":"نمای کامل برگشت ✦",{icon:simple?"◻":"✦"});
  };
  applySimple();

  /* ---------- حالت جشن فصلی ---------- */
  const applyFestive=()=>{doc.documentElement.classList?.toggle?.("xp-festive",!!currentOccasion());};
  applyFestive();

  /* ---------- یادآور بازگشت ---------- */
  const prevVisit=storage.read(VISIT_KEY,null);
  let returnGap=0;
  if(typeof prevVisit==="string"&&prevVisit&&prevVisit!==dayKey()){
    const prevDate=new Date(prevVisit+"T00:00:00"),nowDate=new Date(dayKey()+"T00:00:00");
    returnGap=Math.max(1,Math.round((nowDate-prevDate)/86400000));
  }
  const returnBanner=el("div","xp-return");returnBanner.hidden=true;
  const returnText=el("span","xp-return-text");
  const returnClose=el("button","xp-return-close","×");returnClose.type="button";returnClose.setAttribute("aria-label","بستن");
  returnBanner.append(returnText,returnClose);
  placeAfter(returnBanner,hero);
  const paintReturn=()=>{
    if(returnGap>=3&&storage.read("jahesh-xp-return-dismissed","")!==dayKey()){
      returnBanner.hidden=false;
      returnText.textContent="👋 "+returnGap.toLocaleString("fa-IR")+" روز بود سر نزده بودی؛ خوش برگشتی! یک بخش تازه را امتحان کن.";
    }else returnBanner.hidden=true;
  };
  returnClose.addEventListener("click",()=>{returnBanner.hidden=true;storage.write("jahesh-xp-return-dismissed",dayKey());});
  paintReturn();

  /* ---------- مرحلهٔ هشتم: درخشش، عمق سه‌بعدی و جرقه‌های لمسی ---------- */
  const pointerFine=()=>{try{return typeof matchMedia==="function"&&matchMedia("(hover: hover) and (pointer: fine)").matches;}catch{return false;}};
  const motionOK=()=>!reduceMotion();
  const revealSelector=".tile,.feature,.service-row,.channel-card,.xp-foryou,.xp-daily,.xp-explore,.xp-occasion,.xp-return,.section-heading,.page-heading,.news-card,.tariff-card,.show-card,.tournament-card,.book-card";
  let revealObserver=null;
  const revealNode=node=>{
    if(!node||!node.classList||node.classList.contains("xp-reveal"))return;
    node.classList.add("xp-reveal");
    if(revealObserver)revealObserver.observe(node);else node.classList.add("is-in");
  };
  const setupReveal=()=>{
    if(!motionOK()||typeof IntersectionObserver!=="function"){
      for(const node of doc.querySelectorAll(revealSelector))node.classList?.add?.("xp-reveal","is-in");
      return;
    }
    revealObserver=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting&&entry.boundingClientRect?.top>=0)continue;
        entry.target.classList.add("is-in");revealObserver.unobserve(entry.target);
      }
    },{rootMargin:"0px 0px -6% 0px",threshold:.06});
    for(const node of doc.querySelectorAll(revealSelector))revealNode(node);
    const revealVisible=()=>{
      const limit=(window.innerHeight||innerHeight||0)*.94;
      for(const node of doc.querySelectorAll(".xp-reveal:not(.is-in)")){
        const rect=node.getBoundingClientRect?.();
        if(rect&&rect.top<limit){node.classList.add("is-in");revealObserver?.unobserve(node);}
      }
    };
    if(typeof window.addEventListener==="function"){
      let queued=false;
      const schedule=()=>{if(queued)return;queued=true;raf(()=>{queued=false;revealVisible();});};
      window.addEventListener("scroll",schedule,{passive:true});
      window.addEventListener("resize",schedule);
    }
    if(typeof MutationObserver==="function"){
      let queued=false;
      new MutationObserver(()=>{
        if(queued)return;queued=true;
        raf(()=>{queued=false;for(const node of doc.querySelectorAll(revealSelector))revealNode(node);revealVisible();});
      }).observe(doc.body,{childList:true,subtree:true});
    }
  };
  const tiltSelector=".tile,.feature,.service-row,.channel-card,.tariff-card,.show-card,.tournament-card,.book-card";
  let tiltNode=null;
  const resetTilt=node=>{
    if(!node)return;
    node.classList?.remove?.("is-tilting");
    node.style?.setProperty?.("--xp-rx","0deg");node.style?.setProperty?.("--xp-ry","0deg");
  };
  doc.addEventListener("pointermove",event=>{
    if(!motionOK()||!pointerFine())return;
    const target=event.target&&typeof event.target.closest==="function"?event.target.closest(tiltSelector):null;
    if(target!==tiltNode){resetTilt(tiltNode);tiltNode=target;}
    if(!tiltNode||typeof tiltNode.getBoundingClientRect!=="function")return;
    const rect=tiltNode.getBoundingClientRect();
    if(!rect||!rect.width||!rect.height)return;
    const px=(event.clientX-rect.left)/rect.width,py=(event.clientY-rect.top)/rect.height;
    tiltNode.style.setProperty("--xp-mx",(px*100).toFixed(1)+"%");
    tiltNode.style.setProperty("--xp-my",(py*100).toFixed(1)+"%");
    tiltNode.style.setProperty("--xp-ry",((px-.5)*6).toFixed(2)+"deg");
    tiltNode.style.setProperty("--xp-rx",((.5-py)*6).toFixed(2)+"deg");
    tiltNode.classList?.add?.("is-tilting");
  },{passive:true});
  doc.addEventListener("pointerleave",()=>{resetTilt(tiltNode);tiltNode=null;},{passive:true});
  const sparkleBurst=(x,y)=>{
    if(!motionOK()||!Number.isFinite(x)||!Number.isFinite(y))return;
    const layer=el("div","xp-sparkles");layer.setAttribute("aria-hidden","true");
    layer.style.setProperty("--xp-sx",x+"px");layer.style.setProperty("--xp-sy",y+"px");
    for(let index=0;index<7;index++){
      const dot=el("i","xp-sparkle-dot");
      const angle=(Math.PI*2*index)/7+Math.random()*.6,dist=24+Math.random()*22;
      dot.style.setProperty("--xp-dx",(Math.cos(angle)*dist).toFixed(1)+"px");
      dot.style.setProperty("--xp-dy",(Math.sin(angle)*dist).toFixed(1)+"px");
      layer.append(dot);
    }
    doc.body.append(layer);
    const timer=setTimeout(()=>{try{layer.remove();}catch{}},680);timer?.unref?.();
  };
  const rippleAt=(target,x,y)=>{
    if(!target||!motionOK()||typeof target.getBoundingClientRect!=="function")return;
    const rect=target.getBoundingClientRect();
    if(!rect||!rect.width||!rect.height)return;
    const computed=typeof getComputedStyle==="function"?getComputedStyle(target):null;
    const positioned=!!computed&&computed.position!=="static";
    if(!positioned)target.classList?.add?.("xp-ripple-host");
    const ripple=el("span","xp-ripple");ripple.setAttribute("aria-hidden","true");
    ripple.style.setProperty("--xp-rx",(Number.isFinite(x)?x-rect.left:rect.width/2).toFixed(0)+"px");
    ripple.style.setProperty("--xp-ry",(Number.isFinite(y)?y-rect.top:rect.height/2).toFixed(0)+"px");
    target.append(ripple);
    const timer=setTimeout(()=>{try{ripple.remove();if(!positioned)target.classList?.remove?.("xp-ripple-host");}catch{}},640);timer?.unref?.();
  };
  const interactiveTarget=event=>{
    const raw=event.target;
    if(!raw||typeof raw.closest!=="function")return null;
    return raw.closest("button,.tile,.service-row,.feature,.channel-card,a.primary,a.link-button");
  };
  const haptic=(ms=6)=>{try{if(typeof navigator!=="undefined"&&typeof navigator.vibrate==="function"&&motionOK())navigator.vibrate(ms);}catch{}};
  doc.addEventListener("pointerdown",event=>{
    if(!motionOK())return;
    const target=interactiveTarget(event);
    if(target){rippleAt(target,event.clientX,event.clientY);haptic();}
  },{passive:true});
  doc.addEventListener("click",event=>{
    if(!motionOK())return;
    const target=interactiveTarget(event);
    if(target&&typeof target.matches==="function"&&target.matches(".primary,.xp-daily-cta,.xp-checkin,.xp-decide-go,.xp-ach-open"))sparkleBurst(event.clientX,event.clientY);
  },{passive:true});
  doc.addEventListener("jahesh-view-changed",()=>{
    if(!motionOK())return;
    const main=doc.getElementById("main")||doc.querySelector("main");
    if(!main||!main.classList)return;
    main.classList.remove("xp-view-in");
    void main.offsetWidth;
    main.classList.add("xp-view-in");
    const timer=setTimeout(()=>main.classList.remove("xp-view-in"),560);timer?.unref?.();
  });
  const wow=()=>{celebrate();chime();sparkleBurst(innerWidth/2,innerHeight/2.4);toast("جهش در اوج است ✦",{icon:"✨",timeout:5000});};

  /* ---------- جست‌وجوی سریع (فرمان‌نما) ---------- */
  let palette=null,paletteInput=null,paletteList=null,paletteButtons=[],paletteItems=[],activeIndex=0,paletteQuery="",lastShareSection="";
  const share=async()=>{
    let url=location.href;
    try{
      if(lastShareSection){
        const base=url.split("#")[0].replace(/([?&])section=[^&]*&?/g,"$1").replace(/[?&]$/,"");
        url=base+(base.includes("?")?"&":"?")+"section="+encodeURIComponent(lastShareSection);
      }
    }catch{}
    try{
      if(navigator.share){await navigator.share({title:"جهش — از کتاب تا بازی و سینما",text:"پیشخوان خدمات مرکز جهش",url});toast("لینک جهش به اشتراک گذاشته شد.",{icon:"↗"});return;}
      await navigator.clipboard.writeText(url);toast("لینک جهش کپی شد.",{icon:"✓"});
    }catch{toast("اشتراک‌گذاری در این دستگاه ممکن نشد؛ نشانی صفحه را دستی کپی کن.",{icon:"⚠"});}
  };
  const paletteActions=()=>{
    const list=[];
    list.push({group:"جست‌وجو",label:"جست‌وجو در برنامه‌ها، رویدادها و کتاب‌ها",note:"در صفحهٔ خانه؛ فیلم، کلاس و کتاب",icon:"book",run:()=>{
      const home=doc.querySelector('[data-go="home"]');if(home)home.click();
      const input=doc.getElementById?.("web-global-search-input");
      if(input){input.scrollIntoView?.({block:"center"});input.focus?.();}
    }});
    for(const [key,item] of Object.entries(SERVICES))list.push({group:"خدمات",label:item.label,note:item.note,icon:item.icon,run:()=>openService(key)});
    list.push({group:"حساب من",label:"رزروها، پرداخت‌ها و بلیت‌های من",note:"پیگیری و وضعیت",icon:"calendar",run:()=>dispatch("jahesh-my-reservations-open")});
    list.push({group:"حساب من",label:"ورود / حساب من",note:"پروفایل و باشگاه مشتریان",icon:"star",run:()=>dispatch("jahesh-account-open")});
    list.push({group:"ابزارها",label:"دستیار جهش",note:"پرسش دربارهٔ خدمات",icon:"message",run:()=>window.JaheshHost?.open?.()});
    list.push({group:"ابزارها",label:"تغییر پوسته",note:"هفت پوستهٔ آماده",icon:"star",run:()=>window.JaheshTheme?.open?.()});
    list.push({group:"ابزارها",label:"تور آشنایی جهش",note:"قدم‌های کوتاه آشنایی",icon:"home",run:openTour});
    list.push({group:"ابزارها",label:"آشنایی با جهش",note:"معرفی خدمات در پنج قدم",icon:"home",run:()=>{try{window.JaheshWelcome?.open?.({force:true});}catch{}}});
    list.push({group:"ابزارها",label:"سورپرایز من",note:"یک انتخاب تصادفی",icon:"game",run:surprise});
    list.push({group:"ابزارها",label:"راهنمای میان‌برها",note:"کلیدهای سریع",icon:"star",run:openShortcuts});
    list.push({group:"ابزارها",label:"چی کار کنم؟",note:"تصمیم‌یار سریع",icon:"star",run:openDecide});
    list.push({group:"ابزارها",label:"خاطره‌های من",note:"تاریخچهٔ فعالیت",icon:"calendar",run:openHistory});
    list.push({group:"ابزارها",label:"چرخ پیشنهاد",note:"یک انتخاب شانسی",icon:"game",run:openWheel});
    list.push({group:"ابزارها",label:"دستاوردهای من",note:"همهٔ نشان‌ها",icon:"star",run:openAchievements});
    list.push({group:"ابزارها",label:"آمار من",note:"سطح، زنجیره و نشان‌ها",icon:"calendar",run:openStats});
    list.push({group:"ابزارها",label:"سلیقهٔ من",note:"پیشنهادها را دقیق‌تر کن",icon:"star",run:openPoll});
    list.push({group:"ابزارها",label:"تمام‌صفحه",note:"نمایش بدون حاشیه",icon:"home",run:toggleFullscreen});
    list.push({group:"ابزارها",label:"نمای ساده",note:"فقط خدمات اصلی",icon:"home",run:toggleSimple});
    list.push({group:"ابزارها",label:"اشتراک‌گذاری جهش",note:"کپی یا ارسال لینک",icon:"message",run:share});
    list.push({group:"ارتباط",label:"کانال ایتای مرکز",note:"خبرها و اطلاعیه‌ها",icon:"message",run:()=>{
      const link=doc.createElement("a");link.href="https://eitaa.com/ketabct";link.target="_blank";link.rel="noopener noreferrer";
      if(typeof link.click==="function")link.click();else if(typeof window.open==="function")window.open(link.href,"_blank","noopener");
    }});
    return list;
  };
  const paintActive=(scroll=false)=>{
    paletteButtons.forEach((button,index)=>{
      const on=index===activeIndex;
      button.classList?.toggle?.("is-active",on);
      button.setAttribute("aria-selected",String(on));
    });
    const active=paletteButtons[activeIndex];
    try{paletteInput?.setAttribute?.("aria-activedescendant",active&&active.id?active.id:"");}catch{}
    if(scroll&&active&&typeof active.scrollIntoView==="function"){try{active.scrollIntoView({block:"nearest"});}catch{}}
  };
  const moveActive=delta=>{
    if(!paletteButtons.length)return;
    activeIndex=(activeIndex+delta+paletteButtons.length)%paletteButtons.length;
    paintActive(true);
  };
  const renderPalette=()=>{
    if(!paletteList)return;
    const words=normalize(paletteQuery).split(" ").filter(Boolean);
    const filtered=paletteActions().filter(item=>{
      const hay=normalize(item.group+" "+item.label+" "+item.note);
      return words.every(word=>hay.includes(word));
    });
    paletteList.replaceChildren();
    paletteButtons=[];paletteItems=[];
    let lastGroup="";
    for(const item of filtered){
      if(item.group!==lastGroup){lastGroup=item.group;paletteList.append(el("div","xp-palette-group",item.group));}
      const button=el("button","xp-palette-item");button.type="button";
      button.setAttribute("role","option");button.setAttribute("aria-selected","false");
      button.id="xp-palette-opt-"+paletteButtons.length;
      const iconBox=el("span","xp-palette-icon");iconBox.append(icon(item.icon));
      const textBox=el("span","xp-palette-text");
      textBox.append(el("strong",null,item.label),el("small",null,item.note));
      button.append(iconBox,textBox,el("span","xp-palette-enter","↵"));
      button.addEventListener("click",()=>{closePalette();item.run();});
      button.addEventListener("pointermove",()=>{if(!pointerFine())return;const index=paletteItems.indexOf(item);if(index>=0&&index!==activeIndex){activeIndex=index;paintActive(false);}});
      paletteItems.push(item);paletteButtons.push(button);
      paletteList.append(button);
    }
    if(!filtered.length)paletteList.append(el("p","xp-palette-empty","چیزی پیدا نشد؛ عبارت کوتاه‌تری امتحان کن."));
    activeIndex=0;paintActive();
  };
  const buildPalette=()=>{
    if(palette)return palette;
    palette=doc.createElement("dialog");palette.className="xp-palette";
    palette.setAttribute("aria-label","جست‌وجوی سریع جهش");
    const box=el("div","xp-palette-box");
    const search=el("div","xp-palette-search");
    const searchIcon=el("span","xp-palette-search-icon");
    searchIcon.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>';
    paletteInput=el("input");paletteInput.type="search";
    paletteInput.placeholder="چه کاری انجام دهیم؟ مثلاً سینما، کتاب، رزرو…";
    paletteInput.setAttribute("aria-label","جست‌وجوی سریع");
    paletteInput.setAttribute("autocomplete","off");
    paletteInput.setAttribute("enterkeyhint","search");
    paletteInput.setAttribute("inputmode","search");
    paletteInput.setAttribute("role","combobox");
    paletteInput.setAttribute("aria-controls","xp-palette-list");
    paletteInput.setAttribute("aria-expanded","true");
    search.append(searchIcon,paletteInput,el("kbd",null,"Esc"));
    paletteList=el("div","xp-palette-list");paletteList.id="xp-palette-list";paletteList.setAttribute("role","listbox");paletteList.setAttribute("aria-label","کارهای سریع");
    const foot=el("div","xp-palette-foot");
    foot.append(el("span","xp-palette-hint","با ↑ ↓ انتخاب و با Enter باز کن"));
    const soundLabel=el("label","xp-sound");
    const soundInput=el("input");soundInput.type="checkbox";soundInput.checked=soundEnabled();
    soundInput.addEventListener("change",()=>{storage.write(SOUND_KEY,soundInput.checked);if(soundInput.checked)chime();});
    soundLabel.append(soundInput,el("span",null,"افکت صوتی"));
    foot.append(soundLabel);
    box.append(search,paletteList,foot);
    palette.append(box);
    doc.body.append(palette);
    palette.addEventListener("click",event=>{if(event.target===palette)closePalette();});
    paletteInput.addEventListener("input",()=>{paletteQuery=paletteInput.value;renderPalette();});
    paletteInput.addEventListener("keydown",event=>{
      if(event.key==="ArrowDown"){event.preventDefault();moveActive(1);}
      else if(event.key==="ArrowUp"){event.preventDefault();moveActive(-1);}
      else if(event.key==="Enter"){event.preventDefault();const item=paletteItems[activeIndex];if(item){closePalette();item.run();}}
    });
    return palette;
  };
  const openPalette=()=>{
    buildPalette();
    paletteQuery="";paletteInput.value="";
    renderPalette();
    try{if(typeof palette.showModal==="function")palette.showModal();else palette.setAttribute("open","");}catch{}
    const timer=setTimeout(()=>{try{paletteInput.focus();}catch{}},30);timer?.unref?.();
  };
  const closePalette=()=>{try{if(typeof palette?.close==="function")palette.close();else palette?.removeAttribute?.("open");}catch{}};

  /* ---------- تور آشنایی ---------- */
  let tour=null,tourIndex=0,tourSteps=[],tourCard=null,tourSpot=null,tourTarget=null,tourReturnFocus=null;
  const tourStepList=()=>[
    {selector:".showcase-hero",title:"خانهٔ جهش",text:"اینجا خلاصهٔ امروز، ساعت و میان‌برهای سریع را می‌بینی."},
    {selector:".xp-mood",title:"حال‌وهوای من",text:"حوصله‌ات را بگو تا جهش همان لحظه پیشنهاد مناسب بدهد؛ سورپرایز و «نمی‌دونم چی کار کنم» هم همین‌جاست."},
    {selector:".service-grid",title:"همهٔ خدمات",text:"روی ستارهٔ هر کارت بزن تا جزو نشان‌شده‌هایت شود و همیشه دم دست باشد."},
    {selector:".xp-explore",title:"سفر تو در جهش",text:"امتیاز، نشان‌ها، چالش هفته و حضور روزانه‌ات را اینجا ببین."},
    {selector:".jahesh-host-launch",title:"دستیار جهش",text:"هر سؤال دربارهٔ خدمات، امانت کتاب یا رزرو را از دستیار بپرس."},
    {selector:".bottom-nav",title:"همیشه در دسترس",text:"با نوار پایین سریع بین خانه، خدمات، رزرو، خبرها و نظرت جابه‌جا شو."}
  ];
  const buildTour=()=>{
    if(tour)return tour;
    tour=el("div","xp-tour");
    tour.setAttribute("role","dialog");tour.setAttribute("aria-modal","true");tour.setAttribute("aria-label","تور آشنایی جهش");
    tourSpot=el("div","xp-tour-spot");tourSpot.setAttribute("aria-hidden","true");
    tourCard=el("div","xp-tour-card");
    tourCard.setAttribute("aria-live","polite");
    tour.append(tourSpot,tourCard);
    doc.body.append(tour);
    return tour;
  };
  const closeTour=()=>{
    if(!tour)return;
    if(tourTarget)tourTarget.classList.remove("xp-tour-target");
    tourTarget=null;
    try{if(typeof tour.remove==="function")tour.remove();else tour.parentNode?.removeChild?.(tour);}catch{}
    tour=null;tourCard=null;tourSpot=null;
    storage.write(TOUR_KEY,true);
    const back=tourReturnFocus;tourReturnFocus=null;
    try{if(back&&back.isConnected!==false&&typeof back.focus==="function")back.focus();}catch{}
  };
  const tourButtons=()=>tourCard?Array.from(tourCard.querySelectorAll("button")):[];
  const tourTargetFor=step=>{
    const node=step?doc.querySelector(step.selector):null;
    if(!node)return null;
    const rect=node.getBoundingClientRect();
    return rect.width>0||rect.height>0?node:null;
  };
  const moveTour=delta=>{
    if(!tour)return;
    const targetIndex=Math.min(tourSteps.length-1,Math.max(0,tourIndex+delta));
    if(targetIndex===tourIndex)return;
    tourIndex=targetIndex;paintTour();
  };
  const placeTour=()=>{
    if(!tour||!tourCard||!tourSpot)return;
    const step=tourSteps[tourIndex];
    if(!step)return;
    const target=tourTargetFor(step);
    if(!target)return;
    const rect=target.getBoundingClientRect(),pad=8;
    tourSpot.style.left=Math.max(6,rect.left-pad)+"px";
    tourSpot.style.top=Math.max(6,rect.top-pad)+"px";
    tourSpot.style.width=Math.min(innerWidth-12,rect.width+pad*2)+"px";
    tourSpot.style.height=Math.min(innerHeight-12,rect.height+pad*2)+"px";
    const cardWidth=Math.min(330,innerWidth-24);
    const cardHeight=tourCard.offsetHeight||170;
    const left=Math.min(Math.max(12,rect.left+rect.width/2-cardWidth/2),Math.max(12,innerWidth-cardWidth-12));
    let top=rect.bottom+14;
    if(top+cardHeight>innerHeight-12){
      const above=rect.top-cardHeight-14;
      top=above>=12?above:Math.max(12,innerHeight-cardHeight-12);
    }
    top=Math.min(Math.max(12,top),Math.max(12,innerHeight-cardHeight-12));
    tourCard.style.left=left+"px";tourCard.style.top=top+"px";tourCard.style.width=cardWidth+"px";
  };
  const revealTourTarget=target=>{
    const rect=target.getBoundingClientRect(),margin=24;
    if(rect.top>=margin&&rect.bottom<=innerHeight-margin)return;
    const cardHeight=tourCard?tourCard.offsetHeight||170:170;
    const block=rect.height+cardHeight+56<=innerHeight?"center":"start";
    const smooth=!reduceMotion();
    try{target.scrollIntoView({block,inline:"nearest",behavior:smooth?"smooth":"auto"});}
    catch{try{target.scrollIntoView();}catch{}}
    if(smooth)setTimeout(()=>{if(tour)placeTour();},380);
  };
  const paintTour=()=>{
    const step=tourSteps[tourIndex];
    if(!step||!tourCard)return;
    const target=tourTargetFor(step);
    if(!target){tourIndex++;if(tourIndex>=tourSteps.length){closeTour();return;}paintTour();return;}
    if(tourTarget&&tourTarget!==target)tourTarget.classList.remove("xp-tour-target");
    tourTarget=target;target.classList.add("xp-tour-target");
    tourCard.replaceChildren();
    const title=el("h3",null,step.title),text=el("p",null,step.text);
    const foot=el("div","xp-tour-foot");
    foot.append(el("span","xp-tour-step",(tourIndex+1).toLocaleString("fa-IR")+" از "+tourSteps.length.toLocaleString("fa-IR")));
    const skip=el("button","xp-tour-skip","رد کردن");skip.type="button";skip.addEventListener("click",closeTour);
    const previous=el("button","xp-tour-btn","قبلی");previous.type="button";previous.disabled=tourIndex===0;
    previous.addEventListener("click",()=>{tourIndex=Math.max(0,tourIndex-1);paintTour();});
    const next=el("button","xp-tour-btn is-primary",tourIndex===tourSteps.length-1?"پایان":"بعدی");next.type="button";
    next.addEventListener("click",()=>{tourIndex++;if(tourIndex>=tourSteps.length)closeTour();else paintTour();});
    foot.append(skip,previous,next);
    tourCard.append(title,text,foot);
    revealTourTarget(target);
    placeTour();
    try{next.focus?.();}catch{}
  };
  const openTour=()=>{
    const start=()=>{
      tourSteps=tourStepList().filter(step=>tourTargetFor(step));
      if(!tourSteps.length)return;
      try{tourReturnFocus=doc.activeElement||null;}catch{tourReturnFocus=null;}
      buildTour();tourIndex=0;paintTour();
    };
    const home=doc.querySelector('[data-view="home"]');
    if(home&&home.hidden){
      try{doc.dispatchEvent(new CustomEvent("jahesh-open-designed-page",{detail:{key:"home"}}));}catch{}
      let tries=0;
      const wait=()=>{const node=doc.querySelector('[data-view="home"]');if(node&&node.hidden&&tries++<20){setTimeout(wait,50);return;}start();};
      setTimeout(wait,50);
      return;
    }
    start();
  };

  /* ---------- نوار پیشرفت، دکمه‌های شناور ---------- */
  const scrollDriven=(()=>{try{return typeof CSS!=="undefined"&&typeof CSS.supports==="function"&&CSS.supports("animation-timeline","scroll()");}catch{return false;}})();
  if(scrollDriven)doc.documentElement.classList?.add?.("xp-scroll-driven");
  const progress=el("div","xp-progress");progress.setAttribute("aria-hidden","true");doc.body.append(progress);
  const paletteFab=el("button","xp-fab xp-fab-palette");paletteFab.type="button";
  paletteFab.setAttribute("aria-label","جست‌وجوی سریع");paletteFab.title="جست‌وجوی سریع (Ctrl+K)";
  paletteFab.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>';
  paletteFab.addEventListener("click",openPalette);
  const topFab=el("button","xp-fab xp-fab-top");topFab.type="button";
  topFab.setAttribute("aria-label","بازگشت به بالا");topFab.title="بازگشت به بالا";
  topFab.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 14 6-6 6 6"/></svg>';
  topFab.addEventListener("click",()=>{try{window.scrollTo({top:0,behavior:reduceMotion()?"auto":"smooth"});}catch{try{window.scrollTo(0,0);}catch{}}});
  doc.body.append(paletteFab,topFab);
  const updateScroll=()=>{
    const docEl=doc.documentElement;
    const scrollTop=window.scrollY||docEl.scrollTop||0;
    if(!scrollDriven){
      const max=(docEl.scrollHeight||0)-(innerHeight||0);
      const ratio=max>0?Math.min(1,Math.max(0,scrollTop/max)):0;
      progress.style.transform="scaleX("+ratio.toFixed(3)+")";
    }
    topFab.classList?.toggle?.("is-visible",scrollTop>420);
  };
  if(typeof window.addEventListener==="function"){
    let pending=false;
    window.addEventListener("scroll",()=>{if(pending)return;pending=true;raf(()=>{pending=false;updateScroll();if(tour)placeTour();});},{passive:true});
    window.addEventListener("resize",()=>{updateScroll();if(tour)placeTour();});
  }
  updateScroll();
  doc.addEventListener("keydown",event=>{
    const key=String(event.key||"").toLowerCase();
    if(tour){
      if(key==="escape"){event.preventDefault();closeTour();return;}
      if(key==="arrowleft"){event.preventDefault();moveTour(1);return;}
      if(key==="arrowright"){event.preventDefault();moveTour(-1);return;}
      if(key==="tab"){
        const buttons=tourButtons();
        if(buttons.length){
          const first=buttons[0],last=buttons[buttons.length-1],active=doc.activeElement;
          if(event.shiftKey&&(active===first||!buttons.includes(active))){event.preventDefault();last.focus();return;}
          if(!event.shiftKey&&(active===last||!buttons.includes(active))){event.preventDefault();first.focus();return;}
        }
      }
    }
    if((event.ctrlKey||event.metaKey)&&key==="k"){
      event.preventDefault();
      if(palette&&palette.open)closePalette();else openPalette();
    }else if(key==="/"&&!event.ctrlKey&&!event.metaKey&&!event.altKey){
      const target=event.target;
      const typing=target&&(target.tagName==="INPUT"||target.tagName==="TEXTAREA"||target.tagName==="SELECT"||target.isContentEditable);
      if(!typing){event.preventDefault();openPalette();}
    }
  });

  /* ---------- اتصال به رویدادهای مرکز ---------- */
  doc.addEventListener("jahesh-service-open",event=>{const key=event.detail?.service;if(key){markSeen(key);recordLast(key);}});
  doc.addEventListener("jahesh-booking-section",event=>{
    const map={gamenet:"games",cinema:"cinema",cafe:"cafe",venue:"venue",study:"space",contest:"contests"};
    const key=map[event.detail?.kind];
    if(key){markSeen(key);recordLast(key);lastShareSection=key;}
  });
  doc.addEventListener("jahesh-view-changed",event=>{const view=event.detail?.view;if(view&&view!=="home"&&view!=="booking")markSeen(view);if(view==="home")lastShareSection="";else if(view==="tournaments"||view==="classes")lastShareSection=view;});
  doc.addEventListener("jahesh-library-open",()=>{markSeen("library");recordLast("library");});
  doc.addEventListener("jahesh-tournaments-open",()=>markSeen("tournaments"));
  doc.addEventListener("jahesh-classes-open",()=>markSeen("classes"));
  doc.addEventListener("jahesh-my-reservations-open",()=>markSeen("booking"));
  doc.addEventListener("jahesh-web-session-ready",()=>{markSeen("account");logEvent("login","ورود به حساب");toast("خوش آمدی! حسابت با موفقیت وصل شد.",{icon:"✓"});celebrate();chime();});
  if(typeof window.addEventListener==="function"){
    window.addEventListener("offline",()=>toast("اینترنت قطع شد؛ بخش‌های همین صفحه در دسترس‌اند.",{icon:"⚠",timeout:6000}));
    window.addEventListener("online",()=>{toast("اینترنت دوباره وصل شد.",{icon:"✓"});chime();});
  }

  /* ---------- همگام‌سازی وضعیت با حساب عضو (ایتا و وب) ---------- */
  const rawWrite=storage.write.bind(storage);
  let syncTimer=null,syncBusy=false,syncAgain=false,syncRetries=0,syncRetryTimer=null;
  const syncSnapshot=()=>({
    explore:{
      seen:explore.seen.slice(),days:explore.days.slice(),badges:explore.badges.slice(),
      weekKey:explore.weekKey||"",weekSeen:(explore.weekSeen||[]).slice(),
      todayKey:explore.todayKey||"",todaySeen:(explore.todaySeen||[]).slice(),
      bonusXp:explore.bonusXp||0,checkinDay:explore.checkinDay||""
    },
    favorites:favorites.slice()
  });
  const unionList=(first,second)=>{
    const out=[],seen=new Set();
    for(const item of [...(first||[]),...(second||[])]){
      const text=String(item);
      if(text&&!seen.has(text)){seen.add(text);out.push(text);}
    }
    return out;
  };
  const mergeState=(left,right)=>{
    const a=(left&&left.explore)||{},b=(right&&right.explore)||{};
    const weekKey=(a.weekKey||"")>=(b.weekKey||"")?(a.weekKey||""):(b.weekKey||"");
    const weekSeen=a.weekKey===b.weekKey?unionList(a.weekSeen,b.weekSeen)
      :(a.weekKey===weekKey?(a.weekSeen||[]):(b.weekSeen||[]));
    const todayKey=(a.todayKey||"")>=(b.todayKey||"")?(a.todayKey||""):(b.todayKey||"");
    const todaySeen=a.todayKey===b.todayKey?unionList(a.todaySeen,b.todaySeen)
      :(a.todayKey===todayKey?(a.todaySeen||[]):(b.todaySeen||[]));
    return {
      explore:{
        seen:unionList(a.seen,b.seen),
        days:unionList(a.days,b.days).sort().slice(-90),
        badges:unionList(a.badges,b.badges),
        weekKey,weekSeen:weekSeen.slice(),
        todayKey,todaySeen:todaySeen.slice(),
        bonusXp:Math.max(Number(a.bonusXp)||0,Number(b.bonusXp)||0),
        checkinDay:(a.checkinDay||"")>=(b.checkinDay||"")?(a.checkinDay||""):(b.checkinDay||"")
      },
      favorites:unionList(left&&left.favorites,right&&right.favorites)
    };
  };
  const refreshExperienceUI=()=>{
    try{renderExplore();}catch{}
    try{paintStars();}catch{}
    try{renderFavorites();}catch{}
    try{renderForyou();}catch{}
  };
  const applyRemoteState=state=>{
    if(!state||typeof state!=="object")return;
    const merged=mergeState(syncSnapshot(),state),e=merged.explore;
    explore.seen=e.seen;explore.days=e.days;explore.badges=e.badges;
    explore.weekKey=e.weekKey;explore.weekSeen=e.weekSeen;
    explore.todayKey=e.todayKey;explore.todaySeen=e.todaySeen;
    explore.bonusXp=e.bonusXp;explore.checkinDay=e.checkinDay;
    favorites=merged.favorites.filter(key=>Object.hasOwn(SERVICES,key));
    rawWrite(EXPLORE_KEY,explore);rawWrite(FAV_KEY,favorites);
    refreshExperienceUI();
  };
  const syncSession=()=>{
    const api=window.JaheshPublic;
    return Boolean(api&&typeof api.call==="function"&&typeof api.hasSession==="function"&&api.hasSession());
  };
  const syncNow=async()=>{
    if(syncBusy){syncAgain=true;return;}
    if(!syncSession())return;
    syncBusy=true;syncAgain=false;
    try{
      const result=await window.JaheshPublic.call("/experience/state",{state:syncSnapshot()});
      if(result&&typeof result==="object")applyRemoteState(result);
    }catch{/* آفلاین یا هنوز آماده نیست؛ بعداً دوباره تلاش می‌شود */}
    finally{syncBusy=false;if(syncAgain){syncAgain=false;scheduleSync(0);}}
  };
  const scheduleSync=(delay=1200)=>{
    if(syncTimer)clearTimeout(syncTimer);
    syncTimer=setTimeout(()=>{syncTimer=null;syncNow();},delay);
    syncTimer?.unref?.();
  };
  storage.write=(key,value)=>{
    rawWrite(key,value);
    if(key===EXPLORE_KEY||key===FAV_KEY)scheduleSync();
  };
  const tryInitialSync=()=>{
    if(syncSession()){syncNow();return;}
    if(syncRetries<20){
      syncRetries++;
      syncRetryTimer=setTimeout(tryInitialSync,1500);
      syncRetryTimer?.unref?.();
    }
  };
  doc.addEventListener("jahesh-web-session-ready",()=>{syncRetries=0;syncNow();});
  doc.addEventListener("jahesh-member-session-reset",()=>{if(syncTimer)clearTimeout(syncTimer);syncAgain=false;});
  if(typeof window.addEventListener==="function"){
    window.addEventListener("focus",()=>{if(syncSession()&&!syncBusy)scheduleSync(400);});
  }
  tryInitialSync();

  /* ---------- راه‌اندازی ---------- */
  const queryParam=name=>{try{return typeof URLSearchParams!=="undefined"?new URLSearchParams(location.search||"").get(name):null;}catch{return null;}};
  for(const button of doc.querySelectorAll("[data-xp-open-palette]")){button.setAttribute("aria-keyshortcuts","Control+K");button.addEventListener("click",openPalette);}
  recordDay();
  ensureWeek();
  ensureToday();
  renderLast();
  decorateStars();
  decorateKeyHints();
  renderFavorites();
  idle(()=>{
    evaluateBadges({announce:false});
    renderExplore();
    renderForyou();
    renderDaily();
    setupReveal();
  });
  const todayKey=dayKey();
  const lastVisit=storage.read(VISIT_KEY,null);
  if(typeof lastVisit==="string"&&lastVisit&&lastVisit!==todayKey){
    const prev=new Date(lastVisit+"T00:00:00"),now=new Date(todayKey+"T00:00:00");
    const gap=Math.max(1,Math.round((now-prev)/86400000));
    const timer=setTimeout(()=>toast(gap>1?"خوش برگشتی! "+gap.toLocaleString("fa-IR")+" روز بود سر نزده بودی ✦":"خوش برگشتی! دیروز نبودی ✦",{icon:"👋",timeout:6000}),700);
    timer?.unref?.();
  }
  storage.write(VISIT_KEY,todayKey);
  if(storage.read(WELCOME_KEY,false)!==true){
    storage.write(WELCOME_KEY,true);
    /* اگر راهنمای آشنایی خودکار باز می‌شود، پیام خوش‌آمدگویی تکراری نشان نده */
    const timer=setTimeout(()=>{
      if(window.JaheshWelcome?.willAutoOpen?.())return;
      if(queryParam("tour")==="1")return;
      toast("به جهش خوش آمدی! تور سریع را ببین تا با امکانات تازه آشنا شوی.",{icon:"✦",action:{label:"شروع تور",run:openTour},timeout:9000});
    },900);
    timer?.unref?.();
  }
  if(queryParam("tour")==="1"&&queryParam("welcome")!=="1"){
    const timer=setTimeout(()=>{try{openTour();}catch{}},650);
    timer?.unref?.();
  }

  window.JaheshExperience=Object.freeze({
    openPalette,closePalette,toast,celebrate,openTour,closeTour,normalize,toggleFavorite,
    openShortcuts,surprise,openDecide,openHistory,openWheel,spinWheel,openAchievements,openStats,openPoll,toggleFullscreen,toggleSimple,taste:()=>taste,simple:()=>simple,level:()=>levelInfo(),
    wow,sparkleBurst,
    history:()=>history.slice(),
    daily:()=>({pick:dailyPick,text:dailyText.textContent}),
    favorites:()=>favorites.slice(),
    state:()=>({favorites:favorites.slice(),seen:explore.seen.slice(),days:explore.days.slice(),badges:explore.badges.slice(),weekSeen:explore.weekSeen.slice(),todaySeen:explore.todaySeen.slice(),streak:streak()})
  });
})();
/* welcome.js */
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
/* live.js */
"use strict";
(() => {
  const newsView=document.querySelector('[data-view="news"]');
  const homeHost=document.getElementById("home-live");
  if(!newsView&&!homeHost)return;
  const announcementsHost=document.getElementById("live-announcements");
  const calendarHost=document.getElementById("live-calendar");
  const filtersHost=document.getElementById("live-filters");
  const statusNode=document.getElementById("live-status");
  const refreshButton=document.getElementById("live-refresh");
  const printButton=document.getElementById("live-print");
  const printSheet=document.getElementById("live-print-sheet");
  const exportAll=document.getElementById("live-export-all");
  let printTimer=null;
  const kindLabels={cinema:"سینما",event:"رویداد",class:"کلاس و کارگاه",tournament:"مسابقات بازیکده"};
  const kindIcons={cinema:"#film",event:"#calendar",class:"#book",tournament:"#game"};
  const digits=new Intl.NumberFormat("fa-IR");
  let snapshot=null,filter="all",loading=false,timer=null,generation=0;
  const CACHE_KEY="jahesh-cache-live";
  const readCache=()=>{try{const raw=localStorage.getItem(CACHE_KEY);if(!raw)return null;const parsed=JSON.parse(raw);if(parsed&&typeof parsed==="object"&&parsed.snapshot&&typeof parsed.snapshot==="object")return {at:Number(parsed.at)||0,snapshot:parsed.snapshot};if(parsed&&typeof parsed==="object")return {at:0,snapshot:parsed};return null;}catch{return null;}};
  const writeCache=value=>{try{localStorage.setItem(CACHE_KEY,JSON.stringify({at:Date.now(),snapshot:value}));}catch{}};
  const cacheStamp=at=>{try{return at?new Intl.DateTimeFormat("fa-IR",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Tehran"}).format(new Date(at)):"";}catch{return "";}};

  const element=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=String(text);return node;};
  const skeleton=(count=3)=>{const list=[];for(let i=0;i<count;i++){const card=element("div","xp-skeleton-card skeleton");card.setAttribute?.("aria-hidden","true");list.push(card);}return list;};
  const icsDate=value=>{const parsed=new Date(value);return Number.isFinite(parsed.getTime())?parsed.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z"):"";};
  const icsText=value=>String(value||"").replace(/\\/g,"\\\\").replace(/[;,]/g,match=>"\\"+match).replace(/\r?\n/g,"\\n");
  const calendarHref=item=>{
    const start=icsDate(item.starts_at);if(!start)return "";
    const end=icsDate(item.ends_at)||icsDate(new Date(new Date(item.starts_at).getTime()+3600000).toISOString());
    const code=String(item.show_id||item.kind||"event").replace(/[^A-Za-z0-9_-]/g,"");
    const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Jahesh//Web App//FA","CALSCALE:GREGORIAN","BEGIN:VEVENT",
      "UID:jahesh-live-"+code+"-"+start+"@jahesh","DTSTAMP:"+icsDate(new Date().toISOString()),
      "DTSTART:"+start,"DTEND:"+end,
      "SUMMARY:"+icsText(item.title||"برنامهٔ مرکز"),
      "DESCRIPTION:"+icsText((item.description||"")+(item.hint?"\n"+item.hint:"")),
      "LOCATION:"+icsText(item.place||"مرکز جهش"),"END:VEVENT","END:VCALENDAR"];
    return "data:text/calendar;charset=utf-8,"+encodeURIComponent(lines.join("\r\n"));
  };
  const calendarAllHref=items=>{
    const events=(items||[]).filter(item=>icsDate(item.starts_at));
    if(!events.length)return "";
    const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Jahesh//Web App//FA","CALSCALE:GREGORIAN"];
    for(const item of events){
      const start=icsDate(item.starts_at);
      const end=icsDate(item.ends_at)||icsDate(new Date(new Date(item.starts_at).getTime()+3600000).toISOString());
      const code=String(item.show_id||item.kind||"event").replace(/[^A-Za-z0-9_-]/g,"");
      lines.push("BEGIN:VEVENT","UID:jahesh-live-"+code+"-"+start+"@jahesh","DTSTAMP:"+icsDate(new Date().toISOString()),
        "DTSTART:"+start,"DTEND:"+end,
        "SUMMARY:"+icsText(item.title||"برنامهٔ مرکز"),
        "DESCRIPTION:"+icsText((item.description||"")+(item.hint?"\n"+item.hint:"")),
        "LOCATION:"+icsText(item.place||"مرکز جهش"),"END:VEVENT");
    }
    lines.push("END:VCALENDAR");
    return "data:text/calendar;charset=utf-8,"+encodeURIComponent(lines.join("\r\n"));
  };
  const persianDigits="۰۱۲۳۴۵۶۷۸۹";
  const latinDigits=value=>String(value).replace(/[۰-۹]/g,digit=>String(persianDigits.indexOf(digit)));
  const jalaliKey=date=>{
    try{
      const parts=new Intl.DateTimeFormat("fa-IR-u-ca-persian",{timeZone:"Asia/Tehran",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
      const pick=type=>latinDigits(parts.find(part=>part.type===type)?.value||"");
      const year=pick("year"),month=pick("month"),day=pick("day");
      if(!year||!month||!day)return "";
      return year.padStart(4,"0")+"/"+month.padStart(2,"0")+"/"+day.padStart(2,"0");
    }catch{return "";}
  };
  const dayBadge=dateShamsi=>{
    if(!dateShamsi)return "";
    const key=latinDigits(dateShamsi),today=jalaliKey(new Date());
    if(!today)return "";
    if(key===today)return "امروز";
    if(key===jalaliKey(new Date(Date.now()+86400000)))return "فردا";
    return "";
  };
  const groupByDay=rows=>{
    const groups=new Map();
    for(const item of rows){
      const key=item.date_shamsi||"";
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(item);
    }
    return groups;
  };
  const paintExport=rows=>{
    if(!exportAll)return;
    const href=calendarAllHref(rows);
    if(href){exportAll.href=href;exportAll.hidden=false;}
    else{exportAll.hidden=true;}
  };
  const scopeWeekButton=document.getElementById("live-scope-week");
  const scopeAllButton=document.getElementById("live-scope-all");
  const weekNote=document.getElementById("live-week-note");
  const weekSection=document.getElementById("web-week-reminders");
  const weekHost=document.getElementById("web-week-reminders-list");
  const weekStatus=document.getElementById("web-week-reminders-status");
  let scope="week";
  const inWeek=item=>{
    const time=new Date(item?.starts_at||"").getTime();
    if(!Number.isFinite(time))return true;
    const now=Date.now();
    return time>=now&&time<=now+7*86400000;
  };
  const scopedRows=items=>(items||[]).filter(item=>(filter==="all"||item.kind===filter)&&(scope!=="week"||inWeek(item)));
  const paintScope=()=>{
    if(scopeWeekButton)scopeWeekButton.setAttribute("aria-pressed",String(scope==="week"));
    if(scopeAllButton)scopeAllButton.setAttribute("aria-pressed",String(scope==="all"));
  };
  const paintWeekNote=hiddenCount=>{
    if(!weekNote)return;
    if(scope==="week"&&hiddenCount>0){
      weekNote.hidden=false;
      weekNote.textContent=digits.format(hiddenCount)+" برنامهٔ دیگر بعد از هفتهٔ پیشرو هست؛ برای دیدن همه «همه» را بزن.";
    }else{
      weekNote.hidden=true;
      weekNote.textContent="";
    }
  };
  const setScope=next=>{
    scope=next==="all"?"all":"week";
    paintScope();
    renderCalendar(snapshot?.calendar||[]);
    if(statusNode)statusNode.textContent=(snapshot?.calendar||[]).length?"بازهٔ نمایش: "+(scope==="week"?"هفتهٔ پیشرو":"همهٔ برنامه‌ها"):"";
  };
  const renderWeekReminders=items=>{
    if(!weekSection||!weekHost)return;
    const rows=(items||[]).filter(inWeek).slice().sort((first,second)=>new Date(first.starts_at||0)-new Date(second.starts_at||0));
    weekHost.replaceChildren();
    if(!rows.length){weekSection.hidden=true;if(weekStatus)weekStatus.textContent="";return;}
    weekSection.hidden=false;
    if(weekStatus)weekStatus.textContent=digits.format(rows.length)+" برنامه در هفتهٔ پیشرو.";
    for(const item of rows){
      const card=element("article","my-program-item");
      card.append(element("strong","",item.title||"برنامه"));
      const meta=[item.date_shamsi,item.time,item.place].filter(Boolean).join(" · ");
      if(meta)card.append(element("small","live-item-meta",meta));
      const actions=element("div","live-item-actions");
      const href=calendarHref(item);
      if(href){
        const save=element("a","live-item-action","افزودن به تقویم");
        save.href=href;
        save.download="jahesh-week-"+String(item.show_id||item.kind||"event").replace(/[^A-Za-z0-9_-]/g,"")+".ics";
        actions.append(save);
      }
      const open=element("button","live-item-action","دیدن در خبرها");
      open.type="button";
      open.onclick=()=>document.querySelector('[data-go="news"]')?.click();
      actions.append(open);
      card.append(actions);
      weekHost.append(card);
    }
  };
  const closePrint=()=>{
    try{document.documentElement?.classList?.remove("live-sheet-mode");}catch{}
    if(printTimer){clearTimeout(printTimer);printTimer=null;}
  };
  const printProgram=()=>{
    if(!printSheet)return;
    const rows=scopedRows(snapshot?.calendar||[]);
    printSheet.replaceChildren();
    const head=element("div","live-print-head");
    head.append(element("span","live-print-kicker","جهش · کتابخانه شهدای محمودآباد"));
    head.append(element("h2","live-print-title","برنامهٔ پیش‌روی مرکز"));
    if(snapshot?.generated_shamsi)head.append(element("p","live-print-stamp","به‌روزرسانی: "+snapshot.generated_shamsi));
    printSheet.append(head);
    if(!rows.length)printSheet.append(element("p","live-print-empty","برنامه‌ای برای چاپ ثبت نشده است."));
    for(const [key,dayItems] of groupByDay(rows)){
      const block=element("div","live-print-day");
      block.append(element("h3","live-print-day-title",key||"بدون تاریخ"));
      const list=element("ul","live-print-list");
      for(const item of dayItems){
        const row=element("li","live-print-row");
        row.append(element("span","live-print-time",item.time||"—"));
        row.append(element("span","live-print-name",(item.title||"برنامه")+(item.place?" · "+item.place:"")));
        row.append(element("span","live-print-kind",kindLabels[item.kind]||"برنامه"));
        list.append(row);
      }
      block.append(list);
      printSheet.append(block);
    }
    printSheet.append(element("p","live-print-foot","این برنامه ممکن است تغییر کند؛ آخرین وضعیت را در بخش «خبرها» ببین."));
    try{document.documentElement?.classList?.add("live-sheet-mode");}catch{}
    try{window.print?.();}catch{}
    window.addEventListener?.("afterprint",closePrint,{once:true});
    if(printTimer)clearTimeout(printTimer);
    printTimer=setTimeout(closePrint,30000);
  };
  const secure=endpoint=>/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint);
  const timeout=()=>(typeof AbortSignal!=="undefined"&&typeof AbortSignal.timeout==="function"?{signal:AbortSignal.timeout(20000)}:{});

  async function fetchLive(){
    if(typeof jaheshPreviewRead==="function")return jaheshPreviewRead("live");
    const once=async()=>{
      const endpoint=await connectionEndpoint();
      if(!secure(endpoint))throw new Error("نشانی مرکز معتبر نیست.");
      const response=await fetch(endpoint.slice(0,-8)+"/web/live",{method:"POST",credentials:"omit",redirect:"error",cache:"no-store",
        headers:{"Content-Type":"application/json"},body:"{}",...timeout()});
      if(!response.ok)throw new Error("دریافت برنامهٔ تازهٔ مرکز ممکن نشد.");
      return response.json();
    };
    try{return await once();}
    catch(first){
      if(typeof connectionEndpoint==="function"&&typeof connectionEndpoint.invalidate==="function")connectionEndpoint.invalidate();
      return once();
    }
  }

  function renderAnnouncements(items){
    if(!announcementsHost)return;
    announcementsHost.replaceChildren();
    if(!items.length){announcementsHost.hidden=true;return;}
    announcementsHost.hidden=false;
    for(const item of items){
      const card=element("article","live-announcement");
      card.dataset.kind=item.kind||"info";
      card.append(element("strong","live-announcement-title",item.title||"اطلاعیه"));
      if(item.text)card.append(element("p","live-announcement-text",item.text));
      announcementsHost.append(card);
    }
  }

  function renderFilters(items){
    if(!filtersHost)return;
    filtersHost.setAttribute?.("role","group");
    filtersHost.setAttribute?.("aria-label","فیلتر نوع برنامه");
    filtersHost.replaceChildren();
    const kinds=["all",...new Set(items.map(item=>item.kind).filter(kind=>kindLabels[kind]))];
    if(kinds.length<2){filtersHost.hidden=true;return;}
    filtersHost.hidden=false;
    for(const kind of kinds){
      const chip=element("button","live-filter",kind==="all"?"همه":kindLabels[kind]);
      chip.type="button";chip.dataset.liveFilter=kind;
      chip.setAttribute("aria-pressed",String(kind===filter));
      if(kind===filter)chip.classList.add("is-active");
      chip.onclick=()=>{
        filter=kind;renderCalendar(snapshot?.calendar||[]);renderFilters(snapshot?.calendar||[]);
        const rows=scopedRows(snapshot?.calendar||[]);
        if(statusNode)statusNode.textContent=rows.length?digits.format(rows.length)+" برنامه در این دسته نمایش داده شد.":"برنامه‌ای در این دسته ثبت نشده است.";
      };
      filtersHost.append(chip);
    }
  }

  function calendarCard(item){
    const card=element("article","live-item");
    card.dataset.kind=item.kind||"event";
    const icon=document.createElement("span");icon.className="live-item-icon";icon.setAttribute("aria-hidden","true");
    icon.innerHTML=`<svg><use href="${kindIcons[item.kind]||"#calendar"}"/></svg>`;
    const body=element("div","live-item-body");
    body.append(element("strong","live-item-title",item.title||"برنامه"));
    const meta=[item.date_shamsi,item.time].filter(Boolean).join(" · ");
    const line=[meta,item.place].filter(Boolean).join(" · ");
    if(line)body.append(element("small","live-item-meta",line));
    if(item.description)body.append(element("p","live-item-desc",item.description));
    const chips=element("div","live-item-chips");
    chips.append(element("span","live-chip",kindLabels[item.kind]||"برنامه"));
    if(Number(item.price)>0)chips.append(element("span","live-chip",digits.format(item.price)+" تومان"));
    else chips.append(element("span","live-chip","رایگان"));
    if(item.hint)chips.append(element("span","live-chip live-chip-hint",item.hint));
    body.append(chips);
    const links=[];
    if(item.kind==="cinema"&&item.show_id){
      const book=element("a","live-item-action live-item-action-primary","رزرو بلیت این سانس");
      book.href="?section=cinema&show="+encodeURIComponent(String(item.show_id));
      links.push(book);
    }
    const href=calendarHref(item);
    if(href){
      const save=element("a","live-item-action","افزودن به تقویم");
      save.href=href;
      save.download="jahesh-event-"+String(item.show_id||item.kind||"event").replace(/[^A-Za-z0-9_-]/g,"")+".ics";
      links.push(save);
    }
    const share=element("button","live-item-action live-item-share","دعوت از دوستان");
    share.type="button";
    share.onclick=async()=>{
      const shareUrl=item.kind==="cinema"&&item.show_id
        ?location.origin+location.pathname+"?section=cinema&show="+encodeURIComponent(String(item.show_id))
        :location.href;
      const text=[item.title||"برنامهٔ جهش",line].filter(Boolean).join(" — ");
      try{
        if(navigator.share){await navigator.share({title:item.title||"جهش",text,url:shareUrl});}
        else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text+"\n"+shareUrl);share.textContent="کپی شد ✓";setTimeout(()=>{share.textContent="دعوت از دوستان";},2000);}
      }catch{}
    };
    links.push(share);
    if(links.length){const actions=element("div","live-item-actions");for(const link of links)actions.append(link);body.append(actions);}
    card.append(icon,body);
    return card;
  }

  function renderCalendar(items){
    if(!calendarHost)return;
    calendarHost.replaceChildren();
    const all=(items||[]).filter(item=>filter==="all"||item.kind===filter);
    const rows=scope==="week"?all.filter(inWeek):all;
    paintWeekNote(all.length-rows.length);
    if(!rows.length){
      calendarHost.append(element("p","live-empty",scope==="week"
        ?"برنامه‌ای در هفتهٔ پیشرو ثبت نشده است؛ «همه» را بزن تا همهٔ برنامه‌ها را ببینی."
        :"برنامهٔ تازه‌ای برای نمایش ثبت نشده است؛ به‌زودی دوباره سر بزن."));
      paintExport(rows);
      return;
    }
    for(const [key,dayItems] of groupByDay(rows)){
      const group=element("section","live-day");
      group.setAttribute?.("aria-label",key?("برنامهٔ "+key):"برنامه‌های بدون تاریخ");
      const head=element("div","live-day-head");
      head.append(element("strong","live-day-date",key||"بدون تاریخ"));
      const badge=dayBadge(key);
      if(badge)head.append(element("span","live-day-badge",badge));
      head.append(element("span","live-day-count",digits.format(dayItems.length)+" برنامه"));
      group.append(head);
      const list=element("div","live-day-items");
      for(const item of dayItems)list.append(calendarCard(item));
      group.append(list);
      calendarHost.append(group);
    }
    paintExport(rows);
  }

  const upcomingItems=()=>{
    const now=Date.now();
    return (snapshot?.calendar||[]).filter(item=>{
      const time=new Date(item?.starts_at||"").getTime();
      return !Number.isFinite(time)||time>=now;
    }).slice(0,3);
  };
  const openCalendarItem=item=>{
    if(item.kind==="cinema"&&item.show_id){
      document.dispatchEvent(new CustomEvent("jahesh-cinema-selected",{detail:{show_id:item.show_id,title:item.title}}));
      return;
    }
    document.querySelector('[data-go="news"]')?.click();
  };
  function renderHome(){
    if(!homeHost)return;
    const availability=snapshot?.availability||{};
    const parts=[];
    if(availability.gamenet&&availability.gamenet.total)parts.push(`بازیکده: ${digits.format(availability.gamenet.free)} از ${digits.format(availability.gamenet.total)} دستگاه آزاد`);
    if(availability.study&&availability.study.total)parts.push(`میز مطالعه: ${digits.format(availability.study.free)} از ${digits.format(availability.study.total)} آزاد`);
    const upcoming=upcomingItems();
    homeHost.replaceChildren();
    if(!parts.length&&!(snapshot?.announcements||[]).length&&!upcoming.length){
      homeHost.hidden=false;
      const fallback=element("div","live-fallback");
      fallback.append(element("span","live-availability-title","امروز در جهش"));
      fallback.append(element("span","live-availability-chip","کتابخانه، بازیکده، سینما و کافه پذیرای تو هستند."));
      const actions=element("div","live-fallback-actions");
      for(const [label,key] of [["جست‌وجوی کتاب","library"],["بازی و دستگاه","games"],["منوی کافه","cafe"],["برنامه‌ها","news"]]){
        const button=element("button","live-fallback-btn",label);button.type="button";
        button.onclick=()=>{
          if(key==="news"){document.querySelector('[data-go="news"]')?.click();return;}
          if(key==="library"){document.dispatchEvent(new CustomEvent("jahesh-library-open"));return;}
          document.dispatchEvent(new CustomEvent("jahesh-booking-service",{detail:{key}}));
        };
        actions.append(button);
      }
      fallback.append(actions);
      homeHost.append(fallback);
      return;
    }
    homeHost.hidden=false;
    if(parts.length){
      const strip=element("div","live-availability");
      strip.append(element("span","live-availability-title","وضعیت همین حالا"));
      for(const part of parts)strip.append(element("span","live-availability-chip",part));
      homeHost.append(strip);
    }
    const first=snapshot?.announcements?.[0];
    if(first){
      const banner=element("button","live-home-announcement",`${first.title}${first.text?" — "+first.text:""}`);
      banner.type="button";banner.onclick=()=>document.querySelector('[data-go="news"]')?.click();
      homeHost.append(banner);
    }else if(upcoming[0]){
      const next=upcoming[0];
      const when=[next.date_shamsi,next.time].filter(Boolean).join(" · ");
      const banner=element("button","live-home-announcement live-home-next",`برنامهٔ بعدی: ${next.title||"برنامه"}${when?" — "+when:""}`);
      banner.type="button";banner.onclick=()=>openCalendarItem(next);
      homeHost.append(banner);
    }
    if(upcoming.length){
      const box=element("div","live-home-upcoming");
      const head=element("div","live-home-upcoming-head");
      head.append(element("span","live-availability-title","برنامه‌های پیش‌رو"));
      const more=element("button","live-home-upcoming-more","همهٔ برنامه‌ها");
      more.type="button";more.onclick=()=>document.querySelector('[data-go="news"]')?.click();
      head.append(more);
      box.append(head);
      const list=element("div","live-home-upcoming-list");
      for(const item of upcoming){
        const card=element("button","live-home-upcoming-item");
        card.type="button";card.dataset.kind=item.kind||"event";
        const when=[item.date_shamsi,item.time].filter(Boolean).join(" · ");
        card.append(element("strong","live-home-upcoming-title",item.title||"برنامه"));
        card.append(element("small","live-home-upcoming-meta",[when,item.place].filter(Boolean).join(" · ")));
        card.append(element("span","live-chip",kindLabels[item.kind]||"برنامه"));
        card.onclick=()=>openCalendarItem(item);
        list.append(card);
      }
      box.append(list);
      homeHost.append(box);
    }
  }

  function render(){
    renderAnnouncements(snapshot?.announcements||[]);
    renderFilters(snapshot?.calendar||[]);
    renderCalendar(snapshot?.calendar||[]);
    renderWeekReminders(snapshot?.calendar||[]);
    renderHome();
    if(statusNode)statusNode.textContent=snapshot?.generated_shamsi?`آخرین به‌روزرسانی: ${snapshot.generated_shamsi}`:"";
  }

  async function load(background=false){
    if(loading)return;
    loading=true;
    const epoch=++generation;
    if(refreshButton)refreshButton.disabled=true;
    if(!background&&statusNode)statusNode.textContent="در حال دریافت برنامه‌های تازهٔ مرکز…";
    calendarHost?.setAttribute?.("aria-busy","true");
    if(!snapshot){
      const cached=readCache();
      if(cached&&cached.snapshot&&typeof cached.snapshot==="object"){snapshot=cached.snapshot;render();}
    }
    if(!background&&!snapshot&&calendarHost&&!calendarHost.children?.length)calendarHost.replaceChildren(...skeleton());
    try{
      const data=await fetchLive();
      if(epoch!==generation)return;
      snapshot=data||{};
      writeCache(snapshot);
      render();
    }catch(error){
      if(epoch!==generation)return;
      if(!snapshot){
        const cached=readCache();
        if(cached&&cached.snapshot&&typeof cached.snapshot==="object"){
          snapshot=cached.snapshot;render();
          const stamp=cacheStamp(cached.at);
          if(statusNode)statusNode.textContent="آفلاین — آخرین برنامهٔ ذخیره‌شده"+(stamp?" ("+stamp+")":"")+" نمایش داده می‌شود.";
        }else if(statusNode)statusNode.textContent=error.message||"دریافت برنامه‌ها ممکن نشد؛ بعداً دوباره تلاش کن.";
      }else if(statusNode)statusNode.textContent="به‌روزرسانی ناموفق بود؛ برنامهٔ قبلی نمایش داده می‌شود.";
    }finally{
      loading=false;
      if(refreshButton)refreshButton.disabled=false;
      calendarHost?.setAttribute?.("aria-busy","false");
      if(epoch===generation){clearTimeout(timer);timer=setTimeout(()=>{if(!document.hidden)load(true);},60000);}
    }
  }

  if(refreshButton)refreshButton.onclick=()=>load(false);
  if(printButton)printButton.onclick=printProgram;
  if(scopeWeekButton)scopeWeekButton.onclick=()=>setScope("week");
  if(scopeAllButton)scopeAllButton.onclick=()=>setScope("all");
  paintScope();
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&snapshot)load(true);});
  load(false);
})();
