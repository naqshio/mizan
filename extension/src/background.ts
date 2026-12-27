import { STORAGE_LAST, STORAGE_ORIGIN, verify } from "./shared.js";

const MENU_ID = "mizan-verify-selection";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: MENU_ID, title: "Verify with MIZAN", contexts: ["selection"] });
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId !== MENU_ID || !info.selectionText) return;
  void (async () => {
    const stored = await chrome.storage.sync.get(STORAGE_ORIGIN);
    const origin = typeof stored[STORAGE_ORIGIN] === "string" ? (stored[STORAGE_ORIGIN] as string) : null;
    if (!origin) {
      await chrome.runtime.openOptionsPage();
      return;
    }
    await chrome.action.setBadgeText({ text: "…" });
    try {
      const result = await verify(origin, info.selectionText ?? "");
      await chrome.storage.session.set({ [STORAGE_LAST]: { text: info.selectionText, result } });
      await chrome.action.setBadgeBackgroundColor({ color: result.status === "matched" ? "#3CC79A" : "#D6B46E" });
      await chrome.action.setBadgeText({ text: result.status === "matched" ? "✓" : "?" });
    } catch (error) {
      await chrome.storage.session.set({ [STORAGE_LAST]: { text: info.selectionText, error: error instanceof Error ? error.message : "Lookup failed" } });
      await chrome.action.setBadgeBackgroundColor({ color: "#F06A6A" });
      await chrome.action.setBadgeText({ text: "!" });
    }
  })();
});
