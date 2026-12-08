/** Blur Suite — popup. Every control with data-key="a.b" is bound to that settings path. */

let state = bxMerge(null);
let pageHost = "";
let pageNote = "Browser pages can't be blurred";
let saveTimer = null;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const getPath = (obj, path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj);
function setPath(obj, path, value) {
  const keys = path.split(".");
  const last = keys.pop();
  keys.reduce((o, k) => o[k], obj)[last] = value;
}
const parseList = (text) =>
  text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

function save(immediate) {
  clearTimeout(saveTimer);
  if (immediate) bxSave(state);
  else saveTimer = setTimeout(() => bxSave(state), 300);
}

/* ---------------- render ---------------- */

function render() {
  for (const el of $$("[data-key]")) {
    const v = getPath(state, el.dataset.key);
    if (el.type === "checkbox") el.checked = !!v;
    else if (el.type === "radio") el.checked = el.value === v;
    else if (el.hasAttribute("data-list")) {
      // Don't fight the user while they type.
      if (document.activeElement === el) continue;
      if (JSON.stringify(parseList(el.value)) !== JSON.stringify(v || [])) el.value = (v || []).join("\n");
    } else if (document.activeElement !== el || el.type === "range") el.value = v;
  }

  for (const out of $$("[data-out]")) out.textContent = `${getPath(state, out.dataset.out)} px`;

  for (const el of $$("[data-show-when]")) {
    const [path, want] = el.dataset.showWhen.split("=");
    el.hidden = String(getPath(state, path)) !== want;
  }

  const mods = ["media", "text"];
  for (const m of mods) {
    $(`[data-ind="${m}"]`).classList.toggle("on", state.enabled && state[m].enabled);
    $(`[data-panel="${m}"]`).classList.toggle("mod-off", !state[m].enabled);
  }

  document.body.classList.toggle("off", !state.enabled);
  const active = mods.filter((m) => state[m].enabled).length;
  const status = $("#status");
  status.classList.toggle("on", state.enabled);
  status.textContent = state.enabled
    ? `On — ${active} of 2 blur types active`
    : "Off — press Alt+L or use the switch";

  renderSite();
}

function renderSite() {
  const safeBtn = $("#btn-safe");
  const dot = $("#site-dot");
  if (!pageHost) {
    $("#site-host").textContent = pageNote;
    safeBtn.disabled = true;
    dot.className = "dot";
    return;
  }
  const safe = bxHostAllowed(pageHost, state.allowList);
  $("#site-host").textContent = pageHost;
  safeBtn.classList.toggle("active", safe);
  safeBtn.textContent = safe ? "Safe-listed ✓" : "Safe-list site";
  dot.className = "dot " + (safe ? "safe" : state.enabled ? "on" : "");
  dot.title = safe ? "Safe-listed: nothing is blurred here" : state.enabled ? "Blurring is active here" : "Blur Suite is off";
}

/* ---------------- input binding ---------------- */

function onInput(e) {
  const el = e.target;
  const key = el.dataset && el.dataset.key;
  if (!key) return;
  let value;
  if (el.type === "checkbox") value = el.checked;
  else if (el.type === "radio") {
    if (!el.checked) return;
    value = el.value;
  } else if (el.type === "range") value = Number(el.value);
  else if (el.hasAttribute("data-list")) value = parseList(el.value);
  else value = el.value;

  setPath(state, key, value);
  // Turning a blur type on while everything is off would otherwise look broken.
  if (/^(media|text)\.enabled$/.test(key) && value) state.enabled = true;

  render();
  const immediate = e.type === "change" && !el.hasAttribute("data-list");
  save(immediate || el.type === "checkbox" || el.type === "radio");
}

document.addEventListener("input", onInput);
document.addEventListener("change", onInput);
// Make sure a pending textarea edit is saved when the popup closes.
window.addEventListener("blur", () => saveTimer && save(true));
window.addEventListener("pagehide", () => saveTimer && save(true));

/* ---------------- tabs ---------------- */

function showTab(name) {
  $$(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === name));
  $$(".panel").forEach((p) => p.classList.toggle("active", p.dataset.panel === name));
  localStorage.setItem("bx-tab", name);
}
$$(".tab").forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));

/* ---------------- site buttons ---------------- */

$("#btn-safe").addEventListener("click", () => {
  if (bxHostAllowed(pageHost, state.allowList)) {
    state.allowList = state.allowList.filter((h) => !bxHostAllowed(pageHost, [h]));
  } else {
    state.allowList.push(pageHost);
  }
  render();
  save(true);
});

/* ---------------- more ---------------- */

$("#open-shortcuts").addEventListener("click", (e) => {
  e.preventDefault();
  chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
});

let resetArmed = false;
$("#btn-reset").addEventListener("click", (e) => {
  if (!resetArmed) {
    resetArmed = true;
    e.target.textContent = "Click again to reset everything";
    setTimeout(() => {
      resetArmed = false;
      e.target.textContent = "Reset all settings";
    }, 3000);
    return;
  }
  state = bxMerge(null);
  render();
  save(true);
  e.target.textContent = "Settings reset";
});

/* ---------------- init ---------------- */

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes[BX_STORAGE_KEY]) return;
  state = bxMerge(changes[BX_STORAGE_KEY].newValue);
  render();
});

(async () => {
  showTab(localStorage.getItem("bx-tab") || "media");
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const u = new URL(tab.url);
    if (/^https?:$/.test(u.protocol)) {
      pageHost = bxNormHost(u.hostname);
    } else if (u.protocol === "file:") {
      pageNote = "Local file (blurring works if file access is allowed)";
    }
  } catch (e) {
    /* no tab URL available */
  }
  state = await bxLoad();
  render();
})();
