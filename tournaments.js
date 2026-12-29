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
