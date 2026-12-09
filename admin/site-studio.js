(() => {
  const $ = (id) => document.getElementById(id);
  const settingKeys = ["brand-name","accent","theme","background","card-style","layout-mode","width","motion"];
  const contentKeys = ["hero-label","collection-eyebrow","collection-title","collection-subtitle","empty-title"];
  const visibilityKeys = ["show-hero-meta","show-scroll-cue","show-archive-tab","show-footer"];
  const defaults = {
    "brand-name":"linkvault",accent:"violet",theme:"dark",
    background:"aurora","card-style":"glass","layout-mode":"grid",width:"standard",motion:true,
    content:{"hero-label":"YOUR COLLECTION","collection-eyebrow":"THE COLLECTION","collection-title":"All your links","collection-subtitle":"Everything, exactly where you need it.","empty-title":"No matches found"},
    visibility:{"show-hero-meta":true,"show-scroll-cue":true,"show-archive-tab":true,"show-footer":true}
  };
  const storageKey = "lv-site-studio-draft-v1";
  const frame = $("studio-public-frame");
  const frameShell = $("studio-frame-shell");
  if (!frame || !frameShell) return;
  document.querySelectorAll("[data-preview-size]").forEach(button=>{
    button.addEventListener("click",()=>{
      const size=button.dataset.previewSize;
      frameShell.dataset.previewSize=size;
      document.querySelectorAll("[data-preview-size]").forEach(item=>{
        const active=item===button;
        item.classList.toggle("active",active);
        item.setAttribute("aria-pressed",String(active));
      });
    });
  });
  const state = {};
  const previewStatus = $("studio-preview-status");
  function setPreviewStatus(value) { if (previewStatus) previewStatus.lastChild.textContent = " " + value; }
  function read() {
    try {
      const saved=JSON.parse(localStorage.getItem(storageKey)||"{}");
      return {...defaults,...saved,content:{...defaults.content,...saved.content},visibility:{...defaults.visibility,...saved.visibility}};
    } catch { return {...defaults,content:{...defaults.content},visibility:{...defaults.visibility}}; }
  }
  function collect() {
    settingKeys.forEach(key=>{const el=$("studio-"+key);state[key]=key==="motion"?el.checked:el.value;});
    state.content={};contentKeys.forEach(key=>state.content[key]=$("studio-"+key).value);
    state.visibility={};visibilityKeys.forEach(key=>state.visibility[key]=$("studio-"+key).checked);
  }
  function sendPreview() {
    if(frame.contentWindow)frame.contentWindow.postMessage({type:"LV_STUDIO_PREVIEW",settings:{...state}},window.location.origin);
  }
  window.addEventListener("message",event=>{
    if(event.origin!==window.location.origin||event.source!==frame.contentWindow)return;
    if(event.data?.type==="LV_STUDIO_PREVIEW_READY"){setPreviewStatus("CONNECTED");sendPreview();}
    else if(event.data?.type==="LV_STUDIO_PREVIEW_APPLIED")setPreviewStatus("PREVIEW UPDATED");
    else if(event.data?.type==="LV_STUDIO_PREVIEW_ERROR")setPreviewStatus("PREVIEW ERROR");
  });
  function fill(value) {
    settingKeys.forEach(key=>{const el=$("studio-"+key);if(key==="motion")el.checked=!!value[key];else el.value=value[key]??defaults[key];});
    contentKeys.forEach(key=>$("studio-"+key).value=value.content?.[key]??defaults.content[key]);
    visibilityKeys.forEach(key=>$("studio-"+key).checked=value.visibility?.[key]??defaults.visibility[key]);
    collect();sendPreview();
  }
  frame.addEventListener("load",sendPreview);
  fill(read());
  [...settingKeys,...contentKeys,...visibilityKeys].forEach(key=>{
    const control=$("studio-"+key),update=()=>{collect();sendPreview();$("studio-draft-state").textContent="UNSAVED CHANGES";};
    control.addEventListener("input",update);control.addEventListener("change",update);
  });
  $("studio-save").addEventListener("click",()=>{
    collect();
    try{localStorage.setItem(storageKey,JSON.stringify(state));$("studio-draft-state").textContent="DRAFT SAVED · THIS DEVICE";}
    catch{$("studio-draft-state").textContent="STORAGE UNAVAILABLE";}
  });
  $("studio-reset").addEventListener("click",()=>{
    if(!window.confirm("Reset the Site Studio draft to its starting appearance and content?"))return;
    try{localStorage.removeItem(storageKey);}catch{}
    fill({...defaults,content:{...defaults.content},visibility:{...defaults.visibility}});
    $("studio-draft-state").textContent="LOCAL DRAFT";
  });
})();