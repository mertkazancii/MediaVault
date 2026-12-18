(() => {
  if (window.__mediaVaultClipperInstalled) return;
  window.__mediaVaultClipperInstalled = true;

  let activeClip = null;
  let hostEl = null;
  let shadow = null;
  let folders = [];
  let loading = false;
  let saving = false;

  const send = (message) =>
    new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          const err = chrome.runtime.lastError;
          resolve(response || { ok: false, message: err?.message || "Extension message failed." });
        });
      } catch (error) {
        resolve({ ok: false, message: error?.message || "Extension unavailable." });
      }
    });

  function extractImageDataUrl(img) {
    try {
      const src = img.currentSrc || img.src || "";
      if (/^data:image\//i.test(src)) return src;
      if (!img.complete || !img.naturalWidth || !img.naturalHeight) return "";
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      return canvas.toDataURL("image/png");
    } catch {
      return "";
    }
  }

  function clipFromImage(target) {
    const img = target?.closest?.("img");
    if (!img) return null;
    const rawUrl = img.currentSrc || img.src || "";
    if (!rawUrl) return null;

    const isHttp = /^https?:/i.test(rawUrl);
    const isDataOrBlob = /^(data:image\/|blob:)/i.test(rawUrl);
    if (!isHttp && !isDataOrBlob) return null;

    let fileName = "Web clip";
    if (isHttp) {
      try {
        fileName = decodeURIComponent(new URL(rawUrl, location.href).pathname.split("/").pop() || fileName);
      } catch {}
    }
    if (img.alt?.trim()) fileName = img.alt.trim().slice(0, 120);

    return {
      imageUrl: isHttp ? rawUrl : "",
      imageDataUrl: isDataOrBlob ? extractImageDataUrl(img) : "",
      imgEl: img,
      pageUrl: location.href,
      pageTitle: document.title || "",
      alt: img.alt || "",
      fileName
    };
  }

  const OVERLAY_CSS = `
    :host { all: initial; }
    .mv-overlay {
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(10, 12, 18, 0.48);
      backdrop-filter: blur(4px);
      font: 13px/1.4 Inter, system-ui, -apple-system, "Segoe UI", sans-serif;
      color: #eceef2;
      pointer-events: none;
    }
    .mv-overlay * { box-sizing: border-box; }
    .mv-card {
      width: min(430px, calc(100vw - 32px));
      max-height: min(76vh, 600px);
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 14px;
      background: #18191c;
      box-shadow: 0 24px 80px rgba(0, 0, 0, 0.6);
      pointer-events: auto;
      display: flex;
      flex-direction: column;
    }
    .mv-head {
      padding: 14px 16px;
      display: flex;
      align-items: center;
      gap: 10px;
      border-bottom: 1px solid #282a31;
    }
    .mv-mark {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      display: grid;
      place-items: center;
      background: #2b2e37;
      border: 1px solid #3c404c;
      font-size: 16px;
      flex: none;
    }
    .mv-head-text { min-width: 0; flex: 1; }
    .mv-title { font-size: 14.5px; font-weight: 700; color: #f5f6f8; }
    .mv-subtitle {
      font-size: 11px;
      color: #9398a6;
      margin-top: 2px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .mv-close {
      border: 0;
      background: transparent;
      color: #a8acb8;
      font-size: 20px;
      cursor: pointer;
      width: 30px;
      height: 30px;
      border-radius: 7px;
      display: grid;
      place-items: center;
    }
    .mv-close:hover { background: #2b2e37; color: #fff; }
    .mv-status { padding: 9px 16px 4px; color: #9398a6; font-size: 11px; }
    .mv-status.mv-error { color: #f87171; }
    .mv-status.mv-success { color: #6ee7b7; }
    .mv-list { padding: 4px 10px 10px; overflow-y: auto; min-height: 80px; }
    .mv-folder {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 9px 11px;
      margin: 2px 0;
      text-align: left;
      color: #e6e8ee;
      background: transparent;
      border: 1px solid transparent;
      border-radius: 8px;
      cursor: pointer;
      font: inherit;
      font-size: 12.5px;
      transition: background 0.12s ease, border-color 0.12s ease;
    }
    .mv-folder:hover, .mv-folder.mv-over {
      background: #2b2f3c;
      border-color: #7c89c9;
    }
    .mv-icon { width: 16px; flex: none; color: #9aa3be; font-size: 14px; text-align: center; }
    .mv-folder-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
    .mv-hint {
      padding: 10px 16px;
      border-top: 1px solid #282a31;
      font-size: 11px;
      color: #787d8b;
    }
  `;

  function ensureOverlay() {
    if (hostEl && shadow) return;
    hostEl = document.createElement("div");
    hostEl.id = "mv-clipper-shadow-host";
    shadow = hostEl.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = OVERLAY_CSS;

    const wrap = document.createElement("div");
    wrap.className = "mv-overlay";
    wrap.innerHTML = `
      <div class="mv-card" role="dialog" aria-label="Save to MediaVault">
        <div class="mv-head">
          <div class="mv-mark">▣</div>
          <div class="mv-head-text">
            <div class="mv-title">Save to MediaVault</div>
            <div class="mv-subtitle">Drag the image onto a folder</div>
          </div>
          <button class="mv-close" title="Close" aria-label="Close">×</button>
        </div>
        <div class="mv-status">Loading your folders…</div>
        <div class="mv-list"></div>
        <div class="mv-hint">Drop on a folder or click to save · Drop outside to keep dragging</div>
      </div>
    `;

    shadow.appendChild(style);
    shadow.appendChild(wrap);
    document.documentElement.appendChild(hostEl);

    shadow.querySelector(".mv-close").addEventListener("click", hideOverlay);
    wrap.addEventListener("dragover", (e) => e.preventDefault());
  }

  function showOverlay(clip) {
    if (clip) activeClip = clip;
    ensureOverlay();
    const subtitle = shadow.querySelector(".mv-subtitle");
    subtitle.textContent = activeClip?.fileName || "Choose a folder or drop an image";
    renderFolders();
    loadFolders();
  }

  function hideOverlay() {
    if (hostEl) hostEl.remove();
    hostEl = null;
    shadow = null;
  }

  function setStatus(text, cls = "") {
    if (!shadow) return;
    const el = shadow.querySelector(".mv-status");
    el.textContent = text;
    el.className = `mv-status ${cls}`.trim();
  }

  function renderFolders() {
    if (!shadow) return;
    const list = shadow.querySelector(".mv-list");
    list.innerHTML = "";
    const entries = [{ id: "", name: "All items", depth: 0, root: true }, ...folders];

    if (loading && !folders.length) {
      setStatus("Loading your folders…");
      return;
    }
    setStatus(folders.length ? "Drop the image on a destination" : "No folders found. All items is available.");

    entries.forEach((folder) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mv-folder";
      btn.innerHTML = `<span class="mv-icon">${folder.root ? "▤" : "▰"}</span><span class="mv-folder-name"></span><span aria-hidden="true">›</span>`;
      btn.querySelector(".mv-folder-name").textContent = `${"　".repeat(Math.min(folder.depth || 0, 5))}${folder.name}`;

      btn.addEventListener("dragover", (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.classList.add("mv-over");
      });
      btn.addEventListener("dragleave", () => btn.classList.remove("mv-over"));
      btn.addEventListener("drop", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.classList.remove("mv-over");
        await saveToFolder(folder.id || null);
      });
      btn.addEventListener("click", () => saveToFolder(folder.id || null));
      list.appendChild(btn);
    });
  }

  async function loadFolders() {
    if (loading) return;
    loading = true;
    const response = await send({ type: "mv-bridge-get-state" });
    loading = false;
    if (!response.ok) {
      setStatus(response.message || "Cannot connect to MediaVault. Open MediaVault and try again.", "mv-error");
      return;
    }
    const raw = response.state?.folders || [];
    const byId = new Map(raw.map((f) => [String(f.id), f]));
    const depthOf = (folder) => {
      let depth = 0;
      let parent = folder.parentId;
      let guard = 0;
      while (parent && guard++ < 10) {
        depth++;
        parent = byId.get(String(parent))?.parentId || null;
      }
      return depth;
    };
    folders = raw
      .map((f) => ({ ...f, depth: depthOf(f) }))
      .sort((a, b) => a.depth - b.depth || a.name.localeCompare(b.name));
    renderFolders();
  }

  async function saveToFolder(folderId) {
    if (saving) return;
    if (!activeClip?.imageUrl && !activeClip?.imageDataUrl) {
      setStatus("Drag or right-click an image first.", "mv-error");
      return;
    }
    saving = true;
    setStatus("Saving image to MediaVault…");

    const basePayload = {
      url: activeClip.imageUrl || "",
      imageUrl: activeClip.imageUrl || "",
      imageDataUrl: activeClip.imageDataUrl || "",
      pageUrl: activeClip.pageUrl || location.href,
      pageTitle: activeClip.pageTitle || document.title,
      fileName: activeClip.fileName || "Web clip",
      folderId,
      collectionId: "",
      tags: [],
      notes: "",
      inbox: false,
      saveSource: true
    };

    let response = await send({ type: "mv-bridge-save", payload: basePayload });

    // Fallback: if direct server download failed (e.g., auth/cookies/hotlink block), try sending canvas data URL
    if ((!response.ok || !response.result?.ok) && !basePayload.imageDataUrl && activeClip.imgEl) {
      const dataUrl = extractImageDataUrl(activeClip.imgEl);
      if (dataUrl) {
        response = await send({
          type: "mv-bridge-save",
          payload: { ...basePayload, imageDataUrl: dataUrl }
        });
      }
    }

    saving = false;
    if (!response.ok || !response.result?.ok) {
      setStatus(response.message || response.result?.message || "Could not save image.", "mv-error");
      return;
    }
    setStatus(
      response.result.duplicate ? "Already in MediaVault." : `Saved to ${response.result.destination || "All items"} ✓`,
      "mv-success"
    );
    window.setTimeout(hideOverlay, 650);
  }

  document.addEventListener(
    "dragstart",
    (event) => {
      const clip = clipFromImage(event.target);
      if (!clip) return;
      activeClip = clip;
      if (clip.imageUrl) {
        try {
          event.dataTransfer?.setData("text/uri-list", clip.imageUrl);
          event.dataTransfer?.setData("text/plain", clip.imageUrl);
        } catch {}
      }
      showOverlay(clip);
    },
    true
  );

  document.addEventListener(
    "dragend",
    () => {
      window.setTimeout(() => {
        if (shadow && !saving && !shadow.querySelector(".mv-folder.mv-over")) {
          hideOverlay();
        }
      }, 700);
    },
    true
  );

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && hostEl) hideOverlay();
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "mv-show-overlay") {
      if (message.clip) activeClip = message.clip;
      showOverlay(message.clip || activeClip);
    }
  });
})();
