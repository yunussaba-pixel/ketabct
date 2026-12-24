"use strict";
(() => {
  if(typeof Object.hasOwn!=="function")Object.hasOwn=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const fields={
    brand:["نام مرکز",".brand strong"],subtitle:["نام مجموعه",".brand small"],
    eyebrow:["متن بالای عنوان",'.welcome > span'],title:["عنوان اصلی","#home-title"],
    intro:["معرفی اصلی",".welcome p"],feature_label:["نام بازیکده",".feature small"],
    feature_title:["عنوان کارت بازیکده",".feature strong"],feature_link:["متن دکمه بازیکده",".feature-link"],
    services_title:["عنوان خدمات",".section-heading h2"],services_link:["دکمه همه خدمات",".section-heading button"],
    channel_title:["عنوان کانال",".channel-card strong"],channel_intro:["توضیح کانال",".channel-card small"],
    channel_button:["دکمه کانال",".channel-card b"],account_button:["دکمه ورود","#home-account-entry"],
    notice:["توضیح پایین صفحه",'[data-view="home"] > .notice']
  };
  for(const [section,label] of Object.entries({cinema:"سینما",library:"کتابخانه",cafe:"کافه",events:"رویدادها",tournaments:"مسابقات"})){
    fields[section+"_title"]=["عنوان کارت "+label,`.tile[data-service="${section}"] strong`];
    fields[section+"_intro"]=["توضیح کارت "+label,`.tile[data-service="${section}"] small`];
  }
  const apply=values=>{
    for(const [key,value] of Object.entries(values||{})){
      if(!Object.hasOwn(fields,key)||typeof value!=="string"||value.length>2000)continue;
      const node=document.querySelector(fields[key][1]);
      if(node)node.textContent=value;
    }
  };
  const destinations={home:"خانه",services:"خدمات",booking:"رزرو",news:"خبرها",feedback:"نظر شما",account:"حساب من",tournaments:"مسابقات",games:"بازیکده",cinema:"سینما",cafe:"کافه",library:"کتابخانه",events:"رویدادها",classes:"کلاس‌ها",club:"باشگاه",space:"فضای مطالعه"};
  const bookingKeys=["games","cinema","cafe"];
  const definitions={
    home:[
      ["welcome","معرفی صفحه",".welcome","sections"],["feature","کارت بازیکده",".feature","sections"],
      ["services_heading","سربرگ خدمات",".section-heading","sections"],["tiles","شبکهٔ خدمات",".service-grid","sections"],
      ["channel","کارت کانال",".channel-card","sections"],["account_button","ورود و ثبت‌نام","#home-account-entry","sections",true],
      ["notice","توضیح پایانی",'.notice',"sections",true],
      ...["cinema","library","cafe","events","tournaments"].map(key=>["tile_"+key,destinations[key],'.tile[data-service="'+key+'"]',"tiles"]),
      ...Object.entries(fields).filter(([key])=>!["brand","subtitle","account_button","notice"].includes(key)).map(([key,[label,selector]])=>[key,label,selector,"",true])
    ],
    services:[["heading","سربرگ",".page-heading","sections"],["list","فهرست خدمات","#all-services","sections"]],
    booking:[["heading","سربرگ رزرو",".page-heading",""],["form","گزینه‌های رزرو",".service-list",""]],
    news:[["heading","سربرگ",".page-heading","sections"],["calendar","کارت تقویم",".news-card","sections"]],
    feedback:[["heading","سربرگ",".page-heading",""]],
    account:[["return","دکمهٔ بازگشت",'[data-go="home"]',"",true]],
    tournaments:[["title","عنوان","h1","sections",true],["intro","معرفی","p:not([id])","sections",true]],
    dialog:[["art","نشان خدمت","#dialog-art","sections"],["title","عنوان","#dialog-title","sections",true],["intro","معرفی","#dialog-description","sections",true],["features","امکانات","#dialog-features","sections"],["status","وضعیت","#dialog-state","sections",true]]
  };
  const liveStyles=new WeakMap();
  const mediaPath=/^\/api\/public-center\/media\/[0-9a-f-]{36}$/;
  const backgroundUrl=value=>{
    const text=typeof value==="string"?value:"";
    if(/^https:\/\//.test(text))return text;
    if(mediaPath.test(text))return typeof window.JaheshMediaUrl==="function"?window.JaheshMediaUrl(text):location.origin+text;
    return "";
  };
  function styleElement(node,style={}){
    const background=backgroundUrl(style.bg_image);
    const bgImage=background?'url("'+background.replace(/["\\\n\r]/g,"")+'")':null;
    const properties={color:style.color,"background-color":style.background,"font-size":style.font_size&&style.font_size+"px",
      "font-weight":style.weight,"font-family":style.font,"text-align":style.align,"direction":style.dir,
      "line-height":style.line_height,
      "inline-size":style.width&&style.width+"%","min-block-size":style.height&&style.height+"px",
      "border-radius":style.radius!=null?style.radius+"px":null,"padding":style.padding!=null?style.padding+"px":null,
      "background-image":bgImage||(style.effect==="none"||style.background?"none":null),
      "background-size":bgImage?"cover":null,"background-position":bgImage?"center":null,
      "box-shadow":style.effect==="shadow"?"0 8px 24px #350d2840":style.effect==="none"?"none":null,
      "outline":style.effect==="outline"?"2px solid currentColor":style.effect==="none"?"none":null,
      display:style.hidden?"none":null};
    if(!liveStyles.has(node))liveStyles.set(node,new Map());
    const originals=liveStyles.get(node);
    for(const [property,value] of Object.entries(properties)){
      if(value){
        if(!originals.has(property))originals.set(property,[node.style.getPropertyValue(property),node.style.getPropertyPriority(property)]);
        node.style.setProperty(property,String(value),"important");
      }else if(originals.has(property)){
        const [original,priority]=originals.get(property);node.style.setProperty(property,original,priority);originals.delete(property);
      }
    }
  }
  let pages=[],serviceScope=null;
  const slots=new WeakMap(),originalText=new WeakMap();
  function surface(key){
    const builtin=document.querySelector('[data-view="'+(bookingKeys.includes(key)?"booking":key)+'"]');
    if(builtin)return builtin;
    if(Object.hasOwn(destinations,key))return document.getElementById("service-dialog");
    return document.getElementById("managed-page-"+key);
  }
  function elements(key){
    const root=surface(key);
    if(!root)return [];
    const kind=bookingKeys.includes(key)?"booking":Object.hasOwn(definitions,key)?key:Object.hasOwn(destinations,key)?"dialog":"custom";
    const entries=[...(definitions[kind]||[["title","عنوان صفحه","h1","",true]])];
    if(["services","booking","news","feedback"].includes(kind)){
      for(const [id,label,tag] of [["title","عنوان صفحه","h1"],["intro","معرفی صفحه","p"],["eyebrow","متن بالای عنوان","span"]])
        entries.push([id,label,".page-heading "+tag,"",true]);
    }
    const nodes=entries.map(([id,label,selector,group,editable])=>({id,label,group,editable,node:root.querySelector(selector)})).filter(item=>item.node);
    if(key==="home")for(const id of ["brand","subtitle"]){
      const [label,selector]=fields[id],node=document.querySelector(selector);
      if(node)nodes.push({id,label,group:"",editable:true,node});
    }
    if(key==="services")for(const service of Object.keys(destinations)){
      const node=root.querySelector('#all-services [data-service="'+service+'"]');
      if(node)nodes.push({id:"row_"+service,label:destinations[service],group:"rows",node});
    }
    return nodes;
  }
  function applyPage(key){
    if(!key)return;
    const page=pages.find(item=>item.id===key);
    const nodes=elements(key),groups={};
    for(const item of nodes){
      const style=page?.elements?.[item.id]||{};
      styleElement(item.node,style);
      if(item.editable){
        if(typeof style.text==="string"){
          if(!originalText.has(item.node))originalText.set(item.node,item.node.textContent);
          if(item.node.textContent!==style.text)item.node.textContent=style.text;
        }else if(originalText.has(item.node)){
          item.node.textContent=originalText.get(item.node);originalText.delete(item.node);
        }
      }
      if(item.group)(groups[item.group]||=[]).push(item);
    }
    for(const [group,items] of Object.entries(groups)){
      if(!items.every(item=>item.node.parentNode===items[0].node.parentNode))continue;
      for(const {node} of items)if(!slots.has(node)){
        const slot=document.createComment("design-slot");node.before(slot);slots.set(node,slot);
      }
      const order=page?.order?.[group]||[];
      const sorted=[...order.map(id=>items.find(item=>item.id===id)).filter(Boolean),...items.filter(item=>!order.includes(item.id))];
      items.forEach(({node},index)=>{const slot=slots.get(node);if(slot.nextSibling!==sorted[index].node)slot.after(sorted[index].node);});
    }
  }
  function activate(key){
    if(serviceScope!==key){
      for(const shared of ["booking","dialog"])for(const {node} of elements(shared))if(originalText.has(node))originalText.delete(node);
      serviceScope=key;
    }
    applyPage(key);
  }
  function reset(key){
    for(const {node} of elements(key)){
      if(originalText.has(node)){
        node.textContent=originalText.get(node);originalText.delete(node);
      }
    }
  }
  window.JaheshHomeDesign=Object.freeze({fields,apply,destinations,elements,activate,applyPage,reset,styleElement,surface});
  document.addEventListener("jahesh-center-builder",event=>{
    apply(event.detail?.home);
    pages=(event.detail?.pages||[]).filter(page=>page.published!==false);
    for(const key of ["home","services","news","feedback","account","tournaments"])applyPage(key);
    const theme=event.detail?.theme||{},root=document.documentElement;
    applyPage(serviceScope||root.dataset.designScope||"booking");
    root.dataset.homeDesignTheme="true";
    for(const key of ["accent","background","surface","text","heading_weight","font_family"]){
      if(theme[key])root.style.setProperty("--home-"+key.replaceAll("_","-"),String(theme[key]));
      else root.style.removeProperty("--home-"+key.replaceAll("_","-"));
    }
  });
})();
