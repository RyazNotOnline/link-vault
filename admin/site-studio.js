(() => {
  const $ = (id) => document.getElementById(id);
  const keys = ["brand-name","tagline","accent","theme","background","card-style","layout-mode","width","motion"];
  const defaults = {"brand-name":"linkvault",tagline:"Everything, exactly where you need it.",accent:"violet",theme:"dark",background:"aurora","card-style":"glass","layout-mode":"grid",width:"standard",motion:true};
  const storageKey = "lv-site-studio-draft-v1";
  const frame = $("studio-public-frame");
  if (!frame) return;
  const state = {};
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
  function fill(value) {
    keys.forEach(key=>{const el=$("studio-"+key);if(key==="motion")el.checked=!!value[key];else el.value=value[key]??defaults[key];});
    collect();sendPreview();
  }
  frame.addEventListener("load",sendPreview);
  fill(read());
  keys.forEach(key=>$("studio-"+key).addEventListener("input",()=>{
    collect();sendPreview();$("studio-draft-state").textContent="UNSAVED CHANGES";
  }));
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