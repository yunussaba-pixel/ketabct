"use strict";
(() => {
  let revision=0,busy=false,welcomeLoaded=false,approval="";
  const host=()=>window.JaheshHost;
  const active=()=>window.JaheshPublic?.hasSession?.()===true;
  const call=(path,payload={})=>window.JaheshPublic.call("/assistant/"+path,payload);
  const receive=async(path,payload,renderResult)=>{const current=revision;const data=await call(path,payload);if(current===revision&&active())renderResult(data);};
  const number=value=>Number(value||0).toLocaleString("fa-IR");
  const money=value=>number(value)+" تومان";
  const moment=value=>{
    if(!value)return "نامشخص";
    if(!/^\d{4}-\d\d-\d\d/.test(value)||Number(value.slice(0,4))<1900)return String(value);
    const parsed=new Date(value.length===10?value+"T12:00:00+03:30":value);
    return Number.isNaN(parsed.getTime())?"نامشخص":parsed.toLocaleString("fa-IR",{timeZone:"Asia/Tehran",dateStyle:"medium",...(value.length===10?{}:{timeStyle:"short"})});
  };
  const text=(parent,tag,value)=>{const element=document.createElement(tag);element.textContent=value;parent.append(element);return element;};
  const button=(parent,label,action)=>{const element=text(parent,"button",label);element.type="button";element.onclick=()=>perform(action,element);return element;};
  const card=()=>{const element=document.createElement("section");element.className="host-service-card";host().messages.append(element);while(host().messages.children.length>20)host().messages.firstElementChild.remove();return element;};
  async function perform(action,trigger){
    if(busy||!active())return;
    busy=true;trigger.disabled=true;
    try{await action();}catch(error){host().status.textContent=error.message||"دریافت نتیجه ممکن نشد؛ پیش از تکرار، رزروهای من را بررسی کن.";}
    finally{busy=false;trigger.disabled=false;}
  }
  const labelInput=(parent,label,type,value="")=>{
    const wrapper=text(parent,"label",label),input=document.createElement("input");input.type=type;input.value=value;wrapper.append(input);return input;
  };
  const services=()=>document.dispatchEvent(new CustomEvent("jahesh-my-reservations-open"));
  function renderOverview(data){
    const parent=card();text(parent,"h3",data.answer);
    const balance=data.activity?.balance;
    if(balance)text(parent,"p",`بدهی: ${money(balance.debt)} · اعتبار: ${money(balance.credit)} · امتیاز: ${number(balance.points)} · سطح: ${balance.tier}`);
    const library=data.library||{};
    const financial=library.financial||{};
    if(library.fresh){
      const amount=value=>value==null?"نامشخص؛ نیازمند دریافت رسمی":number(value)+" ریال";
      text(parent,"p",`جریمهٔ رسمی: ${amount(financial.unpaid_fines_rial)} · بدهی رسمی: ${amount(financial.total_debt_rial)}`);
      if(library.loan_status==="no_loans")text(parent,"p","طبق آخرین دریافت رسمی، کتابی در امانت شما نیست.");
    }
    button(parent,"درخواست‌های اطلاع‌رسانی بازگشت کتاب من",async()=>{
      const current=revision;
      const result=await window.JaheshPublic.call("/reservations/library/watches/list",{});
      if(current!==revision||!active())return;
      const output=card();text(output,"h3","اطلاع‌رسانی بازگشت کتاب");
      for(const watch of result.items){
        const row=text(output,"div",`${watch.title} · ${{waiting:"منتظر موجودی تازه",notified:"اعلان در مرکز ثبت شده",cancelled:"لغوشده"}[watch.status]||watch.status}`);
        if(watch.status!=="cancelled")button(row,"لغو اطلاع‌رسانی",async()=>{
          await window.JaheshPublic.call(`/reservations/library/watches/${encodeURIComponent(watch.id)}/cancel`,{});
          if(current===revision&&active())text(row,"p","درخواست لغو شد؛ اعلان ارسال‌نشده دیگر قابل ارسال نیست.");
        });
      }
      if(!result.items.length)text(output,"p","درخواستی ثبت نشده است.");
    });
    if(library.fresh){
      text(parent,"p",`${library.membership_status_label} · اعتبار تا ${moment(library.membership_ends_on)} · ${number(library.loans.length)} کتاب امانت`);
      if(data.membership_elapsed_days_local!==null)text(parent,"p",`${number(data.membership_elapsed_days_local)} روز از شروع عضویت ثبت‌شده در جهش گذشته است (اطلاعات محلی).`);
      for(const loan of library.loans){
        const row=text(parent,"div",`${loan.book} · سررسید: ${moment(loan.due_date)}${loan.overdue_days?" · "+number(loan.overdue_days)+" روز دیرکرد":""}`);
        if(library.can_request_renewal)button(row,"درخواست تمدید همین کتاب",()=>receive("renewal-preview",{barcode:loan.barcode},showPreview));
      }
    }
    text(parent,"p",library.notice||"وضعیت کتابخانه هنوز تأیید نشده است.");
    for(const item of data.activity?.game_reservations||[])text(parent,"p",`${item.device} · ${moment(item.starts_at)} · ${item.status==="confirmed"?"تأییدشده":"برای وضعیت دقیق، رزروهای من را بررسی کن"}`);
    text(parent,"small","زمان دریافت: "+moment(data.as_of));
    button(parent,"رزروها، رسید پرداخت و بلیت‌های من",services);
  }
  function showPreview(data){
    approval=data.approval;
    const parent=card();text(parent,"h3",data.title);
    if(data.total!==undefined){
      const total=Number(data.total),amount=Number(data.amount);
      if(amount>0&&amount<total){
        text(parent,"p",`پیشنهاد ما پرداخت کامل است: ${money(total)}`);
        text(parent,"p",`یا اگر الان امکان پرداخت کامل نیست: بیعانه ${money(amount)} همین حالا و تسویهٔ ${money(total-amount)} در محل.`);
      }else{
        text(parent,"p",`هزینه کل: ${money(total)} · مبلغ این مرحله: ${money(amount)}`);
      }
    }
    if(data.starts_at)text(parent,"p",moment(data.starts_at));
    if(data.local_date)text(parent,"p",moment(data.local_date)+" · "+data.local_time);
    if(data.seat_codes?.length)text(parent,"p","صندلی‌ها: "+data.seat_codes.join("، "));
    text(parent,"p",data.notice);
    const accepted=labelInput(parent,"جزئیات و شرایط بالا را خواندم و همین درخواست را تأیید می‌کنم.","checkbox");
    const current=revision;
    button(parent,"تأیید و ثبت همین درخواست",async()=>{
      if(!accepted.checked)throw new Error("برای ثبت، تأیید همین پیش‌نمایش را انتخاب کن.");
      const result=await call("confirm",{approval:data.approval,confirm_submission:true});
      if(current!==revision||!active())return;
      approval="";accepted.disabled=true;
      parent.querySelectorAll("button").forEach(item=>{item.onclick=null;item.disabled=true;});
      const row=result.result;
      text(parent,"p",result.operation==="renew"?(row.public_reply||row.notice||row.message||"درخواست تمدید ثبت شد؛ سررسید رسمی را در بخش کتابخانه پیگیری کن.")+" · کد پیگیری: "+(row.request_key||row.code||"")+(row.renewal_confirmed&&row.due_date?" · سررسید تازه: "+moment(row.due_date):""):`${row.reservation_confirmed?"رزرو قطعی تأیید شد":"درخواست ثبت شد؛ هنوز رزرو قطعی نیست"} · کد پیگیری: ${row.code} · ${row.status_label}`);
      if(row.payment_authorized&&row.amount>0){
        text(parent,"p",`مبلغ قابل پرداخت: ${money(row.amount)} · مهلت: ${moment(row.expires_at)}`);
        if(row.card_number){
          const copy=button(parent,row.card_number,async()=>{
            try{await navigator.clipboard.writeText(row.card_number);host().status.textContent="شماره کارت کپی شد.";}
            catch{host().status.textContent="کپی خودکار ممکن نشد؛ شماره کارت بالا را انتخاب و کپی کن.";}
          });copy.className="host-payment-card";copy.title="لمس برای کپی شماره کارت";
          text(parent,"p",row.card_holder||"");
        }
        text(parent,"p","پس از واریز، در «رزروهای من» تاریخ، ساعت دقیق و شماره پیگیری رسید را ثبت کن. ثبت رسید به معنی تأیید پرداخت نیست؛ وضعیت قطعی و بلیت را همان‌جا ببین.");
      }else if(result.operation==="book")text(parent,"p","تا وقتی مجوز پرداخت و اطلاعات کارت در رزروهای من دیده نشده، واریز نکن.");
      button(parent,result.operation==="renew"?"پیگیری سررسید و تمدید":"پیگیری، ثبت رسید و دریافت بلیت",()=>result.operation==="renew"?document.dispatchEvent(new CustomEvent("jahesh-library-open")):services());
    });
    button(parent,"انصراف از این پیش‌نمایش",()=>{approval="";parent.remove();});
  }
  function renderCatalog(data){
    const parent=card();text(parent,"p",data.answer);
    for(const resource of data.resources.slice(0,30)){
      const item=text(parent,"div","");item.className="host-offering";
      text(item,"h3",resource.label);
      if(resource.kind==="cinema"){
        text(item,"p",`${moment(resource.starts_at)} · ${money(resource.price)} · ${number(resource.remaining)} جای خالی`);
        if(resource.description)text(item,"p",resource.description);
        const quantity=labelInput(item,"تعداد بلیت","number","1");quantity.min="1";quantity.max=String(resource.remaining);
        const selected=[];
        if(resource.seat_mode==="numbered"){
          const seats=text(item,"fieldset","");text(seats,"legend","انتخاب صندلی‌های آزاد");
          for(const seat of resource.seats.filter(seat=>seat.available)){
            const check=labelInput(seats,seat.code,"checkbox");selected.push([seat.code,check]);
          }
        }
        button(item,"بررسی مبلغ و پیش‌نمایش رزرو",()=>receive("preview",{booking:{
          request_key:crypto.randomUUID(),kind:"cinema",resource_id:resource.id,quantity:Number(quantity.value),
          seat_codes:selected.filter(([,check])=>check.checked).map(([code])=>code)}},showPreview));
      }else{
        const unitMinutes=Number(resource.unit_minutes)||60;
        const rate=Number(resource.unit_price!=null?resource.unit_price:resource.hourly_rate||0);
        text(item,"p",`تعرفه ${unitMinutes===60?"هر ساعت":`هر ${unitMinutes} دقیقه`}: ${money(rate)}`);
        const day=labelInput(item,"روز رزرو (شمسی)","date",data.local_date);
        const consent=labelInput(item,"اگر پرونده من بانو است، با حضور در سانس آقایان برای همین درخواست رضایت دارم.","checkbox");
        const slots=text(item,"div","");
        button(item,"دیدن سانس‌های مجاز و بدون تداخل",async()=>{
          const current=revision;
          const result=await call("chat",{message:"سانس بازی",resource_id:resource.id,local_date:day.value,audience_consent:consent.checked});
          if(current!==revision||!active())return;
          slots.replaceChildren();text(slots,"p",result.availability.notice);
          if(result.availability.live_session_notice)text(slots,"p",result.availability.live_session_notice);
          if(!result.availability.items.length)text(slots,"p","در این بازه، سانس مجاز و بدون تداخل پیدا نشد.");
          for(const slot of result.availability.items)button(slots,slot.local_time,()=>receive("preview",{booking:{
            request_key:crypto.randomUUID(),kind:"gamenet",resource_id:resource.id,local_date:result.availability.local_date,
            local_time:slot.local_time,minutes:Number(resource.default_minutes||resource.min_minutes||60),audience_consent:consent.checked}},showPreview));
        });
        if(typeof jalaliPickerScan==="function")jalaliPickerScan(item);
      }
    }
    if(!data.resources.length)text(parent,"p","گزینه قابل رزرو منتشر نشده است.");
  }
  function render(data){
    if(data.kind==="overview"||data.profile){renderOverview(data);return;}
    if(data.kind==="catalog"){renderCatalog(data);return;}
    const parent=card();text(parent,"p",data.answer);
    if(data.kind==="search"||data.kind==="books"){
      const query=labelInput(parent,"موضوع، عنوان یا نویسنده","text");query.maxLength=200;
      button(parent,"جست‌وجو در فهرست دریافت‌شده مرکز",()=>receive("chat",{message:"جستجوی کتاب",query:query.value},render));
      for(const book of data.books?.items||[]){
        const row=text(parent,"section","");
        text(row,"h3",book.title);text(row,"p",book.author||"نویسنده نامشخص");
        text(row,"p",book.fresh?({available:"موجود در زمان گزارش",on_loan:"در امانت",unavailable:"فعلاً قابل امانت نیست"}[book.availability]||"موجودی تأیید نشده"):"اطلاعات قدیمی؛ موجودی تأیید نشده");
        if(book.expected_return&&book.fresh)text(row,"p",`سررسید ثبت‌شده: ${moment(book.expected_return)}؛ بازگشت تضمین نیست.`);
        if(book.subject)text(row,"p","موضوع: "+book.subject);
        if(book.summary)text(row,"p",book.summary);
        for(const heading of book.contents||[])text(row,"p",heading);
        if(/^\d{1,6}:\d{1,12}$/.test(book.record_id))button(row,"بررسی موجودی نسخه در سامانه رسمی",async()=>{
          const current=revision;
          const result=await window.JaheshPublic.call("/reservations/library/watches/check-availability",{record_id:book.record_id});
          if(current!==revision||!active())return;
          if(result.status==="ready")render({kind:"books",answer:result.notice,books:{items:[result.book]}});
          else text(row,"p",result.notice);
        });
        if(book.fresh&&book.availability==="on_loan"){
          const label=text(row,"label","روش اطلاع‌رسانی بازگشت کتاب"),channel=document.createElement("select");label.append(channel);
          for(const [value,title] of [["auto","خودکار: مسیر فعال پرونده؛ در نبود اتصال، داخل برنامه"],["eitaa","ایتا: فقط حساب متصل به پرونده"],["rubika","روبیکا: فقط حساب متصل به پرونده"],["sms","پیامک: شمارهٔ ثبت‌شده در پرونده"]]){
            const option=text(channel,"option",title);option.value=value;
          }
          text(row,"p","با تأیید زیر، دریافت اعلان همین کتاب را درخواست می‌کنی؛ ارسال از مرکز اعلان و طبق تأیید اپراتور است، نه رزرو کتاب.");
          button(row,"تأیید؛ پس از موجودشدن خبرم کن",async()=>{
            const current=revision;
            const result=await window.JaheshPublic.call("/reservations/library/watches",{record_id:book.record_id,channel:channel.value,confirmed:true});
            if(current===revision&&active())text(row,"p",result.repeated?"درخواست قبلاً ثبت شده است.":result.notice);
          });
        }
      }
      button(parent,"جست‌وجوی زنده سامانه کتابخانه مرکزی اصفهان و همه شعب",()=>document.dispatchEvent(new CustomEvent("jahesh-library-open")));
    }
    if(data.kind==="hours"){
      const labels={games:"بازیکده",cinema:"سینما",library:"کتابخانه",cafe:"کافه",classes:"کلاس‌ها",events:"رویدادها",club:"باشگاه",space:"سالن"};
      for(const [key,value] of Object.entries(data.hours||{}))text(parent,"p",labels[key]+": "+value);
      const weekdays=["دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه","شنبه","یکشنبه"];
      for(const window of data.game_windows||[])text(parent,"p",`${weekdays[window.weekday]} ${window.starts.slice(0,5)}–${window.ends.slice(0,5)} · ${{all:"عمومی",female:"بانوان",male:"آقایان"}[window.audience]}`);
    }
  }
  async function welcome(){
    if(!active()||!host()||welcomeLoaded)return;
    welcomeLoaded=true;const current=revision;
    try{const data=await call("overview");if(current===revision&&active())renderOverview(data);}
    catch{if(current===revision)welcomeLoaded=false;}
  }
  window.JaheshMemberAssistant={
    async ask(message, options){
      if(!active()||!host())return false;
      if(busy)return false;
      busy=true;const current=revision;
      try{const data=await call("chat",{message,prefer_ai:options?.preferAI===true});if(data.kind==="guide")return false;if(current===revision&&active()){host().append(message,true);render(data);host().status.textContent="اطلاعات پرونده فقط در مرکز پردازش شد؛ نتیجه عملیات را در حساب خودت پیگیری کن.";}return true;}
      finally{busy=false;}
    },welcome
  };
  document.addEventListener("jahesh-profile-ready",welcome);
  document.addEventListener("jahesh-web-session-ready",()=>{revision++;welcomeLoaded=false;approval="";host()?.messages.replaceChildren();welcome();});
  document.addEventListener("jahesh-web-session-ended",()=>{revision++;welcomeLoaded=false;approval="";host()?.messages.replaceChildren();});
  document.addEventListener("jahesh-member-session-reset",()=>{revision++;welcomeLoaded=false;approval="";host()?.messages.replaceChildren();});
  document.addEventListener("jahesh-before-account-change",event=>{if(busy){event.preventDefault();host().status.textContent="ابتدا نتیجه عملیات دستیار را بررسی کن.";}});
  welcome();
})();
