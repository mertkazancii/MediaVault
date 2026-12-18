const { ipcMain, shell, dialog, clipboard, app } = require("electron");
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const crypto = require("crypto");
const {
  LIBRARY_ROOT,
  BACKUPS_ROOT,
  TRASH_ROOT,
  makeId,
  cleanName,
  fileType,
  mimeForExtension,
  uniqueDestination,
  timestampLabel
} = require("./paths");
const {
  ensureLibrary,
  loadDB,
  saveDB,
  readUndoRecord,
  writeUndoRecord,
  clearUndoRecord
} = require("./db");
const {
  existingThumbnailPath,
  newThumbnailPath,
  deleteThumbnailsFor,
  getOrCreateThumbnail,
  readImageDimensions
} = require("./thumbnails");
const { importFiles, saveBrowserWebClip } = require("./importer");
const { createBackupSnapshot, restoreBackupSnapshot, removeDirectoryAsync } = require("./backup");
const { markRendererReady } = require("./clipper-bridge");

function parseClipboardPathText(text) {
  return String(text || "")
    .split(/\r?\n|\0/g)
    .map((v) => v.trim().replace(/^"(.*)"$/, "$1"))
    .map((v) => {
      if (/^file:\/\//i.test(v)) {
        try {
          return decodeURIComponent(v.replace(/^file:\/\//i, "")).replace(/^\/([A-Za-z]:)/, "$1");
        } catch {
          return v.replace(/^file:\/\//i, "").replace(/^\/([A-Za-z]:)/, "$1");
        }
      }
      return v;
    })
    .filter((v) => v && (/^[A-Za-z]:[\\/]/.test(v) || /^\\\\[^\\]+\\/.test(v) || (path.isAbsolute(v) && v.length > 1)))
    .filter((v) => {
      try { return fs.existsSync(v) && fs.statSync(v).isFile(); } catch { return false; }
    });
}

function getClipboardFilePaths() {
  const formats = clipboard.availableFormats ? clipboard.availableFormats() : [];
  const fileFormat = formats.find((f) => /filenamew/i.test(f)) || formats.find((f) => /filename/i.test(f));
  if (fileFormat && clipboard.readBuffer) {
    try {
      const buffer = clipboard.readBuffer(fileFormat);
      const text = /w$/i.test(fileFormat) ? buffer.toString("utf16le") : buffer.toString("utf8");
      const paths = parseClipboardPathText(text);
      if (paths.length) return paths;
    } catch {}
  }
  const uriFormat = formats.find((f) => /uri-list/i.test(f));
  if (uriFormat && clipboard.readBuffer) {
    try {
      const paths = parseClipboardPathText(clipboard.readBuffer(uriFormat).toString("utf8"));
      if (paths.length) return paths;
    } catch {}
  }
  try {
    return parseClipboardPathText(clipboard.readText ? clipboard.readText() : "");
  } catch {
    return [];
  }
}

function registerIpcHandlers({ getMainWindow, setTrayLanguage }) {
  ipcMain.handle("get-app-info", () => ({
    version: app.getVersion(),
    libraryRoot: LIBRARY_ROOT,
    backupsRoot: BACKUPS_ROOT
  }));

  ipcMain.handle("set-language", (_, lang) => {
    setTrayLanguage?.(lang === "tr" ? "tr" : "en");
    return true;
  });

  ipcMain.handle("get-state", () => loadDB());

  ipcMain.handle("choose-import-files", async () => {
    const result = await dialog.showOpenDialog({
      title: "Import media",
      properties: ["openFile", "multiSelections"],
      filters: [
        {
          name: "Media & Files",
          extensions: [
            "jpg", "jpeg", "png", "gif", "webp", "bmp", "svg", "avif", "heic",
            "mp4", "webm", "mov", "mkv", "avi", "m4v", "wmv",
            "pdf", "zip", "psd", "txt"
          ]
        },
        { name: "All files", extensions: ["*"] }
      ]
    });
    return result.canceled ? [] : result.filePaths;
  });

  ipcMain.handle("import-files", (_, { paths = [], folderId = null, inInbox = false } = {}) =>
    importFiles(paths, folderId, inInbox)
  );

  ipcMain.handle("save-web-clip", async (_, payload = {}) => {
    const result = await saveBrowserWebClip(payload);
    return result;
  });

  ipcMain.handle("paste-clipboard", async (_, { folderId = null, inInbox = false } = {}) => {
    ensureLibrary();
    let paths = getClipboardFilePaths();
    let tempImagePath = null;

    if (!paths.length && clipboard.hasImage && clipboard.hasImage()) {
      try {
        const image = clipboard.readImage();
        if (image && !image.isEmpty()) {
          const tempDir = path.join(LIBRARY_ROOT, ".clipboard-imports");
          await fsp.mkdir(tempDir, { recursive: true });
          tempImagePath = path.join(tempDir, `Clipboard ${timestampLabel()}.png`);
          await fsp.writeFile(tempImagePath, image.toPNG());
          paths = [tempImagePath];
        }
      } catch {}
    }

    if (!paths.length) {
      return { ok: false, message: "Clipboard does not contain an importable file or image.", state: loadDB(), imported: [] };
    }

    const result = await importFiles(paths, folderId, inInbox);
    const state = result.state;

    if (tempImagePath) {
      try { fs.rmSync(tempImagePath, { force: true }); } catch {}
      const importedIds = new Set((result.imported || []).map((item) => item.id));
      if (importedIds.size) {
        state.items = state.items.map((item) =>
          importedIds.has(item.id) ? { ...item, original_path: "Clipboard" } : item
        );
        saveDB(state);
      }
    }

    return { ok: true, state, imported: result.imported || [] };
  });

  ipcMain.handle("get-item-metadata", async (_, filePath) => {
    try {
      if (!filePath || !fs.existsSync(filePath)) return null;
      const stat = await fsp.stat(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const type = fileType(filePath);
      let dimensions = null;
      if (type === "image") {
        const fh = await fsp.open(filePath, "r");
        try {
          const size = Math.min(stat.size, 256 * 1024);
          const buffer = Buffer.alloc(size);
          await fh.read(buffer, 0, size, 0);
          dimensions = readImageDimensions(buffer, ext);
        } finally {
          await fh.close();
        }
      }
      return {
        name: path.basename(filePath),
        path: filePath,
        extension: ext,
        type,
        size: stat.size,
        createdAt: stat.birthtime.toISOString(),
        modifiedAt: stat.mtime.toISOString(),
        width: dimensions?.width || null,
        height: dimensions?.height || null
      };
    } catch {
      return null;
    }
  });

  ipcMain.handle("warm-thumbnails", async () => {
    const db = loadDB();
    const media = db.items.filter((x) => (x.type === "image" || x.type === "video") && x.stored_path);
    let generated = 0;
    for (const item of media) {
      const thumb = await getOrCreateThumbnail(item.stored_path);
      if (thumb) generated++;
    }
    return { ok: true, count: generated };
  });

  // Backward-compatible thumbnail & asset IPCs
  ipcMain.handle("get-thumbnail-data-url", async (_, filePath) => {
    try {
      const out = await getOrCreateThumbnail(filePath);
      if (!out || !fs.existsSync(out)) return "";
      const mime = mimeForExtension(path.extname(out));
      const data = await fsp.readFile(out);
      return `data:${mime};base64,${data.toString("base64")}`;
    } catch {
      return "";
    }
  });

  ipcMain.handle("save-video-thumbnail", async (_, { filePath, dataUrl }) => {
    try {
      if (!filePath || !dataUrl || !dataUrl.startsWith("data:image/")) return "";
      const ext = dataUrl.startsWith("data:image/jpeg") ? ".jpg" : ".png";
      const out = newThumbnailPath(filePath, ext);
      const base64 = dataUrl.split(",")[1];
      await fsp.writeFile(out, Buffer.from(base64, "base64"));
      return out;
    } catch {
      return "";
    }
  });

  ipcMain.handle("get-asset-data-url", async (_, filePath) => {
    try {
      if (!filePath || !fs.existsSync(filePath)) return "";
      const mime = mimeForExtension(path.extname(filePath));
      if (!mime.startsWith("image/")) return "";
      const data = await fsp.readFile(filePath);
      return `data:${mime};base64,${data.toString("base64")}`;
    } catch {
      return "";
    }
  });

  ipcMain.handle("set-items-inbox", (_, { ids = [], inbox = true } = {}) => {
    const db = loadDB();
    const wanted = new Set((ids || []).map(String));
    db.items.forEach((item) => {
      if (wanted.has(String(item.id))) item.inbox = !!inbox;
    });
    return saveDB(db);
  });

  ipcMain.handle("organize-inbox", (_, {
    ids = [],
    folderMode = "keep",
    folderId = null,
    collectionId = "",
    tagsToAdd = [],
    colorMode = "keep",
    color = null,
    archive = true
  } = {}) => {
    const db = loadDB();
    const wanted = new Set((ids || []).map(String));
    const cleanTags = [...new Set((tagsToAdd || []).map((t) => String(t || "").trim().replace(/^#+/, "")).filter(Boolean))];

    const tagMap = new Map(db.tags.map((t) => [String(t.name || "").toLowerCase(), t.name]));
    const canonicalTags = [];
    for (const tag of cleanTags) {
      const lower = tag.toLowerCase();
      if (!tagMap.has(lower)) {
        db.tags.push({ id: makeId("tag"), name: tag, color: null, created_at: new Date().toISOString() });
        tagMap.set(lower, tag);
      }
      canonicalTags.push(tagMap.get(lower));
    }

    const resultItems = [];
    db.items.forEach((item) => {
      if (!wanted.has(String(item.id))) return;
      if (folderMode === "root") item.folder_id = null;
      if (folderMode === "folder") item.folder_id = folderId || null;

      if (collectionId) {
        item.collection_ids = Array.isArray(item.collection_ids) ? [...new Set(item.collection_ids)] : [];
        if (!item.collection_ids.includes(collectionId)) item.collection_ids.push(collectionId);
      }

      if (canonicalTags.length) {
        item.tags = Array.isArray(item.tags) ? [...item.tags] : [];
        for (const tag of canonicalTags) {
          if (!item.tags.includes(tag)) item.tags.push(tag);
        }
      }

      if (colorMode === "set") item.color = color || null;
      if (colorMode === "remove") item.color = null;
      if (archive) item.inbox = false;

      resultItems.push(item);
    });

    return { ok: true, state: saveDB(db), organized: resultItems };
  });

  ipcMain.handle("toggle-favorite", (_, itemId) => {
    const db = loadDB();
    const item = db.items.find((x) => x.id === itemId);
    if (item) item.favorite = !item.favorite;
    return saveDB(db);
  });

  ipcMain.handle("set-item-favorite", (_, { ids = [], favorite = true } = {}) => {
    const db = loadDB();
    const wanted = new Set((ids || []).map(String));
    db.items = db.items.map((item) => (wanted.has(String(item.id)) ? { ...item, favorite: !!favorite } : item));
    return saveDB(db);
  });

  ipcMain.handle("set-item-color", (_, { ids = [], color = null } = {}) => {
    const db = loadDB();
    const set = new Set(ids || []);
    db.items.forEach((item) => {
      if (set.has(item.id)) item.color = color || null;
    });
    return saveDB(db);
  });

  ipcMain.handle("update-item-info", (_, { id: itemId, notes = "", source_url = "" } = {}) => {
    const db = loadDB();
    const item = db.items.find((x) => x.id === itemId);
    if (!item) return { ok: false, state: db, message: "Item not found." };

    const cleanNotes = String(notes ?? "");
    const cleanSource = String(source_url ?? "").trim();
    if (cleanSource && !/^https?:\/\/\S+/i.test(cleanSource)) {
      return { ok: false, state: db, message: "Source URL must start with http:// or https://." };
    }

    item.notes = cleanNotes;
    item.source_url = cleanSource;
    return { ok: true, state: saveDB(db) };
  });

  ipcMain.handle("delete-items", async (_, ids) => {
    const db = loadDB();
    const set = new Set(ids || []);
    const targets = db.items.filter((x) => set.has(x.id));
    if (!targets.length) return { ok: false, undoable: false, state: db, message: "No items selected." };

    const previous = readUndoRecord();
    if (previous?.trashDir) await removeDirectoryAsync(previous.trashDir);

    const opId = makeId("delete");
    const trashDir = path.join(TRASH_ROOT, opId);
    const itemsDir = path.join(trashDir, "items");
    const thumbsDir = path.join(trashDir, "thumbnails");
    await fsp.mkdir(itemsDir, { recursive: true });
    await fsp.mkdir(thumbsDir, { recursive: true });

    const undoItems = [];
    for (const item of targets) {
      const existingThumb = existingThumbnailPath(item.stored_path);
      const rec = {
        ...item,
        originalStoredPath: item.stored_path,
        originalThumbnailPath: existingThumb,
        trashPath: "",
        trashThumbnailPath: ""
      };
      const itemDir = path.join(itemsDir, item.id);
      await fsp.mkdir(itemDir, { recursive: true });

      if (item.stored_path && fs.existsSync(item.stored_path)) {
        const target = path.join(itemDir, path.basename(item.stored_path));
        try {
          await fsp.rename(item.stored_path, target);
          rec.trashPath = target;
        } catch {
          try {
            await fsp.copyFile(item.stored_path, target);
            await fsp.unlink(item.stored_path);
            rec.trashPath = target;
          } catch {}
        }
      }

      if (existingThumb && fs.existsSync(existingThumb)) {
        const thumbExt = path.extname(existingThumb) || ".jpg";
        const target = path.join(thumbsDir, `${item.id}${thumbExt}`);
        try {
          await fsp.rename(existingThumb, target);
          rec.trashThumbnailPath = target;
        } catch {}
      }

      undoItems.push(rec);
    }

    writeUndoRecord({
      format: "MediaVault Delete Undo",
      createdAt: new Date().toISOString(),
      trashDir,
      items: undoItems
    });

    db.items = db.items.filter((x) => !set.has(x.id));
    return { ok: true, undoable: true, state: saveDB(db), deleted: targets };
  });

  ipcMain.handle("undo-delete", async () => {
    const record = readUndoRecord();
    const db = loadDB();
    if (!record?.items?.length) return { ok: false, state: db, message: "Nothing to undo." };

    const restored = [];
    for (const saved of record.items) {
      if (db.items.some((x) => x.id === saved.id)) continue;
      if (!saved.trashPath || !fs.existsSync(saved.trashPath)) continue;

      let destination = saved.originalStoredPath;
      if (fs.existsSync(destination)) {
        destination = uniqueDestination(path.dirname(destination), path.basename(destination));
      }

      try {
        await fsp.mkdir(path.dirname(destination), { recursive: true });
        await fsp.rename(saved.trashPath, destination);

        const item = { ...saved };
        delete item.originalStoredPath;
        delete item.originalThumbnailPath;
        delete item.trashPath;
        delete item.trashThumbnailPath;
        item.stored_path = destination;
        item.name = path.basename(destination);
        item.thumbnail_path = null;

        if (saved.trashThumbnailPath && fs.existsSync(saved.trashThumbnailPath)) {
          const thumbExt = path.extname(saved.trashThumbnailPath) || ".jpg";
          const thumbDest = newThumbnailPath(destination, thumbExt);
          await fsp.mkdir(path.dirname(thumbDest), { recursive: true });
          await fsp.rename(saved.trashThumbnailPath, thumbDest);
          item.thumbnail_path = thumbDest;
        }

        db.items.unshift(item);
        restored.push(item);
      } catch {}
    }

    if (!restored.length) {
      return { ok: false, state: db, message: "The deleted files could not be restored." };
    }

    const next = saveDB(db);
    await removeDirectoryAsync(record.trashDir);
    clearUndoRecord();
    return { ok: true, state: next, restored };
  });

  ipcMain.handle("create-backup", async () => {
    try {
      const folder = await createBackupSnapshot();
      return { ok: true, name: path.basename(folder), path: folder };
    } catch {
      return { ok: false, message: "Backup could not be created." };
    }
  });

  ipcMain.handle("open-backups-folder", async () => {
    try {
      await fsp.mkdir(BACKUPS_ROOT, { recursive: true });
      await shell.openPath(BACKUPS_ROOT);
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle("choose-backup-folder", async () => {
    try {
      await fsp.mkdir(BACKUPS_ROOT, { recursive: true });
      const result = await dialog.showOpenDialog({
        title: "Select a MediaVault backup",
        defaultPath: BACKUPS_ROOT,
        properties: ["openDirectory"]
      });
      return result.canceled || !result.filePaths?.length ? "" : result.filePaths[0];
    } catch {
      return "";
    }
  });

  ipcMain.handle("restore-backup", async (_, backupFolder) => {
    try {
      return await restoreBackupSnapshot(backupFolder);
    } catch {
      return { ok: false, message: "Backup could not be restored." };
    }
  });

  ipcMain.handle("open-url", async (_, value) => {
    const url = String(value || "").trim();
    if (!/^https?:\/\/\S+/i.test(url)) return { ok: false, message: "Only http:// and https:// URLs can be opened." };
    try {
      await shell.openExternal(url);
      return { ok: true };
    } catch {
      return { ok: false, message: "Could not open URL." };
    }
  });

  ipcMain.handle("open-file", async (_, filePath) => {
    if (filePath) await shell.openPath(filePath);
  });

  ipcMain.handle("reveal-file", (_, filePath) => {
    if (filePath) shell.showItemInFolder(filePath);
  });

  ipcMain.handle("open-library-folder", async () => {
    await shell.openPath(LIBRARY_ROOT);
    return true;
  });

  ipcMain.handle("create-folder", (_, { name, parentId = null }) => {
    const db = loadDB();
    const folderName = String(name || "").trim();
    if (!folderName) return { ok: false, state: db, message: "Folder name is empty." };
    if (db.folders.some((f) => (f.parentId || null) === (parentId || null) && f.name.toLowerCase() === folderName.toLowerCase())) {
      return { ok: false, state: db, message: "A folder with this name already exists here." };
    }
    const folder = { id: makeId("folder"), name: folderName, parentId: parentId || null, color: null, created_at: new Date().toISOString() };
    db.folders.push(folder);
    return { ok: true, state: saveDB(db), folder };
  });

  ipcMain.handle("set-folder-color", (_, { id: folderId, color = null }) => {
    const db = loadDB();
    const folder = db.folders.find((f) => f.id === folderId);
    if (folder) folder.color = color || null;
    return saveDB(db);
  });

  ipcMain.handle("rename-folder", (_, { id: folderId, name }) => {
    const db = loadDB();
    const folder = db.folders.find((f) => f.id === folderId);
    const newName = String(name || "").trim();
    if (folder && newName) folder.name = newName;
    return saveDB(db);
  });

  ipcMain.handle("delete-folder", (_, folderId) => {
    const db = loadDB();
    const folder = db.folders.find((f) => f.id === folderId);
    if (!folder) return db;

    const descendants = new Set([folderId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const f of db.folders) {
        if (f.parentId && descendants.has(f.parentId) && !descendants.has(f.id)) {
          descendants.add(f.id);
          changed = true;
        }
      }
    }

    const fallback = folder.parentId || null;
    db.items.forEach((item) => {
      if (item.folder_id && descendants.has(item.folder_id)) item.folder_id = fallback;
    });
    db.folders = db.folders.filter((f) => !descendants.has(f.id));
    return saveDB(db);
  });

  ipcMain.handle("rename-item", async (_, { id: itemId, name }) => {
    const db = loadDB();
    const item = db.items.find((x) => x.id === itemId);
    const newBase = cleanName(String(name || "").trim());
    if (!item || !newBase) return { ok: false, state: db, message: "File name is empty." };
    const ext = path.extname(item.name || item.stored_path || "");
    const requested = path.extname(newBase) ? newBase : `${newBase}${ext}`;
    const dir = path.dirname(item.stored_path);
    const destination = path.join(dir, requested);
    if (destination.toLowerCase() !== item.stored_path.toLowerCase() && fs.existsSync(destination)) {
      return { ok: false, state: db, message: "A file with this name already exists in the library." };
    }
    try {
      if (destination.toLowerCase() !== item.stored_path.toLowerCase()) {
        await fsp.rename(item.stored_path, destination);
        deleteThumbnailsFor(item.stored_path);
      }
      item.name = path.basename(destination);
      item.stored_path = destination;
      item.extension = path.extname(destination).toLowerCase();
      item.modified_at = new Date().toISOString();
      item.thumbnail_path = null;
      return { ok: true, state: saveDB(db), item };
    } catch {
      return { ok: false, state: db, message: "File could not be renamed." };
    }
  });

  ipcMain.handle("batch-rename-items", async (_, { items = [] } = {}) => {
    const db = loadDB();
    const requested = Array.isArray(items) ? items : [];
    if (!requested.length) return { ok: false, state: db, message: "No items selected." };

    const targets = [];
    for (const req of requested) {
      const item = db.items.find((x) => x.id === req.id);
      if (!item) continue;
      const cleaned = cleanName(String(req.name || "").trim());
      if (!cleaned) return { ok: false, state: db, message: `Empty name for ${item.name}.` };

      const ext = item.extension || path.extname(item.name || "");
      const finalName = path.extname(cleaned) ? cleaned : `${cleaned}${ext}`;
      const finalPath = path.join(path.dirname(item.stored_path), finalName);
      targets.push({ item, finalName, finalPath, oldPath: item.stored_path });
    }

    if (!targets.length) return { ok: false, state: db, message: "No valid items selected." };

    const seen = new Set();
    for (const t of targets) {
      const key = t.finalPath.toLowerCase();
      if (seen.has(key)) return { ok: false, state: db, message: `Duplicate generated name: ${t.finalName}` };
      seen.add(key);

      const sameAsCurrent = t.finalPath.toLowerCase() === t.oldPath.toLowerCase();
      if (!sameAsCurrent && fs.existsSync(t.finalPath) && !targets.some((o) => o.oldPath.toLowerCase() === key)) {
        return { ok: false, state: db, message: `A file named "${t.finalName}" already exists.` };
      }
    }

    const staged = [];
    try {
      for (const t of targets) {
        if (t.finalPath.toLowerCase() === t.oldPath.toLowerCase()) continue;
        const tmp = path.join(path.dirname(t.oldPath), `.mediavault-rename-${crypto.randomUUID()}${path.extname(t.oldPath)}`);
        await fsp.rename(t.oldPath, tmp);
        staged.push({ ...t, tmpPath: tmp });
      }

      const stagedById = new Map(staged.map((x) => [x.item.id, x]));
      const renamed = [];
      for (const t of targets) {
        const stage = stagedById.get(t.item.id);
        const from = stage ? stage.tmpPath : t.oldPath;
        if (from.toLowerCase() !== t.finalPath.toLowerCase()) {
          await fsp.rename(from, t.finalPath);
          if (stage) deleteThumbnailsFor(t.oldPath);
        }
        t.item.name = t.finalName;
        t.item.stored_path = t.finalPath;
        t.item.extension = path.extname(t.finalPath).toLowerCase();
        t.item.modified_at = new Date().toISOString();
        t.item.thumbnail_path = null;
        renamed.push(t.item);
      }

      return { ok: true, state: saveDB(db), renamed };
    } catch {
      for (const s of staged.reverse()) {
        try {
          if (fs.existsSync(s.tmpPath) && !fs.existsSync(s.oldPath)) await fsp.rename(s.tmpPath, s.oldPath);
        } catch {}
      }
      return { ok: false, state: loadDB(true), message: "Batch rename failed." };
    }
  });

  ipcMain.handle("copy-items", async (_, { ids = [], folderId = null } = {}) => {
    const db = loadDB();
    const copied = [];
    for (const sourceItem of db.items.filter((x) => ids.includes(x.id))) {
      try {
        if (!sourceItem.stored_path || !fs.existsSync(sourceItem.stored_path)) continue;
        const dir = path.dirname(sourceItem.stored_path);
        const destination = uniqueDestination(dir, path.basename(sourceItem.stored_path));
        await fsp.copyFile(sourceItem.stored_path, destination);
        const stat = await fsp.stat(destination);
        const copy = {
          ...sourceItem,
          id: makeId("item"),
          name: path.basename(destination),
          stored_path: destination,
          folder_id: folderId || null,
          created_at: new Date().toISOString(),
          modified_at: stat.mtime.toISOString(),
          thumbnail_path: null,
          tags: [...(sourceItem.tags || [])],
          collection_ids: [...(sourceItem.collection_ids || [])]
        };
        db.items.unshift(copy);
        copied.push(copy);
      } catch (error) {
        console.error("Copy failed:", sourceItem?.stored_path, error?.message || error);
      }
    }
    return { copied, state: saveDB(db) };
  });

  ipcMain.handle("move-items", (_, { ids, folderId = null }) => {
    const db = loadDB();
    const set = new Set(ids || []);
    db.items.forEach((item) => {
      if (set.has(item.id)) item.folder_id = folderId;
    });
    return saveDB(db);
  });

  ipcMain.handle("create-tag", (_, { name }) => {
    const db = loadDB();
    const tagName = String(name || "").trim().replace(/^#+/, "");
    if (!tagName) return { ok: false, state: db, message: "Tag name is empty." };
    if (db.tags.some((t) => t.name.toLowerCase() === tagName.toLowerCase())) {
      return { ok: false, state: db, message: "This tag already exists." };
    }
    const tag = { id: makeId("tag"), name: tagName, color: null, created_at: new Date().toISOString() };
    db.tags.push(tag);
    return { ok: true, state: saveDB(db), tag };
  });

  ipcMain.handle("set-tag-color", (_, { id: tagId, color = null }) => {
    const db = loadDB();
    const tag = db.tags.find((t) => t.id === tagId);
    if (tag) tag.color = color || null;
    return saveDB(db);
  });

  ipcMain.handle("rename-tag", (_, { id: tagId, name }) => {
    const db = loadDB();
    const tag = db.tags.find((t) => t.id === tagId);
    const newName = String(name || "").trim().replace(/^#+/, "");
    if (!tag || !newName) return db;
    const old = tag.name;
    if (db.tags.some((t) => t.id !== tagId && t.name.toLowerCase() === newName.toLowerCase())) return db;
    tag.name = newName;
    db.items.forEach((item) => {
      item.tags = (item.tags || []).map((t) => (t === old ? newName : t));
    });
    return saveDB(db);
  });

  ipcMain.handle("delete-tag", (_, tagId) => {
    const db = loadDB();
    const tag = db.tags.find((t) => t.id === tagId);
    if (tag) {
      db.items.forEach((item) => {
        item.tags = (item.tags || []).filter((t) => t !== tag.name);
      });
    }
    db.tags = db.tags.filter((t) => t.id !== tagId);
    return saveDB(db);
  });

  ipcMain.handle("update-item-tags", (_, { id: itemId, tags }) => {
    const db = loadDB();
    const item = db.items.find((x) => x.id === itemId);
    if (item) item.tags = [...new Set((tags || []).map((x) => String(x).replace(/^#+/, "").trim()).filter(Boolean))];
    return saveDB(db);
  });

  ipcMain.handle("bulk-update-tags", (_, { ids, tagsToAdd = [], tagsToRemove = [] }) => {
    const db = loadDB();
    const set = new Set(ids || []);
    const add = tagsToAdd.map((x) => String(x).replace(/^#+/, "").trim()).filter(Boolean);
    const remove = new Set(tagsToRemove.map((x) => String(x).replace(/^#+/, "").trim()));
    for (const tag of add) {
      if (!db.tags.some((t) => t.name.toLowerCase() === tag.toLowerCase())) {
        db.tags.push({ id: makeId("tag"), name: tag, color: null, created_at: new Date().toISOString() });
      }
    }
    db.items.forEach((item) => {
      if (!set.has(item.id)) return;
      item.tags = [...new Set([...(item.tags || []), ...add])].filter((t) => !remove.has(t));
    });
    return saveDB(db);
  });

  ipcMain.handle("create-saved-search", (_, { name, query } = {}) => {
    const db = loadDB();
    const clean = String(name || "").trim();
    const q = String(query || "").trim();
    if (!clean || !q) return { ok: false, message: "Search name and query are required.", state: db };
    if (db.saved_searches.some((item) => item.name.toLowerCase() === clean.toLowerCase())) {
      return { ok: false, message: "A saved search with this name already exists.", state: db };
    }
    db.saved_searches.unshift({ id: makeId("search"), name: clean, query: q, created_at: new Date().toISOString() });
    return { ok: true, state: saveDB(db) };
  });

  ipcMain.handle("rename-saved-search", (_, { id: searchId, name } = {}) => {
    const db = loadDB();
    const clean = String(name || "").trim();
    const target = db.saved_searches.find((item) => item.id === searchId);
    if (!target || !clean) return db;
    if (db.saved_searches.some((item) => item.id !== searchId && item.name.toLowerCase() === clean.toLowerCase())) return db;
    target.name = clean;
    return saveDB(db);
  });

  ipcMain.handle("delete-saved-search", (_, searchId) => {
    const db = loadDB();
    db.saved_searches = db.saved_searches.filter((item) => item.id !== searchId);
    return saveDB(db);
  });

  ipcMain.handle("create-collection", (_, { name } = {}) => {
    const db = loadDB();
    const collectionName = String(name || "").trim();
    if (!collectionName) return { ok: false, state: db, message: "Collection name is empty." };
    if (db.collections.some((c) => c.name.toLowerCase() === collectionName.toLowerCase())) {
      return { ok: false, state: db, message: "A collection with this name already exists." };
    }
    const collection = { id: makeId("collection"), name: collectionName, created_at: new Date().toISOString() };
    db.collections.push(collection);
    return { ok: true, state: saveDB(db), collection };
  });

  ipcMain.handle("rename-collection", (_, { id: collectionId, name } = {}) => {
    const db = loadDB();
    const collection = db.collections.find((c) => c.id === collectionId);
    const newName = String(name || "").trim();
    if (!collection || !newName) return { ok: false, state: db, message: "Collection name is empty." };
    if (db.collections.some((c) => c.id !== collectionId && c.name.toLowerCase() === newName.toLowerCase())) {
      return { ok: false, state: db, message: "A collection with this name already exists." };
    }
    collection.name = newName;
    return { ok: true, state: saveDB(db), collection };
  });

  ipcMain.handle("delete-collection", (_, collectionId) => {
    const db = loadDB();
    db.collections = db.collections.filter((c) => c.id !== collectionId);
    db.items.forEach((item) => {
      item.collection_ids = (item.collection_ids || []).filter((id) => id !== collectionId);
    });
    return saveDB(db);
  });

  ipcMain.handle("update-item-collections", (_, { ids = [], collectionId, add = true } = {}) => {
    const db = loadDB();
    const set = new Set(ids || []);
    db.items.forEach((item) => {
      if (!set.has(item.id)) return;
      const current = new Set(item.collection_ids || []);
      if (add) current.add(collectionId);
      else current.delete(collectionId);
      item.collection_ids = [...current];
    });
    return saveDB(db);
  });

  ipcMain.on("web-clipper-renderer-ready", (event) => {
    const win = getMainWindow();
    if (!win || win.isDestroyed() || event.sender !== win.webContents) return;
    markRendererReady(win);
  });
}

module.exports = { registerIpcHandlers };
