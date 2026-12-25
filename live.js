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
  const secure=endpoint=>/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint);
  const timeout=()=>(typeof AbortSignal!=="undefined"&&typeof AbortSignal.timeout==="function"?{signal:AbortSignal.timeout(20000)}:{});

  async function fetchLive(){
    if(typeof jaheshPreviewRead==="function")return jaheshPreviewRead("live");
    const endpoint=await connectionEndpoint();
    if(!secure(endpoint))throw new Error("نشانی مرکز معتبر نیست.");
    const response=await fetch(endpoint.slice(0,-8)+"/web/live",{method:"POST",credentials:"omit",redirect:"error",cache:"no-store",
      headers:{"Content-Type":"application/json"},body:"{}",...timeout()});
    if(!response.ok)throw new Error("دریافت برنامهٔ تازهٔ مرکز ممکن نشد.");
    return response.json();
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
        const rows=(snapshot?.calendar||[]).filter(item=>filter==="all"||item.kind===filter);
        if(statusNode)statusNode.textContent=rows.length?digits.format(rows.length)+" برنامه در این دسته نمایش داده شد.":"برنامه‌ای در این دسته ثبت نشده است.";
      };
      filtersHost.append(chip);
    }
  }

  function renderCalendar(items){
    if(!calendarHost)return;
    calendarHost.replaceChildren();
    const rows=items.filter(item=>filter==="all"||item.kind===filter);
    if(!rows.length){
      calendarHost.append(element("p","live-empty","برنامهٔ تازه‌ای برای نمایش ثبت نشده است؛ به‌زودی دوباره سر بزن."));
      return;
    }
    for(const item of rows){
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
      if(links.length){const actions=element("div","live-item-actions");for(const link of links)actions.append(link);body.append(actions);}
      card.append(icon,body);
      calendarHost.append(card);
    }
  }

  function renderHome(){
    if(!homeHost)return;
    const availability=snapshot?.availability||{};
    const parts=[];
    if(availability.gamenet&&availability.gamenet.total)parts.push(`بازیکده: ${digits.format(availability.gamenet.free)} از ${digits.format(availability.gamenet.total)} دستگاه آزاد`);
    if(availability.study&&availability.study.total)parts.push(`میز مطالعه: ${digits.format(availability.study.free)} از ${digits.format(availability.study.total)} آزاد`);
    homeHost.replaceChildren();
    if(!parts.length&&!(snapshot?.announcements||[]).length){homeHost.hidden=true;return;}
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
    }
  }

  function render(){
    renderAnnouncements(snapshot?.announcements||[]);
    renderFilters(snapshot?.calendar||[]);
    renderCalendar(snapshot?.calendar||[]);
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
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&snapshot)load(true);});
  load(false);
})();
