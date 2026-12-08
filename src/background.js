/** Blur Suite — background service worker: keyboard shortcuts, context menu, toolbar icon. */
importScripts("shared/defaults.js");

const ICON_ON = { 16: "/icons/on-16.png", 32: "/icons/on-32.png", 48: "/icons/on-48.png", 128: "/icons/on-128.png" };
const ICON_OFF = { 16: "/icons/off-16.png", 32: "/icons/off-32.png", 48: "/icons/off-48.png", 128: "/icons/off-128.png" };

async function refreshIcon() {
  const s = await bxLoad();
  await chrome.action.setIcon({ path: s.enabled ? ICON_ON : ICON_OFF });
  await chrome.action.setTitle({ title: `Blur Suite — ${s.enabled ? "on" : "off"}` });
}

async function updateSettings(mutator) {
  const s = await bxLoad();
  mutator(s);
  await bxSave(s);
}

function sendToTab(tabId, msg, frameId) {
  const opts = typeof frameId === "number" ? { frameId } : undefined;
  return chrome.tabs.sendMessage(tabId, msg, opts).catch(() => {
    /* no content script on this page (chrome://, web store, ...) */
  });
}

/* ---------------- Context menu ---------------- */

function createMenus() {
  chrome.contextMenus.removeAll(() => {
    const all = ["page", "image", "video", "audio", "link", "frame", "editable"];
    chrome.contextMenus.create({ id: "bx-element", title: "Blur / unblur this element", contexts: all });
    chrome.contextMenus.create({ id: "bx-selection", title: "Blur selected text", contexts: ["selection"] });
    chrome.contextMenus.create({ id: "bx-sep1", type: "separator", contexts: ["all"] });
    chrome.contextMenus.create({ id: "bx-safe", title: "Never blur this site (safe list)", contexts: ["page", "frame"] });
    chrome.contextMenus.create({ id: "bx-sep2", type: "separator", contexts: ["all"] });
    chrome.contextMenus.create({ id: "bx-clear", title: "Remove manual blurs on this page", contexts: ["all"] });
  });
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab || tab.id === undefined) return;
  let host = "";
  try {
    host = bxNormHost(new URL(info.pageUrl || tab.url).hostname);
  } catch (e) {
    /* ignore */
  }
  switch (info.menuItemId) {
    case "bx-element":
      return sendToTab(tab.id, { bx: "blurElement" }, info.frameId);
    case "bx-selection":
      return sendToTab(tab.id, { bx: "blurSelection" }, info.frameId);
    case "bx-clear":
      return sendToTab(tab.id, { bx: "clearManual" });
    case "bx-safe":
      if (!host) return;
      return updateSettings((s) => {
        if (!bxHostAllowed(host, s.allowList)) s.allowList.push(host);
      });
  }
});

/* ---------------- Keyboard shortcuts ---------------- */

chrome.commands.onCommand.addListener(async (command, tab) => {
  switch (command) {
    case "reverse_status": // Alt+L — same as the original extension
      return updateSettings((s) => (s.enabled = !s.enabled));
    case "toggle_selected": {
      // Alt+K — same as the original extension
      const target = tab || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
      if (target) sendToTab(target.id, { bx: "toggleHovered" });
      return;
    }
    case "toggle_media":
      return updateSettings((s) => {
        s.media.enabled = !s.media.enabled;
        if (s.media.enabled) s.enabled = true;
      });
    case "toggle_text":
      return updateSettings((s) => {
        s.text.enabled = !s.text.enabled;
        if (s.text.enabled) s.enabled = true;
      });
  }
});

/* ---------------- Lifecycle ---------------- */

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[BX_STORAGE_KEY]) refreshIcon();
});

chrome.runtime.onInstalled.addListener(async () => {
  createMenus();
  const data = await chrome.storage.local.get(BX_STORAGE_KEY);
  if (!data[BX_STORAGE_KEY]) await bxSave(bxMerge(null));
  refreshIcon();
});

chrome.runtime.onStartup.addListener(refreshIcon);
