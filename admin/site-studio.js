(() => {
 const $=id=>document.getElementById(id);
 const keys=["brand-name","accent","theme","background","card-style","layout-mode","width","motion"], contentKeys=["hero-label","collection-eyebrow","collection-title","collection-subtitle","empty-title"], visibilityKeys=["show-hero-meta","show-scroll-cue","show-archive-tab","show-footer"];
 const defaults={"brand-name":"linkvault",accent:"violet",theme:"dark",background:"aurora","card-style":"glass","layout-mode":"grid",width:"standard",motion:true,content:{"hero-label":"YOUR COLLECTION","collection-eyebrow":"THE COLLECTION","collection-title":"All your links","collection-subtitle":"Everything, exactly where you need it.","empty-title":"No matches found"},visibility:{"show-hero-meta":true,"show-scroll-cue":true,"show-archive-tab":true,"show-footer":true}};
 const storageKey="lv-site-studio-draft-v1",frame=$("studio-public-frame"),shell=$("studio-frame-shell");if(!frame||!shell)return;
 const status=$("studio-preview-status"),draftStatus=$("studio-draft-state"),restore=$("studio-restore"),undo=$("studio-undo-publish"),publish=$("studio-publish"),discard=$("studio-discard");
 let client=null,session=null,published=null,previous=null,statusMessage="";
 const clone=v=>JSON.parse(JSON.stringify(v)),normalize=v=>{v=v&&typeof v==="object"&&!Array.isArray(v)?v:{};return {...clone(defaults),...v,content:{...defaults.content,...(v.content||{})},visibility:{...defaults.visibility,...(v.visibility||{})}}};
 function collect(){const v={};keys.forEach(k=>{const el=$("studio-"+k);v[k]=k==="motion"?el.checked:el.value});v.content={};contentKeys.forEach(k=>v.content[k]=$("studio-"+k).value);v.visibility={};visibilityKeys.forEach(k=>v.visibility[k]=$("studio-"+k).checked);return normalize(v)}
 function preview(v=collect()){if(frame.contentWindow)frame.contentWindow.postMessage({type:"LV_STUDIO_PREVIEW",settings:v},location.origin)}
 function dirty(){const changed=!published||JSON.stringify(collect())!==JSON.stringify(published);if(!statusMessage)draftStatus.textContent=changed?"UNPUBLISHED CHANGES":"PUBLISHED VERSION";discard.disabled=!changed}
 function fill(v){v=normalize(v);keys.forEach(k=>{const el=$("studio-"+k);if(k==="motion")el.checked=!!v[k];else el.value=v[k]});contentKeys.forEach(k=>$("studio-"+k).value=v.content[k]);visibilityKeys.forEach(k=>$("studio-"+k).checked=!!v.visibility[k]);preview(v);dirty()}
 function readLocal(){try{const v=JSON.parse(localStorage.getItem(storageKey)||"null");return v?normalize(v):null}catch{return null}}
 document.querySelectorAll("[data-preview-size]").forEach(b=>b.addEventListener("click",()=>{shell.dataset.previewSize=b.dataset.previewSize;document.querySelectorAll("[data-preview-size]").forEach(x=>{const on=x===b;x.classList.toggle("active",on);x.setAttribute("aria-pressed",String(on))})}));
 window.addEventListener("message",e=>{if(e.origin!==location.origin||e.source!==frame.contentWindow)return;if(e.data?.type==="LV_STUDIO_PREVIEW_READY"){if(status?.lastChild)status.lastChild.textContent=" CONNECTED";preview()}else if(e.data?.type==="LV_STUDIO_PREVIEW_APPLIED"){if(status?.lastChild)status.lastChild.textContent=" PREVIEW UPDATED"}else if(e.data?.type==="LV_STUDIO_PREVIEW_ERROR"){if(status?.lastChild)status.lastChild.textContent=" PREVIEW ERROR"}});
 frame.addEventListener("load",()=>preview());
 [...keys,...contentKeys,...visibilityKeys].forEach(k=>{const el=$("studio-"+k),update=()=>{statusMessage="";preview();dirty()};el.addEventListener("input",update);el.addEventListener("change",update)});
 $("studio-save").addEventListener("click",()=>{try{localStorage.setItem(storageKey,JSON.stringify(collect()));restore.disabled=false;draftStatus.textContent="LOCAL DRAFT SAVED"}catch{draftStatus.textContent="LOCAL STORAGE UNAVAILABLE"}});
 restore.addEventListener("click",()=>{const v=readLocal();if(!v){restore.disabled=true;return}fill(v);draftStatus.textContent="LOCAL DRAFT RESTORED"});
 $("studio-reset").addEventListener("click",()=>{if(!confirm("Reset all Site Studio controls to defaults? This does not change the published site."))return;try{localStorage.removeItem(storageKey)}catch{}restore.disabled=true;fill(defaults)});
 discard.addEventListener("click",()=>{if(published&&confirm("Discard current edits and load the published version?"))fill(published)});
 async function connect(){await window.__supabaseReady;if(!window.supabase?.createClient)throw Error("Supabase client unavailable");client=window.supabase.createClient(window.LINKVAULT_SUPABASE_URL,window.LINKVAULT_SUPABASE_KEY);const s=await client.auth.getSession();if(s.error)throw s.error;session=s.data?.session;if(!session)throw Error("Sign in to publish Site Studio settings.");const a=await client.rpc("is_admin");if(a.error)throw a.error;if(a.data!==true)throw Error("This account is not authorized to publish settings.")}
 async function loadPublished(){await connect();const r=await client.from("site_settings").select("published_settings,previous_settings,updated_at").eq("id",true).maybeSingle();if(r.error)throw r.error;published=normalize(r.data?.published_settings||defaults);previous=r.data?.previous_settings?normalize(r.data.previous_settings):null;undo.disabled=!previous;fill(published);draftStatus.textContent=r.data?.updated_at?"PUBLISHED · "+new Date(r.data.updated_at).toLocaleString():"DEFAULTS · NOT PUBLISHED"}
 publish.addEventListener("click",async()=>{
  if(!confirm("Publish these settings to the public Link Vault? Visitors will see the changes immediately."))return;
  publish.disabled=true;undo.disabled=true;statusMessage="PUBLISHING…";draftStatus.textContent=statusMessage;
  try{
   if(!client||!session)await connect();
   const next=collect();
   const r=await client.from("site_settings").upsert({id:true,published_settings:next,previous_settings:published||defaults,updated_at:new Date().toISOString(),updated_by:session.user.id},{onConflict:"id"}).select("id").single();
   if(r.error)throw r.error;
   if(!r.data?.id)throw Error("The publish could not be verified. No success was reported.");
   previous=clone(published||defaults);published=clone(next);
   try{localStorage.removeItem(storageKey)}catch{}
   restore.disabled=true;statusMessage="PUBLISHED SUCCESSFULLY";draftStatus.textContent=statusMessage;dirty();
  }catch(e){statusMessage="PUBLISH FAILED";draftStatus.textContent=statusMessage;alert("Publish failed: "+(e.message||"Unexpected error"))}
  finally{publish.disabled=false;undo.disabled=!previous;dirty()}
 });
 undo.addEventListener("click",async()=>{
  if(!previous||!confirm("Restore the previous published version? This changes the public site immediately."))return;
  undo.disabled=true;publish.disabled=true;statusMessage="RESTORING PREVIOUS VERSION…";draftStatus.textContent=statusMessage;
  try{
   if(!client||!session)await connect();
   const target=clone(previous);
   const r=await client.from("site_settings").update({published_settings:target,previous_settings:null,updated_at:new Date().toISOString(),updated_by:session.user.id}).eq("id",true).select("id").single();
   if(r.error)throw r.error;
   if(!r.data?.id)throw Error("The rollback could not be verified.");
   published=target;previous=null;fill(published);statusMessage="PREVIOUS VERSION RESTORED";draftStatus.textContent=statusMessage;
  }catch(e){undo.disabled=false;statusMessage="ROLLBACK FAILED";draftStatus.textContent=statusMessage;alert("Rollback failed: "+(e.message||"Unexpected error"))}
  finally{publish.disabled=false;undo.disabled=!previous;dirty()}
 });
 const local=readLocal();fill(local||defaults);restore.disabled=!local;draftStatus.textContent=local?"LOCAL DRAFT READY":"CONNECTING TO PUBLISHED SITE…";
 loadPublished().then(()=>{if(local){fill(local);draftStatus.textContent="LOCAL DRAFT · NOT PUBLISHED"}}).catch(e=>{publish.disabled=true;undo.disabled=true;draftStatus.textContent="PUBLISHING NOT READY";publish.title=e.message||"Publishing unavailable";console.warn("Site Studio publish initialization failed.",e)});
})();