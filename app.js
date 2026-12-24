/* ---------- state ---------- */
const DEFAULTS = { mood: null, mood2: null, craving: null, cat: "All", genres: [], langMode: "subs", audio: "Any", format: "Any" };
// The desktop app needs the local helper (server.js), so only offer it when running on this PC.
const DESKTOP_OK = /Windows/.test(navigator.userAgent) && ["localhost", "127.0.0.1"].includes(location.hostname);
const state = Object.assign({}, DEFAULTS, { started: false, heroIdx: 0, open: DESKTOP_OK ? "app" : "web", list: [] },
  (() => { try { return JSON.parse(localStorage.getItem("moodflix2") || "{}"); } catch (e) { return {}; } })());
const save = () => { try { localStorage.setItem("moodflix2", JSON.stringify(state)); } catch (e) {} };
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const moodOf = id => MOODS.find(m => m.id === id);

const MOOD_COLOR = { tired: "#6f8cff", happy: "#ffc83d", sad: "#5b8def", stressed: "#41c7a8", bored: "#ff8a3d", romantic: "#ff5c8a",
  adventurous: "#3ddc97", angry: "#ff3b3b", lonely: "#b08cff", nostalgic: "#f0a35e", curious: "#3cc4e6" };
const EXAMPLES = ["Long day, want something funny and easy", "Heartbroken, I need a good cry", "Bored, give me something gripping",
  "Missing home, a cozy K-drama please", "I feel happy, a sweet romcom movie", "Furious at my boss, I want revenge"];
const LANG_MODES = [["subs", "Original audio + subtitles"], ["dub", "English dub"], ["english", "English only"]];
const FORMATS = ["Any", "Series", "Movie"];
const FLAGS = { Korean: "🇰🇷", Mandarin: "🇨🇳", Japanese: "🇯🇵", Hindi: "🇮🇳", Tamil: "🇮🇳", Telugu: "🇮🇳", English: "🇬🇧", Spanish: "🇪🇸", French: "🇫🇷",
  German: "🇩🇪", Italian: "🇮🇹", Portuguese: "🇧🇷", Turkish: "🇹🇷", Thai: "🇹🇭", Arabic: "🇯🇴", Danish: "🇩🇰", Swedish: "🇸🇪", Norwegian: "🇳🇴" };
const flag = l => FLAGS[l] || "🌐";
// a title is "available in" a language if that's its original audio or it has a dub in it
const inLang = (t, l) => t.audio === l || t.dub.includes(l);
const LANGS = [...new Set(TITLES.flatMap(t => [t.audio, ...t.dub]))]
  .map(l => [l, TITLES.filter(t => inLang(t, l)).length]).sort((a, b) => b[1] - a[1]);
const QUICK = ["Korean", "Mandarin", "Hindi", "Japanese", "Spanish", "Turkish"];

/* ---------- Netflix links ---------- */
const webUrl = t => "https://www.netflix.com/search?q=" + encodeURIComponent(t.title);
// The Netflix desktop app registers the `netflix:` protocol on Windows.
const appUrl = t => "netflix://www.netflix.com/search?q=" + encodeURIComponent(t.title);

function toast(msg, actionLabel, action, ms = 7000) {
  const el = $("toast");
  el.innerHTML = `<span>${msg}</span>` + (actionLabel ? `<button>${actionLabel}</button>` : "");
  el.hidden = false;
  if (actionLabel) el.querySelector("button").onclick = () => { el.hidden = true; action(); };
  clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, ms);
}

const helper = { checked: false, up: false, installed: false };
async function pingHelper() {
  try {
    const r = await fetch("/api/ping", { cache: "no-store" });
    const j = await r.json();
    helper.up = !!j.ok; helper.installed = !!j.installed;
  } catch (e) { helper.up = false; }
  helper.checked = true;
  renderDrawer();
}

async function watch(t) {
  const web = () => window.open(webUrl(t), "_blank", "noopener");
  if (state.open === "web" || !DESKTOP_OK) return web();
  try { navigator.clipboard && navigator.clipboard.writeText(t.title); } catch (e) {}
  try {
    const r = await fetch("/api/open-netflix", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: t.title }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) { toast(`Opening “${esc(t.title)}” in the Netflix app. If it lands on Home, search for it (title copied).`, null, null, 6000); return; }
    if (j.reason === "not-installed") return toast("The Netflix desktop app doesn't seem to be installed.", "Open in browser", web, 10000);
  } catch (e) {}
  toast("To open the desktop app, start MoodFlix with start.cmd (it needs a tiny local helper).", "Open in browser", web, 12000);
}

/* ---------- matching ---------- */
function passes(t) {
  if (state.cat !== "All" && t.cat !== state.cat) return false;
  if (state.genres.length && !state.genres.some(g => t.genres.includes(g))) return false;
  if (state.format !== "Any" && t.type !== state.format) return false;
  if (state.langMode === "english" && t.audio !== "English") return false;
  if (state.langMode === "dub" && !(t.audio === "English" || t.dub.includes("English"))) return false;
  if (state.audio !== "Any" && !inLang(t, state.audio)) return false;
  return true;
}
function cravingMatch(t) {
  if (!state.craving) return false;
  const k = state.craving === "ramen" ? "ramyeon" : state.craving;
  return t.food[1].toLowerCase().includes(k);
}
function score(t) {
  let s = 55;
  if (state.mood) { const i = t.moods.indexOf(state.mood); s = i === -1 ? 30 : 94 - i * 5; }
  if (state.mood2 && t.moods.includes(state.mood2)) s += 3;
  if (cravingMatch(t)) s += 7;
  if (state.genres.length) s += 2 * state.genres.filter(g => t.genres.includes(g)).length;
  return Math.min(99, s);
}
function why(t) {
  const m = moodOf(state.mood), bits = [];
  if (m && t.moods.includes(m.id)) bits.push(`Great when you're ${m.l.toLowerCase()}`);
  if (cravingMatch(t)) bits.push(`Fits your ${state.craving} craving`);
  if (state.audio !== "Any") bits.push(t.audio === state.audio ? `Original ${state.audio} audio` : `${state.audio} dub available`);
  else if (state.langMode === "dub" && t.audio !== "English") bits.push("English dub available");
  else if (t.audio !== "English") bits.push(`${t.audio} audio, subtitles on`);
  return bits.join(" · ");
}
function pick() {
  const all = TITLES.filter(passes).map(t => ({ t, s: score(t) })).sort((a, b) => b.s - a.s || a.t.title.localeCompare(b.t.title));
  return state.mood ? { best: all.filter(x => x.s >= 70), rest: all.filter(x => x.s < 70) } : { best: all, rest: [] };
}

/* ---------- small renderers ---------- */
const bg = (t, a = 0) => `background:linear-gradient(${150 + a}deg,hsl(${t.hue} 70% 38%),hsl(${(t.hue + 40) % 360} 60% 14%))`;
const inList = t => state.list.includes(t.title);
const hp = t => `<span class="hp">${TAG_ICON[t.food[3]] || "🥗"} ${t.food[3] || "Balanced"}</span>`;

function cardHtml({ t, s }, i) {
  return `<div class="card" tabindex="0" role="button" aria-label="${esc(t.title)}" data-t="${esc(t.title)}">
    <button class="heart ${inList(t) ? "on" : ""}" data-heart="${esc(t.title)}" aria-label="Add to My List" aria-pressed="${inList(t)}">${inList(t) ? "♥" : "♡"}</button>
    <div class="poster" style="${bg(t, i * 15)}"><span class="big">${t.food[0]}</span><b>${esc(t.title)}</b><small>${t.type} · ${t.year} · ${flag(t.audio)} ${t.audio}</small></div>
    <div class="ci"><span class="match">${state.mood ? s + "% match" : t.cat}</span><span class="fd">${esc(t.food[1])}</span></div>
  </div>`;
}
const rowHtml = (title, sub, list) => !list.length ? "" :
  `<div class="row"><h3>${title}</h3>${sub ? `<div class="rs">${sub}</div>` : ""}<div class="scroller">${list.map(cardHtml).join("")}</div></div>`;

function wireCards(root) {
  root.querySelectorAll(".card").forEach(c => {
    const t = TITLES.find(x => x.title === c.dataset.t);
    c.onclick = () => openModal(t);
    c.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openModal(t); } };
  });
  root.querySelectorAll("[data-heart]").forEach(h => h.onclick = e => { e.stopPropagation(); toggleList(h.dataset.heart); });
}

function toggleList(title) {
  state.list = state.list.includes(title) ? state.list.filter(x => x !== title) : [...state.list, title];
  save(); updateListCount();
  document.querySelectorAll(`[data-heart="${CSS.escape(title)}"]`).forEach(h => {
    const on = state.list.includes(title); h.classList.toggle("on", on); h.textContent = on ? "♥" : "♡"; h.setAttribute("aria-pressed", on);
  });
  toast(state.list.includes(title) ? "Added to My List ♥" : "Removed from My List", null, null, 1800);
}
const updateListCount = () => { $("listCount").textContent = state.list.length; };

/* ---------- moods, pills, drawer ---------- */
function renderMoods() {
  $("moods").innerHTML = MOODS.map(m => `<button class="mood ${state.mood === m.id ? "on" : ""}" style="--c:${MOOD_COLOR[m.id]}" role="radio" aria-checked="${state.mood === m.id}" data-id="${m.id}">
    <span class="e">${m.e}</span><span class="l">${m.l}</span></button>`).join("");
  $("moods").querySelectorAll(".mood").forEach(b => b.onclick = () => {
    state.mood = state.mood === b.dataset.id ? null : b.dataset.id;
    state.mood2 = null; state.craving = null; state.heroIdx = 0; state.started = true;
    refresh(true);
  });
  document.documentElement.style.setProperty("--accent", MOOD_COLOR[state.mood] || "#e50914");
}

function activeFilters() {
  const a = [];
  if (state.cat !== "All") a.push(["cat", state.cat]);
  state.genres.forEach(g => a.push(["genre:" + g, g]));
  if (state.langMode !== "subs") a.push(["langMode", LANG_MODES.find(l => l[0] === state.langMode)[1]]);
  if (state.audio !== "Any") a.push(["audio", `${flag(state.audio)} ${state.audio}`]);
  if (state.format !== "Any") a.push(["format", state.format]);
  return a;
}
function renderPills() {
  const bar = $("vibebar");
  bar.hidden = !state.started;
  const p = [];
  const pill = (k, label, cls = "") => `<span class="pill ${cls}">${label}<button data-rm="${esc(k)}" aria-label="Remove">✕</button></span>`;
  if (state.mood) p.push(pill("mood", `${moodOf(state.mood).e} ${moodOf(state.mood).l}`, "m"));
  if (state.mood2) p.push(pill("mood2", `+ ${moodOf(state.mood2).e} ${moodOf(state.mood2).l}`, "m"));
  if (state.craving) p.push(pill("craving", `🍽️ ${esc(state.craving)}`));
  const af = activeFilters();
  af.forEach(([k, l]) => p.push(pill(k, esc(l))));
  $("pills").innerHTML = p.join("") || `<span class="pill">Showing everything</span>`;
  $("pills").querySelectorAll("[data-rm]").forEach(b => b.onclick = () => {
    const k = b.dataset.rm;
    if (k === "mood") { state.mood = null; state.mood2 = null; } else if (k === "mood2") state.mood2 = null;
    else if (k === "craving") state.craving = null; else if (k === "cat") state.cat = "All";
    else if (k.startsWith("genre:")) state.genres = state.genres.filter(g => g !== k.slice(6));
    else if (k === "langMode") state.langMode = "subs"; else if (k === "audio") state.audio = "Any"; else if (k === "format") state.format = "Any";
    state.heroIdx = 0; refresh();
  });
  const n = af.length;
  $("tuneCount").hidden = !n; $("tuneCount").textContent = n;
}

function chips(el, items, isOn, onClick) {
  el.innerHTML = "";
  items.forEach(it => {
    const [val, label] = Array.isArray(it) ? it : [it, it];
    const b = document.createElement("button");
    b.className = "chip" + (isOn(val) ? " on" : ""); b.textContent = label; b.setAttribute("aria-pressed", isOn(val));
    b.onclick = () => { onClick(val); state.started = true; state.heroIdx = 0; refresh(); };
    el.appendChild(b);
  });
}
function renderDrawer() {
  chips($("cats"), CATS, v => state.cat === v, v => state.cat = v);
  chips($("genres"), GENRES, v => state.genres.includes(v), v => state.genres = state.genres.includes(v) ? state.genres.filter(g => g !== v) : [...state.genres, v]);
  chips($("langMode"), LANG_MODES, v => state.langMode === v, v => state.langMode = v);
  chips($("formats"), FORMATS, v => state.format === v, v => state.format = v);
  renderLangButtons();
  chips($("openMode"), [["app", "Desktop app"], ["web", "Browser"]], v => state.open === v, v => state.open = v);
  $("openHint").textContent = !DESKTOP_OK
    ? "Watch opens Netflix in your browser. On phones, it may open the Netflix app."
    : state.open === "web" ? "Opens netflix.com in a new tab."
    : !helper.checked ? "Checking…"
    : !helper.up ? "Helper not running. Start MoodFlix with start.cmd to open the desktop app; until then we'll offer the browser."
    : !helper.installed ? "Helper is running, but the Netflix app wasn't found on this PC."
    : "Netflix desktop app found ✓ Watch buttons will open it.";
}
function setLang(l) {
  state.audio = l; if (l !== "Any" && state.langMode === "english") state.langMode = "subs";
  state.started = true; state.heroIdx = 0; refresh(true);
}
function renderLangButtons() {
  const q = $("langQuick"); q.innerHTML = "";
  const shown = ["Any", ...QUICK.filter(l => LANGS.some(x => x[0] === l))];
  if (state.audio !== "Any" && !shown.includes(state.audio)) shown.push(state.audio);
  shown.forEach(l => {
    const b = document.createElement("button");
    b.className = "chip" + (state.audio === l ? " on" : ""); b.setAttribute("aria-pressed", state.audio === l);
    b.textContent = l === "Any" ? "Any language" : `${flag(l)} ${l}`;
    b.onclick = () => setLang(l); q.appendChild(b);
  });
  const more = document.createElement("button"); more.className = "chip more"; more.textContent = "More languages ▾"; more.onclick = openLangPicker; q.appendChild(more);
  $("langBtn2").textContent = (state.audio === "Any" ? "🌐 Any language" : `${flag(state.audio)} ${state.audio}`) + "  ▾";
  $("langBtn2").onclick = () => { closeDrawer(); openLangPicker(); };
}
function openLangPicker() {
  const tile = (l, n) => `<button class="langtile ${state.audio === l ? "on" : ""}" data-l="${esc(l)}"><span class="fl">${l === "Any" ? "🌐" : flag(l)}</span><b>${l === "Any" ? "Any language" : esc(l)}</b><small>${n} title${n === 1 ? "" : "s"}</small></button>`;
  $("sheet").innerHTML = `<button class="x" aria-label="Close">✕</button><div class="in" style="padding-top:28px"><h2>Choose a language</h2>
    <p class="note" style="margin:6px 0 0">Shows originally in that language, plus titles Netflix dubs into it.</p></div>
    <div class="langgrid">${tile("Any", TITLES.length)}${LANGS.map(([l, n]) => tile(l, n)).join("")}</div>`;
  showModal(); $("sheet").querySelector(".x").onclick = closeModal;
  $("sheet").querySelectorAll(".langtile").forEach(b => b.onclick = () => { closeModal(); setLang(b.dataset.l); });
}
function openDrawer() { $("scrim").hidden = false; $("drawer").classList.add("open"); $("drawer").setAttribute("aria-hidden", "false"); $("drawerClose").focus(); }
function closeDrawer() { $("scrim").hidden = true; $("drawer").classList.remove("open"); $("drawer").setAttribute("aria-hidden", "true"); }
$("tune").onclick = openDrawer; $("scrim").onclick = closeDrawer; $("drawerClose").onclick = closeDrawer;
$("drawerDone").onclick = () => { closeDrawer(); $("results").scrollIntoView({ behavior: "smooth" }); };

/* ---------- results ---------- */
function render(scroll) {
  const out = $("results");
  if (!state.started) { out.innerHTML = `<div class="placeholder">Your picks will show up here ✨</div>`; return; }
  const { best, rest } = pick();
  const all = [...best, ...rest];
  const m = moodOf(state.mood);
  if (!all.length) {
    out.innerHTML = `<div class="empty">Nothing matches all of that. <br><br><button class="btn red" id="loosen">Clear filters</button></div>`;
    $("loosen").onclick = () => { Object.assign(state, { cat: "All", genres: [], langMode: "subs", audio: "Any", format: "Any" }); refresh(); };
    return;
  }
  const top = all[state.heroIdx % all.length], t = top.t;
  let html = `<div class="hero" style="${bg(t)}"><span class="glyph" aria-hidden="true">${t.food[0]}</span>
    <div class="body">
      <span class="tag">${m ? `${m.e} TOP PICK FOR ${m.l.toUpperCase()}` : "TOP PICK"}${state.heroIdx ? ` · #${state.heroIdx % all.length + 1}` : ""}</span>
      <h2>${esc(t.title)}</h2>
      <div class="meta"><span class="match">${top.s}% match</span><span>${t.year}</span><span class="badge">${t.rating}</span><span>${t.len}</span><span>${t.cat}</span></div>
      <p class="why">${esc(why(t))}</p>
      <p class="blurb">${esc(t.blurb)}</p>
      <div class="btns">
        <button class="btn play" id="heroWatch">▶ Watch on Netflix</button>
        <button class="btn info" id="heroInfo">ⓘ Details</button>
        <button class="btn info icon" id="heroHeart" aria-label="My List">${inList(t) ? "♥" : "♡"}</button>
        ${all.length > 1 ? `<button class="btn info" id="heroNext">↻ Another pick</button>` : ""}
      </div>
      <div class="foodtag"><span class="fe">${t.food[0]}</span><div><small>Pair it with</small>${esc(t.food[1])}<br>${hp(t)}</div></div>
    </div></div>`;
  const others = all.filter(x => x !== top);
  const bestRest = others.filter(x => best.includes(x)), restRest = others.filter(x => !best.includes(x));
  if (m) html += rowHtml(`Because you're feeling ${m.l.toLowerCase()}`, m.line, bestRest);
  else html += rowHtml("More to explore", "", bestRest);
  if (m) html += rowHtml("Might still work", "", restRest);
  out.innerHTML = html;
  $("heroWatch").onclick = () => watch(t);
  $("heroInfo").onclick = () => openModal(t);
  $("heroHeart").onclick = () => { toggleList(t.title); $("heroHeart").textContent = inList(t) ? "♥" : "♡"; };
  if ($("heroNext")) $("heroNext").onclick = () => { state.heroIdx++; render(); };
  wireCards(out);
  if (scroll) out.scrollIntoView({ behavior: "smooth", block: "start" });
}

function refresh(scroll) {
  save(); renderMoods(); renderPills(); renderDrawer(); render(scroll);
}

/* ---------- modal ---------- */
function openModal(t) {
  const sh = $("sheet");
  sh.innerHTML = `
    <button class="x" aria-label="Close">✕</button>
    <div class="top" style="${bg(t)}"><h2>${esc(t.title)}</h2></div>
    <div class="in">
      <div class="meta"><span class="match">${score(t)}% match</span><span>${t.year}</span><span class="badge">${t.rating}</span><span>${t.len}</span><span>${t.type}</span></div>
      <p class="blurb">${esc(t.blurb)}</p>
      <p class="note">${t.genres.join(", ")} · Audio: ${t.audio}${t.dub.length ? " · Dub: " + t.dub.join(", ") : ""} · Subtitles available</p>
      <div class="grid2">
        <div class="panel"><h4>Why it fits</h4><p>${esc(why(t) || "Handpicked for you")}</p>
          <p style="margin-top:8px;color:#999">Moods: ${t.moods.map(id => moodOf(id).e).join(" ")}</p></div>
        <div class="panel"><h4>Food combo</h4><span class="fe">${t.food[0]}</span><p><b>${esc(t.food[1])}</b></p>
          <p style="color:#999">${esc(t.food[2])}</p>${hp(t)}</div>
      </div>
      <div class="btns" style="margin-top:22px">
        <button class="btn red" id="mWatch">▶ Watch on Netflix</button>
        <button class="btn info" id="mHeart">${inList(t) ? "♥ In My List" : "♡ Add to My List"}</button>
      </div>
      <p class="note">${state.open === "app" && DESKTOP_OK ? "Opens your Netflix desktop app if you have it." : "Opens Netflix in a new tab."} Change this in Fine-tune.</p>
    </div>`;
  showModal();
  sh.querySelector(".x").onclick = closeModal;
  $("mWatch").onclick = () => watch(t);
  $("mHeart").onclick = () => { toggleList(t.title); $("mHeart").textContent = inList(t) ? "♥ In My List" : "♡ Add to My List"; };
}
function openList() {
  const items = state.list.map(n => TITLES.find(t => t.title === n)).filter(Boolean);
  $("sheet").innerHTML = `<button class="x" aria-label="Close">✕</button><div class="in" style="padding-top:28px"><h2 style="margin-bottom:6px">♥ My List</h2>
    <p class="note" style="margin:0 0 4px">${items.length ? "Tap a title for details." : "Tap ♡ on any title to save it here."}</p></div>
    <div class="listgrid">${items.map((t, i) => cardHtml({ t, s: score(t) }, i)).join("")}</div>`;
  showModal(); $("sheet").querySelector(".x").onclick = closeModal;
  wireCards($("sheet"));
}
function showModal() { $("modal").hidden = false; document.body.style.overflow = "hidden"; $("sheet").querySelector(".x").focus(); }
function closeModal() { $("modal").hidden = true; document.body.style.overflow = ""; }
$("modal").onclick = e => { if (e.target.id === "modal") closeModal(); };
document.addEventListener("keydown", e => { if (e.key === "Escape") { closeModal(); closeDrawer(); } });
$("listBtn").onclick = openList;

/* ---------- ask (voice or text) ---------- */
const say = $("say"), mic = $("mic"), status = $("tellStatus");
function autosize() { say.style.height = "auto"; say.style.height = Math.min(say.scrollHeight, 120) + "px"; }
say.addEventListener("input", autosize);

function applyAnalysis(text) {
  const r = analyze(text);
  if (!r.moods.length && r.cat === "All" && !r.genres.length && r.format === "Any" && !r.craving) {
    status.innerHTML = `I couldn't quite tell. Try “I'm exhausted and want something funny” or “I miss home, want a sad K-drama”.`;
    return;
  }
  Object.assign(state, { mood: r.moods[0] || null, mood2: r.moods[1] || null, cat: r.cat, genres: r.genres, format: r.format,
    langMode: r.langMode, audio: r.audio || "Any", craving: r.craving, started: true, heroIdx: 0 });
  status.textContent = r.moods.length ? EMPATHY[r.moods[0]] : "Got it. Here's what fits.";
  refresh(true);
}
function runSay() {
  const t = say.value.trim();
  if (!t) { status.textContent = "Type or say something first."; say.focus(); return; }
  applyAnalysis(t);
}
$("analyze").onclick = runSay;
say.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); runSay(); } });
$("examples").innerHTML = EXAMPLES.map(x => `<button class="ex">${esc(x)}</button>`).join("");
$("examples").querySelectorAll(".ex").forEach(b => b.onclick = () => { say.value = b.textContent; autosize(); runSay(); });

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, listening = false, micError = false;
if (!SR) {
  mic.disabled = true; mic.title = "Voice isn't supported in this browser"; mic.style.opacity = .4;
  status.textContent = "Voice needs Chrome or Edge. You can still type.";
} else {
  mic.onclick = () => {
    if (listening) { rec.stop(); return; }
    rec = new SR(); rec.lang = "en-US"; rec.interimResults = true; rec.continuous = false;
    let finalText = ""; micError = false;
    rec.onstart = () => { listening = true; mic.classList.add("live"); status.textContent = "Listening… tell me how you feel."; };
    rec.onresult = e => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++)
        (e.results[i].isFinal ? (finalText += e.results[i][0].transcript + " ") : (interim += e.results[i][0].transcript));
      say.value = (finalText + interim).trim(); autosize();
    };
    rec.onerror = e => {
      micError = true;
      status.textContent = e.error === "not-allowed" || e.error === "service-not-allowed" ? "Microphone is blocked. Allow it in the browser, or type instead."
        : e.error === "no-speech" ? "I didn't hear anything. Tap the mic and try again." : `Voice failed (${e.error}). You can type instead.`;
    };
    rec.onend = () => { listening = false; mic.classList.remove("live"); if (!micError && say.value.trim()) runSay(); };
    try { rec.start(); } catch (e) {}
  };
}

/* ---------- misc ---------- */
$("surprise").onclick = () => {
  state.mood = MOODS[Math.floor(Math.random() * MOODS.length)].id;
  state.mood2 = null; state.craving = null; state.heroIdx = 0; state.started = true;
  refresh(true);
};
$("reset").onclick = () => {
  Object.assign(state, DEFAULTS, { started: false, heroIdx: 0 });
  say.value = ""; autosize(); status.textContent = ""; refresh(); scrollTo({ top: 0, behavior: "smooth" });
};
window.addEventListener("scroll", () => $("nav").classList.toggle("solid", scrollY > 30));

updateListCount();
refresh();
pingHelper();
