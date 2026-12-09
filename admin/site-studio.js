(() => {
  const $ = (id) => document.getElementById(id);
  const keys = ["brand-name","tagline","accent","background","card-style","layout-mode","motion"];
  const defaults = {"brand-name":"linkvault",tagline:"A collection worth keeping.",accent:"violet",background:"aurora","card-style":"glass","layout-mode":"grid",motion:true};
  const storageKey = "lv-site-studio-draft-v1";
  const preview = $("studio-preview");
  if (!preview) return;
  const state = {};
  function read() {
    try { return {...defaults,...JSON.parse(localStorage.getItem(storageKey)||"{}")}; }
    catch { return {...defaults}; }
  }
  function collect() {
    keys.forEach(key => { const el=$("studio-"+key); state[key]=key==="motion"?el.checked:el.value; });
  }
  function paint() {
    $("studio-preview-brand").textContent=state["brand-name"]||"linkvault";
    $("studio-preview-tagline").textContent=state.tagline||"A collection worth keeping.";
    $("studio-preview-layout").textContent=(state["layout-mode"]||"grid").toUpperCase()+" VIEW";
    preview.dataset.background=state.background;
    preview.dataset.cardStyle=state["card-style"];
    preview.dataset.accent=state.accent;
    preview.dataset.layout=state["layout-mode"];
    preview.dataset.motion=state.motion?"on":"off";
  }
  function fill(value) {
    keys.forEach(key=>{const el=$("studio-"+key);if(key==="motion")el.checked=!!value[key];else el.value=value[key]??defaults[key];});
    collect();paint();
  }
  fill(read());
  keys.forEach(key=>$("studio-"+key).addEventListener("input",()=>{collect();paint();$("studio-draft-state").textContent="UNSAVED CHANGES";}));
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