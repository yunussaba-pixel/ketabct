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
  document.addEventListener("jahesh-booking-section",event=>{section.hidden=event.detail.kind!=="cinema";});
  let previous=null;
  const load=async(background=false)=>{
    if(button.disabled)return;
    button.disabled=true;
    if(!background)status.textContent="در حال دریافت برنامه اکران…";
    try{
      const data=typeof jaheshPreviewRead==="function"?await jaheshPreviewRead("center-content"):await (async()=>{
      const endpoint=await connectionEndpoint();
      if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw new Error("نشانی مرکز معتبر نیست.");
      const response=await fetch(endpoint.slice(0,-8)+"/center-content",{credentials:"omit",redirect:"error",cache:"no-store",
        ...(typeof AbortSignal!=="undefined"&&typeof AbortSignal.timeout==="function"?{signal:AbortSignal.timeout(20000)}:{})});
      if(!response.ok)throw new Error("دریافت اطلاعات تازه مرکز ممکن نشد.");
      return response.json();
      })();
      if(!data.sections||!Array.isArray(data.shows))throw new Error("پاسخ مرکز معتبر نیست.");
      const snapshot={sections:JSON.stringify(data.sections),builder:JSON.stringify(data.builder||{}),shows:JSON.stringify(data.shows),branding:JSON.stringify(data.branding||{})};
      if(snapshot.sections!==previous?.sections)document.dispatchEvent(new CustomEvent("jahesh-center-content",{detail:data.sections}));
      if(snapshot.branding!==previous?.branding)document.dispatchEvent(new CustomEvent("jahesh-center-branding",{detail:data.branding||{}}));
      if(typeof jaheshPreviewRead!=="function"&&(snapshot.builder!==previous?.builder||snapshot.sections!==previous?.sections))document.dispatchEvent(new CustomEvent("jahesh-center-builder",{detail:data.builder||{}}));
      if(background&&snapshot.shows===previous?.shows){previous=snapshot;return;}
      shows.replaceChildren();
      const films=new Map();
      for(const show of data.shows){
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
        if(typeof show.poster==="string"&&/^data:image\/(png|jpeg|webp);base64,/.test(show.poster)){
          const image=document.createElement("img");image.src=show.poster;image.alt=show.title;image.width=112;image.height=160;image.decoding="async";image.loading="lazy";card.append(image);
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
      status.textContent=films.size?"":"فعلاً فیلم و سانسی برای رزرو عمومی منتشر نشده است؛ پس از انتشار برنامه توسط مرکز همین‌جا نمایش داده می‌شود.";
      previous=snapshot;
    }catch(error){
      if(!background||!previous){
        shows.replaceChildren();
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
