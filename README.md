# Blur Suite — Image, Video & Text Blur

One Chrome extension (Manifest V3) with two blur tools and a single popup.

| Tool | What it blurs |
| --- | --- |
| **1. Image & video** | Images, background images, videos, iframes, SVG/canvas. Ported from the installed *"Blur. The Image and Video blur extension"* (v6.0.3), with the same selectors, per-type toggles, Shadow DOM option and Alt+K / Alt+L shortcuts. |
| **2. Text** | *All text* mode blurs every text element and, optionally, form fields. *Keywords* mode blurs only your words or phrases, with match-case, whole-word and `/regex/` support. |

Also available:

- **Master switch.** It's off on install, like the original extension.
- **Safe list.** Nothing is blurred on the sites in it.
- **Unblur on mouse hover.** Can be set separately for each tool.
- **Right-click menu:**
  - *Blur / unblur this element*
  - *Blur selected text*
  - *Never blur this site*
  - *Remove manual blurs on this page*

  Manual blurs work even while the master switch is off.

## Install (unpacked)

1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and pick this folder (`blur_extension`).
3. Pin **Blur Suite** to the toolbar, open the popup and turn it on.
4. **Turn off the original "Blur. The Image and Video blur extension".** If both run, images are blurred twice and the Alt+K / Alt+L shortcuts clash.
5. Reload tabs that were already open, because content scripts only load on new page loads.

To allow local files: on the extension's details page, turn on **Allow access to file URLs**.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Alt+L | Turn Blur Suite on / off |
| Alt+K | Toggle what's under the mouse: reveal it if blurred, otherwise blur it |
| *(unset)* | Toggle image & video / text blur separately. Set these at `chrome://extensions/shortcuts`. |

## Limitations

- Chrome's address bar, tab titles and the link-preview bubble in the bottom corner are part of the browser. No extension can blur them.
- `chrome://` pages and the Chrome Web Store cannot run extensions.
- Text blur doesn't reach inside Shadow DOM components. The image/video *Shadow DOM blur* option does.

## Layout

```
manifest.json
icons/                 on-*.png / off-*.png toolbar icons
src/background.js      shortcuts, right-click menu, icon state
src/shared/defaults.js settings schema, storage helpers
src/content/core.js    shared state, single injected stylesheet, MutationObserver
src/content/media.js   1. image & video blur (port of the original filter.js)
src/content/text.js    2. text blur (all text / keywords)
src/content/manual.js  right-click blur, blur selection, Alt+K
src/content/main.js    loads settings and follows changes
src/popup/             popup UI
```

All settings are stored under one `chrome.storage.local` key (`bx`), so every open tab updates as soon as you change something in the popup.

## Credits

The image & video blur engine is based on **"Blur. The Image and Video blur extension"** by Fhazer. Check that project's license before publishing this extension to the Chrome Web Store.
