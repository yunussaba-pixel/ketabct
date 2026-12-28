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
