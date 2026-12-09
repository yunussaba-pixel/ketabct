"use strict";
(() => {
  if(document.getElementById("jahesh-host"))return;
  const launch=document.createElement("button");
  const mark='<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M5 10a5 5 0 0 1 5-5h12a5 5 0 0 1 5 5v9a5 5 0 0 1-5 5h-8l-6 4v-4a5 5 0 0 1-3-5z" stroke="currentColor" stroke-width="2"/><path d="M16 8c0 5-2 7-7 7 5 0 7 2 7 7 0-5 2-7 7-7-5 0-7-2-7-7z" fill="currentColor"/></svg>';
  launch.type="button";launch.className="jahesh-host-launch";launch.innerHTML='<span class="host-mark">'+mark+'</span><span>دستیار جهش</span>';
  launch.setAttribute("aria-label","دستیار جهش");launch.title="دستیار جهش — برای جابه‌جایی بکشید";
  launch.setAttribute("aria-controls","jahesh-host");launch.setAttribute("aria-expanded","false");
  const panel=document.createElement("aside");panel.id="jahesh-host";panel.className="jahesh-host";panel.hidden=true;
  panel.setAttribute("aria-label","راهنمای خدمات مرکز جهش");
  panel.innerHTML='<header class="host-head"><span class="host-mark">'+mark+'</span><div><h2>دستیار جهش</h2><p>راهنمای خدمات مرکز</p></div><button type="button" class="host-close" aria-label="بستن دستیار">×</button></header><div class="host-body"><p class="host-welcome"><strong>سلام! از کجا شروع کنیم؟</strong><br>یک پرسش آماده را انتخاب کنید یا سؤال خودتان را بنویسید.</p><div class="host-topics" aria-label="پرسش‌های آماده"></div><div class="host-messages" role="log" aria-live="polite"></div><form><label for="host-question">پرسش شما</label><textarea id="host-question" maxlength="1200" required placeholder="مثلاً: چطور برای سینما بلیت بگیرم؟"></textarea><div class="host-send"><span class="host-quota" aria-live="polite"></span><button type="submit">ارسال پرسش <span aria-hidden="true">←</span></button></div></form><small class="host-status" role="status"></small><small class="host-note">اطلاعات شخصی نفرستید. در صورت نیاز، فقط موضوع و نوع پرسش برای مدل ارسال می‌شود.</small></div>';
  document.body.append(launch,panel);
  const input=panel.querySelector("textarea"),form=panel.querySelector("form"),messages=panel.querySelector(".host-messages"),status=panel.querySelector(".host-status");
  const quota=panel.querySelector(".host-quota");
  const send=form.querySelector("button"),askModel=document.createElement("button");
  send.textContent="پرسش از مرکز";
  askModel.type="submit";askModel.textContent="راهنمای هوش مصنوعی";
  askModel.title="فقط موضوع و نوع پرسش به مدل ارسال می‌شود؛ برای وضعیت و رزرو شخصی، پرسش از مرکز را بزنید.";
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
    const rect=launch.getBoundingClientRect();
    const viewWidth=innerWidth,viewHeight=innerHeight,gap=10;
    const panelWidth=Math.min(430,viewWidth-24);
    panel.style.insetInlineEnd="auto";panel.style.bottom="auto";
    panel.style.width=panelWidth+"px";panel.style.maxHeight=(viewHeight-16)+"px";
    panel.style.left="0px";panel.style.top="0px";
    const panelHeight=Math.min(panel.offsetHeight,viewHeight-16);
    const left=clamp(rect.left+rect.width/2-panelWidth/2,8,viewWidth-panelWidth-8);
    let top=rect.top-gap-panelHeight;
    if(top<8)top=rect.bottom+gap;
    top=clamp(top,8,viewHeight-panelHeight-8);
    panel.style.left=left+"px";panel.style.top=top+"px";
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
  const toggle=opened=>{panel.hidden=!opened;launch.setAttribute("aria-expanded",String(opened));if(opened){positionPanel();input.focus();}else launch.focus();};
  launch.onclick=()=>{
    if(suppressClick){suppressClick=false;return;}
    if(panel.hidden){context=null;input.placeholder="مثلاً: چطور برای سینما بلیت بگیرم؟";}
    toggle(panel.hidden);
  };
  restorePosition();
  if(typeof window!=="undefined"&&typeof window.addEventListener==="function")window.addEventListener("resize",()=>{
    if(launch.style.left){const rect=launch.getBoundingClientRect();place(rect.left,rect.top);}
    positionPanel();
  });
  panel.querySelector(".host-close").onclick=()=>toggle(false);
  panel.addEventListener("keydown",event=>{if(event.key==="Escape")toggle(false);});
  const append=(body,question=false)=>{const item=document.createElement("p");item.className="host-message"+(question?" host-question":"");item.textContent=body;messages.append(item);while(messages.children.length>20)messages.firstElementChild.remove();messages.scrollTop=messages.scrollHeight;};
  let context=null;
  if(typeof window!=="undefined")window.JaheshHost={panel,messages,status,append,openLibrary:()=>{
    context="library";
    input.placeholder="مثلاً: چه کتاب‌های کمک‌آموزشی دارید؟";
    toggle(true);
  }};
  for(const [label,prompt] of [["سانس بازی","چطور سانس بازیکده رزرو کنم؟"],["بلیت سینما","چطور برای سینما بلیت بگیرم؟"],["تمدید کتاب","چطور امانت کتاب را تمدید کنم؟"],["امتیاز باشگاه","درباره امتیاز باشگاه راهنمایی کن"],["کافه","درباره کافه راهنمایی کن"],["کلاس‌ها","درباره کلاس‌ها و کارگاه‌ها راهنمایی کن"]]){
    const button=document.createElement("button");button.type="button";button.textContent=label;button.onclick=()=>{input.value=prompt;input.focus();};panel.querySelector(".host-topics").append(button);
  }
  let busy=false;
  form.onsubmit=async event=>{
    event.preventDefault();if(busy||!input.value.trim())return;
    const message=input.value.trim(),requestContext=context;
    const preferAI=event.submitter===askModel;
    busy=true;send.disabled=askModel.disabled=true;
    status.textContent="در حال دریافت راهنمایی…";
    try{
      if(typeof window!=="undefined"&&window.JaheshMemberAssistant){
        try{
          if(await window.JaheshMemberAssistant.ask(message)){input.value="";return;}
        }catch{
          status.textContent="پاسخ پرونده دریافت نشد. اگر درخواست ثبت یا تمدید فرستادی، پیش از تکرار آن، وضعیت را در حساب خودت بررسی کن.";
          return;
        }
      }
      let base="";
      const headers={"Content-Type":"application/json"};
      if(publicSite){
        const endpoint=await connectionEndpoint();
        if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.app\.lhr\.life\/connect$/.test(endpoint))throw new Error("نشانی امن مرکز در دسترس نیست.");
        base=endpoint.slice(0,-8);
      }else{
        headers["X-Jahesh-Request"]="1";
      }
      const response=await fetch(base+"/host/chat",{method:"POST",headers,credentials:"omit",redirect:"error",cache:"no-store",
        ...(typeof AbortSignal!=="undefined"&&typeof AbortSignal.timeout==="function"?{signal:AbortSignal.timeout(25000)}:{}),
        body:JSON.stringify({message,visitor_id:visitor,...(requestContext?{context:requestContext}:{}),...(preferAI?{prefer_ai:true}:{})})});
      if(!response.ok){
        status.textContent=({422:"پرسش را بدون شماره، رمز، کد تأیید و اطلاعات شخصی بنویسید.",429:"تعداد پرسش‌ها به سقف رسیده است؛ بعداً دوباره تلاش کنید."})[response.status]||"دریافت پاسخ از مرکز ممکن نشد؛ دوباره تلاش کنید.";
        return;
      }
      const data=await response.json();
      if(typeof data.answer!=="string"||typeof data.notice!=="string")throw new Error("پاسخ مرکز معتبر نیست.");
      append(message,true);append(data.answer);input.value="";status.textContent=data.notice;
      if(publicSite&&data.quota)quota.textContent=data.quota.remaining.toLocaleString("fa-IR")+" پرسش باقی‌مانده امروز";
    }catch{status.textContent="اتصال به دستیار ممکن نشد؛ دوباره تلاش کنید یا از بخش خدمات استفاده کنید.";}
    finally{busy=false;send.disabled=askModel.disabled=false;}
  };
})();
