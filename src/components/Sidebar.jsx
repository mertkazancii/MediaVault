import React, { useState } from "react";
import {
  Archive, Bookmark, BookmarkPlus, ChevronDown, ChevronRight, Clock3, Copy,
  Folder, HardDrive, Heart, Image as ImageIcon, Inbox, MoreHorizontal, Plus,
  Search, Settings, Tag, Video, X
} from "lucide-react";
import { useI18n } from "../i18n/I18nContext";
import { formatBytes } from "../utils/constants";

function FolderTree({
  folders,
  current,
  setCurrent,
  onAdd,
  onDropItems,
  onDropExternalFiles,
  dragOverFolder,
  setDragOverFolder,
  onMenu,
  t
}) {
  const [open, setOpen] = useState({});
  const children = (parent) => folders.filter((f) => (f.parentId || null) === parent);

  const renderNode = (folder, depth = 0) => {
    const kids = children(folder.id);
    const isOpen = !!open[folder.id];
    return (
      <React.Fragment key={folder.id}>
        <div
          data-folder-id={folder.id}
          className={`side-row folder-drop-row ${current === `folder:${folder.id}` ? "active" : ""} ${dragOverFolder === folder.id ? "drop-target" : ""}`}
          style={{ paddingLeft: 10 + depth * 14 }}
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragOverFolder(folder.id);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const isExternal = Array.from(e.dataTransfer.types || []).includes("Files");
            e.dataTransfer.dropEffect = isExternal ? "copy" : "move";
            if (dragOverFolder !== folder.id) setDragOverFolder(folder.id);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setDragOverFolder(null);
          }}
          onDrop={async (e) => {
            e.preventDefault();
            e.stopPropagation();
            const custom = e.dataTransfer.getData("application/x-mediavault-item");
            const plain = e.dataTransfer.getData("text/plain");
            const payload = custom || plain;

            if (payload) {
              let ids = [];
              try {
                const parsed = JSON.parse(payload);
                ids = Array.isArray(parsed) ? parsed : [];
              } catch {
                ids = [payload];
              }
              if (ids.length) onDropItems?.(ids, folder.id);
            } else if (e.dataTransfer.files?.length) {
              const paths = [];
              for (const file of [...e.dataTransfer.files]) {
                const p = window.mediaVault.getDroppedFilePath(file);
                if (p) paths.push(p);
              }
              if (paths.length) await onDropExternalFiles?.(paths, folder.id);
            }
            setDragOverFolder(null);
          }}
          onClick={() => setCurrent(`folder:${folder.id}`)}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onMenu?.(e, folder);
          }}
        >
          {kids.length ? (
            <button
              className="tiny-btn tree-toggle"
              onClick={(e) => {
                e.stopPropagation();
                setOpen((o) => ({ ...o, [folder.id]: !isOpen }));
              }}
            >
              {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </button>
          ) : (
            <span className="tree-spacer" />
          )}
          <Folder size={15} style={{ color: folder.color || undefined }} />
          <span className="side-label folder-name" style={{ color: folder.color || undefined }}>
            {folder.name}
          </span>
          {folder.color && <span className="folder-color-dot" style={{ background: folder.color }} />}
          <span className="row-actions folder-actions">
            <button
              className="tiny-btn"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onMenu(e, folder);
              }}
            >
              <MoreHorizontal size={14} />
            </button>
          </span>
        </div>
        {isOpen && kids.map((f) => renderNode(f, depth + 1))}
      </React.Fragment>
    );
  };

  return (
    <div className="sidebar-group folder-tree">
      <div className="section-head">
        <span>{t("folders")}</span>
        <button className="tiny-btn" title={t("newFolder")} onClick={() => onAdd(null)}>
          <Plus size={14} />
        </button>
      </div>
      {children(null).map((f) => renderNode(f))}
      {!folders.length && <div className="empty-side">{t("noFoldersYet")}</div>}
    </div>
  );
}

export function Sidebar({
  open,
  onClose,
  db,
  view,
  setView,
  search,
  duplicateExtraCount,
  dragOverFolder,
  setDragOverFolder,
  onImport,
  onImportToInbox,
  onDropToInbox,
  onCreateFolder,
  onMoveItemsToFolder,
  onDropExternalToFolder,
  onFolderMenu,
  onCreateCollection,
  onDropItemsToCollection,
  onCollectionMenu,
  onSaveSearch,
  onOpenSavedSearch,
  onSavedSearchMenu,
  onCreateTag,
  onEditTag,
  onOpenStats,
  onOpenSettings
}) {
  const { t } = useI18n();
  const inboxCount = db.items.filter((i) => i.inbox).length;
  const totalBytes = db.items.reduce((sum, x) => sum + (Number(x.size) || 0), 0);

  const navigate = (nextView) => {
    setView(nextView);
    onClose?.();
  };

  return (
    <>
      {open && <div className="drawer-backdrop sidebar-backdrop" onClick={onClose} />}
      <aside className={`sidebar ${open ? "is-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">
            <Archive size={17} />
          </div>
          <span>MediaVault</span>
          <button className="icon-btn sidebar-close-btn" title={t("close")} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="sidebar-import-stack">
          <button className="import-btn" onClick={onImport}>
            <Plus size={16} /> {t("import")}
          </button>
          <button className="inbox-import-btn" title={t("importToInboxTitle")} onClick={onImportToInbox}>
            <Inbox size={14} /> {t("importToInbox")}
          </button>
        </div>

        <div className="sidebar-scroll">
          <nav className="nav">
            <button
              className={`nav-row ${view === "inbox" ? "active" : ""}`}
              onClick={() => navigate("inbox")}
              onDragOver={(e) => {
                if (e.dataTransfer.files?.length) {
                  e.preventDefault();
                  e.stopPropagation();
                  e.dataTransfer.dropEffect = "copy";
                }
              }}
              onDrop={onDropToInbox}
            >
              <Inbox size={15} />
              <span>{t("inbox")}</span>
              <b>{inboxCount}</b>
            </button>
            <button className={`nav-row ${view === "all" ? "active" : ""}`} onClick={() => navigate("all")}>
              <Archive size={15} />
              <span>{t("allItems")}</span>
              <b>{db.items.length}</b>
            </button>
            <button className={`nav-row ${view === "favorites" ? "active" : ""}`} onClick={() => navigate("favorites")}>
              <Heart size={15} />
              <span>{t("favorites")}</span>
            </button>
            <button className={`nav-row ${view === "images" ? "active" : ""}`} onClick={() => navigate("images")}>
              <ImageIcon size={15} />
              <span>{t("images")}</span>
            </button>
            <button className={`nav-row ${view === "videos" ? "active" : ""}`} onClick={() => navigate("videos")}>
              <Video size={15} />
              <span>{t("videos")}</span>
            </button>
            <button className={`nav-row ${view === "recent" ? "active" : ""}`} onClick={() => navigate("recent")}>
              <Clock3 size={15} />
              <span>{t("recentlyAdded")}</span>
            </button>
            <button className={`nav-row ${view === "large" ? "active" : ""}`} onClick={() => navigate("large")}>
              <HardDrive size={15} />
              <span>{t("largeFiles")}</span>
            </button>
            <button className={`nav-row ${view === "duplicates" ? "active" : ""}`} onClick={() => navigate("duplicates")}>
              <Copy size={15} />
              <span>{t("duplicates")}</span>
              <b>{duplicateExtraCount}</b>
            </button>
          </nav>

          <FolderTree
            folders={db.folders}
            current={view}
            setCurrent={navigate}
            onAdd={onCreateFolder}
            onDropItems={onMoveItemsToFolder}
            onDropExternalFiles={onDropExternalToFolder}
            dragOverFolder={dragOverFolder}
            setDragOverFolder={setDragOverFolder}
            onMenu={onFolderMenu}
            t={t}
          />

          <div className="sidebar-group">
            <div className="section-head">
              <span>{t("collections")}</span>
              <button className="tiny-btn" title={t("newCollection")} onClick={onCreateCollection}>
                <Plus size={14} />
              </button>
            </div>
            {(db.collections || []).map((c) => {
              const count = db.items.filter((item) => (item.collection_ids || []).includes(c.id)).length;
              return (
                <div
                  key={c.id}
                  className={`side-row collection-row ${view === `collection:${c.id}` ? "active" : ""}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = "copy";
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const payload = e.dataTransfer.getData("application/x-mediavault-item") || e.dataTransfer.getData("text/plain");
                    let ids = [];
                    if (payload) {
                      try {
                        const parsed = JSON.parse(payload);
                        ids = Array.isArray(parsed) ? parsed : [payload];
                      } catch {
                        ids = [payload];
                      }
                    }
                    onDropItemsToCollection(ids, c.id);
                  }}
                  onClick={() => navigate(`collection:${c.id}`)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onCollectionMenu(e, c);
                  }}
                >
                  <Bookmark size={14} />
                  <span className="side-label">{c.name}</span>
                  <span className="side-count">{count}</span>
                  <span className="row-actions">
                    <button
                      className="tiny-btn"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onCollectionMenu(e, c);
                      }}
                    >
                      <MoreHorizontal size={14} />
                    </button>
                  </span>
                </div>
              );
            })}
            {!db.collections?.length && <div className="empty-side">{t("noCollectionsHint")}</div>}
          </div>

          <div className="sidebar-group">
            <div className="section-head">
              <span>{t("savedSearches")}</span>
              <button className="tiny-btn" title={t("saveCurrentSearch")} onClick={onSaveSearch} disabled={!search.trim()}>
                <BookmarkPlus size={14} />
              </button>
            </div>
            {(db.saved_searches || []).map((saved) => (
              <div
                key={saved.id}
                className={`side-row ${search === saved.query && view === "all" ? "active" : ""}`}
                title={saved.query}
                onClick={() => {
                  onOpenSavedSearch(saved);
                  onClose?.();
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onSavedSearchMenu(e, saved);
                }}
              >
                <Search size={14} />
                <span className="side-label">{saved.name}</span>
                <span className="row-actions">
                  <button
                    className="tiny-btn"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onSavedSearchMenu(e, saved);
                    }}
                  >
                    <MoreHorizontal size={14} />
                  </button>
                </span>
              </div>
            ))}
            {!db.saved_searches?.length && <div className="empty-side">{t("noSavedSearchesHint")}</div>}
          </div>

          <div className="sidebar-group">
            <div className="section-head">
              <span>{t("tags")}</span>
              <button className="tiny-btn" title={t("newTag")} onClick={onCreateTag}>
                <Plus size={14} />
              </button>
            </div>
            <div className="tag-list">
              {(db.tags || []).map((tag) => {
                const count = db.items.filter((item) => item.tags?.includes(tag.name)).length;
                return (
                  <div
                    key={tag.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "copy";
                      e.dataTransfer.setData("application/x-mediavault-tag", tag.name);
                    }}
                    className={`side-row ${view === `tag:${tag.name}` ? "active" : ""}`}
                    onClick={() => navigate(`tag:${tag.name}`)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onEditTag(tag);
                    }}
                  >
                    <Tag size={14} style={{ color: tag.color || undefined }} />
                    <span className="side-label">#{tag.name}</span>
                    <span className="side-count">{count}</span>
                    {tag.color && <span className="tag-color-dot" style={{ background: tag.color }} />}
                    <span className="row-actions">
                      <button
                        className="tiny-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditTag(tag);
                        }}
                      >
                        <MoreHorizontal size={14} />
                      </button>
                    </span>
                  </div>
                );
              })}
              {!db.tags?.length && <div className="empty-side">{t("noTagsHint")}</div>}
            </div>
          </div>
        </div>

        <div className="sidebar-bottom">
          <button className="library-info" onClick={onOpenStats} title={t("libraryStats")}>
            <div className="library-path">
              {t("library")}
              <br />
              <span>{t("filesCount", { count: db.items.length })}</span>
            </div>
            <span className="library-size">{formatBytes(totalBytes) || "0 B"}</span>
          </button>
          <button className="sidebar-settings" onClick={onOpenSettings} title={t("settings")}>
            <Settings size={17} />
          </button>
        </div>
      </aside>
    </>
  );
}
