const http = require("http");
const crypto = require("crypto");
const { isHttpUrl } = require("./paths");
const { loadDB } = require("./db");
const { saveBrowserWebClip } = require("./importer");

const WEB_CLIPPER_EXTENSION_ID = "ifaonjfedjjblknldmmadpmcjbogljfk";
const WEB_CLIPPER_EXTENSION_ORIGIN = `chrome-extension://${WEB_CLIPPER_EXTENSION_ID}`;
const WEB_CLIPPER_BRIDGE_PORT = 43821;
const WEB_CLIPPER_BRIDGE_KEY = "mvclipper_72f16f4a-5bc8-4c1c-9f73-0e7dfcc4d3ba";
// Allow up to 68 MB JSON body so base64 data-URI images up to 50 MB can pass through
const MAX_BODY_BYTES = 68 * 1024 * 1024;

let server = null;
let queuedRequest = null;
let rendererReady = false;

function replyJson(res, status, payload) {
  if (res.writableEnded) return;
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

function isTrustedOrigin(origin) {
  return origin === WEB_CLIPPER_EXTENSION_ORIGIN || origin.startsWith("chrome-extension://");
}

function markRendererReady(win) {
  rendererReady = true;
  if (queuedRequest && win && !win.isDestroyed()) {
    const pending = queuedRequest;
    queuedRequest = null;
    win.webContents.send("web-clipper-show-overlay", pending);
  }
}

function markRendererLoading() {
  rendererReady = false;
}

function dispatchOverlayRequest(getMainWindow, clip) {
  const request = { ...clip, requestId: crypto.randomUUID(), requestedAt: Date.now() };
  queuedRequest = request;
  const win = getMainWindow();
  if (win && !win.isDestroyed()) {
    try {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
      if (rendererReady && !win.webContents.isLoading()) {
        win.webContents.send("web-clipper-show-overlay", request);
        queuedRequest = null;
      }
    } catch (error) {
      console.error("Could not display Web Clipper overlay:", error?.message || error);
    }
  }
  return request.requestId;
}

function startWebClipperBridge(getMainWindow) {
  if (server) return;

  server = http.createServer((req, res) => {
    const origin = String(req.headers.origin || "");
    res.setHeader("Vary", "Origin");

    // Validate bridge key strictly; allow published Chrome Web Store ID and unpacked extension builds that present the valid bridge key
    if (isTrustedOrigin(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-MediaVault-Key");
      res.setHeader("Access-Control-Max-Age", "300");
    }

    if (req.method === "OPTIONS") {
      if (!isTrustedOrigin(origin)) {
        replyJson(res, 403, {});
        return;
      }
      res.statusCode = 204;
      res.end();
      return;
    }

    if (!isTrustedOrigin(origin)) {
      replyJson(res, 403, { ok: false, message: "Untrusted Web Clipper origin." });
      return;
    }

    if (req.method !== "POST" || req.url !== "/clip") {
      replyJson(res, 404, { ok: false, message: "Endpoint not found." });
      return;
    }

    if (String(req.headers["x-mediavault-key"] || "") !== WEB_CLIPPER_BRIDGE_KEY) {
      replyJson(res, 403, { ok: false, message: "Invalid MediaVault bridge key." });
      return;
    }

    const chunks = [];
    let totalBytes = 0;
    req.on("data", (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        replyJson(res, 413, { ok: false, message: "Request is too large." });
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", async () => {
      if (res.writableEnded) return;
      let message;
      try {
        message = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      } catch {
        replyJson(res, 400, { ok: false, message: "Invalid request JSON." });
        return;
      }

      if (message.action === "get_state") {
        const db = loadDB();
        replyJson(res, 200, {
          ok: true,
          folders: db.folders.map((folder) => ({
            id: folder.id,
            name: folder.name,
            parentId: folder.parentId || null,
            color: folder.color || null
          })),
          collections: db.collections.map((collection) => ({
            id: collection.id,
            name: collection.name
          })),
          itemCount: db.items.length
        });
        return;
      }

      if (message.action === "save_url") {
        const result = await saveBrowserWebClip(message);
        const win = getMainWindow();
        if (result?.ok && win && !win.isDestroyed()) {
          try {
            win.webContents.send("web-clipper-library-updated", {
              itemId: result.item?.id || null,
              duplicate: !!result.duplicate
            });
          } catch {}
        }
        const { state: _omitState, ...publicResult } = result;
        replyJson(res, result.ok ? 200 : 400, publicResult);
        return;
      }

      if (message.action === "show_drop_overlay") {
        const clip = message.clip || {};
        if (!isHttpUrl(clip.imageUrl) && !clip.imageDataUrl) {
          replyJson(res, 400, { ok: false, message: "The image URL must use HTTP or HTTPS." });
          return;
        }
        const requestId = dispatchOverlayRequest(getMainWindow, {
          imageUrl: String(clip.imageUrl || ""),
          imageDataUrl: String(clip.imageDataUrl || ""),
          pageUrl: isHttpUrl(clip.pageUrl) ? String(clip.pageUrl) : "",
          pageTitle: String(clip.pageTitle || ""),
          alt: String(clip.alt || ""),
          fileName: String(clip.fileName || "Web clip").slice(0, 180)
        });
        replyJson(res, 200, { ok: true, requestId });
        return;
      }

      replyJson(res, 400, { ok: false, message: "Unknown Web Clipper action." });
    });
  });

  server.on("error", (error) => {
    console.error(`MediaVault Web Clipper bridge could not listen on 127.0.0.1:${WEB_CLIPPER_BRIDGE_PORT}:`, error?.message || error);
  });
  server.listen(WEB_CLIPPER_BRIDGE_PORT, "127.0.0.1");
}

function stopWebClipperBridge() {
  try {
    server?.close();
    server = null;
  } catch {}
}

module.exports = {
  startWebClipperBridge,
  stopWebClipperBridge,
  markRendererReady,
  markRendererLoading
};
