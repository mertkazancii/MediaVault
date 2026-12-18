const { protocol } = require("electron");
const fs = require("fs");
const path = require("path");
const { Readable } = require("stream");
const { LIBRARY_ROOT, isPathInside, mimeForExtension } = require("./paths");
const { getOrCreateThumbnail } = require("./thumbnails");

function registerMediaProtocol() {
  protocol.handle("mediavault", async (request) => {
    try {
      const url = new URL(request.url);
      const rawPath = url.searchParams.get("path") || "";
      if (!rawPath) {
        return new Response("Missing path", { status: 400 });
      }

      const resolved = path.resolve(rawPath);
      if (!isPathInside(resolved, LIBRARY_ROOT)) {
        return new Response("Forbidden", { status: 403 });
      }

      let targetPath = resolved;
      if (url.hostname === "thumb") {
        const thumbPath = await getOrCreateThumbnail(resolved);
        if (!thumbPath || !fs.existsSync(thumbPath)) {
          return new Response("Not found", { status: 404 });
        }
        targetPath = thumbPath;
      } else if (url.hostname !== "media") {
        return new Response("Unknown host", { status: 404 });
      }

      if (!fs.existsSync(targetPath)) {
        return new Response("Not found", { status: 404 });
      }

      const stat = fs.statSync(targetPath);
      if (!stat.isFile()) {
        return new Response("Not found", { status: 404 });
      }

      const mime = mimeForExtension(path.extname(targetPath));
      const rangeHeader = request.headers.get("range");

      if (rangeHeader) {
        const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
        if (match) {
          const start = match[1] ? Number(match[1]) : 0;
          const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
          if (start >= stat.size || start > end) {
            return new Response(null, {
              status: 416,
              headers: { "Content-Range": `bytes */${stat.size}` }
            });
          }
          const chunkSize = end - start + 1;
          const nodeStream = fs.createReadStream(targetPath, { start, end });
          const webStream = Readable.toWeb(nodeStream);
          return new Response(webStream, {
            status: 206,
            headers: {
              "Content-Type": mime,
              "Content-Length": String(chunkSize),
              "Content-Range": `bytes ${start}-${end}/${stat.size}`,
              "Accept-Ranges": "bytes",
              "Cache-Control": "private, max-age=3600"
            }
          });
        }
      }

      const nodeStream = fs.createReadStream(targetPath);
      const webStream = Readable.toWeb(nodeStream);
      return new Response(webStream, {
        status: 200,
        headers: {
          "Content-Type": mime,
          "Content-Length": String(stat.size),
          "Accept-Ranges": "bytes",
          "Cache-Control": url.hostname === "thumb" ? "private, max-age=86400" : "private, max-age=3600"
        }
      });
    } catch {
      return new Response("Internal error", { status: 500 });
    }
  });
}

module.exports = { registerMediaProtocol };
