import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArchiveRestore, Bookmark, Copy, ExternalLink, Folder, FolderInput, FolderOpen,
  Heart, Inbox, Info, Move, Palette, Pencil, Search, Tag, Trash2, X
} from "lucide-react";
import { useI18n } from "../i18n/I18nContext";
import { ITEM_COLORS } from "../utils/constants";

function FloatingMenu({ x, y, onClose, className = "", children }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const gap = 8;
    let left = x;
    let top = y;
    if (left + rect.width > window.innerWidth - gap) left = window.innerWidth - rect.width - gap;
    if (left < gap) left = gap;
    if (top + rect.height > window.innerHeight - gap) top = y - rect.height;
    if (top < gap) top = gap;
    setPos({ left, top });
  }, [x, y]);

  useEffect(() => {
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div ref={ref} className={`context-menu ${className}`} style={{ left: pos.left, top: pos.top }} onClick={(e) => e.stopPropagation()}>
      {children}
    </div>
  );
}

export function ContextMenus({
  contextMenu,
  folderMenu,
  collectionMenu,
  savedSearchMenu,
  selected,
  onClose,
  onOpenPreview,
  onToggleFavorite,
  onEditTags,
  onEditInfo,
  onRenameItem,
  onMoveFolder,
  onCopyFolder,
  onOpenCollections,
  onSetItemColor,
  onSetInbox,
  onOpenMetadata,
  onOpenExternal,
  onReveal,
  onDeleteItem,
  onCreateSubfolder,
  onRenameFolder,
  onSetFolderColor,
  onDeleteFolder,
  onRenameCollection,
  onDeleteCollection,
  onOpenSavedSearch,
  onRenameSavedSearch,
  onDeleteSavedSearch
}) {
  const { t } = useI18n();

  return (
    <>
      {contextMenu && (
        <FloatingMenu x={contextMenu.x} y={contextMenu.y} onClose={onClose}>
          <div className="context-title" title={contextMenu.item.name}>
            {contextMenu.item.name}
          </div>
          <button onClick={() => { onOpenPreview(contextMenu.item); onClose(); }}>
            <Info size={14} /> {t("openPreview")}
          </button>
          <button onClick={() => { onToggleFavorite(contextMenu.item.id); onClose(); }}>
            <Heart size={14} /> {contextMenu.item.favorite ? t("removeFromFavorites") : t("addToFavorites")}
          </button>
          <button onClick={() => { onEditTags(contextMenu.item); onClose(); }}>
            <Tag size={14} /> {t("editTags")}
          </button>
          <button onClick={() => { onEditInfo(contextMenu.item); onClose(); }}>
            <Pencil size={14} /> {t("editInfo")}
          </button>
          <button onClick={() => { onRenameItem(contextMenu.item); onClose(); }}>
            <Pencil size={14} /> {t("renameFile")}
          </button>
          <div className="context-separator" />
          <button onClick={() => { onMoveFolder(selected.includes(contextMenu.item.id) ? selected : [contextMenu.item.id]); onClose(); }}>
            <Move size={14} /> {t("moveToFolder")}
          </button>
          <button onClick={() => { onCopyFolder(selected.includes(contextMenu.item.id) ? selected : [contextMenu.item.id]); onClose(); }}>
            <Copy size={14} /> {t("copyToFolder")}
          </button>
          <button onClick={() => { onOpenCollections(selected.includes(contextMenu.item.id) ? selected : [contextMenu.item.id]); onClose(); }}>
            <Bookmark size={14} /> {t("addToCollections")}
          </button>
          <button onClick={() => { onSetInbox(selected.includes(contextMenu.item.id) ? selected : [contextMenu.item.id], !contextMenu.item.inbox); onClose(); }}>
            {contextMenu.item.inbox ? <ArchiveRestore size={14} /> : <Inbox size={14} />}
            {contextMenu.item.inbox ? t("archiveFromInbox") : t("sendToInbox")}
          </button>
          <div className="context-separator" />
          <div className="context-color-section">
            <div className="context-subtitle">
              <Palette size={13} /> {t("itemColor")}
            </div>
            <div className="context-color-grid">
              {ITEM_COLORS.map((c) => (
                <button
                  key={c.name}
                  className={`context-color ${contextMenu.item.color === c.value ? "selected" : ""}`}
                  title={t(c.key)}
                  onClick={() => {
                    const ids = selected.includes(contextMenu.item.id) ? selected : [contextMenu.item.id];
                    onSetItemColor(ids, c.value);
                    onClose();
                  }}
                >
                  <span style={{ background: c.css }}>{!c.value && <X size={10} />}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="context-separator" />
          <button onClick={() => { onOpenMetadata(contextMenu.item); onClose(); }}>
            <Info size={14} /> {t("fullDetails")}
          </button>
          <button onClick={() => { onOpenExternal(contextMenu.item.stored_path); onClose(); }}>
            <ExternalLink size={14} /> {t("openExternal")}
          </button>
          <button onClick={() => { onReveal(contextMenu.item.stored_path); onClose(); }}>
            <FolderOpen size={14} /> {t("revealInExplorer")}
          </button>
          <div className="context-separator" />
          <button className="danger" onClick={() => { onDeleteItem(contextMenu.item); onClose(); }}>
            <Trash2 size={14} /> {t("delete")}
          </button>
        </FloatingMenu>
      )}

      {folderMenu && (
        <FloatingMenu x={folderMenu.x} y={folderMenu.y} onClose={onClose} className="folder-menu">
          <div className="context-title">
            <Folder size={13} /> {folderMenu.folder.name}
          </div>
          <button onClick={() => { onCreateSubfolder(folderMenu.folder.id); onClose(); }}>
            <FolderInput size={14} /> {t("newSubfolder")}
          </button>
          <button onClick={() => { onRenameFolder(folderMenu.folder); onClose(); }}>
            <Pencil size={14} /> {t("renameFolder")}
          </button>
          <div className="context-separator" />
          <div className="context-color-section">
            <div className="context-subtitle">
              <Palette size={13} /> {t("folderColor")}
            </div>
            <div className="context-color-grid">
              {ITEM_COLORS.map((c) => (
                <button
                  key={c.name}
                  className={`context-color ${folderMenu.folder.color === c.value ? "selected" : ""}`}
                  title={t(c.key)}
                  onClick={() => {
                    onSetFolderColor(folderMenu.folder.id, c.value);
                    onClose();
                  }}
                >
                  <span style={{ background: c.css }}>{!c.value && <X size={10} />}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="context-separator" />
          <button className="danger" onClick={() => { onDeleteFolder(folderMenu.folder); onClose(); }}>
            <Trash2 size={14} /> {t("deleteFolder")}
          </button>
        </FloatingMenu>
      )}

      {collectionMenu && (
        <FloatingMenu x={collectionMenu.x} y={collectionMenu.y} onClose={onClose}>
          <div className="context-title">
            <Bookmark size={13} /> {collectionMenu.collection.name}
          </div>
          <button onClick={() => { onRenameCollection(collectionMenu.collection); onClose(); }}>
            <Pencil size={14} /> {t("renameCollection")}
          </button>
          <button className="danger" onClick={() => { onDeleteCollection(collectionMenu.collection); onClose(); }}>
            <Trash2 size={14} /> {t("deleteCollection")}
          </button>
        </FloatingMenu>
      )}

      {savedSearchMenu && (
        <FloatingMenu x={savedSearchMenu.x} y={savedSearchMenu.y} onClose={onClose}>
          <div className="context-title">
            <Search size={13} /> {savedSearchMenu.saved.name}
          </div>
          <button onClick={() => { onOpenSavedSearch(savedSearchMenu.saved); onClose(); }}>
            <Search size={14} /> {t("openPreview")}
          </button>
          <button onClick={() => { onRenameSavedSearch(savedSearchMenu.saved); onClose(); }}>
            <Pencil size={14} /> {t("renameSavedSearch")}
          </button>
          <button className="danger" onClick={() => { onDeleteSavedSearch(savedSearchMenu.saved); onClose(); }}>
            <Trash2 size={14} /> {t("deleteSavedSearch")}
          </button>
        </FloatingMenu>
      )}
    </>
  );
}
