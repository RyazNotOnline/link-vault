(() => {
  const $ = (id) => document.getElementById(id);
  const keys = ["brand-name","tagline","accent","theme","background","card-style","layout-mode","width","motion"];
  const defaults = {"brand-name":"linkvault",tagline:"Everything, exactly where you need it.",accent:"violet",theme:"dark",background:"aurora","card-style":"glass","layout-mode":"grid",width:"standard",motion:true};
  const storageKey = "lv-site-studio-draft-v1";
  const frame = $("studio-public-frame");
  if (!frame) return;
  const state = {};
  const previewStatus = $("studio-preview-status");
  function setPreviewStatus(value) {
    if (previewStatus) previewStatus.lastChild.textContent = " " + value;
  }
  function read() {
    try { return {...defaults,...JSON.parse(localStorage.getItem(storageKey)||"{}")}; }
    catch { return {...defaults}; }
  }
  function collect() {
    keys.forEach(key => { const el=$("studio-"+key); state[key]=key==="motion"?el.checked:el.value; });
  }
  function sendPreview() {
    if (!frame.contentWindow) return;
    frame.contentWindow.postMessage({type:"LV_STUDIO_PREVIEW",settings:{...state}},window.location.origin);
  }
  window.addEventListener("message", event => {
    if (event.origin !== window.location.origin || event.source !== frame.contentWindow) return;
    if (event.data?.type === "LV_STUDIO_PREVIEW_READY") {
      setPreviewStatus("CONNECTED");
      sendPreview();
    } else if (event.data?.type === "LV_STUDIO_PREVIEW_APPLIED") {
      setPreviewStatus("PREVIEW UPDATED");
    } else if (event.data?.type === "LV_STUDIO_PREVIEW_ERROR") {
      setPreviewStatus("PREVIEW ERROR");
    }
  });
  function fill(value) {
    keys.forEach(key=>{const el=$("studio-"+key);if(key==="motion")el.checked=!!value[key];else el.value=value[key]??defaults[key];});
    collect();sendPreview();
  }
  frame.addEventListener("load",sendPreview);
  fill(read());
  keys.forEach(key => {
    const control = $("studio-" + key);
    const update = () => {
      collect();
      sendPreview();
      $("studio-draft-state").textContent = "UNSAVED CHANGES";
    };
    control.addEventListener("input", update);
    control.addEventListener("change", update);
  });
  $("studio-save").addEventListener("click",()=>{
    collect();
    try { localStorage.setItem(storageKey,JSON.stringify(state)); $("studio-draft-state").textContent="DRAFT SAVED · THIS DEVICE"; }
    catch { $("studio-draft-state").textContent="STORAGE UNAVAILABLE"; }
  });
  $("studio-reset").addEventListener("click",()=>{
    if(!window.confirm("Reset the Site Studio draft to its starting appearance?"))return;
    try { localStorage.removeItem(storageKey); } catch {}
    fill({...defaults}); $("studio-draft-state").textContent="LOCAL DRAFT";
  });
})();