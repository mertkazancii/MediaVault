const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const {
  LIBRARY_ROOT,
  MEDIA_ROOT,
  makeId,
  cleanName,
  isHttpUrl,
  fileType,
  mimeExtension,
  uniqueDestination,
  hashFileStream
} = require("./paths");
const { loadDB, saveDB } = require("./db");

const WEB_CLIPPER_MAX_BYTES = 50 * 1024 * 1024;

async function importFiles(filePaths, folderId = null, inInbox = false) {
  const db = loadDB();
  const existingHashes = new Set(db.items.map((x) => x.content_hash).filter(Boolean));
  const imported = [];

  for (const source of filePaths || []) {
    try {
      const stat = await fsp.stat(source);
      if (!stat.isFile()) continue;

      const contentHash = await hashFileStream(source);
      if (existingHashes.has(contentHash)) continue;

      const type = fileType(source);
      const dir = path.join(MEDIA_ROOT, `${type}s`);
      await fsp.mkdir(dir, { recursive: true });

      const filename = cleanName(path.basename(source)) || "file";
      const destination = uniqueDestination(dir, filename);
      await fsp.copyFile(source, destination);

      const item = {
        id: makeId("item"),
        content_hash: contentHash,
        name: path.basename(source),
        original_path: source,
        stored_path: destination,
        type,
        extension: path.extname(source).toLowerCase(),
        size: stat.size,
        created_at: new Date().toISOString(),
        modified_at: stat.mtime.toISOString(),
        favorite: false,
        tags: [],
        folder_id: folderId || null,
        collection_ids: [],
        thumbnail_path: null,
        notes: "",
        source_url: "",
        inbox: !!inInbox
      };

      db.items.unshift(item);
      existingHashes.add(contentHash);
      imported.push(item);
    } catch (error) {
      console.error("Import failed:", source, error?.message || error);
    }
  }

  if (imported.length > 0) {
    saveDB(db);
  }
  return { imported, state: db };
}

async function saveDataUrlToTemp(dataUrl, suggestedName) {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(String(dataUrl || ""));
  if (!match) throw new Error("Unsupported image data payload.");
  const mime = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length) throw new Error("Image data is empty.");
  if (buffer.length > WEB_CLIPPER_MAX_BYTES) throw new Error("Image is larger than 50 MB.");

  let filename = cleanName(suggestedName || "Web clip") || "Web clip";
  if (!path.extname(filename)) {
    filename += mimeExtension(mime) || ".png";
  }
  const tempDir = path.join(LIBRARY_ROOT, ".web-clip-temp");
  await fsp.mkdir(tempDir, { recursive: true });
  const tempPath = uniqueDestination(tempDir, filename);
  await fsp.writeFile(tempPath, buffer);
  return tempPath;
}

async function downloadWebClip(url, referer, suggestedName) {
  if (!isHttpUrl(url)) throw new Error("Only http:// and https:// images are supported.");
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36",
    "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8"
  };
  if (isHttpUrl(referer)) headers.Referer = referer;

  const response = await fetch(url, { redirect: "follow", headers });
  if (!response.ok) throw new Error(`Image download failed (${response.status}).`);

  const contentType = String(response.headers.get("content-type") || "").toLowerCase();
  if (contentType.startsWith("text/html") || contentType.startsWith("application/json")) {
    throw new Error("The website returned a page instead of an image.");
  }

  const len = Number(response.headers.get("content-length") || 0);
  if (len > WEB_CLIPPER_MAX_BYTES) throw new Error("Image is larger than 50 MB.");

  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length) throw new Error("Downloaded image is empty.");
  if (buffer.length > WEB_CLIPPER_MAX_BYTES) throw new Error("Image is larger than 50 MB.");

  let filename = cleanName(suggestedName || "Web clip") || "Web clip";
  if (!path.extname(filename)) {
    let ext = mimeExtension(contentType);
    if (!ext) {
      try {
        ext = path.extname(new URL(response.url || url).pathname).toLowerCase();
      } catch {}
    }
    filename += ext || ".jpg";
  }

  const tempDir = path.join(LIBRARY_ROOT, ".web-clip-temp");
  await fsp.mkdir(tempDir, { recursive: true });
  const tempPath = uniqueDestination(tempDir, filename);
  await fsp.writeFile(tempPath, buffer);
  return tempPath;
}

function applyWebClipMetadata(itemId, { sourceUrl = "", notes = "", tags = [], collectionId = "" } = {}) {
  const db = loadDB();
  const item = db.items.find((x) => x.id === itemId);
  if (!item) return db;

  item.source_url = String(sourceUrl || "").trim();
  item.notes = String(notes || "");
  item.tags = Array.isArray(item.tags) ? item.tags : [];

  for (const raw of Array.isArray(tags) ? tags : []) {
    const tag = String(raw || "").replace(/^#+/g, "").trim();
    if (!tag) continue;
    let existing = db.tags.find((t) => t.name.toLowerCase() === tag.toLowerCase());
    if (!existing) {
      existing = { id: makeId("tag"), name: tag, color: null, created_at: new Date().toISOString() };
      db.tags.push(existing);
    }
    if (!item.tags.includes(existing.name)) item.tags.push(existing.name);
  }

  if (collectionId && db.collections.some((c) => c.id === collectionId)) {
    item.collection_ids = Array.isArray(item.collection_ids) ? [...new Set(item.collection_ids)] : [];
    if (!item.collection_ids.includes(collectionId)) item.collection_ids.push(collectionId);
  }

  saveDB(db);
  return db;
}

async function saveBrowserWebClip(payload = {}) {
  let tempPath = null;
  try {
    const imageUrl = String(payload.url || payload.imageUrl || "").trim();
    const imageDataUrl = String(payload.imageDataUrl || "").trim();
    const pageUrl = String(payload.pageUrl || "").trim();

    if (!imageDataUrl && !isHttpUrl(imageUrl)) {
      return { ok: false, message: "Only HTTP/HTTPS images or browser image data are supported." };
    }

    const before = loadDB();
    const requestedFolderId = String(payload.folderId || "").trim();
    if (requestedFolderId && !before.folders.some((f) => String(f.id) === requestedFolderId)) {
      return { ok: false, message: "The selected folder no longer exists. Refresh and try again." };
    }

    const suggestedName = String(payload.fileName || "Web clip");
    if (imageDataUrl) {
      tempPath = await saveDataUrlToTemp(imageDataUrl, suggestedName);
    } else {
      tempPath = await downloadWebClip(imageUrl, pageUrl, suggestedName);
    }

    const imported = await importFiles([tempPath], requestedFolderId || null, !!payload.inbox);
    if (!imported.imported.length) {
      return { ok: true, duplicate: true, message: "This image is already in MediaVault." };
    }

    const itemId = imported.imported[0].id;
    const state = applyWebClipMetadata(itemId, {
      sourceUrl: payload.saveSource === false ? "" : (isHttpUrl(pageUrl) ? pageUrl : (isHttpUrl(imageUrl) ? imageUrl : "")),
      notes: String(payload.notes || ""),
      tags: Array.isArray(payload.tags) ? payload.tags : [],
      collectionId: String(payload.collectionId || "").trim()
    });
    const savedItem = state.items.find((item) => item.id === itemId);
    const folder = state.folders.find((item) => String(item.id) === String(requestedFolderId));
    return {
      ok: true,
      duplicate: false,
      state,
      item: savedItem ? { id: savedItem.id, name: savedItem.name } : null,
      destination: folder ? folder.name : "All items"
    };
  } catch (error) {
    return { ok: false, message: error?.message || "MediaVault could not save this image." };
  } finally {
    if (tempPath) {
      try { fs.rmSync(tempPath, { force: true }); } catch {}
    }
  }
}

module.exports = {
  importFiles,
  downloadWebClip,
  saveDataUrlToTemp,
  applyWebClipMetadata,
  saveBrowserWebClip
};
