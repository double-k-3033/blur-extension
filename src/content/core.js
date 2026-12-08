/**
 * Blur Suite — content script core.
 * Owns the shared state, the single injected stylesheet and the DOM MutationObserver
 * that feeds newly added nodes to the modules (media.js, text.js, manual.js).
 */

// eslint-disable-next-line no-var
var BX = (globalThis.__bx = globalThis.__bx || {
  settings: bxMerge(null),
  active: false,
  modules: [],
  isTop: window === window.top,
});

BX.ATTR = {
  text: "data-bx-t", // element that directly contains blurred text
  textWrap: "data-bx-tw", // span we created around a stray <body> text node
  keyword: "data-bx-k", // span wrapping a keyword match
  manual: "data-bx-m", // element blurred via right-click / Alt+K
  manualSel: "data-bx-ms", // span wrapping blurred selected text
  reveal: "data-bx-r", // element revealed via Alt+K
};

/** Hostname of the top-level page, also from inside cross-origin iframes. */
BX.topHost = (() => {
  if (BX.isTop) return location.hostname;
  const ao = location.ancestorOrigins;
  if (ao && ao.length) {
    try {
      return new URL(ao[ao.length - 1]).hostname;
    } catch (e) {
      /* ignore */
    }
  }
  return location.hostname;
})();

BX.register = (mod) => BX.modules.push(mod);

/* ------------------------------------------------------------------ */
/* Stylesheet                                                          */
/* ------------------------------------------------------------------ */

const BX_STYLE_ID = "bx-suite-style";

BX.renderStyle = () => {
  const css =
    BX.modules.map((m) => (m.css ? m.css(BX) : "")).join("\n") +
    // Alt+K "reveal" always wins: highest specificity, last in the sheet.
    `\n[${BX.ATTR.reveal}][${BX.ATTR.reveal}][${BX.ATTR.reveal}]{filter:none!important}`;

  let el = document.getElementById(BX_STYLE_ID);
  if (!el) {
    el = document.createElement("style");
    el.id = BX_STYLE_ID;
  }
  if (el.textContent !== css) el.textContent = css;
  if (!el.isConnected && document.documentElement) document.documentElement.prepend(el);
};

/* ------------------------------------------------------------------ */
/* DOM helpers                                                         */
/* ------------------------------------------------------------------ */

const BX_SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "TEMPLATE",
  "TEXTAREA",
  "TITLE",
  "HEAD",
  "IFRAME",
  "OBJECT",
]);

const BX_OWN_ATTRS = [BX.ATTR.keyword, BX.ATTR.manualSel, BX.ATTR.textWrap];

function bxIsOwnWrapper(el) {
  for (const a of BX_OWN_ATTRS) if (el.hasAttribute(a)) return true;
  return false;
}

function bxRejectElement(el) {
  return BX_SKIP_TAGS.has(el.tagName) || (el.classList && el.classList.contains("bx-ui")) || bxIsOwnWrapper(el);
}

/** True when the node sits somewhere we must never touch. */
function bxInSkippedContext(node) {
  let el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
  while (el) {
    if (bxRejectElement(el)) return true;
    el = el.parentElement;
  }
  return false;
}

/**
 * Calls cb(textNode) for every non-blank text node under root (or root itself),
 * skipping scripts/styles/our own wrappers. Nodes are collected first so cb may mutate the DOM.
 */
BX.eachTextNode = (root, cb, { skipEditable = false } = {}) => {
  if (!root || !root.isConnected) return;
  if (root.nodeType === Node.TEXT_NODE) {
    if (/\S/.test(root.nodeValue) && !bxInSkippedContext(root)) {
      if (!(skipEditable && root.parentElement && root.parentElement.isContentEditable)) cb(root);
    }
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
  if (root.nodeType === Node.ELEMENT_NODE && bxInSkippedContext(root)) return;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      if (n.nodeType === Node.ELEMENT_NODE) {
        if (bxRejectElement(n)) return NodeFilter.FILTER_REJECT;
        if (skipEditable && n.isContentEditable) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_SKIP;
      }
      return /\S/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) cb(n);
};

/**
 * Wraps every regex match inside a text node with <span attr>. Splits the node in place
 * (the original node keeps the leading text) so frameworks holding a reference keep working.
 */
BX.wrapMatches = (textNode, regex, attr) => {
  const text = textNode.nodeValue;
  regex.lastIndex = 0;
  const matches = [];
  let m;
  while ((m = regex.exec(text))) {
    if (m[0].length === 0) {
      regex.lastIndex++;
      continue;
    }
    matches.push([m.index, m.index + m[0].length]);
  }
  if (!matches.length) return 0;
  // Work from the end so earlier offsets stay valid.
  for (let i = matches.length - 1; i >= 0; i--) {
    const [start, end] = matches[i];
    if (end < textNode.length) textNode.splitText(end);
    const mid = textNode.splitText(start);
    const span = document.createElement("span");
    span.setAttribute(attr, "");
    mid.parentNode.insertBefore(span, mid);
    span.appendChild(mid);
  }
  return matches.length;
};

/** Undo wrapMatches for every span carrying attr, merging text back together. */
BX.unwrapAll = (attr, root = document) => {
  root.querySelectorAll(`span[${attr}]`).forEach((span) => {
    const parent = span.parentNode;
    if (!parent) return;
    const prev = span.previousSibling;
    const next = span.nextSibling;
    const onlyText = span.childNodes.length === 1 && span.firstChild.nodeType === Node.TEXT_NODE;
    if (onlyText && prev && prev.nodeType === Node.TEXT_NODE) {
      prev.nodeValue += span.firstChild.nodeValue;
      parent.removeChild(span);
      if (next && next.nodeType === Node.TEXT_NODE && next.parentNode === parent) {
        prev.nodeValue += next.nodeValue;
        parent.removeChild(next);
      }
      return;
    }
    while (span.firstChild) parent.insertBefore(span.firstChild, span);
    parent.removeChild(span);
  });
};

/* ------------------------------------------------------------------ */
/* Mutation observer                                                   */
/* ------------------------------------------------------------------ */

let bxObserver = null;
const bxPending = new Set();
let bxFlushing = false;

function bxCollect(records) {
  for (const r of records) {
    if (r.type === "childList") r.addedNodes.forEach((n) => bxPending.add(n));
    else if (r.type === "characterData") bxPending.add(r.target);
  }
}

function bxFlush() {
  if (bxFlushing) return;
  bxFlushing = true;
  try {
    let guard = 0;
    while (bxPending.size && guard++ < 50) {
      const nodes = [...bxPending];
      bxPending.clear();
      for (const m of BX.modules) {
        if (m.onNodes && m.isActive && m.isActive(BX)) m.onNodes(nodes, BX);
      }
    }
    bxPending.clear();
    // Some SPAs rebuild <html> children; keep our stylesheet attached.
    if (!document.getElementById(BX_STYLE_ID)) BX.renderStyle();
  } finally {
    bxFlushing = false;
  }
}

/**
 * Run a DOM mutation of our own without feeding it back into the observer.
 * Page mutations queued before fn are kept.
 */
BX.mutate = (fn) => {
  if (bxObserver) bxCollect(bxObserver.takeRecords());
  try {
    return fn();
  } finally {
    if (bxObserver) bxObserver.takeRecords();
  }
};

BX.startObserver = () => {
  if (bxObserver) return;
  bxObserver = new MutationObserver((records) => {
    bxCollect(records);
    bxFlush();
  });
  bxObserver.observe(document, { childList: true, subtree: true, characterData: true });
};

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

BX.update = (settings) => {
  BX.settings = settings;
  BX.active = !!settings.enabled && !bxHostAllowed(BX.topHost, settings.allowList);
  for (const m of BX.modules) {
    try {
      m.update && m.update(BX);
    } catch (e) {
      console.warn("[Blur Suite]", m.name, e);
    }
  }
  BX.renderStyle();
  BX.startObserver();
};
