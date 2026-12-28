"use strict";
(() => {
  const image=value=>typeof value==="string"&&/^data:image\/(png|jpeg|webp);base64,/.test(value)?value:"";
  const text=(value,limit)=>typeof value==="string"?value.slice(0,limit):"";
  const link=value=>{const raw=String(value||"");if(raw.startsWith("#managed-"))return raw;if(raw.startsWith("https://"))return raw;return "";};
  const tones=new Set(["info","celebration","birthday","condolence"]);
  let state={};

  const bannerHost=()=>document.getElementById("center-brand-banner");
  function renderBanner(data){
    const banner=data.banner&&typeof data.banner==="object"?data.banner:{};
    const active=data.banner_window?.active===true&&Boolean(banner.enabled);
    let host=bannerHost();
    if(!active){if(host)host.remove();return;}
    if(!host){
      host=document.createElement("aside");
      host.id="center-brand-banner";
      host.className="brand-banner";
      host.setAttribute("role","status");
      const main=document.getElementById("main");
      if(main&&main.firstChild)main.insertBefore(host,main.firstChild);else if(main)main.append(host);else return;
    }
    host.className="brand-banner brand-banner-"+(tones.has(banner.tone)?banner.tone:"info");
    host.replaceChildren();
    const art=image(banner.image);
    if(art){const node=document.createElement("img");node.src=art;node.alt="";node.decoding="async";node.loading="lazy";node.className="brand-banner-art";host.append(node);}
    const body=document.createElement("div");
    body.className="brand-banner-text";
    const strong=document.createElement("strong");strong.textContent=text(banner.text,160);body.append(strong);
    const note=text(banner.subtext,300);
    if(note){const small=document.createElement("small");small.textContent=note;body.append(small);}
    host.append(body);
    const href=link(banner.link);
    if(href){
      const anchor=document.createElement("a");
      anchor.className="brand-banner-link";anchor.href=href;anchor.textContent="بیشتر ببین ←";
      if(/^https:/.test(href)){anchor.target="_blank";anchor.rel="noopener noreferrer";anchor.referrerPolicy="no-referrer";}
      host.append(anchor);
    }
  }

  function renderHero(data){
    const hero=document.querySelector('[data-view="home"] .showcase-hero');
    if(!hero)return;
    const art=image(data.hero_image);
    if(art){hero.dataset.brandHero="true";hero.style.setProperty("--brand-hero-image",'url("'+art+'")');}
    else{delete hero.dataset.brandHero;hero.style.removeProperty("--brand-hero-image");}
    const badge=text(data.hero_badge,60);
    if(badge){const node=hero.querySelector(":scope > span");if(node)node.textContent=badge;}
    const title=text(data.hero_title,120);
    if(title){const node=hero.querySelector("h1");if(node){node.textContent=title;node.classList.add("brand-hero-title");}}
    const intro=text(data.hero_intro,400);
    if(intro){const node=hero.querySelector("p");if(node)node.textContent=intro;}
  }

  function renderLogo(data){
    const mark=document.querySelector(".topbar .brand-mark");
    if(!mark)return;
    const art=image(data.logo_image);
    if(!art){const existing=mark.querySelector("img");if(existing)existing.remove();mark.classList.remove("brand-mark-image");mark.textContent="ج";return;}
    mark.classList.add("brand-mark-image");
    let node=mark.querySelector("img");
    if(!node){node=document.createElement("img");node.alt="";mark.replaceChildren(node);}
    node.src=art;node.decoding="async";node.width=34;node.height=34;
  }

  function renderPoster(data){
    const home=document.querySelector('[data-view="home"]');
    if(!home)return;
    const existing=home.querySelector("#center-brand-poster");
    const art=image(data.poster_image);
    const caption=text(data.poster_caption,200);
    if(!art&&!caption){if(existing)existing.remove();return;}
    let card=existing;
    if(!card){
      card=document.createElement("article");
      card.id="center-brand-poster";
      card.className="brand-poster";
      const anchor=home.querySelector(".showcase-shortcuts")||home.querySelector(".showcase-hero");
      if(anchor&&anchor.after)anchor.after(card);else home.append(card);
    }
    card.replaceChildren();
      if(art){const node=document.createElement("img");node.src=art;node.alt=caption||"پوستر مرکز";node.decoding="async";node.loading="lazy";node.className="brand-poster-art";card.append(node);}
    if(caption){const node=document.createElement("p");node.className="brand-poster-caption";node.textContent=caption;card.append(node);}
    const href=link(data.poster_link);
    if(href){
      const anchor=document.createElement("a");
      anchor.className="primary link-button brand-poster-link";anchor.href=href;anchor.textContent="دیدن جزئیات ←";
      if(/^https:/.test(href)){anchor.target="_blank";anchor.rel="noopener noreferrer";anchor.referrerPolicy="no-referrer";}
      card.append(anchor);
    }
  }

  function apply(data){
    state=data&&typeof data==="object"?data:{};
    renderBanner(state);
    renderHero(state);
    renderLogo(state);
    renderPoster(state);
  }

  window.JaheshWebBranding=Object.freeze({apply,state:()=>state,banner:()=>bannerHost()});
  document.addEventListener("jahesh-center-branding",event=>apply(event.detail));
  document.addEventListener("jahesh-center-builder",()=>{
    if(globalThis.Promise&&typeof Promise.resolve==="function")Promise.resolve().then(()=>apply(state));
  });
})();
