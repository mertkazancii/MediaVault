const { nativeImage } = require("electron");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { execFile } = require("child_process");
const ffmpegPath = require("ffmpeg-static");
const { THUMBNAILS_ROOT, fileType } = require("./paths");

const MAX_CONCURRENT_JOBS = 4;
let activeJobs = 0;
const pendingQueue = [];
const inFlightByKey = new Map();

function enqueueJob(key, task) {
  if (inFlightByKey.has(key)) return inFlightByKey.get(key);
  const promise = new Promise((resolve) => {
    const run = async () => {
      activeJobs++;
      try {
        resolve(await task());
      } catch {
        resolve("");
      } finally {
        activeJobs--;
        inFlightByKey.delete(key);
        if (pendingQueue.length > 0) {
          const next = pendingQueue.shift();
          next();
        }
      }
    };
    if (activeJobs < MAX_CONCURRENT_JOBS) run();
    else pendingQueue.push(run);
  });
  inFlightByKey.set(key, promise);
  return promise;
}

function thumbnailHash(filePath) {
  return crypto.createHash("sha256").update(String(filePath)).digest("hex");
}

// Prefer existing legacy .png thumbnail for backward compatibility, otherwise use lightweight .jpg
function existingThumbnailPath(filePath) {
  const hash = thumbnailHash(filePath);
  const jpg = path.join(THUMBNAILS_ROOT, `${hash}.jpg`);
  if (fs.existsSync(jpg)) return jpg;
  const png = path.join(THUMBNAILS_ROOT, `${hash}.png`);
  if (fs.existsSync(png)) return png;
  return "";
}

function newThumbnailPath(filePath, ext = ".jpg") {
  const hash = thumbnailHash(filePath);
  return path.join(THUMBNAILS_ROOT, `${hash}${ext}`);
}

function deleteThumbnailsFor(filePath) {
  if (!filePath) return;
  const hash = thumbnailHash(filePath);
  for (const ext of [".jpg", ".png", ".webp"]) {
    const p = path.join(THUMBNAILS_ROOT, `${hash}${ext}`);
    try {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {}
  }
}

async function createImageThumbnail(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return "";
  const existing = existingThumbnailPath(filePath);
  if (existing) return existing;

  return enqueueJob(`img:${filePath}`, async () => {
    const recheck = existingThumbnailPath(filePath);
    if (recheck) return recheck;
    fs.mkdirSync(THUMBNAILS_ROOT, { recursive: true });
    const out = newThumbnailPath(filePath, ".jpg");
    try {
      const image = await nativeImage.createThumbnailFromPath(filePath, { width: 640, height: 480 });
      if (!image || image.isEmpty()) return "";
      const jpeg = image.toJPEG(82);
      if (jpeg && jpeg.length) {
        fs.writeFileSync(out, jpeg);
        return out;
      }
      const pngOut = newThumbnailPath(filePath, ".png");
      fs.writeFileSync(pngOut, image.toPNG());
      return pngOut;
    } catch {
      return "";
    }
  });
}

function runFfmpeg(args) {
  return new Promise((resolve) => {
    if (!ffmpegPath) return resolve(false);
    execFile(ffmpegPath, args, { windowsHide: true, timeout: 15000 }, (err) => {
      resolve(!err);
    });
  });
}

async function createVideoThumbnail(filePath) {
  if (!ffmpegPath || !filePath || !fs.existsSync(filePath)) return "";
  const existing = existingThumbnailPath(filePath);
  if (existing) return existing;

  return enqueueJob(`vid:${filePath}`, async () => {
    const recheck = existingThumbnailPath(filePath);
    if (recheck) return recheck;
    fs.mkdirSync(THUMBNAILS_ROOT, { recursive: true });
    const out = newThumbnailPath(filePath, ".jpg");

    const ok1 = await runFfmpeg([
      "-y", "-ss", "1.5", "-i", filePath,
      "-frames:v", "1",
      "-vf", "scale=640:480:force_original_aspect_ratio=decrease",
      "-q:v", "4",
      out
    ]);
    if (ok1 && fs.existsSync(out) && fs.statSync(out).size > 0) return out;

    const ok2 = await runFfmpeg([
      "-y", "-i", filePath,
      "-frames:v", "1",
      "-vf", "scale=640:480:force_original_aspect_ratio=decrease",
      "-q:v", "4",
      out
    ]);
    if (ok2 && fs.existsSync(out) && fs.statSync(out).size > 0) return out;
    return "";
  });
}

async function getOrCreateThumbnail(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return "";
  const existing = existingThumbnailPath(filePath);
  if (existing) return existing;
  const type = fileType(filePath);
  if (type === "image") return createImageThumbnail(filePath);
  if (type === "video") return createVideoThumbnail(filePath);
  return "";
}

function readImageDimensions(buffer, ext) {
  try {
    if ([".jpg", ".jpeg"].includes(ext)) {
      let i = 2;
      while (i + 9 < buffer.length) {
        if (buffer[i] !== 0xff) { i++; continue; }
        const marker = buffer[i + 1];
        i += 2;
        if (marker === 0xd8 || marker === 0xd9) continue;
        if (marker === 0xda) break;
        const len = buffer.readUInt16BE(i);
        if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
          return { width: buffer.readUInt16BE(i + 5), height: buffer.readUInt16BE(i + 3) };
        }
        i += len;
      }
    }
    if (ext === ".png" && buffer.length > 24 && buffer.toString("ascii", 1, 4) === "PNG") {
      return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
    }
    if (ext === ".gif" && buffer.length > 10 && buffer.toString("ascii", 0, 3) === "GIF") {
      return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) };
    }
    if (ext === ".webp" && buffer.length > 30 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
      const chunk = buffer.toString("ascii", 12, 16);
      if (chunk === "VP8X" && buffer.length >= 30) {
        const w = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
        const h = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
        return { width: w, height: h };
      }
      if (chunk === "VP8 " && buffer.length >= 30) {
        return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
      }
      if (chunk === "VP8L" && buffer.length >= 25) {
        const bits = buffer.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
    }
  } catch {}
  return null;
}

module.exports = {
  existingThumbnailPath,
  newThumbnailPath,
  deleteThumbnailsFor,
  createImageThumbnail,
  createVideoThumbnail,
  getOrCreateThumbnail,
  readImageDimensions
};
