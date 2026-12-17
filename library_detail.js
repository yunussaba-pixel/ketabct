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
    factOnce("بارکد نسخه",book.barcode);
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
