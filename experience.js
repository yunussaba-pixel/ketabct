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
