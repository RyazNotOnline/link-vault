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
      frameShell.dataset.previewSize=button.dataset.previewSize;
      document.querySelectorAll("[data-preview-size]").forEach(item=>{
        const active=item===button;
        item.classList.toggle("active",active);
        item.setAttribute("aria-pressed",String(active));
      });
    });
  });

  const state = {};
  const previewStatus = $("studio-preview-status");
  const draftStatus = $("studio-draft-state");
  const restoreButton = $("studio-restore");
  let savedSnapshot = null;
  function setPreviewStatus(value) {
    if (previewStatus?.lastChild) previewStatus.lastChild.textContent = " " + value;
  }
  function cloneDefaults() {
    return {...defaults,content:{...defaults.content},visibility:{...defaults.visibility}};
  }
  function readSaved() {
    try {
      const parsed=JSON.parse(localStorage.getItem(storageKey)||"null");
      if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))return null;
      return {...cloneDefaults(),...parsed,content:{...defaults.content,...(parsed.content||{})},visibility:{...defaults.visibility,...(parsed.visibility||{})}};
    } catch { return null; }
  }
  function collect() {
    settingKeys.forEach(key=>{
      const el=$("studio-"+key);
      state[key]=key==="motion"?el.checked:el.value;
    });
    state.content={};
    contentKeys.forEach(key=>state.content[key]=$("studio-"+key).value);
    state.visibility={};
    visibilityKeys.forEach(key=>state.visibility[key]=$("studio-"+key).checked);
  }
  function sendPreview() {
    if(frame.contentWindow)frame.contentWindow.postMessage({type:"LV_STUDIO_PREVIEW",settings:{...state}},window.location.origin);
  }
  function updateDirtyStatus() {
    const current=JSON.stringify(state);
    const dirty=savedSnapshot===null||current!==savedSnapshot;
    draftStatus.textContent=dirty?"UNSAVED CHANGES": "DRAFT SAVED · THIS DEVICE";
    restoreButton.disabled=savedSnapshot===null;
  }
  window.addEventListener("message",event=>{
    if(event.origin!==window.location.origin||event.source!==frame.contentWindow)return;
    if(event.data?.type==="LV_STUDIO_PREVIEW_READY"){setPreviewStatus("CONNECTED");sendPreview();}
    else if(event.data?.type==="LV_STUDIO_PREVIEW_APPLIED")setPreviewStatus("PREVIEW UPDATED");
    else if(event.data?.type==="LV_STUDIO_PREVIEW_ERROR")setPreviewStatus("PREVIEW ERROR");
  });
  function fill(value) {
    settingKeys.forEach(key=>{
      const el=$("studio-"+key);
      if(key==="motion")el.checked=!!value[key];
      else el.value=value[key]??defaults[key];
    });
    contentKeys.forEach(key=>$("studio-"+key).value=value.content?.[key]??defaults.content[key]);
    visibilityKeys.forEach(key=>$("studio-"+key).checked=value.visibility?.[key]??defaults.visibility[key]);
    collect();
    sendPreview();
  }

  const existing=readSaved();
  if(existing)savedSnapshot=JSON.stringify(existing);
  restoreButton.disabled=savedSnapshot===null;
  frame.addEventListener("load",sendPreview);
  fill(existing||cloneDefaults());
  draftStatus.textContent=existing?"DRAFT SAVED · THIS DEVICE":"LOCAL DRAFT";

  [...settingKeys,...contentKeys,...visibilityKeys].forEach(key=>{
    const control=$("studio-"+key);
    const update=()=>{collect();sendPreview();updateDirtyStatus();};
    control.addEventListener("input",update);
    control.addEventListener("change",update);
  });

  $("studio-save").addEventListener("click",()=>{
    collect();
    try {
      const serialized=JSON.stringify(state);
      localStorage.setItem(storageKey,serialized);
      savedSnapshot=serialized;
      draftStatus.textContent="DRAFT SAVED · THIS DEVICE";
      restoreButton.disabled=false;
    } catch {
      draftStatus.textContent="STORAGE UNAVAILABLE";
    }
  });

  restoreButton.addEventListener("click",()=>{
    const saved=readSaved();
    if(!saved){savedSnapshot=null;restoreButton.disabled=true;draftStatus.textContent="NO SAVED DRAFT";return;}
    savedSnapshot=JSON.stringify(saved);
    fill(saved);
    draftStatus.textContent="DRAFT RESTORED";
    restoreButton.disabled=false;
  });

  $("studio-reset").addEventListener("click",()=>{
    if(!window.confirm("Reset every Site Studio setting to its original default? Your saved local draft will also be cleared."))return;
    try{localStorage.removeItem(storageKey);}catch{}
    savedSnapshot=null;
    fill(cloneDefaults());
    restoreButton.disabled=true;
    draftStatus.textContent="DEFAULTS RESTORED";
  });
})();