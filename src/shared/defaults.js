/**
 * Shared settings for Blur Suite.
 * Loaded by the background worker (importScripts), every content script frame and the popup.
 *
 * All settings live in chrome.storage.local under one key (BX_STORAGE_KEY) so a single
 * storage.onChanged event re-renders every module.
 */

const BX_STORAGE_KEY = "bx";

const BX_DEFAULTS = {
  // Master switch (Alt+L). Off on install, like the original Blur extension.
  enabled: false,
  // Hostnames where nothing is blurred (manual blurs still apply).
  allowList: [],
  // Strength used for right-click / Alt+K manual blurs.
  manualLevel: 12,

  // 1) Image & video blur — ported from "Blur. The Image and Video blur extension".
  media: {
    enabled: true,
    level: 50,
    images: true,
    videos: true,
    iframes: true,
    graphics: true, // SVG & canvas
    shadowDOM: false, // performance intensive
    hoverReveal: false,
  },

  // 2) Text blur.
  text: {
    enabled: false,
    level: 5,
    mode: "all", // "all" | "keywords"
    keywords: [],
    caseSensitive: false,
    wholeWord: false,
    formFields: true, // inputs / textareas in "all" mode
    hoverReveal: true,
  },
};

/** Merge stored settings over defaults (one level deep for module objects). */
function bxMerge(stored) {
  const out = JSON.parse(JSON.stringify(BX_DEFAULTS));
  if (!stored || typeof stored !== "object") return out;
  for (const key of Object.keys(out)) {
    if (!(key in stored)) continue;
    const def = out[key];
    const val = stored[key];
    if (def && typeof def === "object" && !Array.isArray(def)) {
      out[key] = Object.assign(def, val && typeof val === "object" ? val : {});
    } else {
      out[key] = val;
    }
  }
  return out;
}

function bxLoad() {
  return new Promise((resolve) => {
    chrome.storage.local.get(BX_STORAGE_KEY, (data) => resolve(bxMerge(data && data[BX_STORAGE_KEY])));
  });
}

function bxSave(settings) {
  return chrome.storage.local.set({ [BX_STORAGE_KEY]: settings });
}

function bxEscapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Normalise a hostname for allow-list comparisons. */
function bxNormHost(host) {
  return String(host || "").trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

/** True when host is on the allow list (exact host or any subdomain of an entry). */
function bxHostAllowed(host, allowList) {
  const h = bxNormHost(host);
  if (!h) return false;
  return (allowList || []).some((entry) => {
    const e = bxNormHost(entry);
    return e && (h === e || h.endsWith("." + e));
  });
}

