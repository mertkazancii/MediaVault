const BRIDGE_URL = "http://127.0.0.1:43821/clip";
const BRIDGE_KEY = "mvclipper_72f16f4a-5bc8-4c1c-9f73-0e7dfcc4d3ba";

async function bridge(payload) {
  let response;
  try {
    response = await fetch(BRIDGE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-MediaVault-Key": BRIDGE_KEY
      },
      body: JSON.stringify(payload)
    });
  } catch {
    throw new Error("Cannot connect to MediaVault. Make sure MediaVault is open and running.");
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("MediaVault returned an invalid response.");
  }
  if (!response.ok || !result?.ok) {
    throw new Error(result?.message || `MediaVault connection failed (${response.status}).`);
  }
  return result;
}

async function setupMenu() {
  try { await chrome.contextMenus.removeAll(); } catch {}
  chrome.contextMenus.create({
    id: "save-image-to-mediavault",
    title: "Save image to MediaVault…",
    contexts: ["image"]
  });
}

chrome.runtime.onInstalled.addListener(setupMenu);
chrome.runtime.onStartup.addListener(setupMenu);

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "save-image-to-mediavault" || !tab?.id || !info.srcUrl) return;
  let fileName = "Web clip";
  try {
    fileName = decodeURIComponent(new URL(info.srcUrl).pathname.split("/").pop() || fileName);
  } catch {}
  const clip = {
    imageUrl: info.srcUrl,
    pageUrl: tab.url || "",
    pageTitle: tab.title || "",
    fileName
  };
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "mv-show-overlay", clip });
  } catch {
    // Fallback: ask MediaVault directly to show its own overlay
    try {
      await bridge({ action: "show_drop_overlay", clip });
    } catch {}
  }
});

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "mv-show-overlay", clip: null });
  } catch {}
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      if (message?.type === "mv-bridge-get-state") {
        const state = await bridge({ action: "get_state" });
        sendResponse({ ok: true, state });
        return;
      }
      if (message?.type === "mv-bridge-save") {
        const result = await bridge({ action: "save_url", ...message.payload });
        sendResponse({ ok: true, result });
        return;
      }
      sendResponse({ ok: false, message: "Unknown message." });
    } catch (error) {
      sendResponse({
        ok: false,
        message: error?.message || "Cannot connect to MediaVault. Open MediaVault and try again."
      });
    }
  })();
  return true;
});
