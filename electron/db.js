const fs = require("fs");
const path = require("path");
const { DB_PATH, UNDO_DELETE_PATH, ensureLibraryDirs } = require("./paths");

let cachedDb = null;

function createEmptyDb() {
  return {
    version: 5,
    items: [],
    folders: [],
    tags: [],
    collections: [],
    saved_searches: []
  };
}

function normalizeDb(raw) {
  const db = raw && typeof raw === "object" ? raw : createEmptyDb();
  db.version = 5;
  db.items = Array.isArray(db.items) ? db.items : [];
  db.folders = Array.isArray(db.folders) ? db.folders : [];
  db.tags = Array.isArray(db.tags) ? db.tags : [];
  db.collections = Array.isArray(db.collections) ? db.collections : [];
  db.saved_searches = Array.isArray(db.saved_searches) ? db.saved_searches : [];

  db.items = db.items.map((item) => {
    let modifiedAt = item.modified_at || null;
    if (!modifiedAt && item.stored_path) {
      try {
        if (fs.existsSync(item.stored_path)) {
          modifiedAt = fs.statSync(item.stored_path).mtime.toISOString();
        }
      } catch {}
    }
    return {
      ...item,
      tags: Array.isArray(item.tags) ? item.tags : [],
      folder_id: item.folder_id ?? null,
      favorite: !!item.favorite,
      color: item.color || null,
      collection_ids: Array.isArray(item.collection_ids) ? [...new Set(item.collection_ids)] : [],
      modified_at: modifiedAt,
      notes: typeof item.notes === "string" ? item.notes : "",
      source_url: typeof item.source_url === "string" ? item.source_url : "",
      inbox: !!item.inbox
    };
  });

  db.tags = db.tags.map((tag) => ({ ...tag, color: tag.color || null }));
  db.folders = db.folders.map((folder) => ({ ...folder, color: folder.color || null }));
  return db;
}

function ensureLibrary() {
  ensureLibraryDirs();
  if (!fs.existsSync(DB_PATH)) {
    atomicWriteJson(DB_PATH, createEmptyDb());
  }
}

function atomicWriteJson(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  try {
    fs.renameSync(tmpPath, filePath);
  } catch {
    // Windows fallback if destination is momentarily locked
    fs.copyFileSync(tmpPath, filePath);
    try { fs.unlinkSync(tmpPath); } catch {}
  }
}

function loadDB(forceReload = false) {
  if (cachedDb && !forceReload) {
    return cachedDb;
  }
  ensureLibrary();
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
  } catch {
    parsed = createEmptyDb();
  }
  cachedDb = normalizeDb(parsed);
  return cachedDb;
}

function saveDB(db) {
  const normalized = normalizeDb(db);
  cachedDb = normalized;
  atomicWriteJson(DB_PATH, normalized);
  return cachedDb;
}

function invalidateDBCache() {
  cachedDb = null;
}

function readUndoRecord() {
  try {
    if (!fs.existsSync(UNDO_DELETE_PATH)) return null;
    return JSON.parse(fs.readFileSync(UNDO_DELETE_PATH, "utf8"));
  } catch {
    return null;
  }
}

function writeUndoRecord(record) {
  atomicWriteJson(UNDO_DELETE_PATH, record);
}

function clearUndoRecord() {
  try {
    if (fs.existsSync(UNDO_DELETE_PATH)) fs.unlinkSync(UNDO_DELETE_PATH);
  } catch {}
}

module.exports = {
  ensureLibrary,
  loadDB,
  saveDB,
  invalidateDBCache,
  readUndoRecord,
  writeUndoRecord,
  clearUndoRecord
};
