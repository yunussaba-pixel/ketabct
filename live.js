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
