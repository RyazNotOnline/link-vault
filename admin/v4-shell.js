(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const app = $("#dashboard-view");
  if (!app) return;
  const labels = {overview:"Overview",links:"Link Management",add:"Add Link",archive:"Archive",history:"History",analytics:"Analytics",appearance:"Appearance",settings:"Settings"};
  const allowed = new Set(["overview","links","add","history","analytics","archive","appearance","settings"]);
  const command = $("#command-dialog");
  const commandSearch = $("#command-search");
  const options = $("#command-options");
  let activePage = "overview";

  function navigate(page) {
    if (!allowed.has(page)) return;
    const nav = $("[data-page=\"" + page + "\"]");
    if (nav?.disabled) return;
    activePage = page === "add" ? "links" : page;
    $$("[data-view]").forEach(view => view.classList.toggle("active", view.dataset.view === activePage));
    $$(".nav-item[data-page]").forEach(item => {
      const active = item.dataset.page === page || (page === "add" && item.dataset.page === "links");
      item.classList.toggle("active", active);
      item.setAttribute("aria-current", active ? "page" : "false");
    });
    $("#current-section").textContent = labels[page] || "Overview";
    document.body.classList.remove("sidebar-open");
    $("#sidebar-toggle")?.setAttribute("aria-expanded","false");
    if (page === "add") {
      const id = $("#link-id");
      if (id && id.value) $("#cancel-edit")?.click();
      $("#link-title")?.focus({preventScroll:true});
      window.scrollTo({top:0,behavior:"smooth"});
    }
    if (command.open) command.close();
  }

  $$("[data-page]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.page)));
  $$("[data-page-link]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.pageLink)));
  $$("[data-command-page]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.commandPage)));

  function openCommand() {
    if (!command || command.open) return;
    command.showModal();
    commandSearch.value = "";
    filterCommands();
    commandSearch.focus();
  }
  function filterCommands() {
    const query = commandSearch.value.trim().toLowerCase();
    $$(".command-options button").forEach(button => {
      const match = button.textContent.toLowerCase().includes(query);
      button.hidden = !match;
    });
  }
  $("#command-open")?.addEventListener("click", openCommand);
  commandSearch?.addEventListener("input", filterCommands);
  command?.addEventListener("click", event => {
    if (event.target === command) command.close();
  });
  document.addEventListener("keydown", event => {
    const target = event.target;
    const typing = target instanceof HTMLElement && (target.isContentEditable || ["INPUT","TEXTAREA","SELECT"].includes(target.tagName));
    if (event.key === "Escape" && document.body.classList.contains("sidebar-open")) {
      document.body.classList.remove("sidebar-open");
      $("#sidebar-toggle")?.setAttribute("aria-expanded","false");
    }
    if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      openCommand();
    }
  });

  $("#sidebar-toggle")?.addEventListener("click", () => {
    const open = document.body.classList.toggle("sidebar-open");
    $("#sidebar-toggle").setAttribute("aria-expanded",String(open));
  });
  $("#mobile-scrim")?.addEventListener("click", () => {
    document.body.classList.remove("sidebar-open");
    $("#sidebar-toggle")?.setAttribute("aria-expanded","false");
  });

  const date = $("#overview-date");
  if (date) date.textContent = new Intl.DateTimeFormat(undefined,{weekday:"short",month:"short",day:"numeric"}).format(new Date());

  const sidebar = $("#sidebar");
  const savedCollapse = localStorage.getItem("lv-admin-sidebar-collapsed");
  if (savedCollapse === "true" && window.matchMedia("(min-width: 801px)").matches) document.body.classList.add("sidebar-collapsed");
  const collapse = document.createElement("button");
  collapse.type = "button";
  collapse.className = "sidebar-collapse";
  collapse.textContent = "⇤";
  collapse.setAttribute("aria-label","Collapse sidebar");
  collapse.title = "Collapse sidebar";
  sidebar?.querySelector(".sidebar-brand")?.append(collapse);
  collapse.addEventListener("click", () => {
    const next = !document.body.classList.contains("sidebar-collapsed");
    document.body.classList.toggle("sidebar-collapsed",next);
    localStorage.setItem("lv-admin-sidebar-collapsed",String(next));
    collapse.textContent = next ? "⇥" : "⇤";
    collapse.title = next ? "Expand sidebar" : "Collapse sidebar";
    collapse.setAttribute("aria-label",collapse.title);
  });
  const style = document.createElement("style");
  style.textContent = ".sidebar-collapse{margin-left:auto;width:27px;height:27px;border:1px solid var(--line);border-radius:8px;background:rgba(255,255,255,.03);color:#8996ad;font-size:13px}.sidebar-collapsed .sidebar-collapse{margin:0 auto}.sidebar-collapsed .sidebar-brand{justify-content:center}.sidebar-collapsed .sidebar-brand .brand-mark{margin:0}";
  document.head.append(style);
  $$(".nav-item").forEach(item => item.dataset.tooltip = item.querySelector(".nav-label")?.textContent || "");

  function copyFeed(sourceSelector,targetSelector,kind) {
    const source = $(sourceSelector), target = $(targetSelector);
    if (!source || !target) return;
    const observer = new MutationObserver(() => {
      target.replaceChildren();
      const rows = kind === "history" ? $$(".history-row",source).slice(0,4) : $$(".analytics-row",source).slice(0,5);
      if (!rows.length) {
        const p = document.createElement("p");
        p.className = "muted";
        p.textContent = source.textContent.includes("No ") ? source.textContent.trim() : (kind === "history" ? "No recent changes recorded." : "No click activity recorded yet.");
        target.append(p);
        return;
      }
      rows.forEach(row => {
        const item = document.createElement("div");
        item.className = "feed-row";
        const dot = document.createElement("span"); dot.className = "feed-dot";
        const copy = document.createElement("div"); copy.className = "feed-copy";
        const strong = document.createElement("strong");
        const small = document.createElement("small");
        const value = document.createElement("span"); value.className = "feed-value";
        if (kind === "history") {
          strong.textContent = $(".history-heading strong",row)?.textContent || "Collection update";
          small.textContent = ($(".history-action",row)?.textContent || "Update") + " · " + ($(".history-time",row)?.textContent || "");
        } else {
          strong.textContent = $("strong",row)?.textContent || "Link";
          small.textContent = "Recorded opens";
          value.textContent = $("span",row)?.textContent || "0";
        }
        copy.append(strong,small); item.append(dot,copy);
        if (kind === "analytics") item.append(value);
        target.append(item);
      });
    });
    new MutationObserver(observerCallback => {}).disconnect();
    const observer = new MutationObserver(() => observerCallback());
    function observerCallback(){ 
      target.replaceChildren();
      const rows = kind === "history" ? $$(".history-row",source).slice(0,4) : $$(".analytics-row",source).slice(0,5);
      if (!rows.length) { const p=document.createElement("p");p.className="muted";p.textContent=kind==="history"?"No recent changes recorded.":"No click activity recorded yet.";target.append(p);return; }
      rows.forEach(row=>{const item=document.createElement("div");item.className="feed-row";const dot=document.createElement("span");dot.className="feed-dot";const copy=document.createElement("div");copy.className="feed-copy";const strong=document.createElement("strong");const small=document.createElement("small");const value=document.createElement("span");value.className="feed-value";if(kind==="history"){strong.textContent=$(".history-heading strong",row)?.textContent||"Collection update";small.textContent=($(".history-action",row)?.textContent||"Update")+" · "+($(".history-time",row)?.textContent||"");}else{strong.textContent=$("strong",row)?.textContent||"Link";small.textContent="Recorded opens";value.textContent=$("span",row)?.textContent||"0";}copy.append(strong,small);item.append(dot,copy);if(kind==="analytics")item.append(value);target.append(item);});
    }
    observer.observe(source,{childList:true,subtree:true,characterData:true});
    observerCallback();
  }
  copyFeed("#history-list","#overview-activity","history");
  copyFeed("#analytics-summary","#overview-popular","analytics");

  const stats = $("#links-list");
  const average = $("#average-rating");
  if (stats && average) {
    const updateAverage = () => {
      const links = $$(".link-row",stats);
      const values = links.map(row => Number(row.dataset.rating)).filter(n => Number.isFinite(n) && n >= 1 && n <= 5);
      average.textContent = values.length ? (values.reduce((a,b)=>a+b,0)/values.length).toFixed(1) + " / 5" : "—";
    };
    new MutationObserver(updateAverage).observe(stats,{childList:true,subtree:true,attributes:true});
    updateAverage();
  }
  navigate("overview");
})();