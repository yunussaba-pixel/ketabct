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
  const SIZE_KEY="jahesh-host-size";
  const SIZE_SPEC={compact:{width:340,ratio:.58},normal:{width:430,ratio:.82},full:{width:0,ratio:1}};
  let panelSize="normal",customSize=null;
  const sizeBar=document.createElement("div");
  sizeBar.className="host-sizes";sizeBar.setAttribute("role","group");sizeBar.setAttribute("aria-label","اندازهٔ پنجرهٔ دستیار");
  for(const [key,label,title] of [["compact","کوچک","پنجرهٔ جمع‌وجور؛ هم‌زمان بخشی از صفحه دیده می‌شود"],["normal","معمولی","اندازهٔ متعادل پیش‌فرض"],["full","تمام‌صفحه","کل صفحه را برای خواندن پاسخ‌های بلند می‌گیرد"]]){
    const button=document.createElement("button");
    button.type="button";button.className="host-size";button.dataset.size=key;
    button.textContent=label;button.title=title;button.setAttribute("aria-pressed","false");
    button.onclick=()=>applySize(key,true);
    sizeBar.append(button);
  }
  panel.querySelector(".host-head").append(sizeBar);
  const input=panel.querySelector("textarea"),form=panel.querySelector("form"),messages=panel.querySelector(".host-messages"),status=panel.querySelector(".host-status");
  const quota=panel.querySelector(".host-quota");
  const send=form.querySelector("button"),askModel=document.createElement("button");
  send.textContent="پرسش از دستیار";
  askModel.type="submit";askModel.textContent="راهنمای سریع";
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
    const viewWidth=innerWidth,viewHeight=innerHeight;
    const spec=SIZE_SPEC[panelSize]||null;
    const desiredWidth=spec?(spec.width||viewWidth-16):(customSize?.width||430);
    const panelWidth=Math.min(desiredWidth,viewWidth-16);
    const maxHeight=spec?Math.round(viewHeight*spec.ratio):Math.min(customSize?.height||viewHeight*.82,viewHeight-16);
    panel.style.insetInlineEnd="auto";panel.style.bottom="auto";
    panel.style.width=panelWidth+"px";panel.style.maxHeight=maxHeight+"px";
    if(panelSize==="full"){panel.style.left="8px";panel.style.top="8px";return;}
    if(panelSize==="custom"&&panel.style.left&&panel.style.top){
      const left=clamp(parseFloat(panel.style.left),8,viewWidth-panelWidth-8);
      const top=clamp(parseFloat(panel.style.top),8,viewHeight-Math.min(panel.offsetHeight,maxHeight)-8);
      panel.style.left=left+"px";panel.style.top=top+"px";return;
    }
    const rect=launch.getBoundingClientRect();
    const gap=10;
    panel.style.left="0px";panel.style.top="0px";
    const panelHeight=Math.min(panel.offsetHeight,maxHeight);
    const left=clamp(rect.left+rect.width/2-panelWidth/2,8,viewWidth-panelWidth-8);
    let top=rect.top-gap-panelHeight;
    if(top<8)top=rect.bottom+gap;
    top=clamp(top,8,viewHeight-panelHeight-8);
    panel.style.left=left+"px";panel.style.top=top+"px";
  };
  function applySize(key,save){
    if(!SIZE_SPEC[key])key="normal";
    panelSize=key;customSize=null;panel.dataset.size=key;
    for(const button of sizeBar.children)button.setAttribute("aria-pressed",String(button.dataset.size===key));
    if(save){try{localStorage.setItem(SIZE_KEY,key);}catch{}}
    if(!panel.hidden)positionPanel();
  }
  function applyStoredSize(){
    let saved="normal",savedPx=null;
    try{saved=localStorage.getItem(SIZE_KEY)||"normal";savedPx=JSON.parse(localStorage.getItem(SIZE_KEY+"-px")||"null");}catch{}
    if(saved==="custom"&&savedPx&&Number.isFinite(savedPx.width)&&Number.isFinite(savedPx.height)){
      panelSize="custom";customSize={width:savedPx.width,height:savedPx.height};
      panel.dataset.size="custom";
      for(const button of sizeBar.children)button.setAttribute("aria-pressed","false");
      return;
    }
    applySize(SIZE_SPEC[saved]?saved:"normal",false);
  }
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
    if(opened){positionPanel();void panel.offsetWidth;panel.classList.add("host-in");input.focus();}
    else launch.focus();
  };
  launch.onclick=()=>{
    if(suppressClick){suppressClick=false;return;}
    if(panel.hidden){context=null;input.placeholder="مثلاً: چطور برای سینما بلیت بگیرم؟";}
    toggle(panel.hidden);
  };
  restorePosition();
  applyStoredSize();
  if(typeof window!=="undefined"&&typeof window.addEventListener==="function")window.addEventListener("resize",()=>{
    if(launch.style.left){const rect=launch.getBoundingClientRect();place(rect.left,rect.top);}
    positionPanel();
  });
  panel.querySelector(".host-close").onclick=()=>toggle(false);
  const grip=document.createElement("div");
  grip.className="host-grip";grip.title="برای تغییر اندازه بکشید";grip.setAttribute("aria-hidden","true");
  panel.append(grip);
  let resizing=null;
  grip.addEventListener("pointerdown",event=>{
    event.preventDefault();event.stopPropagation();
    const rect=panel.getBoundingClientRect();
    resizing={x:event.clientX,y:event.clientY,width:rect.width,height:rect.height};
    try{grip.setPointerCapture(event.pointerId);}catch{}
  });
  grip.addEventListener("pointermove",event=>{
    if(!resizing)return;
    const width=clamp(resizing.width-(event.clientX-resizing.x),290,innerWidth-16);
    const height=clamp(resizing.height+(event.clientY-resizing.y),260,innerHeight-16);
    panelSize="custom";customSize={width,height};panel.dataset.size="custom";
    for(const button of sizeBar.children)button.setAttribute("aria-pressed","false");
    panel.style.width=width+"px";panel.style.maxHeight=height+"px";
    positionPanel();
  });
  const endResize=()=>{
    if(!resizing)return;
    resizing=null;
    try{localStorage.setItem(SIZE_KEY,"custom");localStorage.setItem(SIZE_KEY+"-px",JSON.stringify(customSize));}catch{}
  };
  grip.addEventListener("pointerup",endResize);
  grip.addEventListener("pointercancel",endResize);
  const head=panel.querySelector(".host-head");
  let moving=null;
  head.addEventListener("pointerdown",event=>{
    if(event.target.closest("button"))return;
    const rect=panel.getBoundingClientRect();
    moving={x:event.clientX,y:event.clientY,left:rect.left,top:rect.top};
    head.classList.add("dragging");
    try{head.setPointerCapture(event.pointerId);}catch{}
  });
  head.addEventListener("pointermove",event=>{
    if(!moving)return;
    const left=clamp(moving.left+(event.clientX-moving.x),8,innerWidth-panel.offsetWidth-8);
    const top=clamp(moving.top+(event.clientY-moving.y),8,innerHeight-panel.offsetHeight-8);
    panel.style.left=left+"px";panel.style.top=top+"px";
  });
  const endMove=()=>{if(!moving)return;moving=null;head.classList.remove("dragging");};
  head.addEventListener("pointerup",endMove);
  head.addEventListener("pointercancel",endMove);
  panel.addEventListener("keydown",event=>{if(event.key==="Escape")toggle(false);});
  const append=(body,question=false)=>{const item=document.createElement("p");item.className="host-message"+(question?" host-question":"");item.textContent=body;messages.append(item);while(messages.children.length>20)messages.firstElementChild.remove();messages.scrollTop=messages.scrollHeight;};
  let context=null;
  if(typeof window!=="undefined")window.JaheshHost={panel,messages,status,append,open:()=>toggle(true),openLibrary:()=>{
    context="library";
    input.placeholder="مثلاً: چه کتاب‌های کمک‌آموزشی دارید؟";
    toggle(true);
  }};
  for(const [label,prompt] of [["سانس بازی","چطور سانس بازیکده رزرو کنم؟"],["بلیت سینما","چطور برای سینما بلیت بگیرم؟"],["تمدید کتاب","چطور امانت کتاب را تمدید کنم؟"],["امتیاز باشگاه","درباره امتیاز باشگاه راهنمایی کن"],["کافه","درباره کافه راهنمایی کن"],["کلاس‌ها","درباره کلاس‌ها و کارگاه‌ها راهنمایی کن"]]){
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
  form.onsubmit=async event=>{
    event.preventDefault();if(busy||!input.value.trim())return;
    const message=input.value.trim(),requestContext=context;
    const preferAI=event.submitter!==askModel;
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
        if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw new Error("نشانی امن مرکز در دسترس نیست.");
        base=endpoint.slice(0,-8);
      }else{
        headers["X-Jahesh-Request"]="1";
      }
      const payload=JSON.stringify({message,visitor_id:visitor,...(requestContext?{context:requestContext}:{}),...(preferAI?{prefer_ai:true}:{})});
      const deliver=()=>fetch(base+"/host/chat",{method:"POST",headers,credentials:"omit",redirect:"error",cache:"no-store",
        ...(typeof AbortSignal!=="undefined"&&typeof AbortSignal.timeout==="function"?{signal:AbortSignal.timeout(40000)}:{}),
        body:payload});
      let response;
      try{
        response=await deliver();
        if(publicSite&&[502,503,504].includes(response.status)){
          await new Promise(resolve=>setTimeout(resolve,1200));
          const endpoint=await connectionEndpoint();
          if(/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint)){
            base=endpoint.slice(0,-8);
            response=await deliver();
          }
        }
      }catch(error){
        if(!publicSite)throw error;
        await new Promise(resolve=>setTimeout(resolve,1200));
        const endpoint=await connectionEndpoint();
        if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw error;
        base=endpoint.slice(0,-8);
        response=await deliver();
      }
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
