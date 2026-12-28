"use strict";
(()=>{
  const search=document.getElementById("reservation-library-search");
  if(!search)return;
  const panel=document.createElement("section");
  panel.className="library-browse";
  panel.setAttribute("aria-labelledby","library-browse-title");
  panel.innerHTML=`
    <h4 id="library-browse-title">فهرست کتاب‌های مرکز</h4>
    <p>گروه سنی و ردهٔ قفسه را انتخاب کن، یا در فهرست همین کتابخانه بگرد.</p>
    <button type="button" class="primary" data-browse-open aria-expanded="false" aria-controls="library-browse-filters">مشاهدهٔ فهرست کتاب‌ها</button>
    <div id="library-browse-filters" data-browse-filters hidden>
      <div class="library-browse-audiences" role="group" aria-label="گروه قفسه"></div>
      <div class="library-browse-quickfilters" role="group" aria-label="فیلترهای سریع فهرست"></div>
      <form><label>جست‌وجو در فهرست محلی<input type="search" maxlength="200" placeholder="عنوان، نویسنده یا شمارهٔ رده"></label><button type="submit" class="secondary">جست‌وجو</button></form>
      <details open><summary>رده‌های کتاب</summary><div class="library-browse-shelves" role="group" aria-label="رده‌های کتاب"></div></details>
      <ol class="library-browse-results" aria-label="کتاب‌های ردهٔ انتخاب‌شده"></ol>
      <div class="library-browse-pages" hidden><button type="button" class="secondary" data-previous>صفحهٔ قبل</button><span data-page></span><button type="button" class="secondary" data-next>صفحهٔ بعد</button></div>
      <button type="button" class="secondary library-browse-close" data-browse-close>بستن فهرست کتاب‌ها</button>
    </div>
    <p data-browse-status role="status"></p>`;
  search.parentNode.insertBefore(panel,search);
  const select=selector=>panel.querySelector(selector);
  const browseToggle=select("[data-browse-open]"), filters=select("[data-browse-filters]"), status=select("[data-browse-status]");
  const closeButton=select("[data-browse-close]");
  const ageList=select(".library-browse-audiences"), shelves=select(".library-browse-shelves"), results=select("ol");
  const quickFilters=select(".library-browse-quickfilters");
  const pages=select(".library-browse-pages"), previous=select("[data-previous]"), next=select("[data-next]");
  const ages={all:"همهٔ کتاب‌ها",child:"کودک",teen:"نوجوان",adult:"بزرگسال",study:"کمک‌آموزشی",foreign:"مجموعهٔ لاتین",general:"جامع (در انتظار تفکیک)"};
  const number=new Intl.NumberFormat("fa-IR");
  let audience="all",shelf="all",query="",offset=0,limit=24,active,availableOnly=false,newestFirst=false;
  const setBrowseOpen=open=>{
    filters.hidden=!open;
    browseToggle.setAttribute("aria-expanded",String(open));
    browseToggle.textContent=open?"بستن فهرست کتاب‌ها":"مشاهدهٔ فهرست کتاب‌ها";
  };
  function filterButton(label,selected,action){
    const button=document.createElement("button");
    button.type="button";button.className="secondary";
    button.textContent=label;button.setAttribute("aria-pressed",String(selected));button.onclick=action;
    return button;
  }
  const paintQuickFilters=()=>{
    quickFilters.replaceChildren(
      filterButton("فقط موجود روی قفسه",availableOnly,()=>{availableOnly=!availableOnly;paintQuickFilters();load(0);}),
      filterButton("تازه‌ترین سال انتشار",newestFirst,()=>{newestFirst=!newestFirst;paintQuickFilters();load(0);}));
  };
  const availabilityChip=book=>{
    if(!book.availability||!book.availability_captured_at)return null;
    const chip=document.createElement("span");
    chip.className="library-browse-availability"+(book.availability==="available"?" is-available":
      book.availability==="on_loan"?" is-on-loan":"");
    const when=book.availability_captured_at
      ?new Intl.DateTimeFormat("fa-IR",{dateStyle:"short",timeZone:"Asia/Tehran"}).format(new Date(book.availability_captured_at))
      :"";
    chip.textContent=(book.availability_fresh?"الان: ":"آخرین وضعیت ثبت‌شده: ")+(book.availability_label||"نامشخص")
      +(when?" · "+when:"");
    return chip;
  };
  function render(data){
    if(!data.ready){
      status.textContent="هنوز گزارشی از فهرست مرکز در دسترس نیست. می‌توانی از جست‌وجوی زنده استفاده کنی.";
      return;
    }
    setBrowseOpen(true);
    ageList.replaceChildren(...Object.entries(ages).filter(([key])=>["all","child","teen","adult"].includes(key)||data.audiences[key]>0).map(([key,label])=>filterButton(
      label+" · "+number.format(data.audiences[key]),key===audience,()=>{audience=key;shelf="all";load(0);}
    )));
    shelves.replaceChildren(filterButton("همهٔ رده‌ها",shelf==="all",()=>{shelf="all";load(0);}),
      ...data.classes.filter(row=>/^[0-9]$/.test(row.key)||row.count>0).map(row=>filterButton(
        (/^[0-9]$/.test(row.key)?number.format(Number(row.key))+" · ":"")+row.label+" · "+number.format(row.count),
        row.key===shelf,()=>{shelf=row.key;load(0);}
      )));
    const art=(typeof window!=="undefined"&&window.jaheshGameArt)||{icon:()=>"",tone:()=>"#0f766e"};
    for(const book of data.items){
      const item=document.createElement("li");
      item.className="book-card is-openable";
      item.setAttribute("style","--kind-tone:"+art.tone("book"));
      item.tabIndex=0;item.setAttribute("role","button");
      item.setAttribute("aria-label","جزئیات کتاب "+(book.title||"بدون عنوان"));
      const showDetail=()=>window.jaheshLibraryDetail?.open({...book,availability:"unknown"});
      item.onclick=showDetail;
      item.onkeydown=event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();showDetail();}};
      const cover=document.createElement("span");cover.className="book-art";
      cover.insertAdjacentHTML("afterbegin",art.icon("book"));
      const body=document.createElement("span");body.className="book-body";
      const title=document.createElement("strong");title.className="book-title";
      title.textContent=book.title||"بدون عنوان";body.append(title);
      if(book.author){const author=document.createElement("small");author.className="book-author";author.textContent=book.author;body.append(author);}
      const chips=document.createElement("span");chips.className="book-chips";
      const shelf=book.main_class||book.category;
      if(shelf){const chip=document.createElement("span");chip.className="book-chip";chip.textContent="رده "+shelf;chips.append(chip);}
      if(book.call_number){const chip=document.createElement("span");chip.className="book-chip is-call";chip.textContent="نشانه "+book.call_number;chips.append(chip);}
      const status=availabilityChip(book);if(status)chips.append(status);
      if(chips.childElementCount)body.append(chips);
      item.append(cover,body);
      results.append(item);
    }
    limit=data.limit;
    pages.hidden=data.total<=limit;
    previous.disabled=offset===0;next.disabled=offset+limit>=data.total;
    select("[data-page]").textContent=number.format(Math.floor(offset/limit)+1)+" از "+number.format(Math.ceil(data.total/limit));
    if(typeof window!=="undefined"&&window.JaheshPager)window.JaheshPager.attach({prev:previous,next:next,container:pages,offset,limit,total:data.total,label:"کتاب",onGo:target=>load(target)});
    const date=data.captured_at?new Intl.DateTimeFormat("fa-IR",{dateStyle:"medium",timeZone:"Asia/Tehran"}).format(new Date(data.captured_at)):"";
    status.textContent=(data.total?number.format(data.total)+" رکورد در این انتخاب. ":"در گزارش فعلی کتابی برای این انتخاب ثبت نشده است. ")+
      (date?"تاریخ گزارش: "+date+". ":"")+(data.complete_report?"":"گزارش فعلی بخشی از فهرست مرکز است. ")+
      (data.available_filter?"فقط کتاب‌هایی که آخرین بررسی نسخه‌شان «آمادهٔ امانت» بوده نمایش داده می‌شود؛ هر بررسی تازه ممکن است این وضعیت را عوض کند. ":"")+
      (data.newest_first?"مرتب‌سازی بر اساس جدیدترین سال انتشار. ":"")+
      (data.classes.some(row=>row.key==="unclassified"&&row.count>0)?"شمارهٔ ردهٔ بعضی کتاب‌ها هنوز از گزارش اصلی وارد نشده؛ این کتاب‌ها در «همهٔ رده‌ها» قابل جست‌وجو هستند. ":"")+
      "برای اطلاع از وضعیت امانت، از جست‌وجوی زنده استفاده کن.";
  }
  async function load(start){
    active?.abort();
    const request=new AbortController();active=request;
    offset=start;
    const timeout=setTimeout(()=>request.abort(),12000);
    status.textContent="در حال دریافت فهرست کتاب‌ها…";
    browseToggle.disabled=true;results.replaceChildren();pages.hidden=true;
    try{
      const data=typeof jaheshPreviewRead==="function"?await jaheshPreviewRead("library/catalog/browse",{audience,shelf,query,offset,available:availableOnly,newest:newestFirst}):await (async()=>{
      const endpoint=await connectionEndpoint();
      if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.app\.lhr\.life|\.trycloudflare\.com|\.free\.pinggy\.net)\/connect$/.test(endpoint))throw new Error();
      const url=new URL("/library/catalog/browse",endpoint);
      url.search=new URLSearchParams({audience,shelf,query,offset,available:availableOnly?1:0,newest:newestFirst?1:0});
      const response=await fetch(url,{credentials:"omit",cache:"no-store",redirect:"error",signal:request.signal});
      if(!response.ok)throw new Error();
      return response.json();
      })();
      if(active===request&&!request.signal.aborted)render(data);
    }catch{
      if(active===request)status.textContent="دریافت فهرست ممکن نشد. دوباره تلاش کن؛ این پیام به معنی نبود کتاب نیست.";
    }finally{
      clearTimeout(timeout);
      if(active===request){
        browseToggle.disabled=false;
      }
    }
  }
  browseToggle.onclick=()=>{
    if(!filters.hidden){active?.abort();setBrowseOpen(false);return;}
    setBrowseOpen(true);load(0);
  };
  closeButton.onclick=()=>{
    active?.abort();setBrowseOpen(false);
    browseToggle.scrollIntoView?.({behavior:"smooth",block:"center"});
    browseToggle.focus?.({preventScroll:true});
  };
  previous.onclick=()=>load(Math.max(0,offset-limit));
  next.onclick=()=>load(offset+limit);
  select("[data-browse-filters] form").onsubmit=event=>{event.preventDefault();query=select("[data-browse-filters] input").value.trim();load(0);};
  paintQuickFilters();
})();
