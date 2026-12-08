/** Blur Suite — content script entry: load settings, then follow every change. */
(() => {
  bxLoad().then((s) => BX.update(s));

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[BX_STORAGE_KEY]) BX.update(bxMerge(changes[BX_STORAGE_KEY].newValue));
  });
})();
