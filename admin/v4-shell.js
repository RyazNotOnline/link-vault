(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const app = $("#dashboard-view");
  if (!app) return;
  const labels = {overview:"Overview",links:"Link Management",add:"Add Link",archive:"Archive",history:"History",analytics:"Analytics",studio:"Site Studio",appearance:"Appearance",settings:"Settings"};
  const allowed = new Set(["overview","links","add","history","analytics","archive","studio","appearance","settings"]);
  const command = $("#command-dialog");
  const commandSearch = $("#command-search");
  const options = $("#command-options");
  let activePage = "overview";

  function navigate(page, options = {}) {
    if (!allowed.has(page)) return;
    const nav = $("[data-page=\"" + page + "\"]");
    if (nav?.disabled) return;
    if (activePage === "add" && page !== "add" && window.LVAdminFormDirty?.() && !window.confirm("You have unsaved changes. Leave this workspace?")) return;
    if (page === "add" && !options.preserveForm && window.LVAdminFormDirty?.()) {
      if (!window.confirm("Discard your unsaved changes and start a new link?")) return;
      window.LVAdminResetForm?.();
    } else if (page === "add" && !options.preserveForm) window.LVAdminResetForm?.();
    activePage = page;
    $$("[data-view]").forEach(view => view.classList.toggle("active", view.dataset.view === activePage));
    $$(".nav-item[data-page]").forEach(item => {
      const active = item.dataset.page === page || (page === "add" && item.dataset.page === "links");
      item.classList.toggle("active", active);
      item.setAttribute("aria-current", active ? "page" : "false");
    });
    $("#current-section").textContent = labels[page] || "Overview";
    document.dispatchEvent(new CustomEvent("lv:pagechange",{detail:{page}}));
    document.body.classList.remove("sidebar-open");
    $("#sidebar-toggle")?.setAttribute("aria-expanded","false");
    if (page === "add") {
      $("#link-title")?.focus({preventScroll:true});
      window.scrollTo({top:0,behavior:"smooth"});
    }
    if (command.open) command.close();
  }

  window.LVAdminNavigate = navigate;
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
    function render() {
      target.replaceChildren();
      const rows = kind === "history" ? $$(".history-row",source).slice(0,4) : $$(".analytics-row",source).slice(0,5);
      if (!rows.length) {
        const p = document.createElement("p");
        p.className = "muted";
        p.textContent = kind === "history" ? "No recent changes recorded." : "No click activity recorded yet.";
        target.append(p);
        return;
      }
      rows.forEach(row => {
        const item = document.createElement("div"); item.className = "feed-row";
        const dot = document.createElement("span"); dot.className = "feed-dot";
        const copy = document.createElement("div"); copy.className = "feed-copy";
        const strong = document.createElement("strong");
        const small = document.createElement("small");
        if (kind === "history") {
          strong.textContent = $(".history-heading strong",row)?.textContent || "Collection update";
          small.textContent = ($(".history-action",row)?.textContent || "Update") + " · " + ($(".history-time",row)?.textContent || "");
        } else {
          strong.textContent = $("strong",row)?.textContent || "Link";
          small.textContent = "Recorded opens";
        }
        copy.append(strong,small); item.append(dot,copy);
        if (kind === "analytics") {
          const value = document.createElement("span"); value.className = "feed-value";
          value.textContent = $("span",row)?.textContent || "0"; item.append(value);
        }
        target.append(item);
      });
    }
    const observer = new MutationObserver(render);
    observer.observe(source,{childList:true,subtree:true,characterData:true});
    render();
  }
  copyFeed("#history-list","#overview-activity","history");
  copyFeed("#analytics-summary","#overview-popular","analytics");

  const stats = $("#links-list");
  const average = $("#average-rating");
  if (stats && average) {
    const updateAverage = () => {
      const links = $$(".link-row",stats);
      const values = links.map(row => Number(row.dataset.rating)).filter(n => Number.isFinite(n) && n >= 1 && n <= 6);
      average.textContent = values.length ? (values.reduce((a,b)=>a+b,0)/values.length).toFixed(1) + " / 6" : "—";
    };
    new MutationObserver(updateAverage).observe(stats,{childList:true,subtree:true,attributes:true});
    updateAverage();
  }
  const preferenceKey = "lv-admin-preferences-v1";
  const preferenceDefaults = {theme:"dark",accent:"violet",ambient:true,ambientStrength:"subtle",reduceMotion:false,defaultPage:"overview",density:"comfortable"};
  const accentValues = {
    violet:{main:"#7657e8",soft:"#a995ff",rgb:"118,87,232"},
    blue:{main:"#398bff",soft:"#78b7ff",rgb:"57,139,255"},
    teal:{main:"#25a99a",soft:"#72d9c9",rgb:"37,169,154"}
  };
  function readPreferences() {
    try { return {...preferenceDefaults,...JSON.parse(localStorage.getItem(preferenceKey)||"{}")}; }
    catch { return {...preferenceDefaults}; }
  }
  let preferences = readPreferences();
  function savePreferences() {
    try { localStorage.setItem(preferenceKey,JSON.stringify(preferences)); }
    catch { const note=$("#dashboard-message"); if(note){note.textContent="Browser storage is unavailable; preferences may not persist.";note.className="message global-message error";} }
  }
  function applyPreferences() {
    const root=document.documentElement, body=document.body;
    const systemDark=window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true;
    const light=preferences.theme==="light" || (preferences.theme==="system"&&!systemDark);
    body.classList.toggle("lv-light",light);
    body.classList.toggle("lv-ambient-off",!preferences.ambient);
    body.classList.toggle("lv-ambient-balanced",preferences.ambient&&preferences.ambientStrength==="balanced");
    body.classList.toggle("lv-reduce-motion",!!preferences.reduceMotion);
    body.classList.toggle("lv-compact",preferences.density==="compact");
    const accent=accentValues[preferences.accent]||accentValues.violet;
    root.style.setProperty("--accent",accent.main);
    root.style.setProperty("--accent-soft",accent.soft);
    root.style.setProperty("--accent-rgb",accent.rgb);
    $$(".theme-choice").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.themeChoice===preferences.theme)));
    $$(".accent-choice").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.accentChoice===preferences.accent)));
    $$(".density-choice").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.densityChoice===preferences.density)));
    const ambient=$("#ambient-toggle"), strength=$("#ambient-strength"), motion=$("#motion-toggle"), page=$("#default-page");
    if(ambient)ambient.checked=!!preferences.ambient;
    if(strength)strength.value=preferences.ambientStrength;
    if(motion)motion.checked=!!preferences.reduceMotion;
    if(page)page.value=preferences.defaultPage;
    const resetButtons=$$("[data-reset-preferences]");
    resetButtons.forEach(button=>button.disabled=false);
  }
  function updatePreference(key,value) {
    preferences[key]=value;
    savePreferences();
    applyPreferences();
  }
  $$(".theme-choice").forEach(button=>button.addEventListener("click",()=>updatePreference("theme",button.dataset.themeChoice)));
  $$(".accent-choice").forEach(button=>button.addEventListener("click",()=>updatePreference("accent",button.dataset.accentChoice)));
  $$(".density-choice").forEach(button=>button.addEventListener("click",()=>updatePreference("density",button.dataset.densityChoice)));
  $("#ambient-toggle")?.addEventListener("change",event=>updatePreference("ambient",event.target.checked));
  $("#ambient-strength")?.addEventListener("change",event=>updatePreference("ambientStrength",event.target.value));
  $("#motion-toggle")?.addEventListener("change",event=>updatePreference("reduceMotion",event.target.checked));
  $("#default-page")?.addEventListener("change",event=>updatePreference("defaultPage",event.target.value));
  $$("[data-reset-preferences]").forEach(button=>button.addEventListener("click",()=>{
    if(!window.confirm("Reset appearance and dashboard preferences to their defaults?"))return;
    preferences={...preferenceDefaults};
    try { localStorage.removeItem(preferenceKey); localStorage.removeItem("lv-admin-sidebar-collapsed"); }
    catch {}
    document.body.classList.remove("sidebar-collapsed");
    applyPreferences();
  }));
  const systemTheme=window.matchMedia?.("(prefers-color-scheme: dark)");
  systemTheme?.addEventListener?.("change",()=>{if(preferences.theme==="system")applyPreferences();});
  applyPreferences();
  navigate(preferences.defaultPage||"overview");
})();