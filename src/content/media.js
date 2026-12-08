/**
 * Module 1 — Image & video blur.
 *
 * Ported from the installed "Blur. The Image and Video blur extension" (v6.0.3, filter.js):
 * same element selectors, same per-type toggles (images / videos / iframes / graphics),
 * same optional Shadow DOM support, now driven by Blur Suite's shared settings.
 *
 * Changes from the original:
 *  - closed-shadow fallback only targets custom elements and uses setProperty(..., "important")
 *    (the original's `style.filter = "blur(..) !important"` was silently ignored by the browser);
 *  - cleanup only touches elements this module blurred, not every inline blur on the page;
 *  - optional "reveal on hover".
 */
(() => {
  // Same selector groups as the original constants.js (BLUR_SELECTORS).
  const SELECTORS = {
    images: ["img", 'div[style*="url"]', 'span[style*="url"]', 'a[style*="url"]', 'i[style*="url"]'],
    videos: ["video"],
    iframes: ["iframe", "embed", "object"],
    graphics: ["svg", "canvas"],
  };

  // Heuristic from the original for hosts whose (closed) shadow DOM likely holds media.
  const MEDIA_PATTERNS = ["video", "image", "img", "media", "player", "gallery", "carousel", "slider", "photo", "picture", "avatar"];

  const SHADOW_STYLE_ATTR = "data-bx-shadow-style";
  const SHADOW_HOST_ATTR = "data-bx-shadow-host";

  let shadowTimer = null;

  const cfg = () => BX.settings.media;
  const isActive = () => BX.active && cfg().enabled;

  function selectors() {
    const c = cfg();
    let list = [];
    for (const key of Object.keys(SELECTORS)) if (c[key]) list = list.concat(SELECTORS[key]);
    return list;
  }

  function buildCSS() {
    const list = selectors();
    if (!list.length) return "";
    const c = cfg();
    let css = `${list.join(",")}{filter:blur(${Number(c.level) || 1}px)!important}`;
    if (c.hoverReveal) css += `\n${list.map((s) => s + ":hover").join(",")}{filter:none!important}`;
    return css;
  }

  /* ---------------- Shadow DOM (advanced, opt-in) ---------------- */

  function shouldBlurShadowHost(el) {
    const tag = el.tagName.toLowerCase();
    if (!tag.includes("-")) return false; // only custom elements can host shadow DOM we cannot see
    const cls = typeof el.className === "string" ? el.className.toLowerCase() : "";
    const id = (el.id || "").toLowerCase();
    return MEDIA_PATTERNS.some((p) => tag.includes(p) || cls.includes(p) || id.includes(p));
  }

  function processShadowRoot(root, css) {
    let style = root.querySelector(`style[${SHADOW_STYLE_ATTR}]`);
    if (!style) {
      style = document.createElement("style");
      style.setAttribute(SHADOW_STYLE_ATTR, "");
      root.prepend(style);
    }
    if (style.textContent !== css) style.textContent = css;
    root.querySelectorAll("*").forEach((el) => {
      if (el.shadowRoot) processShadowRoot(el.shadowRoot, css);
    });
  }

  function processShadowDOM(scope = document) {
    const css = buildCSS() + `\n[${BX.ATTR.reveal}]{filter:none!important}`;
    const level = Number(cfg().level) || 1;
    const els = scope.querySelectorAll ? [...scope.querySelectorAll("*")] : [];
    if (scope.nodeType === Node.ELEMENT_NODE) els.unshift(scope);
    for (const el of els) {
      if (el.shadowRoot) {
        processShadowRoot(el.shadowRoot, css);
      } else if (shouldBlurShadowHost(el) && !el.hasAttribute(SHADOW_HOST_ATTR)) {
        el.setAttribute(SHADOW_HOST_ATTR, "");
        el.style.setProperty("filter", `blur(${level}px)`, "important");
      }
    }
  }

  function removeShadowDOMBlur() {
    const walk = (scope) => {
      scope.querySelectorAll("*").forEach((el) => {
        if (el.shadowRoot) {
          el.shadowRoot.querySelectorAll(`style[${SHADOW_STYLE_ATTR}]`).forEach((s) => s.remove());
          walk(el.shadowRoot);
        }
      });
    };
    walk(document);
    document.querySelectorAll(`[${SHADOW_HOST_ATTR}]`).forEach((el) => {
      el.removeAttribute(SHADOW_HOST_ATTR);
      el.style.removeProperty("filter");
    });
  }

  function syncShadow() {
    const want = isActive() && cfg().shadowDOM;
    removeShadowDOMBlur();
    clearInterval(shadowTimer);
    shadowTimer = null;
    if (!want) return;
    const run = () => processShadowDOM(document);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run, { once: true });
    else run();
    // Shadow roots are often attached after insertion and their insides are not observable
    // from the document, so re-scan periodically while this option is on.
    shadowTimer = setInterval(run, 2000);
  }

  BX.register({
    name: "media",
    isActive,
    css: () => (isActive() ? buildCSS() : ""),
    update() {
      const key = JSON.stringify([isActive(), cfg()]);
      if (key === this._key) return;
      this._key = key;
      syncShadow();
    },
    onNodes(nodes) {
      if (!cfg().shadowDOM) return;
      for (const n of nodes) {
        if (n.nodeType === Node.ELEMENT_NODE && n.isConnected) processShadowDOM(n);
      }
    },
  });
})();
