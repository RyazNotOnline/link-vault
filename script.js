/* LINKVAULT
   The public collection is sourced from Supabase.
   If the database is unavailable, show an explicit unavailable state
   rather than presenting an outdated hardcoded collection.
*/
let LINKS = [];
let collectionStatus = "loading";
let publicSupabaseClient = null;

async function loadLinksFromSupabase() {
  try {
    if (!window.supabase?.createClient ||
        !window.LINKVAULT_SUPABASE_URL ||
        !window.LINKVAULT_SUPABASE_KEY) {
      throw new Error("Supabase client configuration is unavailable");
    }

    const client = window.supabase.createClient(
      window.LINKVAULT_SUPABASE_URL,
      window.LINKVAULT_SUPABASE_KEY
    );
    publicSupabaseClient = client;

    const { data, error } = await client
      .from("links")
      .select("id,title,description,url,icon,featured,sort_order,is_active,created_at,rating")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) throw error;

    LINKS = (data || []).map(link => ({
      id: link.id,
      name: link.title,
      description: link.description || "",
      url: link.url,
      icon: link.icon || (link.title || "L").charAt(0).toUpperCase(),
      featured: Boolean(link.featured),
      sortOrder: link.sort_order ?? 0,
      createdAt: link.created_at,
      rating: link.rating
    }));
    collectionStatus = "ready";
    renderLinks();
  } catch (error) {
    console.warn("Link Vault could not load its Supabase collection.", error);
    LINKS = [];
    collectionStatus = "unavailable";
    renderLinks();
    showToast("Collection unavailable — try again later");
  }
}

const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
const grid = $("#link-grid");
const search = $("#search");
const toast = $("#toast");
let soundEnabled = false;
let audioContext = null;
let toastTimer;
const FAVORITES_KEY = "linkvault-favorites";
function loadFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    return new Set(Array.isArray(saved) ? saved.filter(id => typeof id === "string") : []);
  } catch { return new Set(); }
}
let favorites = loadFavorites();
function saveFavorites() {
  try { localStorage.setItem(FAVORITES_KEY, JSON.stringify([...favorites])); }
  catch { showToast("Couldn't save favorites on this device"); }
}

const accentMap = {
  violet: ["185,154,255", "#b99aff", "#8edce3"],
  blue: ["126,171,255", "#7eabff", "#86d9e8"],
  mint: ["117,217,188", "#75d9bc", "#9bdcff"],
  rose: ["255,143,178", "#ff8fb2", "#c5a0ff"],
  amber: ["232,182,110", "#e8b66e", "#a9d6e6"]
};

const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
function isRecentlyAdded(link) {
  const timestamp = Date.parse(link.createdAt || "");
  if (!Number.isFinite(timestamp)) return false;
  const age = Date.now() - timestamp;
  return age >= 0 && age <= RECENT_WINDOW_MS;
}
function safeDomain(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); }
  catch { return "link"; }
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
function renderLinkIdentity(node, name) {
  node.replaceChildren();
  node.classList.remove("identity-other", ...Array.from({length:26}, (_,i) => "identity-" + String.fromCharCode(97+i)));
  node.classList.add("identity-letter", identityClass(name));
  node.textContent = identityLetter(name);
}
function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2100);
}
function playTone(type="click") {
  if (!soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    audioContext ||= new AudioCtx();
    if (audioContext.state === "suspended") audioContext.resume();
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    osc.connect(gain); gain.connect(audioContext.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(type === "open" ? 620 : 430, now);
    osc.frequency.exponentialRampToValueAtTime(type === "open" ? 880 : 520, now + .075);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(.035, now + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, now + .11);
    osc.start(now); osc.stop(now + .12);
  } catch {}
}
function normalizeSearchText(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, " ")
    .trim();
}
function searchMatches(query) {
  const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return LINKS.map(link => ({link, score:0}));
  return LINKS.map(link => {
    const title = normalizeSearchText(link.name);
    const description = normalizeSearchText(link.description);
    const domain = normalizeSearchText(safeDomain(link.url));
    const all = `${title} ${description} ${domain}`;
    if (!tokens.every(token => all.includes(token))) return null;
    let score = 0;
    for (const token of tokens) {
      if (title === token) score += 12;
      else if (title.startsWith(token)) score += 8;
      else if (title.includes(token)) score += 6;
      if (domain.startsWith(token)) score += 5;
      else if (domain.includes(token)) score += 3;
      if (description.includes(token)) score += 1;
    }
    return {link, score};
  }).filter(Boolean).sort((a,b) => b.score - a.score || a.link.name.localeCompare(b.link.name));
}
function hideSearchSuggestions() {
  const panel = $("#search-suggestions");
  panel.hidden = true;
  search.setAttribute("aria-expanded", "false");
  panel.replaceChildren();
  search.removeAttribute("aria-activedescendant");
}
function updateSearchSuggestions() {
  const panel = $("#search-suggestions");
  const query = search.value.trim();
  if (!query || document.activeElement !== search) {
    hideSearchSuggestions();
    return;
  }
  const matches = searchMatches(query).slice(0,5);
  panel.replaceChildren();
  if (!matches.length) {
    hideSearchSuggestions();
    return;
  }
  matches.forEach(({link}, index) => {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "search-suggestion";
    option.id = `search-suggestion-${index}`;
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", "false");
    const title = document.createElement("span");
    title.className = "suggestion-title";
    title.textContent = link.name;
    const domain = document.createElement("small");
    domain.textContent = safeDomain(link.url);
    option.append(title, domain);
    option.addEventListener("mousedown", event => event.preventDefault());
    option.addEventListener("click", () => {
      search.value = link.name;
      hideSearchSuggestions();
      renderLinks();
      search.focus();
    });
    panel.append(option);
  });
  panel.hidden = false;
  search.setAttribute("aria-expanded", "true");
}

let activeDetailLink = null;
let detailReturnFocus = null;
function recordLinkOpen(link) {
  playTone("open");
  if (publicSupabaseClient && link?.id) {
    publicSupabaseClient.rpc("record_link_click", {p_link_id: link.id}).then(({error}) => {
      if (error) console.warn("Link Vault click analytics could not be recorded.", error);
    });
  }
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

function openLinkDetails(link, trigger) {
  const panel = $("#link-detail-panel");
  const backdrop = $("#detail-backdrop");
  activeDetailLink = link;
  detailReturnFocus = trigger || document.activeElement;
  renderLinkIdentity($("#detail-identity"), link.name);
  $("#detail-title").textContent = link.name || "Untitled link";
  $("#detail-domain").textContent = safeDomain(link.url);
  $("#detail-description").textContent = link.description || "No description has been added for this link yet.";
  $("#detail-full-url").textContent = link.url || "";
  $("#detail-open").href = link.url;
  const rating = $("#detail-rating");
  renderRarity(rating, link.rating, "detail-rating");
  panel.hidden = false;
  backdrop.hidden = false;
  document.body.classList.add("detail-open");
  $("#detail-close").focus();
  playTone();
}
function closeLinkDetails() {
  const panel = $("#link-detail-panel");
  if (panel.hidden) return;
  panel.hidden = true;
  $("#detail-backdrop").hidden = true;
  document.body.classList.remove("detail-open");
  activeDetailLink = null;
  if (detailReturnFocus?.isConnected) detailReturnFocus.focus();
}
$("#detail-close").addEventListener("click", closeLinkDetails);
$("#detail-backdrop").addEventListener("click", closeLinkDetails);
$("#detail-open").addEventListener("click", () => {
  if (activeDetailLink) recordLinkOpen(activeDetailLink);
});
$("#detail-copy").addEventListener("click", async () => {
  if (!activeDetailLink) return;
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(activeDetailLink.url);
    else {
      const temporary = document.createElement("textarea");
      temporary.value = activeDetailLink.url;
      temporary.setAttribute("readonly", "");
      temporary.style.position = "fixed";
      temporary.style.opacity = "0";
      document.body.append(temporary);
      temporary.select();
      const copied = document.execCommand("copy");
      temporary.remove();
      if (!copied) throw new Error("Clipboard unavailable");
    }
    showToast("Link copied");
    playTone();
  } catch { showToast("Couldn't copy this link"); }
});
document.addEventListener("keydown", event => {
  if ($("#link-detail-panel").hidden) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeLinkDetails();
  } else if (event.key === "Tab") {
    const focusable = $("#link-detail-panel button, #link-detail-panel a[href]");
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
});

function renderLinks() {
  const term = search.value.trim();
  const sort = $("#sort").value;
  let items = searchMatches(term).map(match => match.link);
  if (sort === "recent") items = items.filter(isRecentlyAdded);
  if (sort === "favorites") items = items.filter(link => favorites.has(String(link.id)));
  if (sort === "newest" || sort === "recent") items.sort((a,b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));
  if (sort === "az") items.sort((a,b) => a.name.localeCompare(b.name));
  if (sort === "za") items.sort((a,b) => b.name.localeCompare(a.name));
  if (sort === "featured") items.sort((a,b) => Number(Boolean(b.featured))-Number(Boolean(a.featured)));
  grid.replaceChildren();
  items.forEach((link, index) => {
    const card = document.createElement("article");
    card.className = "link-card";
    applyRarityCardStyle(card, link.rating);
    card.style.animationDelay = `${Math.min(index * 65, 260)}ms`;

    const anchor = document.createElement("a");
    anchor.className = "card-main";
    anchor.href = "#";
    anchor.setAttribute("role", "button");
    anchor.setAttribute("aria-haspopup", "dialog");
    anchor.setAttribute("aria-label", `View details for ${link.name}`);

    const top = document.createElement("div");
    top.className = "card-top";
    const icon = document.createElement("span");
    icon.className = "card-icon";
    renderLinkIdentity(icon, link.name);
    icon.setAttribute("aria-hidden", "true");
    const arrow = document.createElement("span");
    arrow.className = "card-arrow";
    arrow.textContent = "↗";
    arrow.setAttribute("aria-hidden", "true");
    top.append(icon, arrow);

    const info = document.createElement("div");
    info.className = "card-info";
    const titleRow = document.createElement("div");
    titleRow.className = "card-title-row";
    const title = document.createElement("h2");
    title.className = "card-title";
    title.textContent = link.name;
    titleRow.append(title);
    if (Number.isInteger(link.rating) && link.rating >= 1 && link.rating <= 6) {
      const rating = document.createElement("span");
      renderRarity(rating, link.rating, "quality-rating");
      titleRow.append(rating);
    }
    if (isRecentlyAdded(link)) {
      const badge = document.createElement("span");
      badge.className = "new-badge";
      badge.textContent = "NEW";
      badge.setAttribute("aria-label", "Recently added");
      titleRow.append(badge);
    }
    const desc = document.createElement("p");
    desc.className = "card-description";
    desc.textContent = link.description || "";
    const domain = document.createElement("div");
    domain.className = "card-domain";
    domain.textContent = safeDomain(link.url);
    info.append(titleRow, desc, domain);
    anchor.append(top, info);

    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "copy-button";
    copy.textContent = "⧉ Copy";
    copy.setAttribute("aria-label", `Copy link to ${link.name}`);
    copy.title = "Copy link";
    copy.addEventListener("click", async () => {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(link.url);
        } else {
          const temporary = document.createElement("textarea");
          temporary.value = link.url;
          temporary.setAttribute("readonly", "");
          temporary.style.position = "fixed";
          temporary.style.opacity = "0";
          document.body.append(temporary);
          temporary.select();
          const copied = document.execCommand("copy");
          temporary.remove();
          if (!copied) throw new Error("Clipboard unavailable");
        }
        showToast("Link copied");
        playTone();
      } catch {
        showToast("Couldn't copy this link");
      }
    });

    anchor.addEventListener("click", event => {
      event.preventDefault();
      openLinkDetails(link, anchor);
    });
    const favorite = document.createElement("button");
    favorite.type = "button";
    favorite.className = "favorite-button";
    const isFavorite = favorites.has(String(link.id));
    favorite.textContent = isFavorite ? "★" : "☆";
    favorite.setAttribute("aria-pressed", String(isFavorite));
    favorite.setAttribute("aria-label", (isFavorite ? "Remove " : "Add ") + link.name + (isFavorite ? " from favorites" : " to favorites"));
    favorite.title = isFavorite ? "Remove from favorites" : "Add to favorites";
    favorite.addEventListener("click", () => {
      const id = String(link.id);
      if (favorites.has(id)) { favorites.delete(id); showToast("Removed from favorites"); }
      else { favorites.add(id); showToast("Added to favorites"); }
      saveFavorites();
      renderLinks();
      playTone();
    });
    card.append(anchor, favorite, copy);
    grid.append(card);
  });
  $("#link-count").textContent = collectionStatus === "ready" ? `${LINKS.length} LINKS` : collectionStatus === "loading" ? "LOADING" : "— LINKS";
  $("#results-count").textContent = collectionStatus === "ready" ? `${String(items.length).padStart(2,"0")} RESULTS` : "—";
  const emptyState = $("#empty-state");
  const emptyTitle = $("h2", emptyState);
  const emptyDescription = $("p", emptyState);
  const resetSearch = $("#reset-search");
  if (collectionStatus === "loading") {
    $("#results-label").textContent = "LOADING COLLECTION";
    emptyTitle.textContent = "Loading collection…";
    emptyDescription.textContent = "Fetching the latest links.";
    resetSearch.hidden = true;
  } else if (collectionStatus === "unavailable") {
    $("#results-label").textContent = "COLLECTION UNAVAILABLE";
    emptyTitle.textContent = "Unable to load Link Vault";
    emptyDescription.textContent = "The collection service couldn't be reached. Please try again later.";
    resetSearch.hidden = true;
  } else if (term && items.length === 0) {
    $("#results-label").textContent = "SEARCH RESULTS";
    emptyTitle.textContent = "No matches found";
    emptyDescription.textContent = "Try another search. The link you're looking for might be hiding in plain sight.";
    resetSearch.textContent = "Clear search";
    resetSearch.hidden = false;
  } else if (sort === "recent" && items.length === 0) {
    $("#results-label").textContent = "RECENTLY ADDED";
    emptyTitle.textContent = "Nothing new just yet";
    emptyDescription.textContent = "New links will appear here for seven days after they're added.";
    resetSearch.textContent = "Show all links";
    resetSearch.hidden = false;
  } else if (sort === "favorites" && items.length === 0) {
    $("#results-label").textContent = "YOUR FAVORITES";
    emptyTitle.textContent = "No favorites yet";
    emptyDescription.textContent = "Tap the star on any link to save it here on this device.";
    resetSearch.textContent = "Show all links";
    resetSearch.hidden = false;
  } else {
    $("#results-label").textContent = sort === "recent" ? "RECENTLY ADDED" : sort === "favorites" ? "YOUR FAVORITES" : "SHOWING ALL LINKS";
    emptyTitle.textContent = "No links published";
    emptyDescription.textContent = "There aren't any links in the collection right now.";
    resetSearch.hidden = true;
  }
  emptyState.hidden = items.length !== 0;
  grid.hidden = items.length === 0;
  $("#clear-search").style.display = search.value ? "block" : "none";
}
async function loadPublicArchive() {
  const list = $("#archive-list");
  const count = $("#archive-count");
  const total = $("#archive-total");
  if (!publicSupabaseClient) return;
  list.replaceChildren();
  const loading = document.createElement("p");
  loading.className = "archive-empty";
  loading.textContent = "Loading archive…";
  list.append(loading);
  try {
    const {data,error} = await publicSupabaseClient.from("link_archive")
      .select("id,title,description,url,icon,rating,removed_at")
      .order("removed_at",{ascending:false}).limit(100);
    if (error) throw error;
    count.textContent = String((data || []).length);
    total.textContent = String((data || []).length).padStart(2,"0") + " ENTRIES";
    list.replaceChildren();
    if (!data?.length) {
      const empty = document.createElement("p");
      empty.className = "archive-empty";
      empty.textContent = "No retired links yet. Removed links will be preserved here.";
      list.append(empty);
      return;
    }
    data.forEach(entry => {
      const card = document.createElement("article");
      card.className = "archive-card";
      const top = document.createElement("div");
      top.className = "archive-card-top";
      const icon = document.createElement("span");
      icon.className = "archive-icon";
      icon.textContent = entry.icon || "🔗";
      const retired = document.createElement("span");
      retired.className = "retired-badge";
      retired.textContent = "RETIRED";
      top.append(icon,retired);
      const title = document.createElement("h3");
      title.textContent = entry.title || "Untitled link";
      const description = document.createElement("p");
      description.textContent = entry.description || "No description was saved.";
      const domain = document.createElement("div");
      domain.className = "archive-domain";
      domain.textContent = safeDomain(entry.url);
      const url = document.createElement("p");
      url.className = "archive-url";
      url.textContent = entry.url || "URL unavailable";
      let ratingNode = null;
      if (Number.isInteger(entry.rating) && entry.rating >= 1 && entry.rating <= 6) {
        ratingNode = document.createElement("div");
        renderRarity(ratingNode, entry.rating, "quality-rating archive-rating");
      }
      const date = document.createElement("time");
      date.className = "archive-date";
      const removed = new Date(entry.removed_at);
      date.textContent = Number.isNaN(removed.getTime()) ? "Removal date unavailable" : "Removed " + removed.toLocaleDateString(undefined,{dateStyle:"medium"});
      card.append(top,title,description,domain,url);
      if (ratingNode) card.append(ratingNode);
      card.append(date);
      list.append(card);
    });
  } catch (error) {
    list.replaceChildren();
    const warning = document.createElement("p");
    warning.className = "archive-empty";
    warning.textContent = "The archive couldn't load right now.";
    list.append(warning);
    console.warn("Link Vault archive could not be loaded.",error);
  }
}
function setCollectionTab(tab) {
  const archive = tab === "archive";
  $("#collection-view").hidden = archive;
  $("#archive-view").hidden = !archive;
  $("#collection-tab").classList.toggle("active",!archive);
  $("#archive-tab").classList.toggle("active",archive);
  $("#collection-tab").setAttribute("aria-selected",String(!archive));
  $("#archive-tab").setAttribute("aria-selected",String(archive));
  if (archive) loadPublicArchive();
}
$("#collection-tab").addEventListener("click",()=>setCollectionTab("collection"));
$("#archive-tab").addEventListener("click",()=>setCollectionTab("archive"));

function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem("linkvault-settings") || "{}"); } catch {}
  const settings = {theme:"dark", motion:"aurora", accent:"violet", card:"glass", speed:"normal", font:"sans", reducedMotion:window.matchMedia("(prefers-reduced-motion: reduce)").matches, sound:false, ...saved};
  applySetting("theme", settings.theme, false);
  applySetting("motion", settings.motion, false);
  applySetting("accent", settings.accent, false);
  applySetting("card", settings.card, false);
  applySetting("speed", settings.speed, false);
  applySetting("font", settings.font, false);
  applySetting("reducedMotion", settings.reducedMotion, false);
  $("#reduced-motion-toggle").setAttribute("aria-checked", String(Boolean(settings.reducedMotion)));
  soundEnabled = Boolean(settings.sound);
  $("#sound-toggle").setAttribute("aria-checked", String(soundEnabled));
  syncChoices();
}
function saveSettings() {
  const data = {
    theme: document.body.dataset.theme,
    motion: document.body.dataset.motion,
    accent: document.documentElement.dataset.accent || "violet",
    card: document.body.dataset.card,
    speed: document.body.dataset.speed || "normal",
    font: document.body.dataset.font || "sans",
    reducedMotion: document.body.dataset.reducedMotion === "true",
    sound: soundEnabled
  };
  try { localStorage.setItem("linkvault-settings", JSON.stringify(data)); } catch {}
}
function applySetting(key, value, persist=true) {
  if (key === "theme") {
    const actual = value === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : value;
    document.body.dataset.theme = actual;
    document.body.dataset.themeChoice = value;
  } else if (key === "motion") document.body.dataset.motion = value;
  else if (key === "card") document.body.dataset.card = value;
  else if (key === "speed") {
    if (["slow", "normal", "fast"].includes(value)) document.body.dataset.speed = value;
  } else if (key === "font") {
    if (["sans", "system", "serif"].includes(value)) document.body.dataset.font = value;
  } else if (key === "reducedMotion") {
    document.body.dataset.reducedMotion = String(Boolean(value));
  } else if (key === "accent") {
    const [rgb, main, secondary] = accentMap[value] || accentMap.violet;
    document.documentElement.style.setProperty("--accent-rgb", rgb);
    document.documentElement.style.setProperty("--accent", main);
    document.documentElement.style.setProperty("--accent-2", secondary);
    document.documentElement.dataset.accent = value;
  }
  if (persist) { saveSettings(); playTone(); }
  syncChoices();
}
function syncChoices() {
  $$("[data-setting]").forEach(group => {
    const key = group.dataset.setting;
    const current = key === "theme" ? (document.body.dataset.themeChoice || document.body.dataset.theme) :
      key === "motion" ? document.body.dataset.motion :
      key === "card" ? document.body.dataset.card :
      key === "speed" ? (document.body.dataset.speed || "normal") :
      key === "font" ? (document.body.dataset.font || "sans") : document.documentElement.dataset.accent || "violet";
    $$("[data-value]", group).forEach(button => button.classList.toggle("active", button.dataset.value === current));
  });
}
function openSettings() {
  document.body.classList.add("settings-visible");
  $("#settings-panel").setAttribute("aria-hidden","false");
  playTone();
}
function closeSettings() {
  document.body.classList.remove("settings-visible");
  $("#settings-panel").setAttribute("aria-hidden","true");
  playTone();
}

let activeSuggestionIndex = -1;
search.addEventListener("input", () => {
  activeSuggestionIndex = -1;
  renderLinks();
  updateSearchSuggestions();
});
search.addEventListener("focus", updateSearchSuggestions);
search.addEventListener("blur", () => setTimeout(hideSearchSuggestions, 120));
search.addEventListener("keydown", event => {
  const options = $(".search-suggestion", $("#search-suggestions"));
  if (event.key === "ArrowDown" && options.length) {
    event.preventDefault();
    activeSuggestionIndex = (activeSuggestionIndex + 1) % options.length;
  } else if (event.key === "ArrowUp" && options.length) {
    event.preventDefault();
    activeSuggestionIndex = (activeSuggestionIndex - 1 + options.length) % options.length;
  } else if (event.key === "Enter" && activeSuggestionIndex >= 0 && options[activeSuggestionIndex]) {
    event.preventDefault();
    options[activeSuggestionIndex].click();
    activeSuggestionIndex = -1;
  } else if (event.key === "Escape") {
    hideSearchSuggestions();
    activeSuggestionIndex = -1;
  }
  options.forEach((option, index) => {
    const active = index === activeSuggestionIndex;
    option.classList.toggle("active", active);
    option.setAttribute("aria-selected", String(active));
  });
  if (activeSuggestionIndex >= 0) search.setAttribute("aria-activedescendant", options[activeSuggestionIndex].id);
  else search.removeAttribute("aria-activedescendant");
});
$("#clear-search").addEventListener("click", () => { search.value=""; hideSearchSuggestions(); renderLinks(); search.focus(); });
$("#reset-search").addEventListener("click", () => { search.value=""; hideSearchSuggestions(); if (["recent","favorites"].includes($("#sort").value)) $("#sort").value = "featured"; renderLinks(); });
$("#sort").addEventListener("change", () => { renderLinks(); playTone(); });
$$(".view-button").forEach(button => button.addEventListener("click", () => {
  document.body.dataset.view = button.dataset.view;
  $$(".view-button").forEach(b => b.classList.toggle("active", b === button));
  playTone();
}));
$(".settings-open").addEventListener("click", openSettings);
$(".settings-close").addEventListener("click", closeSettings);
$("#settings-backdrop").addEventListener("click", closeSettings);
document.addEventListener("keydown", e => {
  if (e.key === "/" && !["INPUT","TEXTAREA"].includes(document.activeElement.tagName)) { e.preventDefault(); search.focus(); }
  if (e.key === "Escape") closeSettings();
});
$$("[data-setting]").forEach(group => $$("[data-value]",group).forEach(button => {
  button.addEventListener("click", () => applySetting(group.dataset.setting, button.dataset.value));
}));
$("#reduced-motion-toggle").addEventListener("click", () => {
  const enabled = $("#reduced-motion-toggle").getAttribute("aria-checked") !== "true";
  $("#reduced-motion-toggle").setAttribute("aria-checked", String(enabled));
  applySetting("reducedMotion", enabled);
});
$("#sound-toggle").addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  $("#sound-toggle").setAttribute("aria-checked", String(soundEnabled));
  saveSettings();
  if (soundEnabled) { playTone(); showToast("Interface sounds enabled"); }
});
$("#reset-settings").addEventListener("click", () => {
  try { localStorage.removeItem("linkvault-settings"); } catch {}
  soundEnabled = false;
  loadSettings();
  showToast("Appearance reset");
});
/* Temporary, same-origin Site Studio preview messages. These settings are
   memory-only and are never persisted by the public page. */
const studioPreviewMode = new URLSearchParams(window.location.search).get("studioPreview") === "1";
if (studioPreviewMode && window.parent !== window) {
  window.addEventListener("message", event => {
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
    const message = event.data;
    if (!message || message.type !== "LV_STUDIO_PREVIEW" || !message.settings || typeof message.settings !== "object") return;
    try {
    const settings=message.settings;
    const allowed=(value,values,fallback)=>values.includes(value)?value:fallback;
    const safeText=(value,fallback,limit)=>String(value??fallback).trim().slice(0,limit);
    const brand=safeText(settings["brand-name"],"linkvault",32)||"linkvault";
    $$(".brand-name, .hero-brand > span:last-of-type").forEach(node=>node.textContent=brand);
    const footerBrand=$(".footer > span:nth-child(2)");if(footerBrand)footerBrand.textContent=brand;
    const brandLink=$(".brand");if(brandLink)brandLink.setAttribute("aria-label",brand+" home");
    const content=settings.content&&typeof settings.content==="object"?settings.content:{};
    const setLabel=(selector,value,fallback)=>{
      const node=$(selector);if(!node)return;
      const dot=node.querySelector(".eyebrow-dot");
      node.textContent=safeText(value,fallback,64)||fallback;
      if(dot)node.prepend(dot);
    };
    setLabel(".hero-rule small",content["hero-label"],"YOUR COLLECTION");
    setLabel(".collection-heading .eyebrow",content["collection-eyebrow"],"THE COLLECTION");
    const heading=$(".collection-heading h1");
    if(heading){heading.textContent=safeText(content["collection-title"],"All your links",64)||"All your links";const period=document.createElement("span");period.className="period";period.textContent=".";heading.append(period);}
    const subtitle=$(".collection-heading .section-subtitle");
    if(subtitle)subtitle.textContent=safeText(content["collection-subtitle"],"Everything, exactly where you need it.",120);
    const emptyTitle=$("#empty-state h2");
    if(emptyTitle)emptyTitle.textContent=safeText(content["empty-title"],"No matches found",64);
    const visibility=settings.visibility&&typeof settings.visibility==="object"?settings.visibility:{};
    const visible=(selector,key)=>{const node=$(selector);if(node)node.hidden=visibility[key]===false;};
    visible(".hero-meta","show-hero-meta");visible(".scroll-cue","show-scroll-cue");
    visible("#archive-tab","show-archive-tab");visible(".footer","show-footer");
    applySetting("theme",allowed(settings.theme,["dark","light"],"dark"),false);
    applySetting("accent",allowed(settings.accent,["violet","blue","mint","rose"],"violet"),false);
    applySetting("card",allowed(settings["card-style"],["glass","solid","outline"],"glass"),false);
    document.body.dataset.studioBackground=allowed(settings.background,["aurora","midnight","plain"],"aurora");
    document.body.dataset.studioWidth=allowed(settings.width,["standard","wide","narrow"],"standard");
    document.body.dataset.view=allowed(settings["layout-mode"],["grid","list","compact"],"grid");
    $$(".view-button").forEach(button=>button.classList.toggle("active",button.dataset.view===document.body.dataset.view));
    document.body.dataset.motion=settings.motion===false?"none":"aurora";
    document.body.dataset.studioPreview="true";
    window.parent.postMessage({type:"LV_STUDIO_PREVIEW_APPLIED"}, window.location.origin);
    } catch (error) {
      console.error("Site Studio preview could not be applied.", error);
      window.parent.postMessage({type:"LV_STUDIO_PREVIEW_ERROR"}, window.location.origin);
    }
  });
  window.parent.postMessage({type:"LV_STUDIO_PREVIEW_READY"}, window.location.origin);
}


async function loadPublishedSiteSettings(){
 try{
  await window.__supabaseReady;
  if(!window.supabase?.createClient||!window.LINKVAULT_SUPABASE_URL||!window.LINKVAULT_SUPABASE_KEY)return;
  const c=window.supabase.createClient(window.LINKVAULT_SUPABASE_URL,window.LINKVAULT_SUPABASE_KEY);
  const {data,error}=await c.from("site_settings").select("published_settings").eq("id",true).maybeSingle();
  if(error){if(error.code!=="42P01"&&error.code!=="PGRST205")console.warn("Published site settings unavailable.",error);return}
  const s=data?.published_settings;if(!s||typeof s!=="object"||Array.isArray(s))return;
  const safe=(v,f,n)=>String(v??f).trim().slice(0,n),brand=safe(s["brand-name"],"linkvault",32)||"linkvault";
  $$(".brand-name, .hero-brand > span:last-of-type").forEach(n=>n.textContent=brand);
  const fb=$(".footer > span:nth-child(2)");if(fb)fb.textContent=brand;
  const bl=$(".brand");if(bl)bl.setAttribute("aria-label",brand+" home");
  const cp=s.content||{};
  const label=(sel,v,f)=>{const n=$(sel);if(!n)return;const dot=n.querySelector(".eyebrow-dot");n.textContent=safe(v,f,64)||f;if(dot)n.prepend(dot)};
  label(".hero-rule small",cp["hero-label"],"YOUR COLLECTION");label(".collection-heading .eyebrow",cp["collection-eyebrow"],"THE COLLECTION");
  const h=$(".collection-heading h1");if(h){h.textContent=safe(cp["collection-title"],"All your links",64)||"All your links";const period=document.createElement("span");period.className="period";period.textContent=".";h.append(period)}
  const sub=$(".collection-heading .section-subtitle");if(sub)sub.textContent=safe(cp["collection-subtitle"],"Everything, exactly where you need it.",120);
  const empty=$("#empty-state h2");if(empty)empty.textContent=safe(cp["empty-title"],"No matches found",64);
  const vis=s.visibility||{},show=(sel,k)=>{const n=$(sel);if(n)n.hidden=vis[k]===false};
  show(".hero-meta","show-hero-meta");show(".scroll-cue","show-scroll-cue");show("#archive-tab","show-archive-tab");show(".footer","show-footer");
  const allowed=(v,a,d)=>a.includes(v)?v:d;
  applySetting("theme",allowed(s.theme,["dark","light"],"dark"),false);
  applySetting("accent",allowed(s.accent,["violet","blue","mint","rose"],"violet"),false);
  applySetting("card",allowed(s["card-style"],["glass","solid","outline"],"glass"),false);
  document.body.dataset.studioBackground=allowed(s.background,["aurora","midnight","plain"],"aurora");
  document.body.dataset.studioWidth=allowed(s.width,["standard","wide","narrow"],"standard");
  document.body.dataset.view=allowed(s["layout-mode"],["grid","list","compact"],"grid");
  $$(".view-button").forEach(b=>b.classList.toggle("active",b.dataset.view===document.body.dataset.view));
  document.body.dataset.motion=s.motion===false?"none":"aurora";
 }catch(e){console.warn("Could not load published Site Studio settings.",e)}
}

$("#footer-date").textContent = "EST. 2026";
loadSettings();
renderLinks();
loadLinksFromSupabase();
loadPublishedSiteSettings();
