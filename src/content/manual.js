/**
 * Manual blur — works on every page, even when the master switch is off.
 *
 *  - Right-click → "Blur this element" / "Blur selected text" / "Remove manual blurs on this page"
 *  - Alt+K (from the original Blur extension): reveal / re-blur whatever is under the mouse,
 *    or blur it if nothing there is blurred.
 */
(() => {
  const A = BX.ATTR;
  const MEDIA_TAGS = new Set(["IMG", "VIDEO", "IFRAME", "CANVAS", "SVG", "PICTURE", "EMBED", "OBJECT"]);

  let lastContextTarget = null;
  document.addEventListener(
    "contextmenu",
    (e) => {
      lastContextTarget = e.target && e.target.nodeType === Node.ELEMENT_NODE ? e.target : e.target && e.target.parentElement;
    },
    true
  );

  function blurElement() {
    const el = lastContextTarget;
    if (!el || !el.isConnected) return;
    if (el.hasAttribute(A.manual)) el.removeAttribute(A.manual);
    else {
      el.removeAttribute(A.reveal);
      el.setAttribute(A.manual, "");
    }
  }

  /** Wrap each text piece of the current selection in its own span (keeps page structure intact). */
  function blurSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    const jobs = [];
    for (let i = 0; i < sel.rangeCount; i++) {
      const range = sel.getRangeAt(i);
      const root = range.commonAncestorContainer;
      const texts = [];
      if (root.nodeType === Node.TEXT_NODE) texts.push(root);
      else {
        const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (w.nextNode()) if (range.intersectsNode(w.currentNode)) texts.push(w.currentNode);
      }
      for (const t of texts) {
        const start = t === range.startContainer ? range.startOffset : 0;
        const end = t === range.endContainer ? range.endOffset : t.length;
        if (end > start && /\S/.test(t.nodeValue.slice(start, end))) jobs.push([t, start, end]);
      }
    }
    BX.mutate(() => {
      for (const [t, start, end] of jobs) {
        if (end < t.length) t.splitText(end);
        const target = start > 0 ? t.splitText(start) : t;
        const span = document.createElement("span");
        span.setAttribute(A.manualSel, "");
        target.parentNode.insertBefore(span, target);
        span.appendChild(target);
      }
    });
    sel.removeAllRanges();
  }

  function clearManual() {
    document.querySelectorAll(`[${A.manual}],[${A.reveal}]`).forEach((el) => {
      el.removeAttribute(A.manual);
      el.removeAttribute(A.reveal);
    });
    BX.mutate(() => BX.unwrapAll(A.manualSel));
  }

  const isBlurred = (el) => {
    const f = getComputedStyle(el).filter;
    return !!f && f !== "none" && /blur\((?!0px\))/.test(f);
  };
  const hasBgImage = (el) => /url\(/.test(el.getAttribute("style") || "");

  /** Alt+K — toggle what is under the mouse (generalised from the original toggleSelected). */
  function toggleHovered() {
    const hovered = [...document.querySelectorAll(":hover")];
    if (!hovered.length) return;

    // 1) Something here was revealed with Alt+K → blur it again.
    const revealed = hovered.filter((el) => el.hasAttribute(A.reveal));
    if (revealed.length) {
      revealed.forEach((el) => el.removeAttribute(A.reveal));
      return;
    }
    // 2) Something here is blurred (by any module or manually) → reveal it.
    const blurred = hovered.filter((el) => el !== document.documentElement && isBlurred(el));
    if (blurred.length) {
      blurred.forEach((el) => el.setAttribute(A.reveal, ""));
      return;
    }
    // 3) Nothing blurred → blur the deepest hovered media element (or the deepest element).
    const deepest = hovered[hovered.length - 1];
    const media = [...hovered].reverse().find((el) => MEDIA_TAGS.has(el.tagName.toUpperCase()) || hasBgImage(el));
    const target = media || deepest;
    if (target && target !== document.body && target !== document.documentElement) target.setAttribute(A.manual, "");
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || !msg.bx) return;
    switch (msg.bx) {
      case "blurElement":
        return blurElement();
      case "blurSelection":
        return blurSelection();
      case "clearManual":
        return clearManual();
      case "toggleHovered":
        return toggleHovered();
    }
  });

  BX.register({
    name: "manual",
    isActive: () => false,
    css: () => {
      const lvl = Number(BX.settings.manualLevel) || 12;
      return `[${A.manual}][${A.manual}],span[${A.manualSel}][${A.manualSel}]{filter:blur(${lvl}px)!important}`;
    },
  });
})();
