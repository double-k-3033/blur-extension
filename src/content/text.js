/**
 * Module 2 — Text blur.
 *
 *  mode "all":      every element that directly contains text is marked data-bx-t and blurred
 *                   (no DOM restructuring, so page scripts keep working). Form fields optional.
 *  mode "keywords": only matches of your keyword list are wrapped in <span data-bx-k> and blurred.
 *                   A keyword line written as /pattern/flags is used as a regular expression.
 */
(() => {
  const A = BX.ATTR;
  const FORM_SEL =
    'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"])' +
    ':not([type="color"]):not([type="image"]):not([type="file"]),textarea,select';

  const cfg = () => BX.settings.text;
  const isActive = () => BX.active && cfg().enabled;
  const mode = () => (cfg().mode === "keywords" ? "keywords" : "all");

  /* ---------------- "all" mode ---------------- */

  function markText(t) {
    const parent = t.parentElement;
    if (!parent) return;
    if (parent === document.body || parent === document.documentElement) {
      // A stray text node directly in <body>: blurring <body> would blur the whole page,
      // so give it its own span instead.
      BX.mutate(() => {
        const span = document.createElement("span");
        span.setAttribute(A.textWrap, "");
        span.setAttribute(A.text, "");
        parent.insertBefore(span, t);
        span.appendChild(t);
      });
      return;
    }
    if (!parent.hasAttribute(A.text)) parent.setAttribute(A.text, "");
  }

  function unmarkAll() {
    document.querySelectorAll(`[${A.text}]`).forEach((el) => el.removeAttribute(A.text));
    BX.mutate(() => BX.unwrapAll(A.textWrap));
  }

  /* ---------------- "keywords" mode ---------------- */

  let keywordRe = null;

  function buildKeywordRegex() {
    const c = cfg();
    const plain = [];
    const custom = [];
    for (const raw of c.keywords || []) {
      const k = String(raw).trim();
      if (!k) continue;
      const m = k.match(/^\/(.+)\/([a-z]*)$/i);
      if (m) {
        try {
          new RegExp(m[1]); // validate
          custom.push(`(?:${m[1]})`);
        } catch (e) {
          plain.push(bxEscapeRe(k));
        }
      } else {
        plain.push(bxEscapeRe(k));
      }
    }
    if (!plain.length && !custom.length) return null;
    plain.sort((a, b) => b.length - a.length); // longest first
    let body = plain.length ? `(?:${plain.join("|")})` : "";
    if (body && c.wholeWord) body = String.raw`(?<![\p{L}\p{N}_])${body}(?![\p{L}\p{N}_])`;
    const parts = [body, ...custom].filter(Boolean);
    try {
      return new RegExp(parts.join("|"), "gu" + (c.caseSensitive ? "" : "i"));
    } catch (e) {
      // A user regex may not be valid with the "u" flag.
      return new RegExp(parts.join("|"), "g" + (c.caseSensitive ? "" : "i"));
    }
  }

  function wrapKeywords(root) {
    if (!keywordRe) return;
    BX.mutate(() => BX.eachTextNode(root, (t) => BX.wrapMatches(t, keywordRe, A.keyword), { skipEditable: true }));
  }

  /* ---------------- module ---------------- */

  function process(root) {
    if (mode() === "all") BX.eachTextNode(root, markText);
    else wrapKeywords(root);
  }

  function buildCSS() {
    const c = cfg();
    const lvl = Number(c.level) || 1;
    let css = "";
    if (mode() === "all") {
      css += `[${A.text}]{filter:blur(${lvl}px)!important}`;
      // Children of an already-blurred element are blurred by their ancestor; don't stack.
      css += `\n[${A.text}] [${A.text}]{filter:none!important}`;
      if (c.hoverReveal) css += `\n[${A.text}]:hover{filter:none!important}`;
      if (c.formFields) {
        css += `\n:is(${FORM_SEL}){filter:blur(${lvl}px)!important}`;
        css += `\n:is(${FORM_SEL}):focus${c.hoverReveal ? `,:is(${FORM_SEL}):hover` : ""}{filter:none!important}`;
      }
    } else {
      css += `span[${A.keyword}]{filter:blur(${lvl}px)!important}`;
      if (c.hoverReveal) css += `\nspan[${A.keyword}]:hover{filter:none!important}`;
    }
    return css;
  }

  BX.register({
    name: "text",
    isActive,
    css: () => (isActive() ? buildCSS() : ""),
    update() {
      const c = cfg();
      const key = JSON.stringify([isActive(), mode(), c.keywords, c.caseSensitive, c.wholeWord]);
      if (key === this._key) return;
      this._key = key;
      unmarkAll();
      BX.mutate(() => BX.unwrapAll(A.keyword));
      keywordRe = null;
      if (!isActive()) return;
      if (mode() === "keywords") keywordRe = buildKeywordRegex();
      process(document.body || document.documentElement);
    },
    onNodes(nodes) {
      for (const n of nodes) process(n);
    },
  });
})();
