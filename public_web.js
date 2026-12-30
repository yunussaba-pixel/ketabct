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
    <label>تاریخ تولد (میلادی، نمونهٔ ۲۰۱۵-۰۴-۰۹)<input name="child_birth_date" inputmode="numeric" maxlength="10" dir="ltr" autocomplete="off"></label>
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
  const setFamilyAdd=open=>{if(!familyAddForm)return;familyAddForm.hidden=!open;if(open){familyAddStatus.textContent="";const field=familyAddForm.elements.namedItem("first_name");if(field&&field.focus)field.focus();}};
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
