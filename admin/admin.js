(() => {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const loginView = $("#login-view");
  const dashboardView = $("#dashboard-view");
  const loginForm = $("#login-form");
  const loginMessage = $("#login-message");
  const form = $("#link-form");
  const formMessage = $("#form-message");
  const list = $("#links-list");
  const historyList = $("#history-list");
  const analyticsSummary = $("#analytics-summary");
  const archiveList = $("#archive-list");
  let archivedLinks = [];

  const deleteDialog = $("#delete-dialog");
  let client;
  let currentLinks = [];
  let formBaseline = "";
  const stagingPreview = location.hostname.endsWith(".vercel.app");

  function message(node, text, type = "") {
    node.textContent = text;
    node.className = "message" + (type ? " " + type : "");
  }
  function renderRarity(node, value, baseClass) {
    const tier = Number(value);
    const names = {1:"Common",2:"Rare",3:"Epic",4:"Legendary",5:"Mythic",6:"Secret"};
    node.replaceChildren();
    node.className = baseClass;
    if (!Number.isInteger(tier) || tier < 1 || tier > 6) {
      node.hidden = true;
      node.removeAttribute("data-tier");
      node.removeAttribute("aria-label");
      return;
    }
    node.hidden = false;
    node.classList.add("rarity-display", "rarity-tier-" + tier);
    node.dataset.tier = String(tier);
    const stars = document.createElement("span");
    stars.className = "rarity-stars";
    for (let i = 0; i < tier; i++) {
      const star = document.createElement("span");
      star.className = "rarity-star";
      star.textContent = "★";
      stars.append(star);
    }
    node.append(stars);
    node.setAttribute("aria-label", names[tier] + " · " + tier + (tier === 1 ? " star" : " stars"));
  }

  function applyRarityCardStyle(card, value) {
    card.classList.remove("rarity-card-tier-4", "rarity-card-tier-5", "rarity-card-tier-6");
    const tier = Number(value);
    if (Number.isInteger(tier) && tier >= 4 && tier <= 6) {
      card.classList.add("rarity-card-tier-" + tier);
      card.dataset.rarityTier = String(tier);
    } else {
      delete card.dataset.rarityTier;
    }
  }

  function setView(isAdmin) {
    loginView.hidden = isAdmin;
    dashboardView.hidden = !isAdmin;
  }
  function identityLetter(name) {
    const first = Array.from(String(name || "Link").trim())[0] || "L";
    const normalized = first.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    return /^[A-Z]$/.test(normalized) ? normalized : "•";
  }
  function identityClass(name) {
    const letter = identityLetter(name);
    return /^[A-Z]$/.test(letter) ? "identity-" + letter.toLowerCase() : "identity-other";
  }
  function renderIdentityPreview(node, title) {
    node.replaceChildren();
    node.classList.remove("identity-other", ...Array.from({length:26}, (_,i) => "identity-" + String.fromCharCode(97+i)));
    node.classList.add("identity-letter", identityClass(title));
    node.textContent = identityLetter(title);
  }
  function syncIdentityPreview() {
    renderIdentityPreview($("#icon-preview"), $("#link-title").value);
  }
  function resetForm() {
    form.reset();
    $("#link-id").value = "";
    syncIdentityPreview();
    $("#link-order").value = "0";
    $("#link-rating").value = "";
    $("#link-active").checked = true;
    $("#form-heading").textContent = "Add a link";
    $("#workspace-title").textContent = "Add a link";
    $("#save-button").textContent = "Save link ↗";
    $("#cancel-edit").hidden = true;
    message(formMessage, "");
    formBaseline = formSnapshot();
    updateUnsavedState();
    updateLivePreview();
  }
  function renderIdentityPreviewForNode(node, value, destination, title) {
    renderIdentityPreview(node, title);
  }
  const selectedLinkIds = new Set();
  let linkView = localStorage.getItem("lv-admin-link-view") || "list";
  if (!["list","grid","compact"].includes(linkView)) linkView = "list";
  function filteredLinks() {
    const query = ($("#link-search")?.value || "").trim().toLowerCase();
    const rating = $("#rating-filter")?.value || "all";
    const status = $("#status-filter")?.value || "all";
    const sort = $("#link-sort")?.value || "default";
    let items = currentLinks.filter(link => {
      const text = [link.title,link.url,link.description].join(" ").toLowerCase();
      const queryMatch = !query || text.includes(query);
      const ratingMatch = rating === "all" || (rating === "unrated" ? link.rating == null : Number(link.rating) === Number(rating));
      const statusMatch = status === "all" || (status === "published" ? Boolean(link.is_active) : status === "hidden" ? !link.is_active : Boolean(link.featured));
      return queryMatch && ratingMatch && statusMatch;
    });
    if (sort === "title-asc") items.sort((a,b)=>(a.title||"").localeCompare(b.title||""));
    if (sort === "title-desc") items.sort((a,b)=>(b.title||"").localeCompare(a.title||""));
    if (sort === "rating-desc") items.sort((a,b)=>(b.rating||0)-(a.rating||0));
    if (sort === "recent") items.sort((a,b)=>new Date(b.updated_at||b.created_at||0)-new Date(a.updated_at||a.created_at||0));
    if (sort === "oldest") items.sort((a,b)=>new Date(a.created_at||0)-new Date(b.created_at||0));
    return items;
  }
  function updateBulkBar() {
    const bar = $("#bulk-toolbar");
    const count = selectedLinkIds.size;
    if (!bar) return;
    bar.hidden = count === 0;
    $("#selected-count").textContent = count + " selected";
    $("#select-visible").textContent = filteredLinks().length && filteredLinks().every(link=>selectedLinkIds.has(String(link.id))) ? "Clear visible" : "Select visible";
  }
  function renderLinks() {
    list.replaceChildren();
    const items = filteredLinks();
    list.classList.remove("view-list","view-grid","view-compact");
    list.classList.add("view-" + linkView);
    $$(".view-switch").forEach(button => {
      const active = button.dataset.viewMode === linkView;
      button.classList.toggle("active",active);
      button.setAttribute("aria-pressed",String(active));
    });
    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "muted empty-links";
      empty.textContent = currentLinks.length ? "No links match these filters." : "No links yet. Add your first one using the editor.";
      list.append(empty);
    }
    items.forEach(link => {
      const row = document.createElement("article");
      row.className = "link-row";
      row.dataset.rating = link.rating == null ? "" : String(link.rating);
      row.dataset.id = String(link.id);
      const selectWrap = document.createElement("label");
      selectWrap.className = "link-select";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selectedLinkIds.has(String(link.id));
      checkbox.setAttribute("aria-label","Select " + (link.title || "link"));
      checkbox.addEventListener("change",()=>{if(checkbox.checked)selectedLinkIds.add(String(link.id));else selectedLinkIds.delete(String(link.id));updateBulkBar();});
      selectWrap.append(checkbox);
      const icon = document.createElement("span");
      icon.className = "link-icon";
      renderIdentityPreviewForNode(icon, link.icon, link.url, link.title);
      const meta = document.createElement("div");
      meta.className = "link-meta";
      const title = document.createElement("strong");
      title.textContent = link.title || "";
      const url = document.createElement("small");
      url.textContent = link.url || "";
      const description = document.createElement("small");
      description.className = "link-description";
      description.textContent = link.description || "";
      const status = document.createElement("span");
      status.className = "status" + (link.is_active ? "" : " hidden");
      status.textContent = link.is_active ? "Published" : "Hidden";
      const rating = document.createElement("span");
      if (link.rating == null) {
        rating.className = "link-rating";
        rating.textContent = "Unrated";
      } else {
        renderRarity(rating, link.rating, "link-rating");
      }
      meta.append(title,url,description,status,rating);
      const actions = document.createElement("div");
      actions.className = "row-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = "Edit";
      edit.addEventListener("click", () => fillForm(link));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "delete-button";
      remove.textContent = "Archive";
      remove.addEventListener("click", () => deleteLink(link));
      actions.append(edit, remove);
      row.append(selectWrap,icon,meta,actions);
      list.append(row);
    });
    const all = $("#select-all-links");
    if (all) all.checked = items.length > 0 && items.every(link=>selectedLinkIds.has(String(link.id)));
    $("#total-count").textContent = currentLinks.length;
    $("#published-count").textContent = currentLinks.filter(x => x.is_active).length;
    $("#hidden-count").textContent = currentLinks.filter(x => !x.is_active).length;
    updateBulkBar();
  }
  function historySummary(entry) {
    const snapshot = entry.new_data || entry.old_data || {};
    return snapshot.title || snapshot.url || "Untitled link";
  }
  function renderHistory(entries) {
    historyList.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No changes recorded yet. New additions, edits, and deletions will appear here.";
      historyList.append(empty);
      return;
    }
    entries.forEach(entry => {
      const row = document.createElement("article");
      row.className = "history-row";
      const main = document.createElement("div");
      main.className = "history-main";
      const heading = document.createElement("div");
      heading.className = "history-heading";
      const action = document.createElement("span");
      action.className = "history-action " + entry.action;
      action.textContent = entry.action;
      const title = document.createElement("strong");
      title.textContent = historySummary(entry);
      heading.append(action, title);
      const detail = document.createElement("p");
      detail.className = "history-detail";
      const before = entry.old_data;
      const after = entry.new_data;
      if (entry.action === "edited" && before && after) {
        const changed = ["title", "url", "description", "icon", "rating", "featured", "sort_order", "is_active"]
          .filter(key => before[key] !== after[key]);
        detail.textContent = changed.length ? "Updated: " + changed.join(", ").replaceAll("_", " ") : "Link details updated";
      } else if (entry.action === "deleted") {
        detail.textContent = "Removed from the collection";
      } else {
        detail.textContent = "Added to the collection";
      }
      const time = document.createElement("time");
      time.className = "history-time";
      const date = new Date(entry.changed_at);
      if (Number.isNaN(date.getTime())) {
        time.textContent = "Date unavailable";
      } else {
        time.dateTime = date.toISOString();
        time.textContent = date.toLocaleString(undefined, {dateStyle:"medium",timeStyle:"short"});
      }
      main.append(heading, detail);
      row.append(main, time);
      historyList.append(row);
    });
  }

  function formSnapshot() {
    return JSON.stringify({title:$("#link-title").value,url:$("#link-url").value,description:$("#link-description").value,order:$("#link-order").value,rating:$("#link-rating").value,featured:$("#link-featured").checked,active:$("#link-active").checked});
  }
  function updateUnsavedState() {
    const dirty = Boolean(formBaseline) && formSnapshot() !== formBaseline;
    const indicator = $("#unsaved-indicator");
    if (indicator) indicator.hidden = !dirty;
    return dirty;
  }
  function updateLivePreview() {
    const title = $("#link-title").value.trim() || "Your link name";
    const description = $("#link-description").value.trim() || "A short description will appear here.";
    const rawUrl = $("#link-url").value.trim();
    let domain = "example.com", fullUrl = "https://example.com";
    try { const parsed = new URL(rawUrl); domain = parsed.hostname.replace(/^www\./,""); fullUrl = parsed.href; } catch {}
    const rating = $("#link-rating").value;
    ["preview-identity","detail-preview-identity"].forEach(id => renderIdentityPreview($("#"+id),title));
    $("#preview-title").textContent = title;
    $("#detail-preview-title").textContent = title;
    $("#preview-description").textContent = description;
    $("#detail-preview-description").textContent = description;
    $("#preview-domain").textContent = domain;
    $("#detail-preview-domain").textContent = fullUrl;
    $("#preview-featured").hidden = !$("#link-featured").checked;
    $("#detail-preview-featured").hidden = !$("#link-featured").checked;
    renderRarity($("#preview-rating"), rating, "preview-rating");
    renderRarity($("#detail-preview-rating"), rating, "detail-preview-rating");
    applyRarityCardStyle($("#public-preview-card"), rating);
    applyRarityCardStyle($("#public-preview-detail"), rating);
  }
  function fillForm(link) {
    $("#link-id").value = link.id;
    $("#link-title").value = link.title || "";
    $("#link-url").value = link.url || "";
    $("#link-description").value = link.description || "";
    syncIdentityPreview();
    $("#link-order").value = link.sort_order ?? 0;
    $("#link-rating").value = link.rating == null ? "" : String(link.rating);
    $("#link-featured").checked = Boolean(link.featured);
    $("#link-active").checked = Boolean(link.is_active);
    $("#form-heading").textContent = "Edit link";
    $("#workspace-title").textContent = "Edit link";
    $("#save-button").textContent = "Update link ↗";
    $("#cancel-edit").hidden = false;
    message(formMessage, "Editing " + (link.title || "link"));
    formBaseline = formSnapshot();
    updateUnsavedState();
    updateLivePreview();
    window.LVAdminNavigate?.("add",{preserveForm:true});
    $("#link-title").focus({preventScroll:true});
  }
  function confirmDelete(link) {
    $("#delete-link-name").textContent = link.title || "this link";
    return new Promise(resolve => {
      const handleClose = () => resolve(deleteDialog.returnValue === "delete");
      deleteDialog.addEventListener("close", handleClose, {once:true});
      try {
        deleteDialog.showModal();
      } catch (error) {
        deleteDialog.removeEventListener("close", handleClose);
        message($("#dashboard-message"), "Couldn't open the delete confirmation: " + error.message, "error");
        resolve(false);
      }
    });
  }
  function renderArchive() {
    const query = ($("#archive-search")?.value || "").trim().toLowerCase();
    const items = archivedLinks.filter(item => [item.title,item.url,item.description].join(" ").toLowerCase().includes(query));
    archiveList.replaceChildren();
    $("#archive-count").textContent = items.length + (items.length === 1 ? " archived link" : " archived links");
    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "muted empty-links";
      empty.textContent = archivedLinks.length ? "No archived links match your search." : "Nothing has been archived yet.";
      archiveList.append(empty);
      return;
    }
    items.forEach(item => {
      const row = document.createElement("article");
      row.className = "archive-row";
      const copy = document.createElement("div");
      copy.className = "archive-copy";
      const title = document.createElement("strong");
      title.textContent = item.title || "Untitled link";
      const url = document.createElement("a");
      url.href = item.url;
      url.target = "_blank";
      url.rel = "noopener noreferrer";
      url.textContent = item.url;
      const description = document.createElement("p");
      description.className = "muted";
      description.textContent = item.description || "No description";
      copy.append(title,url,description);
      const meta = document.createElement("time");
      meta.className = "archive-time";
      const removed = new Date(item.removed_at);
      meta.textContent = Number.isNaN(removed.getTime()) ? "Date unavailable" : "Archived " + removed.toLocaleDateString(undefined,{dateStyle:"medium"});
      row.append(copy,meta);
      archiveList.append(row);
    });
  }
  async function loadArchive() {
    archiveList.replaceChildren();
    const loading = document.createElement("p");
    loading.className = "muted";
    loading.textContent = "Loading archive…";
    archiveList.append(loading);
    try {
      const {data,error} = await client.from("link_archive")
        .select("id,title,description,url,rating,removed_at")
        .order("removed_at",{ascending:false})
        .limit(500);
      if (error) throw error;
      archivedLinks = data || [];
      renderArchive();
      return true;
    } catch (error) {
      archiveList.replaceChildren();
      const warning = document.createElement("p");
      warning.className = "message error";
      warning.textContent = "Archive couldn't load: " + (error?.message || "Check archive table access.");
      archiveList.append(warning);
      $("#archive-count").textContent = "Unavailable";
      return false;
    }
  }

  let historyEntries = [];
  function filteredHistory() {
    const query = ($("#history-search")?.value || "").trim().toLowerCase();
    const action = $("#history-action-filter")?.value || "all";
    const period = $("#history-period-filter")?.value || "30";
    const cutoff = period === "all" ? null : Date.now() - Number(period) * 24 * 60 * 60 * 1000;
    return historyEntries.filter(entry => {
      if (action !== "all" && entry.action !== action) return false;
      if (cutoff && new Date(entry.changed_at).getTime() < cutoff) return false;
      if (!query) return true;
      const before = entry.old_data || {};
      const after = entry.new_data || {};
      const changed = ["title","url","description","icon","rating","featured","sort_order","is_active"]
        .filter(key => before[key] !== after[key]).join(" ");
      return [historySummary(entry), before.title, before.url, after.title, after.url, changed, entry.action]
        .filter(Boolean).join(" ").toLowerCase().includes(query);
    });
  }
  function refreshHistoryView() {
    const entries = filteredHistory();
    const count = $("#history-count");
    if (count) count.textContent = entries.length.toLocaleString() + " matching changes";
    renderHistory(entries);
  }
  async function loadHistory() {
    historyList.replaceChildren();
    const loading = document.createElement("p");
    loading.className = "muted";
    loading.textContent = "Loading history…";
    historyList.append(loading);
    try {
      const period = $("#history-period-filter")?.value || "30";
      let request = client.from("link_history")
        .select("id,link_id,action,changed_at,old_data,new_data")
        .order("changed_at",{ascending:false})
        .order("id",{ascending:false})
        .limit(200);
      if (period !== "all") {
        const since = new Date(Date.now() - Number(period) * 24 * 60 * 60 * 1000).toISOString();
        request = request.gte("changed_at", since);
      }
      const {data,error} = await request;
      if (error) throw error;
      historyEntries = data || [];
      refreshHistoryView();
      return true;
    } catch (error) {
      historyList.replaceChildren();
      const warning = document.createElement("p");
      warning.className = "message error";
      warning.textContent = "History couldn't load: " + (error?.message || "Check link-history table access, then refresh.");
      historyList.append(warning);
      if ($("#history-count")) $("#history-count").textContent = "Unavailable";
      return false;
    }
  }
  async function loadAnalytics() {
    const period = $("#analytics-period")?.value || "30";
    const days = period === "all" ? null : Number(period);
    try {
      const query = client.from("link_click_analytics").select("link_id,link_title,click_date,clicks").order("click_date",{ascending:false}).limit(5000);
      if (days) { const since = new Date(Date.now() - days * 86400000).toISOString().slice(0,10); query.gte("click_date",since); }
      const {data,error} = await query; if (error) throw error;
      const [{data:archiveRows,error:archiveError},{data:hiddenRows,error:hiddenError}] = await Promise.all([
        client.from("link_archive").select("id"),
        client.from("links").select("id").eq("is_active",false)
      ]);
      if (archiveError) throw archiveError;
      if (hiddenError) throw hiddenError;
      const retiredIds = new Set([...(archiveRows||[]),...(hiddenRows||[])].map(item=>String(item.id)));
      const rows=data||[], totals=new Map(), daily=new Map(); let totalClicks=0;
      for (const item of rows) { const clicks=Number(item.clicks)||0; const current=totals.get(item.link_id)||{id:item.link_id,title:item.link_title||"Untitled link",clicks:0}; current.clicks+=clicks; totals.set(item.link_id,current); daily.set(item.click_date,(daily.get(item.click_date)||0)+clicks); totalClicks+=clicks; }
      analyticsSummary.replaceChildren();
      const metrics=document.createElement("div"); metrics.className="analytics-metrics";
      [["TOTAL OPENS",totalClicks.toLocaleString()],["LINKS OPENED",String(totals.size)],["DAYS WITH ACTIVITY",String(daily.size)]].forEach(([label,value])=>{const card=document.createElement("article");card.className="analytics-metric";const small=document.createElement("small");small.textContent=label;const strong=document.createElement("strong");strong.textContent=value;card.append(small,strong);metrics.append(card);});
      analyticsSummary.append(metrics);
      const section=document.createElement("div");section.className="analytics-section-heading";const title=document.createElement("h2");title.textContent="Daily activity";const meta=document.createElement("span");meta.textContent=period==="all"?"Latest 30 days · all-time totals":"Last "+period+" days";section.append(title,meta);analyticsSummary.append(section);
      const trend=document.createElement("div");trend.className="analytics-trend";const span=days||30;trend.style.gridTemplateColumns="repeat("+span+",minmax(0,1fr))";const dates=[];
      for(let offset=span-1;offset>=0;offset--){const date=new Date();date.setHours(0,0,0,0);date.setDate(date.getDate()-offset);const key=date.toISOString().slice(0,10);dates.push([key,daily.get(key)||0]);}
      const max=Math.max(1,...dates.map(pair=>pair[1]));
      dates.forEach(([date,value],index)=>{const item=document.createElement("div");item.className="analytics-day";const bar=document.createElement("div");bar.className="analytics-bar-wrap";const fill=document.createElement("span");fill.className="analytics-bar";fill.style.height=Math.max(value?4:1,Math.round(value/max*100))+"%";fill.title=date+": "+value.toLocaleString()+" opens";bar.append(fill);item.append(bar);if(index%Math.max(1,Math.ceil(dates.length/7))===0||index===dates.length-1){const label=document.createElement("small");label.textContent=date.slice(5);item.append(label);}trend.append(item);});
      if(!totalClicks){const empty=document.createElement("p");empty.className="muted analytics-empty";empty.textContent="No link opens recorded in this period yet. Activity will appear as visitors open links.";trend.replaceChildren(empty);}
      analyticsSummary.append(trend);
      const topSection=document.createElement("div");topSection.className="analytics-section-heading";const topTitle=document.createElement("h2");topTitle.textContent="Most opened links";const topMeta=document.createElement("span");topMeta.textContent="Top 10";topSection.append(topTitle,topMeta);analyticsSummary.append(topSection);
      const ranked=[...totals.values()].sort((a,b)=>b.clicks-a.clicks).slice(0,10);
      if(!ranked.length){const empty=document.createElement("p");empty.className="muted";empty.textContent="No link opens recorded yet.";analyticsSummary.append(empty);}else{const list=document.createElement("div");list.className="analytics-list";ranked.forEach((item,index)=>{const row=document.createElement("div");row.className="analytics-row";const name=document.createElement("strong");name.textContent=(index+1)+". "+item.title;if(retiredIds.has(String(item.id))){const retired=document.createElement("span");retired.className="analytics-retired-label";retired.textContent="RETIRED";name.append(" ",retired);}const count=document.createElement("span");count.textContent=item.clicks.toLocaleString();row.append(name,count);list.append(row);});analyticsSummary.append(list);}
      if(period==="all"&&rows.length>=5000){const note=document.createElement("p");note.className="muted analytics-limit-note";note.textContent="Showing the latest 5,000 daily records. Narrow the date range for a complete recent-period view.";analyticsSummary.append(note);}
      return true;
    } catch(error) { analyticsSummary.replaceChildren();const warning=document.createElement("p");warning.className="message error";warning.textContent="Analytics couldn\u2019t load: "+(error?.message||"Check click-analytics table access, then refresh.");analyticsSummary.append(warning);return false; }
  }
  async function loadLinks() {
    message($("#dashboard-message"), "Refreshing collection…");
    try {
      const {data,error} = await client.from("links").select("*").order("sort_order",{ascending:true}).order("created_at",{ascending:false});
      if (error) throw error;
      currentLinks = data || [];
      const liveIds = new Set(currentLinks.map(link=>String(link.id)));
      for (const id of selectedLinkIds) if (!liveIds.has(id)) selectedLinkIds.delete(id);
      renderLinks();
      const count = $("#link-result-count");
      if (count) count.textContent = currentLinks.length + " links · " + filteredLinks().length + " shown";
      await loadHistory();
      await loadAnalytics();

      message($("#dashboard-message"), "Collection is up to date.", "success");
      return true;
    } catch (error) {
      message($("#dashboard-message"), "Couldn't load links: " + (error?.message || "Unexpected error"), "error");
      return false;
    }
  }
  async function deleteLink(link) {
    if (stagingPreview) { message($("#dashboard-message"), "Staging preview is read-only. No collection changes can be made here.", "error"); return; }
    try {
      if (!await confirmDelete(link)) return;
      const {error} = await client.from("links").delete().eq("id",link.id);
      if (error) throw error;
      if ($("#link-id").value === String(link.id)) resetForm();
      const refreshed = await loadLinks();
      if (refreshed) message($("#dashboard-message"), "Link deleted.", "success");
    } catch (error) {
      message($("#dashboard-message"), "Delete failed: " + (error?.message || "Unexpected error"), "error");
    }
  }
  async function verifyAdmin(session) {
    if (!session) { setView(false); return; }
    try {
      const {data,error} = await client.rpc("is_admin");
      if (error) throw error;
      if (data !== true) {
        try { await client.auth.signOut(); } catch {}
        setView(false);
        message(loginMessage, "This account isn't authorized for the admin dashboard.", "error");
        return;
      }
      setView(true);
      await loadLinks();
    } catch (error) {
      try { await client.auth.signOut(); } catch {}
      setView(false);
      message(loginMessage, "Couldn't verify admin access: " + (error?.message || "Unexpected error"), "error");
    }
  }

  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    const button = loginForm.querySelector('button[type="submit"]');
    button.disabled = true;
    message(loginMessage, "Signing in…");
    try {
      if (!client?.auth) throw new Error("Sign-in is not ready yet. Refresh the page; if this continues, admin initialization failed before Supabase became available.");
      const {data,error} = await client.auth.signInWithPassword({
        email:$("#email").value.trim(),
        password:$("#password").value
      });
      if (error) throw error;
      await verifyAdmin(data.session);
    } catch (error) {
      message(loginMessage, error?.message || "Sign-in failed. Please try again.", "error");
    } finally {
      // Keep the control usable so an initialization problem can be retried
      // and surfaced by the submit handler instead of trapping the user.
      button.disabled = false;
    }
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (stagingPreview) { message(formMessage, "Staging preview is read-only. Save and publish are disabled to protect the live collection.", "error"); return; }
    const id = $("#link-id").value;
    const destination = $("#link-url").value.trim();
    let parsedDestination;
    try {
      parsedDestination = new URL(destination);
    } catch {
      message(formMessage, "Enter a valid destination URL.", "error");
      return;
    }
    if (!["http:", "https:"].includes(parsedDestination.protocol)) {
      message(formMessage, "Links must use http:// or https://.", "error");
      return;
    }
    const payload = {
      title:$("#link-title").value.trim(),
      url:parsedDestination.href,
      description:$("#link-description").value.trim(),
      icon:(Array.from($("#link-title").value.trim())[0] || "L").toLocaleUpperCase(),
      rating:$("#link-rating").value ? Number($("#link-rating").value) : null,
      sort_order:Number.parseInt($("#link-order").value,10) || 0,
      featured:$("#link-featured").checked,
      is_active:$("#link-active").checked,
      updated_at:new Date().toISOString()
    };
    const button = $("#save-button");
    const draftButton = $("#save-draft");
    button.disabled = true;
    if (draftButton) draftButton.disabled = true;
    message(formMessage,id ? "Updating link…" : "Adding link…");
    try {
      const result = id
        ? await client.from("links").update(payload).eq("id",id)
        : await client.from("links").insert(payload);
      if (result.error) throw result.error;
      resetForm();
      await loadLinks();
      message(formMessage,id ? "Link updated." : "Link added.","success");
      window.LVAdminNavigate?.("links",{preserveForm:true});
    } catch (error) {
      message(formMessage,"Save failed: " + (error?.message || "Unexpected error"),"error");
    } finally {
      button.disabled = false;
      if (draftButton) draftButton.disabled = false;
    }
  });

  $("#link-search").addEventListener("input",()=>{renderLinks();$("#link-result-count").textContent=currentLinks.length+" links · "+filteredLinks().length+" shown";});
  ["rating-filter","status-filter","link-sort"].forEach(id=>$("#"+id).addEventListener("change",()=>{renderLinks();$("#link-result-count").textContent=currentLinks.length+" links · "+filteredLinks().length+" shown";}));
  $$(".view-switch").forEach(button=>button.addEventListener("click",()=>{
    linkView=button.dataset.viewMode;
    localStorage.setItem("lv-admin-link-view",linkView);
    renderLinks();
  }));
  $("#select-all-links").addEventListener("change",event=>{
    const visible=filteredLinks();
    visible.forEach(link=>{if(event.target.checked)selectedLinkIds.add(String(link.id));else selectedLinkIds.delete(String(link.id));});
    renderLinks();
  });
  $("#select-visible").addEventListener("click",()=>{
    const visible=filteredLinks();
    const allSelected=visible.length>0&&visible.every(link=>selectedLinkIds.has(String(link.id)));
    visible.forEach(link=>{if(allSelected)selectedLinkIds.delete(String(link.id));else selectedLinkIds.add(String(link.id));});
    renderLinks();
  });
  $("#bulk-clear").addEventListener("click",()=>{selectedLinkIds.clear();renderLinks();});
  $("#bulk-action").addEventListener("change",event=>{$("#bulk-apply").disabled=!event.target.value||selectedLinkIds.size===0;});
  $("#bulk-apply").addEventListener("click",async()=>{
    if (stagingPreview) { message($("#dashboard-message"), "Staging preview is read-only. Bulk changes are disabled.", "error"); return; }
    const action=$("#bulk-action").value;
    const ids=[...selectedLinkIds];
    if(!action||!ids.length)return;
    const names=currentLinks.filter(link=>ids.includes(String(link.id))).map(link=>link.title||"Untitled link");
    const label={feature:"feature",unfeature:"remove featured status from",publish:"publish",hide:"hide",archive:"archive"}[action];
    if(!window.confirm("Apply this action to "+ids.length+" selected links?\n\n"+label+":\n"+names.slice(0,8).join("\n")+(names.length>8?"\n…and "+(names.length-8)+" more":"")+(action==="archive"?"\n\nArchived links are copied to the public archive and removed from the active collection.":"")))return;
    const button=$("#bulk-apply");
    button.disabled=true;
    button.textContent="Applying…";
    try{
      let result;
      if(action==="archive") result=await client.from("links").delete().in("id",ids);
      else {
        const payload=action==="feature"?{featured:true}:action==="unfeature"?{featured:false}:action==="publish"?{is_active:true}:{is_active:false};
        result=await client.from("links").update({...payload,updated_at:new Date().toISOString()}).in("id",ids);
      }
      if(result.error)throw result.error;
      selectedLinkIds.clear();
      $("#bulk-action").value="";
      const refreshed=await loadLinks();
      if(refreshed)message($("#dashboard-message"),ids.length+" links updated.", "success");
    }catch(error){
      message($("#dashboard-message"),"Bulk action failed: "+(error?.message||"Unexpected error"),"error");
    }finally{
      button.textContent="Apply";
      button.disabled=!$("#bulk-action").value||selectedLinkIds.size===0;
    }
  });

  $("#save-draft").addEventListener("click",()=>{ $("#link-active").checked=false; form.requestSubmit(); });
  $("#save-button").addEventListener("click",()=>{ $("#link-active").checked=true; });
  ["input","change"].forEach(type=>form.addEventListener(type,()=>{updateUnsavedState();updateLivePreview();}));
  $$("[data-preview-mode]").forEach(button=>button.addEventListener("click",()=>{
    const detail=button.dataset.previewMode==="detail";
    $("#public-preview-card").hidden=detail;
    $("#public-preview-detail").hidden=!detail;
    $$("[data-preview-mode]").forEach(item=>{const active=item===button;item.classList.toggle("active",active);item.setAttribute("aria-pressed",String(active));});
  }));
  window.LVAdminFormDirty = updateUnsavedState;
  window.LVAdminResetForm = resetForm;
  window.addEventListener("beforeunload",event=>{if(updateUnsavedState()){event.preventDefault();event.returnValue="";}});
  $("#link-title").addEventListener("input",syncIdentityPreview);
  $("#cancel-edit").addEventListener("click",()=>{if(updateUnsavedState()&&!window.confirm("Discard your unsaved changes?"))return;resetForm();window.LVAdminNavigate?.("links",{preserveForm:true});});
  $("#refresh-button").addEventListener("click",loadLinks);
  $("#history-refresh").addEventListener("click",loadHistory);
  $("#history-search").addEventListener("input",refreshHistoryView);
  $("#history-action-filter").addEventListener("change",refreshHistoryView);
  $("#history-period-filter").addEventListener("change",loadHistory);
  $("#archive-refresh").addEventListener("click",loadArchive);
  document.addEventListener("lv:pagechange",event=>{if(event.detail?.page==="archive")loadArchive();});
  $("#archive-search").addEventListener("input",renderArchive);
  $("#analytics-refresh").addEventListener("click",loadAnalytics);
  $("#analytics-period").addEventListener("change",loadAnalytics);

  $("#signout-button").addEventListener("click",async () => {
    const button = $("#signout-button");
    button.disabled = true;
    try {
      const {error} = await client.auth.signOut();
      if (error) throw error;
      currentLinks = [];
      renderLinks();
      historyEntries = [];
      renderHistory([]);
      if ($("#history-count")) $("#history-count").textContent = "Signed out";
      archivedLinks = [];
      archiveList.replaceChildren();
      analyticsSummary.replaceChildren();

      setView(false);
      message(loginMessage,"Signed out.","success");
    } catch (error) {
      message($("#dashboard-message"),"Sign-out failed: " + (error?.message || "Unexpected error"),"error");
    } finally {
      button.disabled = false;
    }
  });

  function ensureSupabaseLibrary() {
    // The SDK is served locally before this script. Auth must not depend on
    // a runtime import from a third-party CDN, which can fail on mobile or
    // restricted networks and leave sign-in unavailable.
    const library = window.supabase;
    return library && typeof library.createClient === "function" ? library : null;
  }
  async function start() {
    const loginButton = loginForm.querySelector('button[type="submit"]');
    loginButton.disabled = true;
    message(loginMessage, "Preparing secure sign-in…");
    if (stagingPreview) {
      $("#staging-readonly").hidden = false;
      $("#save-button").disabled = true;
      $("#save-draft").disabled = true;
      $("#save-button").title = "Disabled in staging to protect live data";
      $("#save-draft").title = "Disabled in staging to protect live data";
    }
    if (!window.LINKVAULT_SUPABASE_URL || !window.LINKVAULT_SUPABASE_KEY) {
      loginButton.disabled = false;
      message(loginMessage,"Supabase configuration couldn't be loaded. Refresh the page or check the project settings.","error");
      return;
    }
    try {
      await window.__supabaseReady;
    } catch (error) {
      loginButton.disabled = false;
      message(loginMessage,"The local Supabase client failed to load: " + (error?.message || "Unexpected error"),"error");
      return;
    }
    const supabaseLibrary = ensureSupabaseLibrary();
    if (!supabaseLibrary) {
      loginButton.disabled = false;
      message(loginMessage,"The local Supabase client didn't initialize. Refresh the page and try again.","error");
      return;
    }
    try {
      client = supabaseLibrary.createClient(window.LINKVAULT_SUPABASE_URL,window.LINKVAULT_SUPABASE_KEY);
    } catch (error) {
      client = null;
      loginButton.disabled = false;
      message(loginMessage,"Secure sign-in initialization failed: " + (error?.message || "Unexpected error"),"error");
      return;
    }
    if (!client?.auth) {
      client = null;
      loginButton.disabled = false;
      message(loginMessage,"Authentication could not initialize. Refresh the page and try again.","error");
      return;
    }
    loginButton.disabled = false;
    message(loginMessage, "");
    client.auth.getSession()
      .then(({data,error}) => {
        if (error) throw error;
        return verifyAdmin(data?.session || null);
      })
      .catch(error => {
        setView(false);
        message(loginMessage, "Couldn't restore your session: " + (error?.message || "Unexpected error"), "error");
      });
    client.auth.onAuthStateChange((event,session) => {
      if (!session || event === "SIGNED_OUT") {
        currentLinks = [];
        renderLinks();
        renderHistory([]);
        archivedLinks = [];
        archiveList.replaceChildren();
        analyticsSummary.replaceChildren();

        setView(false);
      }
    });
  }
  const loginButton = loginForm.querySelector('button[type="submit"]');
  loginButton.disabled = true;
  message(loginMessage, "Preparing secure sign-in…");
  try {
    resetForm();
  } catch (error) {
    console.error("Link Vault editor preview initialization failed:", error);
  }
  start().catch(error => {
    loginButton.disabled = false;
    message(loginMessage, "Admin initialization failed: " + (error?.message || "Unexpected error"), "error");
    console.error("Link Vault admin initialization failed:", error);
  });
})();
