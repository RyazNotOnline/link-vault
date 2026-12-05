(() => {
  const $ = selector => document.querySelector(selector);
  const loginView = $("#login-view");
  const dashboardView = $("#dashboard-view");
  const loginForm = $("#login-form");
  const loginMessage = $("#login-message");
  const form = $("#link-form");
  const formMessage = $("#form-message");
  const list = $("#links-list");
  const historyList = $("#history-list");
  const analyticsSummary = $("#analytics-summary");
  const statusList = $("#link-status-list");
  const deleteDialog = $("#delete-dialog");
  let client;
  let currentLinks = [];

  function message(node, text, type = "") {
    node.textContent = text;
    node.className = "message" + (type ? " " + type : "");
  }
  function setView(isAdmin) {
    loginView.hidden = isAdmin;
    dashboardView.hidden = !isAdmin;
  }
  function syncIconPreview() {
    $("#icon-preview").textContent = $("#link-icon").value.trim() || "🔗";
  }
  function resetForm() {
    form.reset();
    $("#link-id").value = "";
    $("#link-icon").value = "🔗";
    syncIconPreview();
    $("#link-order").value = "0";
    $("#link-active").checked = true;
    $("#form-heading").textContent = "Add a link";
    $("#save-button").textContent = "Save link ↗";
    $("#cancel-edit").hidden = true;
    message(formMessage, "");
  }
  function renderLinks() {
    list.replaceChildren();
    if (!currentLinks.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No links yet. Add your first one using the editor.";
      list.append(empty);
    }
    currentLinks.forEach(link => {
      const row = document.createElement("article");
      row.className = "link-row";
      const icon = document.createElement("span");
      icon.className = "link-icon";
      icon.textContent = link.icon || "🔗";
      const meta = document.createElement("div");
      meta.className = "link-meta";
      const title = document.createElement("strong");
      title.textContent = link.title || "";
      const url = document.createElement("small");
      url.textContent = link.url || "";
      const status = document.createElement("span");
      status.className = "status" + (link.is_active ? "" : " hidden");
      status.textContent = link.is_active ? "Published" : "Hidden";
      meta.append(title, url, status);
      const actions = document.createElement("div");
      actions.className = "row-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = "Edit";
      edit.addEventListener("click", () => fillForm(link));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "delete-button";
      remove.textContent = "Delete";
      remove.addEventListener("click", () => deleteLink(link));
      actions.append(edit, remove);
      row.append(icon, meta, actions);
      list.append(row);
    });
    $("#total-count").textContent = currentLinks.length;
    $("#published-count").textContent = currentLinks.filter(x => x.is_active).length;
    $("#hidden-count").textContent = currentLinks.filter(x => !x.is_active).length;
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
        const changed = ["title", "url", "description", "icon", "featured", "sort_order", "is_active"]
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
  function fillForm(link) {
    $("#link-id").value = link.id;
    $("#link-title").value = link.title || "";
    $("#link-url").value = link.url || "";
    $("#link-description").value = link.description || "";
    $("#link-icon").value = link.icon || "🔗";
    syncIconPreview();
    $("#link-order").value = link.sort_order ?? 0;
    $("#link-featured").checked = Boolean(link.featured);
    $("#link-active").checked = Boolean(link.is_active);
    $("#form-heading").textContent = "Edit link";
    $("#save-button").textContent = "Update link ↗";
    $("#cancel-edit").hidden = false;
    message(formMessage, "Editing " + (link.title || "link"));
    $("#link-title").focus();
    window.scrollTo({top:0,behavior:"smooth"});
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
  async function loadHistory() {
    try {
      const {data,error} = await client.from("link_history")
        .select("id,link_id,action,changed_at,old_data,new_data")
        .order("changed_at",{ascending:false})
        .order("id",{ascending:false})
        .limit(50);
      if (error) throw error;
      renderHistory(data || []);
      return true;
    } catch (error) {
      historyList.replaceChildren();
      const warning = document.createElement("p");
      warning.className = "message error";
      warning.textContent = "History couldn't load: " + (error?.message || "Apply the update-history database migration, then refresh.");
      historyList.append(warning);
      return false;
    }
  }
  function renderLinkChecks(checks) {
    statusList.replaceChildren();
    const byId = new Map((checks || []).map(item => [item.link_id,item]));
    if (!currentLinks.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "Add links before checking their status.";
      statusList.append(empty);
      return;
    }
    currentLinks.forEach(link => {
      const result = byId.get(link.id);
      const row = document.createElement("div");
      row.className = "status-row";
      const title = document.createElement("strong");
      title.textContent = link.title;
      const state = document.createElement("span");
      state.className = "status-pill " + (result?.status || "pending");
      state.textContent = result ? result.status : "not checked";
      const meta = document.createElement("small");
      if (result?.checked_at) {
        const date = new Date(result.checked_at);
        meta.textContent = "Checked " + (Number.isNaN(date.getTime()) ? "date unavailable" : date.toLocaleString()) +
          (result.status_code ? " · HTTP " + result.status_code : "") +
          (result.response_ms != null ? " · " + result.response_ms + " ms" : "");
      } else {
        meta.textContent = result?.error_message || "Run a check to see the latest result.";
      }
      const main = document.createElement("div");
      main.className = "status-meta";
      main.append(title,meta);
      row.append(main,state);
      statusList.append(row);
    });
  }
  async function loadLinkChecks() {
    try {
      const {data,error} = await client.from("link_checks")
        .select("link_id,status,status_code,response_ms,checked_at,error_message");
      if (error) throw error;
      renderLinkChecks(data || []);
      return true;
    } catch (error) {
      statusList.replaceChildren();
      const warning = document.createElement("p");
      warning.className = "message error";
      warning.textContent = "Link status couldn't load: " + (error?.message || "Apply the link-check migration and deploy the check-links Edge Function.");
      statusList.append(warning);
      return false;
    }
  }
  async function runLinkChecks() {
    const button = $("#check-links-button");
    button.disabled = true;
    button.textContent = "Checking…";
    try {
      const {data,error} = await client.functions.invoke("check-links");
      if (error) throw error;
      await loadLinkChecks();
      message($("#dashboard-message"), "Checked " + (data?.checked ?? 0) + " destinations.", "success");
    } catch (error) {
      message($("#dashboard-message"), "Link check failed: " + (error?.message || "Deploy the check-links Edge Function and apply its migration first."), "error");
    } finally {
      button.disabled = false;
      button.textContent = "↻ Check all links";
    }
  }
  async function loadAnalytics() {
    try {
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0,10);
      const {data,error} = await client.from("link_click_analytics")
        .select("link_id,link_title,click_date,clicks")
        .gte("click_date", since)
        .order("click_date",{ascending:false})
        .limit(1000);
      if (error) throw error;
      const totals = new Map();
      let totalClicks = 0;
      for (const row of data || []) {
        const current = totals.get(row.link_id) || {title:row.link_title || "Untitled link", clicks:0};
        current.clicks += Number(row.clicks) || 0;
        totals.set(row.link_id,current);
        totalClicks += Number(row.clicks) || 0;
      }
      analyticsSummary.replaceChildren();
      const total = document.createElement("p");
      total.className = "analytics-total";
      total.textContent = totalClicks.toLocaleString() + " opens in the last 30 days";
      analyticsSummary.append(total);
      const ranked = [...totals.values()].sort((x,y)=>y.clicks-x.clicks).slice(0,10);
      if (!ranked.length) {
        const empty = document.createElement("p");
        empty.className = "muted";
        empty.textContent = "No link opens recorded yet. Counts will appear here as visitors open links.";
        analyticsSummary.append(empty);
      } else {
        const list = document.createElement("div");
        list.className = "analytics-list";
        ranked.forEach(item => {
          const row = document.createElement("div");
          row.className = "analytics-row";
          const title = document.createElement("strong");
          title.textContent = item.title;
          const count = document.createElement("span");
          count.textContent = item.clicks.toLocaleString();
          row.append(title,count);
          list.append(row);
        });
        analyticsSummary.append(list);
      }
      return true;
    } catch (error) {
      analyticsSummary.replaceChildren();
      const warning = document.createElement("p");
      warning.className = "message error";
      warning.textContent = "Analytics couldn't load: " + (error?.message || "Apply the click-analytics database migration, then refresh.");
      analyticsSummary.append(warning);
      return false;
    }
  }
  async function loadLinks() {
    message($("#dashboard-message"), "Refreshing collection…");
    try {
      const {data,error} = await client.from("links").select("*").order("sort_order",{ascending:true}).order("created_at",{ascending:false});
      if (error) throw error;
      currentLinks = data || [];
      renderLinks();
      await loadHistory();
      await loadAnalytics();
      await loadLinkChecks();
      message($("#dashboard-message"), "Collection is up to date.", "success");
      return true;
    } catch (error) {
      message($("#dashboard-message"), "Couldn't load links: " + (error?.message || "Unexpected error"), "error");
      return false;
    }
  }
  async function deleteLink(link) {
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
      const {data,error} = await client.auth.signInWithPassword({
        email:$("#email").value.trim(),
        password:$("#password").value
      });
      if (error) throw error;
      await verifyAdmin(data.session);
    } catch (error) {
      message(loginMessage, error?.message || "Sign-in failed. Please try again.", "error");
    } finally {
      button.disabled = false;
    }
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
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
      icon:$("#link-icon").value.trim() || "🔗",
      sort_order:Number.parseInt($("#link-order").value,10) || 0,
      featured:$("#link-featured").checked,
      is_active:$("#link-active").checked,
      updated_at:new Date().toISOString()
    };
    const button = $("#save-button");
    button.disabled = true;
    message(formMessage,id ? "Updating link…" : "Adding link…");
    try {
      const result = id
        ? await client.from("links").update(payload).eq("id",id)
        : await client.from("links").insert(payload);
      if (result.error) throw result.error;
      resetForm();
      await loadLinks();
      message(formMessage,id ? "Link updated." : "Link added.","success");
    } catch (error) {
      message(formMessage,"Save failed: " + (error?.message || "Unexpected error"),"error");
    } finally {
      button.disabled = false;
    }
  });

  $("#link-icon").addEventListener("input",syncIconPreview);
  $("#cancel-edit").addEventListener("click",resetForm);
  $("#refresh-button").addEventListener("click",loadLinks);
  $("#history-refresh").addEventListener("click",loadHistory);
  $("#analytics-refresh").addEventListener("click",loadAnalytics);
  $("#check-links-button").addEventListener("click",runLinkChecks);
  $("#signout-button").addEventListener("click",async () => {
    const button = $("#signout-button");
    button.disabled = true;
    try {
      const {error} = await client.auth.signOut();
      if (error) throw error;
      currentLinks = [];
      renderLinks();
      renderHistory([]);
      analyticsSummary.replaceChildren();
      statusList.replaceChildren();
      setView(false);
      message(loginMessage,"Signed out.","success");
    } catch (error) {
      message($("#dashboard-message"),"Sign-out failed: " + (error?.message || "Unexpected error"),"error");
    } finally {
      button.disabled = false;
    }
  });

  function start() {
    if (!window.supabase || !window.LINKVAULT_SUPABASE_URL || !window.LINKVAULT_SUPABASE_KEY) {
      message(loginMessage,"Supabase configuration couldn't be loaded. Refresh the page or check the project settings.","error");
      return;
    }
    client = window.supabase.createClient(window.LINKVAULT_SUPABASE_URL,window.LINKVAULT_SUPABASE_KEY);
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
        analyticsSummary.replaceChildren();
        statusList.replaceChildren();
        setView(false);
      }
    });
  }
  start();
})();
