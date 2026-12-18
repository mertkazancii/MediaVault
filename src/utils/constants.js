export const ITEM_COLORS = [
  { key: "colorNone", name: "None", value: null, css: "transparent" },
  { key: "colorRed", name: "Red", value: "#ef4444", css: "#b96b70" },
  { key: "colorOrange", name: "Orange", value: "#f97316", css: "#bd8968" },
  { key: "colorYellow", name: "Yellow", value: "#eab308", css: "#b9a66b" },
  { key: "colorGreen", name: "Green", value: "#22c55e", css: "#789b7d" },
  { key: "colorCyan", name: "Cyan", value: "#06b6d4", css: "#729da6" },
  { key: "colorBlue", name: "Blue", value: "#3b82f6", css: "#748fb8" },
  { key: "colorPurple", name: "Purple", value: "#8b5cf6", css: "#9583b8" },
  { key: "colorPink", name: "Pink", value: "#ec4899", css: "#b9829c" }
];

export const COLOR_ALIASES = {
  red: "#ef4444",
  orange: "#f97316",
  yellow: "#eab308",
  green: "#22c55e",
  cyan: "#06b6d4",
  blue: "#3b82f6",
  purple: "#8b5cf6",
  pink: "#ec4899",
  none: "none"
};

export function formatBytes(n) {
  if (!n || n <= 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = Number(n);
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

export function getMediaUrl(filePath) {
  if (!filePath) return "";
  if (window.mediaVault?.getMediaUrl) return window.mediaVault.getMediaUrl(filePath);
  return encodeURI("file:///" + filePath.replace(/\\/g, "/").replace(/^\/+/, ""));
}

export function getThumbUrl(filePath) {
  if (!filePath) return "";
  if (window.mediaVault?.getThumbUrl) return window.mediaVault.getThumbUrl(filePath);
  return "";
}

export function parseSize(value) {
  const m = String(value || "").trim().toLowerCase().match(/^(\d+(?:\.\d+)?)(b|kb|mb|gb|tb)?$/);
  if (!m) return null;
  const units = { b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4 };
  return Number(m[1]) * (units[m[2] || "b"] || 1);
}

export function sizeMatches(size, expr) {
  if (!expr || !Number.isFinite(size)) return false;
  const range = expr.split("-");
  if (range.length === 2) {
    const a = parseSize(range[0]);
    const b = parseSize(range[1]);
    return a !== null && b !== null && size >= Math.min(a, b) && size <= Math.max(a, b);
  }
  const m = expr.match(/^(>=|<=|>|<|=)?(.+)$/);
  if (!m) return false;
  const target = parseSize(m[2]);
  if (target === null) return false;
  switch (m[1] || "=") {
    case ">": return size > target;
    case ">=": return size >= target;
    case "<": return size < target;
    case "<=": return size <= target;
    default: return Math.abs(size - target) < 1;
  }
}

export function dateMatches(value, expr) {
  if (!value) return false;
  const d = new Date(value);
  const now = Date.now();
  const v = String(expr || "").toLowerCase();
  if (v === "today") return d.toDateString() === new Date().toDateString();
  const m = v.match(/^(\d+)d$/);
  if (m) return now - d.getTime() <= Number(m[1]) * 86400000;
  return false;
}

export function filterItems(allItems, { view, deferredSearch, activeFolder, activeTag, activeCollection, folders, quickFilters }) {
  const raw = deferredSearch.trim().toLowerCase();
  const tokens = raw ? raw.match(/(?:"[^"]+"|\S+)/g)?.map((x) => x.replace(/^"|"$/g, "")) || [] : [];
  const structured = { tag: [], type: [], folder: [], ext: [], color: [], size: [], created: [], modified: [], note: [], source: [] };
  let favoriteFilter = null;
  const free = [];

  for (const token of tokens) {
    const m = token.match(/^(tag|type|folder|ext|color|favorite|size|created|modified|note|source):(.+)$/i);
    if (m) {
      const key = m[1].toLowerCase();
      const val = m[2].toLowerCase();
      if (key === "favorite") favoriteFilter = ["true", "yes", "1", "on"].includes(val);
      else structured[key].push(val.replace(/^#/, ""));
    } else if (token.startsWith("#")) {
      structured.tag.push(token.slice(1));
    } else {
      free.push(token);
    }
  }

  const now = Date.now();
  const todayStr = new Date().toDateString();

  return allItems.filter((item) => {
    if (quickFilters.type && item.type !== quickFilters.type) return false;
    if (quickFilters.color && (item.color || "none").toLowerCase() !== (COLOR_ALIASES[quickFilters.color] || quickFilters.color).toLowerCase()) return false;
    if (quickFilters.favorite === "yes" && !item.favorite) return false;
    if (quickFilters.favorite === "no" && item.favorite) return false;
    if (quickFilters.untagged && (item.tags || []).length) return false;
    if (quickFilters.created) {
      if (!item.created_at) return false;
      if (quickFilters.created === "today") {
        if (new Date(item.created_at).toDateString() !== todayStr) return false;
      } else {
        const age = now - new Date(item.created_at).getTime();
        if (age > Number(quickFilters.created) * 86400000) return false;
      }
    }
    if (quickFilters.size === "large" && Number(item.size || 0) < 100 * 1024 * 1024) return false;
    if (quickFilters.size === "small" && Number(item.size || 0) >= 10 * 1024 * 1024) return false;

    if (view === "inbox" && !item.inbox) return false;
    if ((view === "favorites" || view === "smart:favorites") && !item.favorite) return false;
    if ((view === "images" || view === "smart:images") && item.type !== "image") return false;
    if ((view === "videos" || view === "smart:videos") && item.type !== "video") return false;
    if (view === "recent" || view === "smart:recent") {
      const age = now - new Date(item.created_at || 0).getTime();
      if (!item.created_at || age > 7 * 86400000) return false;
    }
    if ((view === "large" || view === "smart:large") && (!item.size || item.size < 100 * 1024 * 1024)) return false;
    if (activeFolder && String(item.folder_id || "") !== String(activeFolder)) return false;
    if (activeTag && !item.tags?.includes(activeTag)) return false;
    if (activeCollection && !(item.collection_ids || []).includes(activeCollection)) return false;

    if (favoriteFilter !== null && item.favorite !== favoriteFilter) return false;
    if (structured.type.length && !structured.type.some((x) => {
      const t = x.replace(/s$/, "");
      if (t === "photo" || t === "picture") return item.type === "image";
      if (t === "movie" || t === "clip") return item.type === "video";
      return t === item.type;
    })) return false;
    if (structured.ext.length && !structured.ext.some((x) => x.split(",").some((ext) => item.extension?.replace(/^\./, "").toLowerCase() === ext.replace(/^\./, "")))) return false;
    if (structured.color.length && !structured.color.some((x) => (COLOR_ALIASES[x] || x) === (item.color || "none").toLowerCase())) return false;
    if (structured.size.length && !structured.size.every((x) => sizeMatches(Number(item.size || 0), x))) return false;
    if (structured.created.length && !structured.created.every((x) => dateMatches(item.created_at, x))) return false;
    if (structured.modified.length && !structured.modified.every((x) => dateMatches(item.modified_at, x))) return false;
    if (structured.tag.length && !structured.tag.every((t) => item.tags?.some((x) => x.toLowerCase().includes(t)))) return false;
    if (structured.folder.length) {
      const matchedFolder = folders.find((f) => structured.folder.some((q) => f.name.toLowerCase().includes(q)));
      if (!matchedFolder || String(item.folder_id || "") !== String(matchedFolder.id)) return false;
    }
    if (structured.note.length && !structured.note.every((q) => String(item.notes || "").toLowerCase().includes(q))) return false;
    if (structured.source.length && !structured.source.every((q) => String(item.source_url || "").toLowerCase().includes(q))) return false;

    if (free.length) {
      const hay = [item.name, ...(item.tags || []), item.notes || "", item.source_url || ""].join(" ").toLowerCase();
      if (!free.every((q) => hay.includes(q))) return false;
    }

    return true;
  });
}

export function buildBatchRenamePreview(items, pattern, start) {
  const startNum = Number.isFinite(Number(start)) ? Number(start) : 1;
  return items.map((item, index) => {
    const ext = item.extension || "";
    const base = ext && item.name?.toLowerCase().endsWith(ext.toLowerCase())
      ? item.name.slice(0, item.name.length - ext.length)
      : item.name || "";
    const date = item.modified_at ? new Date(item.modified_at) : null;
    const validDate = date && !Number.isNaN(date.getTime());
    let name = String(pattern || "{name}_{n}");
    name = name.replace(/\{name\}/gi, base);
    name = name.replace(/\{ext\}/gi, ext.replace(/^\./, ""));
    name = name.replace(/\{n\}/gi, String(startNum + index));
    name = name.replace(/\{counter\}/gi, String(startNum + index));
    name = name.replace(/\{index\}/gi, String(index + 1));
    name = name.replace(/\{year\}/gi, validDate ? String(date.getFullYear()) : "");
    name = name.replace(/\{month\}/gi, validDate ? String(date.getMonth() + 1).padStart(2, "0") : "");
    name = name.replace(/\{day\}/gi, validDate ? String(date.getDate()).padStart(2, "0") : "");
    if (!/\.[A-Za-z0-9]{1,8}$/.test(name) && ext) name += ext;
    return { id: item.id, old: item.name, new: name };
  });
}
