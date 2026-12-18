const { app } = require("electron");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const LIBRARY_ROOT = path.join(app.getPath("documents"), "MediaVault");
const DB_PATH = path.join(LIBRARY_ROOT, "library.json");
const BACKUPS_ROOT = path.join(app.getPath("documents"), "MediaVault Backups");
const TRASH_ROOT = path.join(LIBRARY_ROOT, ".trash");
const UNDO_DELETE_PATH = path.join(LIBRARY_ROOT, ".undo-delete.json");
const THUMBNAILS_ROOT = path.join(LIBRARY_ROOT, "thumbnails");
const MEDIA_ROOT = path.join(LIBRARY_ROOT, "media");

const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".svg", ".avif", ".heic"]);
const VIDEO_EXTS = new Set([".mp4", ".webm", ".mov", ".mkv", ".avi", ".m4v", ".wmv"]);

const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
  ".heic": "image/heic",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".mkv": "video/x-matroska",
  ".avi": "video/x-msvideo",
  ".m4v": "video/mp4",
  ".wmv": "video/x-ms-wmv"
};

const EXT_BY_MIME = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/avif": ".avif",
  "image/bmp": ".bmp",
  "image/svg+xml": ".svg"
};

function makeId(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}

function cleanName(value) {
  return String(value || "")
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_");
}

function isHttpUrl(value) {
  try {
    const u = new URL(String(value || ""));
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function fileType(filePath) {
  const ext = path.extname(String(filePath || "")).toLowerCase();
  if (IMAGE_EXTS.has(ext)) return "image";
  if (VIDEO_EXTS.has(ext)) return "video";
  return "file";
}

function mimeForExtension(ext) {
  return MIME_BY_EXT[String(ext || "").toLowerCase()] || "application/octet-stream";
}

function mimeExtension(contentType) {
  const type = String(contentType || "").split(";")[0].trim().toLowerCase();
  return EXT_BY_MIME[type] || "";
}

function uniqueDestination(dir, filename) {
  let dest = path.join(dir, filename);
  if (!fs.existsSync(dest)) return dest;
  const ext = path.extname(filename);
  const base = path.basename(filename, ext);
  let i = 2;
  while (fs.existsSync(dest)) {
    dest = path.join(dir, `${base} (${i})${ext}`);
    i++;
  }
  return dest;
}

function timestampLabel(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

function hashFileStream(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

function isPathInside(targetPath, parentDir) {
  const resolvedTarget = path.resolve(targetPath);
  const resolvedParent = path.resolve(parentDir);
  if (process.platform === "win32") {
    return resolvedTarget.toLowerCase().startsWith(resolvedParent.toLowerCase() + path.sep) ||
      resolvedTarget.toLowerCase() === resolvedParent.toLowerCase();
  }
  return resolvedTarget.startsWith(resolvedParent + path.sep) || resolvedTarget === resolvedParent;
}

function ensureLibraryDirs() {
  for (const dir of [
    LIBRARY_ROOT,
    BACKUPS_ROOT,
    TRASH_ROOT,
    MEDIA_ROOT,
    path.join(MEDIA_ROOT, "images"),
    path.join(MEDIA_ROOT, "videos"),
    path.join(MEDIA_ROOT, "files"),
    THUMBNAILS_ROOT
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

module.exports = {
  LIBRARY_ROOT,
  DB_PATH,
  BACKUPS_ROOT,
  TRASH_ROOT,
  UNDO_DELETE_PATH,
  THUMBNAILS_ROOT,
  MEDIA_ROOT,
  makeId,
  cleanName,
  isHttpUrl,
  fileType,
  mimeForExtension,
  mimeExtension,
  uniqueDestination,
  timestampLabel,
  hashFileStream,
  isPathInside,
  ensureLibraryDirs
};
