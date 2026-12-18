import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive, ArchiveRestore, Bookmark, Check, ChevronRight, Clipboard, Clock3, Copy,
  Folder, FolderInput, HardDrive, Heart, Image as ImageIcon, Inbox, Pencil, Plus,
  Search, Tag, Trash2, Video, X
} from "lucide-react";
import { useI18n } from "./i18n/I18nContext";
import { ITEM_COLORS, buildBatchRenamePreview, filterItems, formatBytes } from "./utils/constants";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { SelectionBar } from "./components/SelectionBar";
import { VirtualizedGrid } from "./components/VirtualizedGrid";
import { MediaCard } from "./components/MediaCard";
import { InspectorPanel } from "./components/InspectorPanel";
import { MediaViewer } from "./components/MediaViewer";
import { ContextMenus } from "./components/ContextMenus";
import { MetadataModal, Modal, SettingsModal, StatsModal, WebClipperOverlay } from "./components/Modals";

export default function App() {
  const { t } = useI18n();
  const [db, setDb] = useState({ items: [], folders: [], tags: [], collections: [], saved_searches: [] });
  const [appInfo, setAppInfo] = useState({ version: "2.3.0", libraryRoot: "", backupsRoot: "" });

  // Navigation & view state
  const [view, setView] = useState("all");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [filterOpen, setFilterOpen] = useState(false);
  const [quickFilters, setQuickFilters] = useState({ type: "", color: "", favorite: "", untagged: false, created: "", size: "" });
  const [selected, setSelected] = useState([]);
  const [preview, setPreview] = useState(null);
  const [grid, setGrid] = useState(() => Number(localStorage.getItem("mediavault.gridSize")) || 225);
  const [viewMode, setViewMode] = useState(() => localStorage.getItem("mediavault.viewMode") || "grid");
  const [showInspector, setShowInspector] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [inspectorData, setInspectorData] = useState(null);

  // Settings
  const [confirmDelete, setConfirmDelete] = useState(() => localStorage.getItem("mediavault.confirmDelete") !== "false");
  const [showDropHint, setShowDropHint] = useState(() => localStorage.getItem("mediavault.showDropHint") !== "false");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);

  // Popovers, menus, dialogs
  const [bulkMenu, setBulkMenu] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);
  const [folderMenu, setFolderMenu] = useState(null);
  const [collectionMenu, setCollectionMenu] = useState(null);
  const [savedSearchMenu, setSavedSearchMenu] = useState(null);

  const [createDialog, setCreateDialog] = useState(null);
  const [createName, setCreateName] = useState("");
  const [renameDialog, setRenameDialog] = useState(null);
  const [renameName, setRenameName] = useState("");
  const [folderModal, setFolderModal] = useState(null);
  const [tagModal, setTagModal] = useState(null);
  const [tagEditor, setTagEditor] = useState(null);
  const [collectionPicker, setCollectionPicker] = useState(null);
  const [folderAction, setFolderAction] = useState(null);
  const [metadata, setMetadata] = useState(null);
  const [infoDialog, setInfoDialog] = useState(null);
  const [infoNotes, setInfoNotes] = useState("");
  const [infoSourceUrl, setInfoSourceUrl] = useState("");

  // Batch rename
  const [batchRenameOpen, setBatchRenameOpen] = useState(false);
  const [batchRenamePattern, setBatchRenamePattern] = useState("{name}_{n}");
  const [batchRenameStart, setBatchRenameStart] = useState(1);

  // Inbox organizer
  const [inboxOrganizer, setInboxOrganizer] = useState(null);
  const [inboxFolderMode, setInboxFolderMode] = useState("keep");
  const [inboxFolderId, setInboxFolderId] = useState("");
  const [inboxCollectionId, setInboxCollectionId] = useState("");
  const [inboxTags, setInboxTags] = useState("");
  const [inboxColorMode, setInboxColorMode] = useState("keep");
  const [inboxColor, setInboxColor] = useState(null);

  // Duplicates
  const [duplicateSort, setDuplicateSort] = useState("oldest");

  // Web Clipper overlay
  const [webClipperRequest, setWebClipperRequest] = useState(null);
  const [webClipperHover, setWebClipperHover] = useState(null);
  const [webClipperBusy, setWebClipperBusy] = useState(false);
  const [webClipperError, setWebClipperError] = useState("");

  // Drag & drop
  const [dragOverFolder, setDragOverFolder] = useState(null);
  const draggedItemsRef = useRef([]);
  const dragPointRef = useRef({ x: 0, y: 0 });
  const dropHandledRef = useRef(false);

  // Toast
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const searchRef = useRef(null);
  const contentScrollRef = useRef(null);

  const notify = useCallback((message) => {
    setToast(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const next = await window.mediaVault.getState();
      setDb(next || { items: [], folders: [], tags: [], collections: [], saved_searches: [] });
    } catch {
      notify(t("toastLoadError"));
    }
  }, [notify, t]);

  useEffect(() => {
    refresh();
    window.mediaVault.getAppInfo?.().then((info) => {
      if (info) setAppInfo(info);
    });
  }, [refresh]);

  useEffect(() => {
    const unsubReq = window.mediaVault.onWebClipperRequest?.((clip) => {
      setWebClipperRequest(clip || null);
      setWebClipperHover(null);
      setWebClipperBusy(false);
      setWebClipperError("");
    });
    const unsubLib = window.mediaVault.onWebClipperLibraryUpdated?.(() => refresh());
    window.mediaVault.notifyWebClipperReady?.();
    const onEsc = (e) => {
      if (e.key === "Escape") setWebClipperRequest(null);
    };
    window.addEventListener("keydown", onEsc);
    return () => {
      unsubReq?.();
      unsubLib?.();
      window.removeEventListener("keydown", onEsc);
    };
  }, [refresh]);

  useEffect(() => { localStorage.setItem("mediavault.gridSize", String(grid)); }, [grid]);
  useEffect(() => { localStorage.setItem("mediavault.viewMode", viewMode); }, [viewMode]);
  useEffect(() => { localStorage.setItem("mediavault.confirmDelete", String(confirmDelete)); }, [confirmDelete]);
  useEffect(() => { localStorage.setItem("mediavault.showDropHint", String(showDropHint)); }, [showDropHint]);

  // Keep inspector metadata synced
  useEffect(() => {
    const item = selected.length === 1 ? db.items.find((x) => x.id === selected[0]) : null;
    if (!item) {
      setInspectorData(null);
      return;
    }
    let alive = true;
    window.mediaVault.getItemMetadata(item.stored_path).then((data) => {
      if (alive) setInspectorData(data);
    });
    return () => { alive = false; };
  }, [selected, db.items]);

  // Keep tagModal synced with latest item tags
  useEffect(() => {
    if (!tagModal) return;
    const latest = db.items.find((x) => x.id === tagModal.id);
    if (latest && latest !== tagModal) setTagModal(latest);
  }, [db.items, tagModal]);

  const activeFolder = view.startsWith("folder:") ? view.slice(7) : null;
  const activeTag = view.startsWith("tag:") ? view.slice(4) : null;
  const activeCollection = view.startsWith("collection:") ? view.slice(11) : null;

  const filtered = useMemo(
    () =>
      filterItems(db.items, {
        view,
        deferredSearch,
        activeFolder,
        activeTag,
        activeCollection,
        folders: db.folders,
        quickFilters
      }),
    [db.items, db.folders, view, deferredSearch, activeFolder, activeTag, activeCollection, quickFilters]
  );

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const duplicateGroups = useMemo(() => {
    const groups = new Map();
    for (const item of db.items) {
      if (!item.content_hash) continue;
      const hash = String(item.content_hash);
      if (!groups.has(hash)) groups.set(hash, []);
      groups.get(hash).push(item);
    }
    return [...groups.entries()]
      .filter(([, items]) => items.length > 1)
      .map(([hash, items]) => {
        const ordered = [...items].sort((a, b) => {
          if (duplicateSort === "newest") return new Date(b.created_at || 0) - new Date(a.created_at || 0);
          if (duplicateSort === "largest") return Number(b.size || 0) - Number(a.size || 0);
          return new Date(a.created_at || 0) - new Date(b.created_at || 0);
        });
        const extra = ordered.slice(1);
        const itemSize = Number(ordered[0]?.size || 0);
        return { hash, items: ordered, extra, extraCount: extra.length, wastedBytes: itemSize * extra.length };
      })
      .sort((a, b) => (b.extraCount !== a.extraCount ? b.extraCount - a.extraCount : b.wastedBytes - a.wastedBytes));
  }, [db.items, duplicateSort]);

  const duplicateExtraCount = duplicateGroups.reduce((sum, g) => sum + g.extraCount, 0);
  const duplicateWastedBytes = duplicateGroups.reduce((sum, g) => sum + g.wastedBytes, 0);

  const batchRenamePreview = useMemo(() => {
    if (!batchRenameOpen) return [];
    const items = selected.map((id) => db.items.find((x) => x.id === id)).filter(Boolean);
    return buildBatchRenamePreview(items, batchRenamePattern, batchRenameStart);
  }, [batchRenameOpen, selected, db.items, batchRenamePattern, batchRenameStart]);

  const title = useMemo(() => {
    if (view === "inbox") return t("inbox");
    if (view === "all") return t("allItems");
    if (view === "favorites") return t("favorites");
    if (view === "images") return t("images");
    if (view === "videos") return t("videos");
    if (view === "recent") return t("recentlyAdded");
    if (view === "large") return t("largeFiles");
    if (view === "duplicates") return t("duplicates");
    if (activeFolder) return db.folders.find((f) => f.id === activeFolder)?.name || t("folder");
    if (activeTag) return `#${activeTag}`;
    if (activeCollection) return db.collections.find((c) => c.id === activeCollection)?.name || t("collection");
    return "MediaVault";
  }, [view, activeFolder, activeTag, activeCollection, db.folders, db.collections, t]);

  const emptyState = useMemo(() => {
    if (search.trim()) return { icon: "search", title: t("noResultsTitle"), text: t("noResultsText") };
    if (view === "favorites") return { icon: "heart", title: t("noFavoritesTitle"), text: t("noFavoritesText") };
    if (view === "inbox") return { icon: "inbox", title: t("emptyInboxTitle"), text: t("emptyInboxText") };
    if (view === "recent") return { icon: "clock", title: t("noRecentTitle"), text: t("noRecentText") };
    if (view === "large") return { icon: "harddrive", title: t("noLargeTitle"), text: t("noLargeText") };
    if (view === "images") return { icon: "image", title: t("noImagesTitle"), text: t("noImagesText") };
    if (view === "videos") return { icon: "video", title: t("noVideosTitle"), text: t("noVideosText") };
    if (db.items.length === 0 && view === "all") {
      return { icon: "archive", title: t("welcomeTitle"), text: t("welcomeText"), firstRun: true };
    }
    return { icon: "archive", title: t("noMediaTitle"), text: t("noMediaText") };
  }, [search, view, db.items.length, t]);

  const closeMenus = useCallback(() => {
    setContextMenu(null);
    setFolderMenu(null);
    setCollectionMenu(null);
    setSavedSearchMenu(null);
    setBulkMenu(null);
    setFilterOpen(false);
  }, []);

  // Actions
  async function warmThumbnails() {
    const res = await window.mediaVault.warmThumbnails();
    notify(t("toastThumbsPrepared", { count: res?.count || 0 }));
  }

  async function pasteClipboard() {
    const result = await window.mediaVault.pasteClipboard(activeFolder || null, view === "inbox");
    if (result?.ok) {
      setDb(result.state);
      const count = result?.imported?.length || 0;
      notify(count ? t("toastPasted", { count }) : t("toastNoNewImported"));
    } else if (result?.message) {
      notify(result.message);
    }
  }

  async function importPaths(paths, targetFolderId = activeFolder, inInbox = view === "inbox") {
    if (!paths?.length) return null;
    const r = await window.mediaVault.importFiles(paths, targetFolderId, inInbox);
    setDb(r.state);
    const count = r?.imported?.length || 0;
    if (count) notify(inInbox ? t("toastImportedToInbox", { count }) : t("toastImported", { count }));
    else notify(t("toastNoNewImported"));
    return r;
  }

  async function importExternalPaths(paths, targetFolderId) {
    if (!paths?.length) return;
    const result = await window.mediaVault.importFiles(paths, targetFolderId || null, false);
    setDb(result.state);
    const count = result?.imported?.length || 0;
    notify(count ? t("toastImportedToFolder", { count }) : t("toastNoNewImported"));
  }

  async function dropFilesOnItem(item, files) {
    if (!item || !files?.length) return;
    const paths = files.map((file) => window.mediaVault.getDroppedFilePath(file)).filter(Boolean);
    if (paths.length) await importPaths(paths, item.folder_id || null, false);
  }

  async function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    if (
      e.dataTransfer.types.includes("application/x-mediavault-item") ||
      e.dataTransfer.types.includes("application/x-mediavault-tag")
    ) {
      return;
    }

    const paths = [...(e.dataTransfer.files || [])]
      .map((file) => window.mediaVault.getDroppedFilePath(file))
      .filter(Boolean);
    if (paths.length) {
      await importPaths(paths);
      return;
    }

    const readTransfer = (type) => {
      try { return e.dataTransfer.getData(type) || ""; } catch { return ""; }
    };
    const uriList = readTransfer("text/uri-list");
    const uri = uriList.split(/\r?\n/).map((v) => v.trim()).find((v) => v && !v.startsWith("#") && /^https?:\/\//i.test(v));
    let imageUrl = uri || "";
    if (!imageUrl) {
      const html = readTransfer("text/html");
      if (html) {
        try {
          const doc = new DOMParser().parseFromString(html, "text/html");
          const img = doc.querySelector("img[src], img[data-src]");
          imageUrl = img?.getAttribute("src") || img?.getAttribute("data-src") || "";
          if (imageUrl) imageUrl = new URL(imageUrl, document.baseURI).href;
        } catch {}
      }
    }
    if (!imageUrl) {
      const plain = readTransfer("text/plain").trim();
      if (/^https?:\/\//i.test(plain)) imageUrl = plain;
    }
    if (!/^https?:\/\//i.test(imageUrl)) return;

    let fileName = "Web image";
    try {
      const last = decodeURIComponent(new URL(imageUrl).pathname.split("/").pop() || "");
      if (last) fileName = last;
    } catch {}

    notify(t("toastDownloadingWeb"));
    const result = await window.mediaVault.saveWebClip({
      imageUrl,
      pageUrl: imageUrl,
      fileName,
      folderId: activeFolder || null,
      inbox: view === "inbox"
    });
    if (result?.state) setDb(result.state);
    if (result?.ok) notify(result.duplicate ? t("toastAlreadyInVault") : t("toastWebImported"));
    else notify(result?.message || t("toastWebImportFailed"));
  }

  const selectCard = useCallback(
    (item, e) => {
      const id = item.id;
      if (e.ctrlKey || e.metaKey) {
        setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
      } else if (e.shiftKey && selected.length) {
        const ids = filtered.map((x) => x.id);
        const a = ids.indexOf(selected[selected.length - 1]);
        const b = ids.indexOf(id);
        if (a >= 0 && b >= 0) {
          const [lo, hi] = a < b ? [a, b] : [b, a];
          setSelected([...new Set([...selected, ...ids.slice(lo, hi + 1)])]);
        }
      } else {
        setSelected([id]);
      }
    },
    [filtered, selected]
  );

  const handleCardDragStart = useCallback(
    (id, e) => {
      const ids = selected.includes(id) ? [...selected] : [id];
      draggedItemsRef.current = ids;
      dropHandledRef.current = false;
      e?.dataTransfer?.setData("application/x-mediavault-item", JSON.stringify(ids));
      e?.dataTransfer?.setData("text/plain", JSON.stringify(ids));
    },
    [selected]
  );

  const handleCardDragEnd = useCallback(() => {
    draggedItemsRef.current = [];
    setDragOverFolder(null);
  }, []);

  async function moveSelectedToFolder(ids, folderId) {
    const moving = (ids?.length ? ids : selected).map(String).filter(Boolean);
    if (!moving.length || !folderId) return;
    dropHandledRef.current = true;
    const next = await window.mediaVault.moveItems(moving, folderId);
    setDb(next);
    setSelected((s) => s.filter((id) => !moving.includes(String(id))));
    const folderName = db.folders.find((f) => String(f.id) === String(folderId))?.name || t("folder");
    notify(t("toastMovedTo", { count: moving.length, name: folderName }));
  }

  // Fallback drag-end detection
  useEffect(() => {
    const onDragOver = (e) => {
      if (draggedItemsRef.current.length) dragPointRef.current = { x: e.clientX, y: e.clientY };
    };
    const onDragEnd = async () => {
      const ids = [...draggedItemsRef.current];
      if (!ids.length) return;
      try {
        if (!dropHandledRef.current) {
          const el = document.elementFromPoint(dragPointRef.current.x, dragPointRef.current.y);
          const folderId = el?.closest?.(".folder-drop-row")?.dataset?.folderId || null;
          if (folderId && view !== "duplicates") await moveSelectedToFolder(ids, folderId);
        }
      } finally {
        draggedItemsRef.current = [];
        dropHandledRef.current = false;
        setDragOverFolder(null);
      }
    };
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragend", onDragEnd);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragend", onDragEnd);
    };
  }, [view, db.folders, selected]);

  async function toggleFav(id) {
    if (!id) return;
    setDb(await window.mediaVault.toggleFavorite(id));
  }

  async function toggleFavoriteSelection() {
    const ids = selected.filter((id) => db.items.some((item) => item.id === id));
    if (!ids.length) return;
    const items = ids.map((id) => db.items.find((item) => item.id === id)).filter(Boolean);
    const nextFav = !items.every((item) => item.favorite);
    setDb(await window.mediaVault.setItemFavorite(ids, nextFav));
    notify(nextFav ? t("toastFavAdded", { count: ids.length }) : t("toastFavRemoved", { count: ids.length }));
    setBulkMenu(null);
  }

  async function setColor(ids, color) {
    if (!ids?.length) return;
    const state = await window.mediaVault.setItemColor(ids, color);
    setDb(state);
    if (preview && ids.includes(preview.id)) {
      const updated = state.items.find((x) => x.id === preview.id);
      if (updated) setPreview(updated);
    }
    setBulkMenu(null);
    notify(color ? t("toastColored", { count: ids.length }) : t("toastColorRemoved", { count: ids.length }));
  }

  async function deleteIds(ids) {
    if (!ids?.length) return;
    if (confirmDelete && !confirm(t("confirmDeleteItems", { count: ids.length }))) return;
    const result = await window.mediaVault.deleteItems(ids);
    setDb(result.state);
    setSelected((s) => s.filter((id) => !ids.includes(id)));
    if (preview && ids.includes(preview.id)) setPreview(null);
    if (result.ok && result.undoable) notify(t("toastDeletedUndo", { count: ids.length }));
    else if (result.message) notify(result.message);
  }

  async function undoDelete() {
    const result = await window.mediaVault.undoDelete();
    if (result?.ok) {
      setDb(result.state);
      setSelected(result.restored?.map((i) => i.id) || []);
      notify(t("toastRestored", { count: result.restored?.length || 0 }));
    } else if (result?.message) {
      notify(result.message);
    }
  }

  async function openMetadata(item) {
    if (!item) return;
    const data = await window.mediaVault.getItemMetadata(item.stored_path);
    setMetadata({ item, data });
  }

  function openInfoEditor(item) {
    if (!item) return;
    setInfoNotes(item.notes || "");
    setInfoSourceUrl(item.source_url || "");
    setInfoDialog({ itemId: item.id, name: item.name });
  }

  async function saveInfoEditor() {
    if (!infoDialog) return;
    const result = await window.mediaVault.updateItemInfo(infoDialog.itemId, infoNotes, infoSourceUrl);
    if (result?.ok) {
      setDb(result.state);
      const updated = result.state.items.find((x) => x.id === infoDialog.itemId);
      if (updated) {
        setPreview((p) => (p?.id === updated.id ? updated : p));
        setMetadata((m) => (m?.item.id === updated.id ? { ...m, item: updated } : m));
      }
      setInfoDialog(null);
      notify(t("toastInfoSaved"));
    } else {
      notify(result?.message || "Error");
    }
  }

  async function submitCreate() {
    const name = createName.trim();
    if (!name || !createDialog) return;
    let result;
    if (createDialog.type === "folder") result = await window.mediaVault.createFolder(name, createDialog.parentId);
    else if (createDialog.type === "tag") result = await window.mediaVault.createTag(name);
    else if (createDialog.type === "collection") result = await window.mediaVault.createCollection(name);
    else if (createDialog.type === "saved-search") result = await window.mediaVault.createSavedSearch(name, createDialog.query);
    if (result?.state) setDb(result.state);
    notify(result?.ok ? t("toastCreated", { name }) : result?.message || "Error");
    setCreateDialog(null);
    setCreateName("");
  }

  async function submitRename() {
    const name = renameName.trim();
    if (!name || !renameDialog) return;
    if (renameDialog.type === "folder") {
      setDb(await window.mediaVault.renameFolder(renameDialog.id, name));
    } else if (renameDialog.type === "collection") {
      const res = await window.mediaVault.renameCollection(renameDialog.id, name);
      if (res?.state) setDb(res.state);
    } else if (renameDialog.type === "saved-search") {
      setDb(await window.mediaVault.renameSavedSearch(renameDialog.id, name));
    } else {
      const result = await window.mediaVault.renameItem(renameDialog.id, name);
      if (result?.state) setDb(result.state);
      if (result?.ok) {
        notify(t("toastRenamedTo", { name: result.item.name }));
        setPreview((p) => (p?.id === result.item.id ? result.item : p));
      } else {
        notify(result?.message || "Error");
      }
    }
    setRenameDialog(null);
    setRenameName("");
  }

  async function submitBatchRename() {
    if (!batchRenamePreview.length) return;
    const seen = new Set();
    for (const row of batchRenamePreview) {
      const key = row.new.toLowerCase();
      if (seen.has(key)) {
        notify(t("toastDuplicateGenNames"));
        return;
      }
      seen.add(key);
    }
    const result = await window.mediaVault.batchRenameItems(batchRenamePreview.map((x) => ({ id: x.id, name: x.new })));
    if (result?.state) setDb(result.state);
    if (result?.ok) {
      notify(t("toastBatchRenamed", { count: result.renamed?.length || 0 }));
      setSelected(result.renamed?.map((x) => x.id) || []);
      setBatchRenameOpen(false);
    } else {
      notify(result?.message || "Error");
    }
  }

  async function submitFolderAction(folderId) {
    if (!folderAction?.ids?.length) return;
    if (folderAction.mode === "copy") {
      const result = await window.mediaVault.copyItems(folderAction.ids, folderId);
      setDb(result.state);
      notify(t("toastCopied", { count: result.copied?.length || 0 }));
    } else {
      setDb(await window.mediaVault.moveItems(folderAction.ids, folderId));
      setSelected((s) => s.filter((id) => !folderAction.ids.includes(id)));
      notify(t("toastMoved", { count: folderAction.ids.length }));
    }
    setFolderAction(null);
  }

  function openInboxOrganizer() {
    const inboxIds = selected.filter((id) => db.items.some((item) => item.id === id && item.inbox));
    if (!inboxIds.length) return;
    setInboxFolderMode("keep");
    setInboxFolderId("");
    setInboxCollectionId("");
    setInboxTags("");
    setInboxColorMode("keep");
    setInboxColor(null);
    setInboxOrganizer({ ids: inboxIds });
  }

  async function submitInboxOrganizer() {
    if (!inboxOrganizer?.ids?.length) return;
    const tags = inboxTags.split(",").map((v) => v.trim()).filter(Boolean);
    const result = await window.mediaVault.organizeInbox(inboxOrganizer.ids, {
      folderMode: inboxFolderMode,
      folderId: inboxFolderId || null,
      collectionId: inboxCollectionId || "",
      tagsToAdd: tags,
      colorMode: inboxColorMode,
      color: inboxColor,
      archive: true
    });
    if (result?.ok) {
      setDb(result.state);
      setSelected([]);
      setInboxOrganizer(null);
      notify(t("toastOrganized", { count: inboxOrganizer.ids.length }));
    } else {
      notify(result?.message || "Error");
    }
  }

  async function backupLibrary() {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const result = await window.mediaVault.createBackup();
      notify(result?.ok ? t("toastBackupCreated", { name: result.name }) : result?.message || t("toastBackupFailed"));
    } finally {
      setBackupBusy(false);
    }
  }

  async function restoreBackup() {
    if (backupBusy) return;
    const folder = await window.mediaVault.chooseBackupFolder();
    if (!folder) return;
    const backupName = String(folder).split(/[\\/]/).filter(Boolean).pop() || "backup";
    if (!confirm(t("confirmRestoreBackup", { name: backupName }))) return;
    setBackupBusy(true);
    try {
      const result = await window.mediaVault.restoreBackup(folder);
      if (result?.ok) {
        setDb(result.state);
        setSelected([]);
        setPreview(null);
        setView("all");
        setShowInspector(false);
        notify(t("toastBackupRestored", { count: result.itemCount || 0 }));
      } else {
        notify(result?.message || t("toastRestoreFailed"));
      }
    } finally {
      setBackupBusy(false);
    }
  }

  async function saveWebClipperToFolder(folderId, droppedUrl = "") {
    if (!webClipperRequest || webClipperBusy) return;
    setWebClipperBusy(true);
    setWebClipperError("");
    try {
      const result = await window.mediaVault.saveWebClip({
        imageUrl: droppedUrl || webClipperRequest.imageUrl || "",
        imageDataUrl: webClipperRequest.imageDataUrl || "",
        pageUrl: webClipperRequest.pageUrl || "",
        fileName: webClipperRequest.fileName || "Web clip",
        folderId: folderId || null
      });
      if (result?.ok) {
        setDb(result.state || (await window.mediaVault.getState()));
        const dest = folderId ? db.folders.find((f) => f.id === folderId)?.name || t("folder") : t("allItems");
        setWebClipperRequest(null);
        setWebClipperHover(null);
        notify(result.duplicate ? t("toastAlreadyInVault") : t("toastSavedTo", { dest }));
      } else {
        setWebClipperError(result?.message || t("toastWebImportFailed"));
      }
    } catch (err) {
      setWebClipperError(err?.message || t("toastWebImportFailed"));
    } finally {
      setWebClipperBusy(false);
    }
  }

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      const isMod = e.ctrlKey || e.metaKey;
      const target = e.target;
      const isEditable = !!target && (target.matches?.("input,textarea,select") || target.isContentEditable);

      if (isMod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (isEditable) return;

      if (isMod && e.key.toLowerCase() === "v") { e.preventDefault(); pasteClipboard(); return; }
      if (isMod && e.key.toLowerCase() === "z") { e.preventDefault(); undoDelete(); return; }
      if (isMod && e.shiftKey && e.key.toLowerCase() === "f") { e.preventDefault(); toggleFavoriteSelection(); return; }
      if (isMod && e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        setCreateName("");
        setCreateDialog({ type: "folder", parentId: activeFolder || null });
        return;
      }
      if (isMod && e.shiftKey && e.key.toLowerCase() === "s" && search.trim()) {
        e.preventDefault();
        setCreateName("");
        setCreateDialog({ type: "saved-search", query: search.trim() });
        return;
      }
      if (e.key === "Delete" && selected.length && !preview) { e.preventDefault(); deleteIds([...selected]); return; }
      if (e.key === "F2" && selected.length && !preview) {
        e.preventDefault();
        if (selected.length === 1) {
          const item = db.items.find((x) => x.id === selected[0]);
          if (item) {
            setRenameName(item.name);
            setRenameDialog({ type: "item", id: item.id, oldName: item.name });
          }
        } else {
          setBatchRenamePattern("{name}_{n}");
          setBatchRenameStart(1);
          setBatchRenameOpen(true);
        }
        return;
      }
      if ((e.key === " " || e.key === "Enter") && selected.length === 1 && !preview) {
        e.preventDefault();
        const item = db.items.find((x) => x.id === selected[0]);
        if (item) setPreview(item);
        return;
      }
      if (isMod && e.key.toLowerCase() === "a" && !preview) {
        e.preventDefault();
        setSelected(filtered.map((x) => x.id));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, preview, filtered, db.items, activeFolder, search]);

  return (
    <div className="app" onDragOver={(e) => e.preventDefault()} onDrop={handleDrop}>
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        db={db}
        view={view}
        setView={(v) => { setView(v); setSelected([]); }}
        search={search}
        duplicateExtraCount={duplicateExtraCount}
        dragOverFolder={dragOverFolder}
        setDragOverFolder={setDragOverFolder}
        onImport={async () => {
          const paths = await window.mediaVault.chooseImportFiles();
          await importPaths(paths);
        }}
        onImportToInbox={async () => {
          const paths = await window.mediaVault.chooseImportFiles();
          await importPaths(paths, null, true);
        }}
        onDropToInbox={async (e) => {
          e.preventDefault();
          e.stopPropagation();
          const paths = [...(e.dataTransfer.files || [])].map((f) => window.mediaVault.getDroppedFilePath(f)).filter(Boolean);
          await importPaths(paths, null, true);
        }}
        onCreateFolder={(parentId) => { setCreateName(""); setCreateDialog({ type: "folder", parentId: parentId || null }); }}
        onMoveItemsToFolder={moveSelectedToFolder}
        onDropExternalToFolder={importExternalPaths}
        onFolderMenu={(e, folder) => setFolderMenu({ x: e.clientX, y: e.clientY, folder })}
        onCreateCollection={() => { setCreateName(""); setCreateDialog({ type: "collection" }); }}
        onDropItemsToCollection={async (ids, collectionId) => {
          const valid = (ids || []).filter((id) => db.items.some((x) => x.id === id));
          if (!valid.length || !collectionId) return;
          setDb(await window.mediaVault.updateItemCollections(valid, collectionId, true));
          setSelected((s) => s.filter((id) => !valid.includes(id)));
          notify(t("toastAddedToCollection", { count: valid.length }));
        }}
        onCollectionMenu={(e, collection) => setCollectionMenu({ x: e.clientX, y: e.clientY, collection })}
        onSaveSearch={() => {
          if (!search.trim()) return;
          setCreateName("");
          setCreateDialog({ type: "saved-search", query: search.trim() });
        }}
        onOpenSavedSearch={(saved) => { setSearch(saved.query); setView("all"); setSelected([]); }}
        onSavedSearchMenu={(e, saved) => setSavedSearchMenu({ x: e.clientX, y: e.clientY, saved })}
        onCreateTag={() => { setCreateName(""); setCreateDialog({ type: "tag" }); }}
        onEditTag={(tag) => setTagEditor({ id: tag.id, name: tag.name, value: tag.name, color: tag.color || null })}
        onOpenStats={() => setStatsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="main" onClick={closeMenus}>
        <TopBar
          title={title}
          search={search}
          setSearch={setSearch}
          searchRef={searchRef}
          filterOpen={filterOpen}
          setFilterOpen={setFilterOpen}
          quickFilters={quickFilters}
          setQuickFilters={setQuickFilters}
          onSaveSearch={() => {
            if (!search.trim()) return;
            setCreateName("");
            setCreateDialog({ type: "saved-search", query: search.trim() });
          }}
          onPasteClipboard={pasteClipboard}
          viewMode={viewMode}
          setViewMode={setViewMode}
          showInspector={showInspector}
          setShowInspector={setShowInspector}
          onWarmThumbnails={warmThumbnails}
          grid={grid}
          setGrid={setGrid}
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
        />

        <SelectionBar
          selected={selected}
          view={view}
          tags={db.tags}
          bulkMenu={bulkMenu}
          setBulkMenu={setBulkMenu}
          onClear={() => setSelected([])}
          onAddBulkTag={async () => {
            const name = prompt(t("promptAddTag"));
            if (name?.trim()) {
              const clean = name.trim().replace(/^#+/, "");
              setDb(await window.mediaVault.bulkUpdateTags(selected, [clean], []));
              setBulkMenu(null);
              notify(t("toastTagAddedTo", { tag: clean, count: selected.length }));
            }
          }}
          onRemoveBulkTag={async () => {
            const name = prompt(t("promptRemoveTag"));
            if (name?.trim()) {
              setDb(await window.mediaVault.bulkUpdateTags(selected, [], [name.trim().replace(/^#+/, "")]));
              setBulkMenu(null);
              notify(t("toastTagRemovedFrom", { count: selected.length }));
            }
          }}
          onQuickAddTag={async (tagName) => {
            setDb(await window.mediaVault.bulkUpdateTags(selected, [tagName], []));
            setBulkMenu(null);
            notify(t("toastTagAddedTo", { tag: tagName, count: selected.length }));
          }}
          onToggleFavorite={toggleFavoriteSelection}
          onOpenCollections={() => { setBulkMenu(null); setCollectionPicker({ ids: [...selected] }); }}
          onCopyToFolder={() => { setBulkMenu(null); setFolderAction({ mode: "copy", ids: [...selected] }); }}
          onMoveToFolder={() => { setBulkMenu(null); setFolderAction({ mode: "move", ids: [...selected] }); }}
          onSetColor={(c) => setColor(selected, c)}
          onBatchRename={() => {
            setBatchRenamePattern("{name}_{n}");
            setBatchRenameStart(1);
            setBatchRenameOpen(true);
            setBulkMenu(null);
          }}
          onOrganizeInbox={openInboxOrganizer}
          onSendToInbox={async () => {
            setDb(await window.mediaVault.setItemsInbox(selected, true));
            notify(t("toastMovedToInbox", { count: selected.length }));
          }}
          onArchiveInbox={async () => {
            const ids = selected.filter((id) => db.items.some((i) => i.id === id && i.inbox));
            if (!ids.length) return;
            setDb(await window.mediaVault.setItemsInbox(ids, false));
            setSelected((s) => s.filter((id) => !ids.includes(id)));
            notify(t("toastArchived", { count: ids.length }));
          }}
          onToggleInspector={() => setShowInspector((v) => !v)}
          onDelete={() => deleteIds([...selected])}
          onSelectVisible={() => setSelected(filtered.map((x) => x.id))}
        />

        <section
          ref={contentScrollRef}
          className={`content view-${viewMode}`}
          style={{ "--grid-size": `${grid}px` }}
          onClick={(e) => {
            if (e.target === e.currentTarget || e.target.classList?.contains("media-grid")) {
              closeMenus();
              setSelected([]);
            }
          }}
        >
          <div className="content-head">
            <div>
              <h1>{title}</h1>
              <span>
                {view === "duplicates"
                  ? t("duplicateGroupsSummary", { groups: duplicateGroups.length, extra: duplicateExtraCount })
                  : t("itemsCount", { count: filtered.length })}
                {view !== "duplicates" && viewMode === "masonry" ? ` · ${t("masonryView")}` : ""}
                {view !== "duplicates" && viewMode === "compact" ? ` · ${t("compactView")}` : ""}
              </span>
            </div>
            <div className="head-actions">
              {view === "duplicates" ? (
                <>
                  <button
                    className="small-btn"
                    onClick={() => {
                      const ids = duplicateGroups.flatMap((g) => g.extra.map((i) => i.id));
                      setSelected(ids);
                    }}
                    disabled={!duplicateExtraCount}
                  >
                    <Check size={14} /> {t("selectDuplicates")}
                  </button>
                  <button className="small-btn" onClick={() => setSelected([])} disabled={!selected.length}>
                    <X size={14} /> {t("clearSelection")}
                  </button>
                </>
              ) : (
                <>
                  {view === "inbox" && (
                    <button className="small-btn" onClick={openInboxOrganizer} disabled={!selected.length}>
                      <ArchiveRestore size={14} /> {t("organizeSelected")}
                    </button>
                  )}
                  <button
                    className="small-btn"
                    onClick={() => { setCreateName(""); setCreateDialog({ type: "folder", parentId: activeFolder || null }); }}
                  >
                    <FolderInput size={14} /> {activeFolder ? t("newSubfolder") : t("newFolder")}
                  </button>
                  <button className="small-btn" onClick={() => { setCreateName(""); setCreateDialog({ type: "tag" }); }}>
                    <Tag size={14} /> {t("newTag")}
                  </button>
                </>
              )}
            </div>
          </div>

          {view !== "duplicates" && showDropHint && (
            <div className="dropzone-hint">{view === "inbox" ? t("dropHintInbox") : t("dropHintDefault")}</div>
          )}

          {view === "duplicates" ? (
            <div className="duplicate-manager">
              <div className="duplicate-summary">
                <div className="duplicate-summary-card"><Copy size={17} /><div><strong>{duplicateGroups.length}</strong><span>{t("duplicateGroups")}</span></div></div>
                <div className="duplicate-summary-card"><Trash2 size={17} /><div><strong>{duplicateExtraCount}</strong><span>{t("redundantCopies")}</span></div></div>
                <div className="duplicate-summary-card"><HardDrive size={17} /><div><strong>{formatBytes(duplicateWastedBytes) || "0 B"}</strong><span>{t("recoverableSpace")}</span></div></div>
                <label className="duplicate-sort">
                  <span>{t("keepFirstBy")}</span>
                  <select value={duplicateSort} onChange={(e) => setDuplicateSort(e.target.value)}>
                    <option value="oldest">{t("oldest")}</option>
                    <option value="newest">{t("newest")}</option>
                    <option value="largest">{t("largest")}</option>
                  </select>
                </label>
              </div>

              {!duplicateGroups.length ? (
                <div className="duplicate-empty">
                  <Copy size={40} />
                  <h2>{t("noDuplicatesTitle")}</h2>
                  <p>{t("noDuplicatesText")}</p>
                </div>
              ) : (
                duplicateGroups.map((group, idx) => (
                  <section className="duplicate-group" key={group.hash}>
                    <div className="duplicate-group-head">
                      <div>
                        <strong>{t("groupNumber", { n: idx + 1 })}</strong>
                        <span>{t("identicalCopies", { count: group.items.length, size: formatBytes(group.wastedBytes) || "0 B" })}</span>
                      </div>
                      <button className="small-btn" onClick={() => setSelected(group.extra.map((i) => i.id))}>
                        <Check size={14} /> {t("selectExtras")}
                      </button>
                    </div>
                    <div className="duplicate-group-grid">
                      {group.items.map((item) => (
                        <MediaCard
                          key={item.id}
                          item={item}
                          selected={selectedSet.has(item.id)}
                          onClick={(e) => selectCard(item, e)}
                          onOpen={setPreview}
                          onFavorite={toggleFav}
                          onContextMenu={(e, it) => {
                            if (!selected.includes(it.id)) setSelected([it.id]);
                            setContextMenu({ x: e.clientX, y: e.clientY, item: it });
                          }}
                          onDragStart={handleCardDragStart}
                          onDragEnd={handleCardDragEnd}
                          onDropTag={async (it, tag) => {
                            const ids = selected.includes(it.id) ? selected : [it.id];
                            setDb(await window.mediaVault.bulkUpdateTags(ids, [tag], []));
                            notify(t("toastTagAddedTo", { tag, count: ids.length }));
                          }}
                          onDropFiles={dropFilesOnItem}
                        />
                      ))}
                    </div>
                  </section>
                ))
              )}
            </div>
          ) : filtered.length > 0 ? (
            <VirtualizedGrid
              items={filtered}
              scrollContainerRef={contentScrollRef}
              viewMode={viewMode}
              gridSize={grid}
              selectedSet={selectedSet}
              onSelectCard={selectCard}
              onOpen={setPreview}
              onFavorite={toggleFav}
              onContextMenu={(e, it) => {
                if (!selected.includes(it.id)) setSelected([it.id]);
                setContextMenu({ x: e.clientX, y: e.clientY, item: it });
              }}
              onDragStart={handleCardDragStart}
              onDragEnd={handleCardDragEnd}
              onDropTag={async (it, tag) => {
                const ids = selected.includes(it.id) ? selected : [it.id];
                setDb(await window.mediaVault.bulkUpdateTags(ids, [tag], []));
                notify(t("toastTagAddedTo", { tag, count: ids.length }));
              }}
              onDropFiles={dropFilesOnItem}
            />
          ) : (
            <div className={`empty-state ${emptyState.firstRun ? "first-run" : ""}`}>
              {emptyState.icon === "search" ? <Search size={40} /> :
               emptyState.icon === "heart" ? <Heart size={40} /> :
               emptyState.icon === "inbox" ? <Inbox size={40} /> :
               emptyState.icon === "clock" ? <Clock3 size={40} /> :
               emptyState.icon === "harddrive" ? <HardDrive size={40} /> :
               emptyState.icon === "image" ? <ImageIcon size={40} /> :
               emptyState.icon === "video" ? <Video size={40} /> :
               <Archive size={40} />}
              <h2>{emptyState.title}</h2>
              <p>{emptyState.text}</p>
              {emptyState.firstRun && (
                <div className="first-run-actions">
                  <button className="import-btn" onClick={async () => importPaths(await window.mediaVault.chooseImportFiles())}>
                    <Plus size={16} /> {t("importFiles")}
                  </button>
                  <button className="small-btn" onClick={pasteClipboard}>
                    <Clipboard size={15} /> {t("pasteFromClipboard")}
                  </button>
                </div>
              )}
              {!emptyState.firstRun && !search.trim() && view !== "favorites" && view !== "inbox" && (
                <button className="import-btn" onClick={async () => importPaths(await window.mediaVault.chooseImportFiles())}>
                  <Plus size={16} /> {t("importFiles")}
                </button>
              )}
            </div>
          )}
        </section>
      </main>

      <InspectorPanel
        show={showInspector}
        onClose={() => setShowInspector(false)}
        selected={selected}
        db={db}
        inspectorData={inspectorData}
        onRenameItem={(item) => { setRenameName(item.name); setRenameDialog({ type: "item", id: item.id, oldName: item.name }); }}
        onSetColor={setColor}
        onEditInfo={openInfoEditor}
        onOpenMetadata={openMetadata}
      />

      <MediaViewer
        preview={preview}
        filtered={filtered}
        db={db}
        onClose={() => setPreview(null)}
        onSelectPreview={setPreview}
        onOpenMetadata={openMetadata}
        onEditInfo={openInfoEditor}
        onEditTags={(item) => { setTagModal(item); setPreview(null); }}
        onSetColor={(c) => preview && setColor([preview.id], c)}
        onAddTag={async (tag) => {
          if (!preview) return;
          const state = await window.mediaVault.updateItemTags(preview.id, [...new Set([...(preview.tags || []), tag])]);
          setDb(state);
          const updated = state.items.find((x) => x.id === preview.id);
          if (updated) setPreview(updated);
        }}
        onRemoveTag={async (tag) => {
          if (!preview) return;
          const state = await window.mediaVault.updateItemTags(preview.id, (preview.tags || []).filter((x) => x !== tag));
          setDb(state);
          const updated = state.items.find((x) => x.id === preview.id);
          if (updated) setPreview(updated);
        }}
        onMoveFolder={async (folderId) => {
          if (!preview) return;
          const state = await window.mediaVault.moveItems([preview.id], folderId || null);
          setDb(state);
          const updated = state.items.find((x) => x.id === preview.id);
          if (updated) setPreview(updated);
          notify(t("toastMoved", { count: 1 }));
        }}
      />

      <ContextMenus
        contextMenu={contextMenu}
        folderMenu={folderMenu}
        collectionMenu={collectionMenu}
        savedSearchMenu={savedSearchMenu}
        selected={selected}
        onClose={closeMenus}
        onOpenPreview={setPreview}
        onToggleFavorite={toggleFav}
        onEditTags={setTagModal}
        onEditInfo={openInfoEditor}
        onRenameItem={(item) => { setRenameName(item.name); setRenameDialog({ type: "item", id: item.id, oldName: item.name }); }}
        onMoveFolder={(ids) => setFolderAction({ mode: "move", ids })}
        onCopyFolder={(ids) => setFolderAction({ mode: "copy", ids })}
        onOpenCollections={(ids) => setCollectionPicker({ ids })}
        onSetItemColor={setColor}
        onSetInbox={async (ids, inbox) => {
          setDb(await window.mediaVault.setItemsInbox(ids, inbox));
          notify(inbox ? t("toastMovedToInbox", { count: ids.length }) : t("toastArchived", { count: ids.length }));
        }}
        onOpenMetadata={openMetadata}
        onOpenExternal={(p) => window.mediaVault.openFile(p)}
        onReveal={(p) => window.mediaVault.revealFile(p)}
        onDeleteItem={(item) => deleteIds(selected.includes(item.id) ? [...selected] : [item.id])}
        onCreateSubfolder={(parentId) => { setCreateName(""); setCreateDialog({ type: "folder", parentId }); }}
        onRenameFolder={(f) => { setRenameName(f.name); setRenameDialog({ type: "folder", id: f.id, oldName: f.name }); }}
        onSetFolderColor={async (folderId, color) => {
          setDb(await window.mediaVault.setFolderColor(folderId, color));
          notify(color ? t("toastFolderColored") : t("toastFolderColorRemoved"));
        }}
        onDeleteFolder={(f) => setFolderModal(f)}
        onRenameCollection={(c) => { setRenameName(c.name); setRenameDialog({ type: "collection", id: c.id, oldName: c.name }); }}
        onDeleteCollection={async (c) => {
          if (confirm(t("confirmDeleteCollection", { name: c.name }))) {
            setDb(await window.mediaVault.deleteCollection(c.id));
            if (view === `collection:${c.id}`) { setView("all"); setSelected([]); }
          }
        }}
        onOpenSavedSearch={(saved) => { setSearch(saved.query); setView("all"); setSelected([]); }}
        onRenameSavedSearch={(saved) => { setRenameName(saved.name); setRenameDialog({ type: "saved-search", id: saved.id, oldName: saved.name }); }}
        onDeleteSavedSearch={async (saved) => {
          if (confirm(t("confirmDeleteSavedSearch", { name: saved.name }))) {
            setDb(await window.mediaVault.deleteSavedSearch(saved.id));
          }
        }}
      />

      {/* Modals */}
      {createDialog && (
        <Modal onClose={() => setCreateDialog(null)}>
          <div className="modal-head">
            <h2>
              {createDialog.type === "folder"
                ? createDialog.parentId ? t("newSubfolder") : t("newFolder")
                : createDialog.type === "collection"
                ? t("newCollection")
                : createDialog.type === "saved-search"
                ? t("saveSearch")
                : t("newTag")}
            </h2>
            <button className="icon-btn" onClick={() => setCreateDialog(null)}><X size={17} /></button>
          </div>
          <input
            autoFocus
            className="modal-input"
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            placeholder={
              createDialog.type === "folder"
                ? t("folderNamePlaceholder")
                : createDialog.type === "collection"
                ? t("collectionNamePlaceholder")
                : createDialog.type === "saved-search"
                ? t("savedSearchNamePlaceholder")
                : t("tagNamePlaceholder")
            }
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") { e.preventDefault(); submitCreate(); }
              if (e.key === "Escape") { e.preventDefault(); setCreateDialog(null); }
            }}
          />
          <div className="modal-actions">
            <button onClick={() => setCreateDialog(null)}>{t("cancel")}</button>
            <button className="primary-btn" onClick={submitCreate} disabled={!createName.trim()}>
              <Check size={14} /> {t("create")}
            </button>
          </div>
        </Modal>
      )}

      {renameDialog && (
        <Modal onClose={() => setRenameDialog(null)}>
          <div className="modal-head">
            <h2>
              {renameDialog.type === "item"
                ? t("renameFile")
                : renameDialog.type === "saved-search"
                ? t("renameSavedSearch")
                : renameDialog.type === "collection"
                ? t("renameCollection")
                : t("renameFolder")}
            </h2>
            <button className="icon-btn" onClick={() => setRenameDialog(null)}><X size={17} /></button>
          </div>
          <input
            autoFocus
            className="modal-input"
            value={renameName}
            onChange={(e) => setRenameName(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") { e.preventDefault(); submitRename(); }
              if (e.key === "Escape") { e.preventDefault(); setRenameDialog(null); }
            }}
          />
          <div className="modal-actions">
            <button onClick={() => setRenameDialog(null)}>{t("cancel")}</button>
            <button className="primary-btn" onClick={submitRename} disabled={!renameName.trim()}>
              <Check size={14} /> {t("rename")}
            </button>
          </div>
        </Modal>
      )}

      {tagEditor && (
        <Modal onClose={() => setTagEditor(null)}>
          <div className="modal-head">
            <h2>{t("editTag")}</h2>
            <button className="icon-btn" onClick={() => setTagEditor(null)}><X size={17} /></button>
          </div>
          <input
            autoFocus
            className="modal-input"
            value={tagEditor.value}
            onChange={(e) => setTagEditor((te) => ({ ...te, value: e.target.value }))}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") setTagEditor(null);
            }}
          />
          <div className="tag-color-editor">
            <div className="popover-label">{t("tagColor")}</div>
            <div className="color-grid">
              {ITEM_COLORS.map((c) => (
                <button
                  key={c.name}
                  className={`color-choice ${tagEditor.color === c.value ? "selected" : ""}`}
                  title={t(c.key)}
                  onClick={() => setTagEditor((te) => ({ ...te, color: c.value }))}
                >
                  <span style={{ background: c.css }}>{!c.value && <X size={11} />}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="modal-actions">
            <button
              className="danger"
              onClick={async () => {
                setDb(await window.mediaVault.deleteTag(tagEditor.id));
                if (view === `tag:${tagEditor.name}`) setView("all");
                setTagEditor(null);
              }}
            >
              <Trash2 size={14} /> {t("deleteTag")}
            </button>
            <button onClick={() => setTagEditor(null)}>{t("cancel")}</button>
            <button
              className="primary-btn"
              onClick={async () => {
                const value = tagEditor.value.trim().replace(/^#+/, "");
                if (value) {
                  let next = await window.mediaVault.renameTag(tagEditor.id, value);
                  next = await window.mediaVault.setTagColor(tagEditor.id, tagEditor.color || null);
                  setDb(next);
                  notify(tagEditor.color ? t("toastTagColored") : t("toastTagColorRemoved"));
                }
                setTagEditor(null);
              }}
            >
              <Check size={14} /> {t("save")}
            </button>
          </div>
        </Modal>
      )}

      {tagModal && (
        <Modal onClose={() => setTagModal(null)}>
          <div className="modal-head">
            <h2>{t("editTags")}</h2>
            <button className="icon-btn" onClick={() => setTagModal(null)}><X size={17} /></button>
          </div>
          <div className="tag-editor">
            <div className="editor-current">
              {(tagModal.tags || []).map((tag) => (
                <span className="chip" key={tag}>
                  #{tag}
                  <button
                    onClick={async () => {
                      const next = await window.mediaVault.updateItemTags(
                        tagModal.id,
                        (tagModal.tags || []).filter((x) => x !== tag)
                      );
                      setDb(next);
                    }}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
              {!(tagModal.tags || []).length && <small className="popover-empty">{t("noTags")}</small>}
            </div>
            <div className="popover-label">{t("availableTags")}</div>
            <div className="available-tags">
              {db.tags.map((tag) => (
                <button
                  key={tag.id}
                  className="tag-choice"
                  onClick={async () => {
                    const next = await window.mediaVault.updateItemTags(tagModal.id, [
                      ...new Set([...(tagModal.tags || []), tag.name])
                    ]);
                    setDb(next);
                  }}
                >
                  <Tag size={12} style={{ color: tag.color || undefined }} />#{tag.name}
                </button>
              ))}
            </div>
            <button className="small-btn" onClick={() => { setCreateName(""); setCreateDialog({ type: "tag" }); }}>
              <Plus size={14} /> {t("newTag")}
            </button>
          </div>
        </Modal>
      )}

      {folderModal && (
        <Modal onClose={() => setFolderModal(null)}>
          <div className="modal-head">
            <h2>{t("folder")}</h2>
            <button className="icon-btn" onClick={() => setFolderModal(null)}><X size={17} /></button>
          </div>
          <p className="modal-text">{t("deleteFolderConfirmText", { name: folderModal.name })}</p>
          <div className="modal-actions">
            <button onClick={() => setFolderModal(null)}>{t("cancel")}</button>
            <button
              className="danger"
              onClick={async () => {
                setDb(await window.mediaVault.deleteFolder(folderModal.id));
                if (view === `folder:${folderModal.id}`) setView("all");
                setFolderModal(null);
              }}
            >
              <Trash2 size={14} /> {t("deleteFolder")}
            </button>
          </div>
        </Modal>
      )}

      {batchRenameOpen && (
        <Modal onClose={() => setBatchRenameOpen(false)} wide>
          <div className="modal-head">
            <div>
              <h2>{t("batchRename")}</h2>
              <small className="modal-subtitle">{t("selectedCount", { count: selected.length })}</small>
            </div>
            <button className="icon-btn" onClick={() => setBatchRenameOpen(false)}><X size={17} /></button>
          </div>
          <div className="batch-rename-help">{t("batchRenameHelp")}</div>
          <div className="batch-rename-form">
            <label>
              <span>{t("pattern")}</span>
              <input
                autoFocus
                className="modal-input inline-input"
                value={batchRenamePattern}
                onChange={(e) => setBatchRenamePattern(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Escape") setBatchRenameOpen(false);
                  if (e.key === "Enter") submitBatchRename();
                }}
              />
            </label>
            <label>
              <span>{t("startNumber")}</span>
              <input
                className="number-input"
                type="number"
                min="0"
                value={batchRenameStart}
                onChange={(e) => setBatchRenameStart(Math.max(0, Number(e.target.value) || 0))}
              />
            </label>
          </div>
          <div className="batch-token-row">
            <span>{t("tokens")}</span>
            {["{name}", "{n}", "{index}", "{ext}", "{year}", "{month}", "{day}"].map((token) => (
              <button key={token} className="token-btn" onClick={() => setBatchRenamePattern((p) => p + token)}>
                {token}
              </button>
            ))}
          </div>
          <div className="batch-preview">
            <div className="batch-preview-head">
              <span>{t("previewLabel")}</span>
              <span>{t("filesCount", { count: batchRenamePreview.length })}</span>
            </div>
            <div className="batch-preview-list">
              {batchRenamePreview.map((row) => (
                <div key={row.id} className="batch-preview-row">
                  <span className="batch-old" title={row.old}>{row.old}</span>
                  <ChevronRight size={13} />
                  <span className="batch-new" title={row.new}>{row.new}</span>
                </div>
              ))}
              {!batchRenamePreview.length && <div className="popover-empty">{t("noFilesSelected")}</div>}
            </div>
          </div>
          <div className="modal-actions">
            <button onClick={() => setBatchRenameOpen(false)}>{t("cancel")}</button>
            <button className="primary-btn" onClick={submitBatchRename} disabled={!batchRenamePreview.length}>
              <Pencil size={14} /> {t("renameCountFiles", { count: batchRenamePreview.length })}
            </button>
          </div>
        </Modal>
      )}

      {collectionPicker && (
        <Modal onClose={() => setCollectionPicker(null)} wide>
          <div className="modal-head">
            <div>
              <h2>{t("collectionsLabel")}</h2>
              <small className="modal-subtitle">{t("selectedCount", { count: collectionPicker.ids.length })}</small>
            </div>
            <button className="icon-btn" onClick={() => setCollectionPicker(null)}><X size={17} /></button>
          </div>
          <div className="collection-picker">
            {(db.collections || []).map((c) => {
              const items = collectionPicker.ids.map((id) => db.items.find((x) => x.id === id)).filter(Boolean);
              const countIn = items.filter((item) => (item.collection_ids || []).includes(c.id)).length;
              const every = items.length > 0 && countIn === items.length;
              const some = !every && countIn > 0;
              return (
                <button
                  key={c.id}
                  className={`collection-picker-row ${every ? "checked" : ""}`}
                  onClick={async () => {
                    setDb(await window.mediaVault.updateItemCollections(collectionPicker.ids, c.id, !every));
                  }}
                >
                  <span className={`collection-check ${every ? "checked" : ""} ${some ? "partial" : ""}`}>
                    {every ? <Check size={12} /> : some ? "−" : ""}
                  </span>
                  <Bookmark size={14} />
                  <span>{c.name}</span>
                  <small>{countIn}/{items.length}</small>
                </button>
              );
            })}
            {!(db.collections || []).length && <div className="popover-empty">{t("noCollectionsModal")}</div>}
          </div>
          <div className="modal-actions">
            <button className="primary-btn" onClick={() => setCollectionPicker(null)}>{t("done")}</button>
          </div>
        </Modal>
      )}

      {folderAction && (
        <Modal onClose={() => setFolderAction(null)} wide>
          <div className="modal-head">
            <div>
              <h2>{folderAction.mode === "copy" ? t("copyToFolder") : t("moveToFolder")}</h2>
              <small className="modal-subtitle">{t("selectedCount", { count: folderAction.ids.length })}</small>
            </div>
            <button className="icon-btn" onClick={() => setFolderAction(null)}><X size={17} /></button>
          </div>
          <div className="folder-picker">
            <button className="folder-picker-row root" onClick={() => submitFolderAction(null)}>
              <Archive size={15} />
              <span>{t("root")}</span>
            </button>
            {(() => {
              const kids = (p) => db.folders.filter((f) => (f.parentId || null) === p);
              const render = (f, d = 0) => (
                <React.Fragment key={f.id}>
                  <button className="folder-picker-row" style={{ paddingLeft: 12 + d * 18 }} onClick={() => submitFolderAction(f.id)}>
                    <Folder size={15} style={{ color: f.color || undefined }} />
                    <span>{f.name}</span>
                  </button>
                  {kids(f.id).map((c) => render(c, d + 1))}
                </React.Fragment>
              );
              return kids(null).map((f) => render(f));
            })()}
            {!db.folders.length && <div className="popover-empty">{t("noFoldersModal")}</div>}
          </div>
          <div className="modal-actions">
            <button onClick={() => setFolderAction(null)}>{t("cancel")}</button>
          </div>
        </Modal>
      )}

      {inboxOrganizer && (
        <Modal wide onClose={() => setInboxOrganizer(null)}>
          <div className="modal-head">
            <h2>{t("organizeInbox")}</h2>
            <button className="icon-btn" onClick={() => setInboxOrganizer(null)}><X size={17} /></button>
          </div>
          <div className="inbox-organizer">
            <div className="inbox-organizer-subtitle">{t("organizeInboxSubtitle", { count: inboxOrganizer.ids.length })}</div>
            <label className="organizer-field">
              <span>{t("folder")}</span>
              <select
                value={inboxFolderMode === "keep" ? "__keep__" : inboxFolderMode === "root" ? "__root__" : inboxFolderId}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === "__keep__") { setInboxFolderMode("keep"); setInboxFolderId(""); }
                  else if (v === "__root__") { setInboxFolderMode("root"); setInboxFolderId(""); }
                  else { setInboxFolderMode("folder"); setInboxFolderId(v); }
                }}
              >
                <option value="__keep__">{t("keepCurrentFolder")}</option>
                <option value="__root__">{t("root")}</option>
                {db.folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
              </select>
            </label>

            <label className="organizer-field">
              <span>{t("collection")}</span>
              <select value={inboxCollectionId} onChange={(e) => setInboxCollectionId(e.target.value)}>
                <option value="">{t("noCollectionChange")}</option>
                {(db.collections || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>

            <label className="organizer-field">
              <span>{t("addTags")}</span>
              <input value={inboxTags} onChange={(e) => setInboxTags(e.target.value)} placeholder={t("addTagsPlaceholder")} />
              <small>{t("addTagsHelp")}</small>
            </label>

            <div className="organizer-field">
              <span>{t("itemColor")}</span>
              <select
                value={inboxColorMode === "keep" ? "__keep__" : inboxColorMode === "remove" ? "__remove__" : inboxColor || ""}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === "__keep__") { setInboxColorMode("keep"); setInboxColor(null); }
                  else if (v === "__remove__") { setInboxColorMode("remove"); setInboxColor(null); }
                  else { setInboxColorMode("set"); setInboxColor(v); }
                }}
              >
                <option value="__keep__">{t("keepCurrentColors")}</option>
                <option value="__remove__">{t("removeColors")}</option>
                {ITEM_COLORS.filter((c) => c.value).map((c) => <option key={c.value} value={c.value}>{t(c.key)}</option>)}
              </select>
            </div>

            <div className="organizer-note">
              <Inbox size={14} />
              <span>{t("organizeInboxNote")}</span>
            </div>

            <div className="modal-actions">
              <button onClick={() => setInboxOrganizer(null)}>{t("cancel")}</button>
              <button className="primary-btn" onClick={submitInboxOrganizer}>
                <ArchiveRestore size={14} /> {t("organizeAndArchive")}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {infoDialog && (
        <Modal onClose={() => setInfoDialog(null)}>
          <div className="modal-head">
            <h2>{t("editInfo")}</h2>
            <button className="icon-btn" onClick={() => setInfoDialog(null)}><X size={17} /></button>
          </div>
          <div className="info-editor">
            <div className="info-editor-name" title={infoDialog.name}>{infoDialog.name}</div>
            <label>
              {t("notes")}
              <textarea autoFocus value={infoNotes} onChange={(e) => setInfoNotes(e.target.value)} placeholder={t("notesPlaceholder")} rows={5} />
            </label>
            <label>
              {t("sourceUrl")}
              <input value={infoSourceUrl} onChange={(e) => setInfoSourceUrl(e.target.value)} placeholder="https://example.com/source" />
            </label>
            <div className="info-editor-hint">{t("infoSearchHint")}</div>
            <div className="modal-actions">
              <button onClick={() => setInfoDialog(null)}>{t("cancel")}</button>
              <button className="primary-btn" onClick={saveInfoEditor}>{t("saveInfo")}</button>
            </div>
          </div>
        </Modal>
      )}

      <MetadataModal metadata={metadata} onClose={() => setMetadata(null)} />
      <StatsModal open={statsOpen} onClose={() => setStatsOpen(false)} db={db} />
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        appInfo={appInfo}
        grid={grid}
        setGrid={setGrid}
        confirmDelete={confirmDelete}
        setConfirmDelete={setConfirmDelete}
        showDropHint={showDropHint}
        setShowDropHint={setShowDropHint}
        backupBusy={backupBusy}
        onBackupLibrary={backupLibrary}
        onRestoreBackup={restoreBackup}
        onOpenBackupsFolder={() => window.mediaVault.openBackupsFolder()}
      />

      <WebClipperOverlay
        request={webClipperRequest}
        db={db}
        hover={webClipperHover}
        setHover={setWebClipperHover}
        busy={webClipperBusy}
        error={webClipperError}
        onClose={() => setWebClipperRequest(null)}
        onSaveToFolder={(folderId) => saveWebClipperToFolder(folderId)}
        onDropOnFolder={(e, folderId) => {
          e.preventDefault();
          e.stopPropagation();
          setWebClipperHover(null);
          const raw = e.dataTransfer?.getData("text/uri-list") || e.dataTransfer?.getData("text/plain") || "";
          const match = raw.match(/https?:\/\/[^\s"'<>]+/i);
          saveWebClipperToFolder(folderId, match ? match[0] : "");
        }}
      />

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
