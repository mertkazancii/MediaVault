import React from "react";
import {
  Archive, ArchiveRestore, Bookmark, Check, ChevronRight, File, Folder, FolderOpen,
  Globe, Image as ImageIcon, Inbox, Pencil, Plus, Tag, Trash2, X
} from "lucide-react";
import { useI18n } from "../i18n/I18nContext";
import { ITEM_COLORS, formatBytes } from "../utils/constants";
import { ImageThumb, VideoThumb } from "./MediaThumb";

export function Modal({ children, onClose, wide = false }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? "wide" : ""}`}>{children}</div>
    </div>
  );
}

export function SettingsModal({
  open,
  onClose,
  appInfo,
  grid,
  setGrid,
  confirmDelete,
  setConfirmDelete,
  showDropHint,
  setShowDropHint,
  backupBusy,
  onBackupLibrary,
  onRestoreBackup,
  onOpenBackupsFolder
}) {
  const { lang, setLang, t } = useI18n();
  if (!open) return null;

  return (
    <Modal onClose={onClose} wide>
      <div className="modal-head">
        <h2>{t("settings")}</h2>
        <button className="icon-btn" onClick={onClose}>
          <X size={17} />
        </button>
      </div>
      <div className="settings-panel">
        <div className="settings-section">
          <span className="settings-title">{t("appearance")}</span>

          <div className="setting-row">
            <div>
              <strong>{t("language")}</strong>
              <small>{t("languageDesc")}</small>
            </div>
            <div className="lang-switch" role="group" aria-label={t("language")}>
              <button type="button" className={lang === "en" ? "active" : ""} onClick={() => setLang("en")}>
                <Globe size={13} /> English
              </button>
              <button type="button" className={lang === "tr" ? "active" : ""} onClick={() => setLang("tr")}>
                <Globe size={13} /> Türkçe
              </button>
            </div>
          </div>

          <label className="setting-row">
            <div>
              <strong>{t("thumbnailSize")}</strong>
              <small>{t("thumbnailSizeDesc")}</small>
            </div>
            <input type="range" min="150" max="340" value={grid} onChange={(e) => setGrid(+e.target.value)} />
          </label>
        </div>

        <div className="settings-section">
          <span className="settings-title">{t("behavior")}</span>
          <label className="setting-row">
            <div>
              <strong>{t("confirmBeforeDelete")}</strong>
              <small>{t("confirmBeforeDeleteDesc")}</small>
            </div>
            <input type="checkbox" checked={confirmDelete} onChange={(e) => setConfirmDelete(e.target.checked)} />
          </label>
          <label className="setting-row">
            <div>
              <strong>{t("showDropHint")}</strong>
              <small>{t("showDropHintDesc")}</small>
            </div>
            <input type="checkbox" checked={showDropHint} onChange={(e) => setShowDropHint(e.target.checked)} />
          </label>
        </div>

        <div className="settings-section">
          <span className="settings-title">{t("library")}</span>
          <div className="library-location">
            <span>{t("library")}</span>
            <strong>{appInfo.libraryRoot || "Documents\\MediaVault"}</strong>
          </div>
          <div className="library-location">
            <span>{t("thumbnailsLabel")}</span>
            <strong>{appInfo.libraryRoot ? `${appInfo.libraryRoot}\\thumbnails` : "Documents\\MediaVault\\thumbnails"}</strong>
          </div>
          <button className="small-btn" onClick={() => window.mediaVault.openLibraryFolder()}>
            <FolderOpen size={15} /> {t("openLibraryFolder")}
          </button>
        </div>

        <div className="settings-section">
          <span className="settings-title">{t("backupAndRestore")}</span>
          <div className="backup-copy">{t("backupCopy")}</div>
          <div className="backup-actions">
            <button className="small-btn" onClick={onBackupLibrary} disabled={backupBusy}>
              <Archive size={14} /> {backupBusy ? t("working") : t("backupNow")}
            </button>
            <button className="small-btn" onClick={onRestoreBackup} disabled={backupBusy}>
              <ArchiveRestore size={14} /> {t("restoreBackup")}
            </button>
            <button className="small-btn" onClick={onOpenBackupsFolder} disabled={backupBusy}>
              <FolderOpen size={14} /> {t("openBackups")}
            </button>
          </div>
          <div className="backup-hint">{t("backupHint")}</div>
        </div>

        <div className="settings-section">
          <span className="settings-title">{t("about")}</span>
          <div className="about-grid">
            <div><span>{t("version")}</span><strong>{appInfo.version || "2.3.0"}</strong></div>
            <div><span>{t("storageModel")}</span><strong>{t("localFirst")}</strong></div>
            <div><span>{t("library")}</span><strong>Documents\MediaVault</strong></div>
            <div><span>{t("backupsLabel")}</span><strong>Documents\MediaVault Backups</strong></div>
          </div>
          <div className="about-note">{t("aboutNote")}</div>
        </div>

        <div className="settings-section">
          <span className="settings-title">{t("keyboardShortcuts")}</span>
          <div className="shortcut-grid">
            <div><kbd>Ctrl V</kbd><span>{t("scPaste")}</span></div>
            <div><kbd>Ctrl K</kbd><span>{t("scSearch")}</span></div>
            <div><kbd>Ctrl Shift S</kbd><span>{t("scSaveSearch")}</span></div>
            <div><kbd>Ctrl Shift N</kbd><span>{t("scNewFolder")}</span></div>
            <div><kbd>Ctrl Shift F</kbd><span>{t("scFav")}</span></div>
            <div><kbd>F2</kbd><span>{t("scRename")}</span></div>
            <div><kbd>Space / Enter</kbd><span>{t("scPreview")}</span></div>
            <div><kbd>Delete</kbd><span>{t("scDelete")}</span></div>
            <div><kbd>Ctrl Z</kbd><span>{t("scUndo")}</span></div>
          </div>
        </div>

        <div className="settings-footer">MediaVault v{appInfo.version || "2.3.0"} · {t("localFirst")}</div>
      </div>
    </Modal>
  );
}

export function WebClipperOverlay({
  request,
  db,
  hover,
  setHover,
  busy,
  error,
  onClose,
  onSaveToFolder,
  onDropOnFolder
}) {
  const { t } = useI18n();
  if (!request) return null;

  const children = (parentId) => db.folders.filter((f) => (f.parentId || null) === parentId);
  const flatten = (parentId = null, depth = 0) =>
    children(parentId).flatMap((folder) => [{ folder, depth }, ...flatten(folder.id, depth + 1)]);

  return (
    <div
      className="web-clipper-overlay"
      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setHover(null); }}
    >
      <section className="web-clipper-dialog" role="dialog" aria-modal="true" aria-label={t("saveToMediaVault")}>
        <header className="web-clipper-header">
          <div className="web-clipper-brand">
            <div className="web-clipper-mark"><Archive size={17} /></div>
            <div>
              <strong>{t("saveToMediaVault")}</strong>
              <small>{t("dropOnFolderHint")}</small>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} title={t("close")}>
            <X size={17} />
          </button>
        </header>

        <div className="web-clipper-preview-row">
          <div className="web-clipper-preview">
            {request.imageDataUrl || request.imageUrl ? (
              <img src={request.imageDataUrl || request.imageUrl} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
            ) : (
              <ImageIcon size={28} />
            )}
          </div>
          <div className="web-clipper-preview-info">
            <strong>{request.fileName || "Web image"}</strong>
            <span>{request.pageTitle || request.pageUrl || ""}</span>
            <small className={error ? "error-text" : ""}>
              {busy ? t("savingImage") : error || t("dragOrClickDest")}
            </small>
          </div>
        </div>

        <div className="web-clipper-destinations">
          <button
            type="button"
            className={`web-clipper-destination web-clipper-root ${hover === "root" ? "is-over" : ""}`}
            disabled={busy}
            onClick={() => onSaveToFolder(null)}
            onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setHover("root"); }}
            onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setHover("root"); }}
            onDragLeave={() => setHover(null)}
            onDrop={(e) => onDropOnFolder(e, null)}
          >
            <span className="web-clipper-target-icon"><Archive size={18} /></span>
            <span className="web-clipper-target-copy">
              <strong>{t("allItems")}</strong>
              <small>{t("libraryRootCount", { count: db.items.length })}</small>
            </span>
            <span className="web-clipper-target-arrow">↵</span>
          </button>

          <div className="web-clipper-folder-heading">
            <span>{t("folders")}</span>
            <small>{db.folders.length}</small>
          </div>

          <div className="web-clipper-folder-list">
            {flatten().map(({ folder, depth }) => (
              <button
                type="button"
                key={folder.id}
                className={`web-clipper-destination ${hover === folder.id ? "is-over" : ""}`}
                style={{ paddingLeft: 12 + Math.min(depth, 5) * 16 }}
                disabled={busy}
                onClick={() => onSaveToFolder(folder.id)}
                onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setHover(folder.id); }}
                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setHover(folder.id); }}
                onDragLeave={() => setHover(null)}
                onDrop={(e) => onDropOnFolder(e, folder.id)}
              >
                <Folder size={16} style={{ color: folder.color || undefined }} />
                <span className="web-clipper-target-copy"><strong>{folder.name}</strong></span>
                <ChevronRight size={14} />
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export function StatsModal({ open, onClose, db }) {
  const { t } = useI18n();
  if (!open) return null;
  const totalBytes = db.items.reduce((sum, x) => sum + (Number(x.size) || 0), 0);

  return (
    <Modal onClose={onClose} wide>
      <div className="modal-head">
        <h2>{t("libraryStats")}</h2>
        <button className="icon-btn" onClick={onClose}><X size={17} /></button>
      </div>
      <div className="stats-panel">
        <div className="stat-card"><strong>{db.items.length}</strong><span>{t("totalItems")}</span></div>
        <div className="stat-card"><strong>{db.items.filter((x) => x.type === "image").length}</strong><span>{t("images")}</span></div>
        <div className="stat-card"><strong>{db.items.filter((x) => x.type === "video").length}</strong><span>{t("videos")}</span></div>
        <div className="stat-card"><strong>{db.items.filter((x) => x.type !== "image" && x.type !== "video").length}</strong><span>{t("files")}</span></div>
        <div className="stat-card"><strong>{db.folders.length}</strong><span>{t("folders")}</span></div>
        <div className="stat-card"><strong>{db.tags.length}</strong><span>{t("tags")}</span></div>
        <div className="stat-card wide-stat"><strong>{formatBytes(totalBytes) || "0 B"}</strong><span>{t("storage")}</span></div>
        <div className="stat-card wide-stat"><strong>{db.items.filter((x) => x.favorite).length}</strong><span>{t("favorites")}</span></div>
      </div>
    </Modal>
  );
}

export function MetadataModal({ metadata, onClose }) {
  const { t } = useI18n();
  if (!metadata) return null;

  return (
    <Modal onClose={onClose}>
      <div className="modal-head">
        <h2>{t("details")}</h2>
        <button className="icon-btn" onClick={onClose}><X size={17} /></button>
      </div>
      <div className="metadata-panel">
        <div className="metadata-preview">
          {metadata.item.type === "image" ? (
            <ImageThumb path={metadata.item.stored_path} />
          ) : metadata.item.type === "video" ? (
            <VideoThumb path={metadata.item.stored_path} />
          ) : (
            <File size={46} />
          )}
        </div>
        <div className="metadata-grid">
          <div><span>Name</span><strong title={metadata.item.name}>{metadata.item.name}</strong></div>
          <div><span>{t("type")}</span><strong>{metadata.data?.type || metadata.item.type}</strong></div>
          <div><span>{t("size")}</span><strong>{formatBytes(metadata.data?.size || metadata.item.size) || "—"}</strong></div>
          <div><span>{t("format")}</span><strong>{metadata.data?.extension || metadata.item.extension || "—"}</strong></div>
          {metadata.data?.width && (
            <div><span>{t("dimensions")}</span><strong>{metadata.data.width} × {metadata.data.height}</strong></div>
          )}
          <div><span>{t("created")}</span><strong>{metadata.data?.createdAt ? new Date(metadata.data.createdAt).toLocaleString() : "—"}</strong></div>
          <div><span>{t("modified")}</span><strong>{metadata.data?.modifiedAt ? new Date(metadata.data.modifiedAt).toLocaleString() : "—"}</strong></div>
          <div className="full"><span>{t("storedPath")}</span><strong title={metadata.item.stored_path}>{metadata.item.stored_path}</strong></div>
        </div>
      </div>
      <div className="modal-actions">
        <button onClick={() => window.mediaVault.revealFile(metadata.item.stored_path)}>
          <FolderOpen size={15} /> {t("showInFolder")}
        </button>
      </div>
    </Modal>
  );
}
