"use strict";
(() => {
  if(typeof Object.hasOwn!=="function")Object.hasOwn=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const mediaPath=/^\/api\/public-center\/media\/[0-9a-f-]{36}$/;
  let mediaOrigin="";
  const mediaUrl=value=>{
    const text=String(value||"");
    if(!mediaPath.test(text))return "";
    return (mediaOrigin||location.origin)+text;
  };
  const safeUrl=value=>{const text=String(value||"");if(text.startsWith("#"))return text;if(mediaPath.test(text))return mediaUrl(text);try{const url=new URL(text,location.href);return url.protocol==="https:"?url.href:"";}catch{return "";}};
  window.JaheshMediaUrl=mediaUrl;
  const blockNode=block=>{const text=String(block.text||"");if(block.type==="heading"){const node=document.createElement(block.level==="h3"?"h3":"h2");node.textContent=text;return node;}if(block.type==="text"){const node=document.createElement("p");node.textContent=text;return node;}if(block.type==="divider"){const node=document.createElement("hr");node.style.borderColor=block.color||"#d8e7e0";return node;}if(block.type==="shape"){const node=document.createElement("div");node.className="managed-shape managed-shape-"+(block.shape||"circle");node.style.background=block.color||"#177667";return node;}if(block.type==="button"){const node=document.createElement("a");node.className=(block.variant==="secondary"?"secondary":block.variant==="outline"?"managed-button-outline":"primary")+" link-button";node.textContent=text||"مشاهده";node.href=safeUrl(block.href)||"#home";if(/^https:/.test(node.href)){node.target="_blank";node.rel="noopener noreferrer";}return node;}if(block.type==="image"){const node=document.createElement("img");const url=safeUrl(block.href);if(url)node.src=url;node.alt=String(block.alt||"");node.loading="lazy";return node;}if(block.type==="gallery"){const node=document.createElement("div");node.className="managed-gallery";for(const line of text.split("\n").map(item=>item.trim()).filter(Boolean)){const [rawUrl,...rest]=line.split("|");const url=safeUrl(rawUrl);if(!url)continue;const img=document.createElement("img");img.src=url;img.alt=rest.join("|").trim();img.loading="lazy";node.append(img);}return node;}if(block.type==="faq"){const node=document.createElement("div");node.className="managed-faq";for(const line of text.split("\n").map(item=>item.trim()).filter(Boolean)){const [question,...rest]=line.split("|");const details=document.createElement("details");const summary=document.createElement("summary");summary.textContent=question.trim();const answer=document.createElement("p");answer.textContent=rest.join("|").trim();details.append(summary,answer);node.append(details);}return node;}if(block.type==="list"){const node=document.createElement("ul");node.className="managed-list";for(const line of text.split("\n").map(item=>item.trim().replace(/^[-*•]\s*/,"")).filter(Boolean)){const li=document.createElement("li");li.textContent=line;node.append(li);}return node;}if(block.type==="quote"){const node=document.createElement("blockquote");node.className="managed-quote";const lines=text.split("\n").map(item=>item.trim()).filter(Boolean);const paragraph=document.createElement("p");paragraph.textContent=lines.shift()||"";node.append(paragraph);if(lines.length){const cite=document.createElement("cite");cite.textContent=lines.join(" ");node.append(cite);}return node;}if(block.type==="spacer"){const node=document.createElement("div");node.className="managed-spacer";return node;}if(block.type==="columns"){const node=document.createElement("div");node.className="managed-columns";for(const line of text.split("\n").map(item=>item.trim()).filter(Boolean)){const [title,...rest]=line.split("|");const column=document.createElement("div");column.className="managed-column";const heading=document.createElement("h3");heading.textContent=title.trim();const paragraph=document.createElement("p");paragraph.textContent=rest.join("|").trim();column.append(heading,paragraph);node.append(column);}return node;}if(block.type==="table"){const node=document.createElement("table");node.className="managed-table";const lines=text.split("\n").map(item=>item.trim()).filter(Boolean);const head=document.createElement("thead");const headRow=document.createElement("tr");for(const cell of (lines.shift()||"").split("|")){const th=document.createElement("th");th.textContent=cell.trim();headRow.append(th);}head.append(headRow);node.append(head);const body=document.createElement("tbody");for(const line of lines){const row=document.createElement("tr");for(const cell of line.split("|")){const td=document.createElement("td");td.textContent=cell.trim();row.append(td);}body.append(row);}node.append(body);return node;}if(block.type==="video"){const url=safeUrl(block.href);if(url&&/\.(mp4|webm|ogg)(\?|$)/i.test(url)){const node=document.createElement("video");node.controls=true;node.preload="metadata";node.src=url;node.className="managed-video";return node;}const node=document.createElement("a");node.className="primary link-button";node.textContent=text||"تماشای ویدیو";node.href=url||"#home";if(/^https:/.test(node.href)){node.target="_blank";node.rel="noopener noreferrer";}return node;}const node=document.createElement("article");node.className="managed-section";node.style.background=block.background||"#eef6f2";const lines=text.split("\n");if(lines[0]){const title=document.createElement("h2");title.textContent=lines.shift();node.append(title);}if(lines.join("\n")){const paragraph=document.createElement("p");paragraph.textContent=lines.join("\n");node.append(paragraph);}return node;};
  const design=window.JaheshHomeDesign;
  let pages=[];
  function renderScope(key){
    const root=design.surface(key);
    if(!root)return;
    for(const mount of root.querySelectorAll(".managed-builder-content"))mount.remove();
    const mounts=new Map();
    const anchors=design.elements(key);
    for(const [index,block] of (pages.find(page=>page.id===key)?.blocks||[]).entries()){if(block.hidden)continue;
      const anchor=anchors.find(item=>item.group==="sections"&&item.id===block.before)?.node;
      if(!mounts.has(anchor)){
        const mount=document.createElement("div");
        mount.className="managed-builder-content";
        if(anchor)anchor.before(mount);else root.append(mount);
        mounts.set(anchor,mount);
      }
      const node=blockNode(block);
      if(block.anchor&&/^[A-Za-z0-9_-]{1,40}$/.test(block.anchor))node.id=block.anchor;
      node.dataset.designBlock=String(index);
      if(["heading","text","button","section"].includes(block.type))node.dataset.designBlockEdit=block.type==="section"?"section":"text";else if(["list","quote","faq","columns","video","table"].includes(block.type))node.dataset.designBlockEdit=block.type;
      node.style.textAlign=block.align||"right";
      design.styleElement(node,block.style);
      mounts.get(anchor).append(node);
    }
  }
  document.addEventListener("jahesh-design-scope",event=>renderScope(event.detail.key));
  let lastBuilder=null,mediaResolved=false;
  function applyBuilder(data){
    lastBuilder=data;
    const theme=data.theme||{},root=document.documentElement;
    for(const [key,property] of Object.entries({font_family:"--builder-font",accent:"--builder-accent",background:"--builder-background",surface:"--builder-surface",text:"--builder-text",heading_weight:"--builder-heading-weight"})){
      if(theme[key])root.style.setProperty(property,theme[key]);else root.style.removeProperty(property);
    }
    pages=(data.pages||[]).filter(page=>page&&/^[A-Za-z0-9_-]{1,80}$/.test(page.id)&&page.published!==false);
    const custom=pages.filter(page=>!Object.hasOwn(design.destinations,page.id));
    for(const node of document.querySelectorAll("[data-builder-custom]"))if(!custom.some(page=>page.id===node.dataset.builderCustom))node.remove();
    for(const page of custom){
      let view=document.getElementById("managed-page-"+page.id);
      if(!view){
        view=document.createElement("section");
        view.id="managed-page-"+page.id;
        view.dataset.builderCustom=page.id;
        view.dataset.view="managed-"+page.id;
        view.hidden=true;
        view.className="managed-builder-page";
        view.innerHTML='<button type="button" class="secondary" data-go="home">بازگشت به خانه</button><h1></h1>';
        document.getElementById("main")?.append(view);
      }
      view.querySelector("h1").textContent=page.title||"صفحهٔ مرکز";
      design.applyPage(page.id);
      renderScope(page.id);
    }
    for(const key of ["home","services","news","feedback","account","tournaments"])renderScope(key);
    renderScope(document.documentElement.dataset.designScope||"booking");
  }
  async function resolveMediaOrigin(){
    if(mediaResolved||typeof connectionEndpoint!=="function")return;
    mediaResolved=true;
    try{
      const endpoint=String(await connectionEndpoint()||"");
      if(/^https:\/\/[a-z0-9.-]+\/connect$/i.test(endpoint)){mediaOrigin=endpoint.slice(0,-8);if(lastBuilder)applyBuilder(lastBuilder);}
    }catch{}
  }
  document.addEventListener("jahesh-center-builder",event=>{
    applyBuilder(event.detail||{});
    resolveMediaOrigin();
  });
  window.addEventListener("hashchange",openLinkedPage);
  document.addEventListener("click",event=>{
    const link=event.target.closest('a[href^="#"]');
    if(link&&!link.closest("[data-view]")&&!link.matches(".brand"))return;
    if(link&&link.hash===location.hash&&link.hash.startsWith("#managed-"))openLinkedPage();
  });
  function openLinkedPage(){
    const key=location.hash.slice(1);
    if(pages.some(page=>"managed-"+page.id===key)&&document.getElementById("managed-page-"+key.slice(8)))
      document.dispatchEvent(new CustomEvent("jahesh-open-designed-page",{detail:{key}}));
  }
  document.addEventListener("jahesh-center-builder",openLinkedPage);
})();
