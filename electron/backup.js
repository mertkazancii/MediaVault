const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const crypto = require("crypto");
const { app } = require("electron");
const {
  LIBRARY_ROOT,
  DB_PATH,
  BACKUPS_ROOT,
  MEDIA_ROOT,
  THUMBNAILS_ROOT,
  cleanName,
  timestampLabel
} = require("./paths");
const { ensureLibrary, loadDB, invalidateDBCache, clearUndoRecord } = require("./db");

async function copyDirectoryAsync(source, destination) {
  if (!fs.existsSync(source)) return;
  await fsp.mkdir(destination, { recursive: true });
  const entries = await fsp.readdir(source, { withFileTypes: true });
  for (const entry of entries) {
    const src = path.join(source, entry.name);
    const dst = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      await copyDirectoryAsync(src, dst);
    } else {
      await fsp.copyFile(src, dst);
    }
  }
}

async function removeDirectoryAsync(target) {
  if (!fs.existsSync(target)) return;
  await fsp.rm(target, { recursive: true, force: true });
}

async function createBackupSnapshot(label = "MediaVault Backup") {
  ensureLibrary();
  await fsp.mkdir(BACKUPS_ROOT, { recursive: true });
  let destination = path.join(BACKUPS_ROOT, `${cleanName(label)} ${timestampLabel()}`);
  let n = 2;
  while (fs.existsSync(destination)) {
    destination = path.join(BACKUPS_ROOT, `${cleanName(label)} ${timestampLabel()} (${n++})`);
  }
  await fsp.mkdir(destination, { recursive: true });

  const manifest = {
    format: "MediaVault Backup",
    formatVersion: 1,
    createdAt: new Date().toISOString(),
    appVersion: app.getVersion()
  };
  await fsp.writeFile(path.join(destination, "backup.json"), JSON.stringify(manifest, null, 2));
  if (fs.existsSync(DB_PATH)) {
    await fsp.copyFile(DB_PATH, path.join(destination, "library.json"));
  }
  if (fs.existsSync(MEDIA_ROOT)) {
    await copyDirectoryAsync(MEDIA_ROOT, path.join(destination, "media"));
  }
  if (fs.existsSync(THUMBNAILS_ROOT)) {
    await copyDirectoryAsync(THUMBNAILS_ROOT, path.join(destination, "thumbnails"));
  }

  return destination;
}

async function restoreBackupSnapshot(backupFolder) {
  if (!backupFolder || !fs.existsSync(backupFolder)) {
    return { ok: false, message: "Backup folder was not found." };
  }

  const manifestPath = path.join(backupFolder, "backup.json");
  const backupDbPath = path.join(backupFolder, "library.json");
  if (!fs.existsSync(manifestPath) || !fs.existsSync(backupDbPath)) {
    return { ok: false, message: "This folder is not a valid MediaVault backup." };
  }

  let manifest;
  try {
    manifest = JSON.parse(await fsp.readFile(manifestPath, "utf8"));
  } catch {
    return { ok: false, message: "Backup manifest is invalid." };
  }
  if (manifest?.format !== "MediaVault Backup" || Number(manifest?.formatVersion) !== 1) {
    return { ok: false, message: "This folder is not a valid MediaVault backup." };
  }

  let backupDb;
  try {
    backupDb = JSON.parse(await fsp.readFile(backupDbPath, "utf8"));
  } catch {
    return { ok: false, message: "Backup database is invalid." };
  }

  await createBackupSnapshot("Pre-restore safety");

  const stage = path.join(BACKUPS_ROOT, `.restore-${crypto.randomUUID()}`);
  await fsp.mkdir(stage, { recursive: true });
  await fsp.copyFile(backupDbPath, path.join(stage, "library.json"));

  const backupMedia = path.join(backupFolder, "media");
  const backupThumbs = path.join(backupFolder, "thumbnails");
  if (fs.existsSync(backupMedia)) await copyDirectoryAsync(backupMedia, path.join(stage, "media"));
  if (fs.existsSync(backupThumbs)) await copyDirectoryAsync(backupThumbs, path.join(stage, "thumbnails"));

  await removeDirectoryAsync(MEDIA_ROOT);
  await removeDirectoryAsync(THUMBNAILS_ROOT);
  await fsp.mkdir(MEDIA_ROOT, { recursive: true });
  await fsp.mkdir(THUMBNAILS_ROOT, { recursive: true });

  if (fs.existsSync(path.join(stage, "media"))) await copyDirectoryAsync(path.join(stage, "media"), MEDIA_ROOT);
  if (fs.existsSync(path.join(stage, "thumbnails"))) await copyDirectoryAsync(path.join(stage, "thumbnails"), THUMBNAILS_ROOT);
  await fsp.copyFile(path.join(stage, "library.json"), DB_PATH);

  await removeDirectoryAsync(stage);
  clearUndoRecord();
  invalidateDBCache();

  const restoredState = loadDB(true);
  return {
    ok: true,
    state: restoredState,
    itemCount: Array.isArray(backupDb.items) ? backupDb.items.length : restoredState.items.length
  };
}

module.exports = {
  createBackupSnapshot,
  restoreBackupSnapshot,
  removeDirectoryAsync
};
