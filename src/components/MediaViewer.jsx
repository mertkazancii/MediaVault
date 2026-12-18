import React, { useEffect, useRef, useState } from "react";
import {
  ChevronLeft, ChevronRight, ExternalLink, File, FolderOpen, Image as ImageIcon,
  Info, Maximize2, Minimize2, Pencil, RotateCw, Tag, Video, X, ZoomIn, ZoomOut
} from "lucide-react";
import { useI18n } from "../i18n/I18nContext";
import { ITEM_COLORS, formatBytes, getMediaUrl } from "../utils/constants";
import { ImageThumb, VideoThumb } from "./MediaThumb";

export function MediaViewer({
  preview,
  filtered,
  db,
  onClose,
  onSelectPreview,
  onOpenMetadata,
  onEditInfo,
  onEditTags,
  onSetColor,
  onAddTag,
  onRemoveTag,
  onMoveFolder
}) {
  const { t } = useI18n();
  const viewerRef = useRef(null);
  const panStartRef = useRef(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [metadata, setMetadata] = useState(null);
  const [detailsOpen, setDetailsOpen] = useState(() => window.innerWidth >= 960);

  const previewIndex = preview ? filtered.findIndex((x) => x.id === preview.id) : -1;

  const navigate = (dir) => {
    if (previewIndex < 0 || !filtered.length) return;
    let next = previewIndex + dir;
    if (next < 0) next = filtered.length - 1;
    if (next >= filtered.length) next = 0;
    onSelectPreview(filtered[next]);
  };

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRotation(0);
    setMetadata(null);
    if (preview?.stored_path) {
      window.mediaVault.getItemMetadata(preview.stored_path).then(setMetadata);
    }
  }, [preview?.id, preview?.stored_path]);

  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (viewerRef.current?.requestFullscreen) await viewerRef.current.requestFullscreen();
      else setFullscreen((v) => !v);
    } catch {
      setFullscreen((v) => !v);
    }
  };

  useEffect(() => {
    if (!preview) return;
    const onKey = (e) => {
      const target = e.target;
      if (target && (target.matches?.("input,textarea,select") || target.isContentEditable)) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); navigate(-1); }
      if (e.key === "ArrowRight") { e.preventDefault(); navigate(1); }
      if (e.key === "Escape") { e.preventDefault(); onClose(); }
      if (e.key === "+" || e.key === "=") { e.preventDefault(); setZoom((z) => Math.min(4, Math.round((z + 0.15) * 100) / 100)); }
      if (e.key === "-" || e.key === "_") { e.preventDefault(); setZoom((z) => Math.max(0.25, Math.round((z - 0.15) * 100) / 100)); }
      if (e.key === "0") { e.preventDefault(); setZoom(1); setPan({ x: 0, y: 0 }); setRotation(0); }
      if (e.key.toLowerCase() === "r") { e.preventDefault(); setRotation((r) => (r + 90) % 360); }
      if (e.key.toLowerCase() === "f") { e.preventDefault(); toggleFullscreen(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview, previewIndex, filtered]);

  if (!preview) return null;

  return (
    <div
      ref={viewerRef}
      className={`media-viewer ${fullscreen ? "viewer-fullscreen" : ""} ${detailsOpen ? "details-open" : "details-closed"}`}
    >
      <div className="viewer-topbar">
        <div className="viewer-heading">
          <div className="viewer-heading-main">
            {preview.type === "image" ? <ImageIcon size={16} /> : preview.type === "video" ? <Video size={16} /> : <File size={16} />}
            <strong title={preview.name}>{preview.name}</strong>
          </div>
          <span>
            {preview.type.toUpperCase()} · {formatBytes(preview.size) || "—"}
          </span>
        </div>

        <div className="viewer-top-actions">
          <button className="icon-btn" title={t("previous")} onClick={() => navigate(-1)}>
            <ChevronLeft size={18} />
          </button>
          <span className="viewer-counter">
            {previewIndex + 1} / {filtered.length}
          </span>
          <button className="icon-btn" title={t("next")} onClick={() => navigate(1)}>
            <ChevronRight size={18} />
          </button>
          <button
            className={`icon-btn ${detailsOpen ? "active-filter" : ""}`}
            title={t("toggleDetails")}
            onClick={() => setDetailsOpen((v) => !v)}
          >
            <Info size={16} />
          </button>
          <button className="icon-btn" title={t("fullscreen")} onClick={toggleFullscreen}>
            {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
          <button className="icon-btn" title={t("close")} onClick={onClose}>
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="viewer-main">
        <div className="viewer-preview-col">
          <div
            className={`viewer-stage ${zoom > 1 ? "is-zoomed" : ""}`}
            onWheel={(e) => {
              if (preview.type === "video" && e.target.tagName === "VIDEO") return;
              e.preventDefault();
              setZoom((z) => {
                const next = Math.max(0.25, Math.min(4, Math.round((z + (e.deltaY < 0 ? 0.12 : -0.12)) * 100) / 100));
                if (next <= 1) setPan({ x: 0, y: 0 });
                return next;
              });
            }}
          >
            <div
              className="viewer-canvas"
              onPointerDown={(e) => {
                if (zoom <= 1 || e.button !== 0 || e.target.closest("video")) return;
                e.currentTarget.setPointerCapture?.(e.pointerId);
                panStartRef.current = { x: e.clientX, y: e.clientY, pan };
              }}
              onPointerMove={(e) => {
                if (!panStartRef.current) return;
                const s = panStartRef.current;
                setPan({ x: s.pan.x + e.clientX - s.x, y: s.pan.y + e.clientY - s.y });
              }}
              onPointerUp={() => { panStartRef.current = null; }}
              onPointerCancel={() => { panStartRef.current = null; }}
              style={{ transform: `translate(${pan.x}px,${pan.y}px) scale(${zoom}) rotate(${rotation}deg)` }}
            >
              {preview.type === "image" ? (
                <img src={getMediaUrl(preview.stored_path)} draggable="false" alt={preview.name} />
              ) : preview.type === "video" ? (
                <video key={preview.id} src={getMediaUrl(preview.stored_path)} controls autoPlay />
              ) : (
                <div className="preview-file">
                  <File size={68} />
                  <b>{preview.name}</b>
                </div>
              )}
            </div>

            <div className="viewer-controls">
              <button className="viewer-control-btn" title={t("zoomOut")} onClick={() => setZoom((z) => Math.max(0.25, Math.round((z - 0.15) * 100) / 100))}>
                <ZoomOut size={15} />
              </button>
              <button className="viewer-zoom-value" title={t("resetZoom")} onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>
                {Math.round(zoom * 100)}%
              </button>
              <button className="viewer-control-btn" title={t("zoomIn")} onClick={() => setZoom((z) => Math.min(4, Math.round((z + 0.15) * 100) / 100))}>
                <ZoomIn size={15} />
              </button>
              <button className="viewer-control-btn" title={t("rotate")} onClick={() => setRotation((r) => (r + 90) % 360)}>
                <RotateCw size={15} />
              </button>
              <button className="viewer-control-btn" title={t("openExternally")} onClick={() => window.mediaVault.openFile(preview.stored_path)}>
                <ExternalLink size={15} />
              </button>
              <span className="viewer-hint">{t("viewerHint")}</span>
            </div>
          </div>

          <div className="viewer-filmstrip-wrap">
            <div className="viewer-filmstrip">
              {filtered.slice(Math.max(0, previewIndex - 40), Math.min(filtered.length, previewIndex + 41)).map((item) => (
                <button
                  key={item.id}
                  className={`viewer-film-thumb ${item.id === preview.id ? "active" : ""}`}
                  onClick={() => onSelectPreview(item)}
                  title={item.name}
                >
                  {item.type === "image" ? (
                    <ImageThumb path={item.stored_path} />
                  ) : item.type === "video" ? (
                    <VideoThumb path={item.stored_path} />
                  ) : (
                    <div className="file-thumb">
                      <File size={16} />
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        {detailsOpen && (
          <aside className="viewer-sidebar">
            <div className="viewer-sidebar-head">
              <div>
                <Info size={15} />
                <strong>{t("details")}</strong>
              </div>
              <div className="viewer-sidebar-head-actions">
                <button className="tiny-btn" title={t("fullDetails")} onClick={() => onOpenMetadata(preview)}>
                  <ExternalLink size={14} />
                </button>
                <button className="tiny-btn" title={t("close")} onClick={() => setDetailsOpen(false)}>
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className="viewer-sidebar-scroll">
              <div className="viewer-name" title={preview.name}>
                {preview.name}
              </div>

              <div className="viewer-section">
                <span className="viewer-label">{t("metadata")}</span>
                <div className="viewer-meta-rows">
                  <div><small>{t("type")}</small><strong>{metadata?.type || preview.type}</strong></div>
                  <div><small>{t("format")}</small><strong>{metadata?.extension || preview.extension || "—"}</strong></div>
                  <div><small>{t("size")}</small><strong>{formatBytes(metadata?.size || preview.size) || "—"}</strong></div>
                  {metadata?.width && <div><small>{t("dimensions")}</small><strong>{metadata.width} × {metadata.height}</strong></div>}
                  {metadata?.createdAt && <div><small>{t("created")}</small><strong>{new Date(metadata.createdAt).toLocaleDateString()}</strong></div>}
                  {metadata?.modifiedAt && <div><small>{t("modified")}</small><strong>{new Date(metadata.modifiedAt).toLocaleDateString()}</strong></div>}
                </div>
              </div>

              <div className="viewer-section">
                <span className="viewer-label">{t("tags")}</span>
                <div className="viewer-tags">
                  {(preview.tags || []).length ? (
                    preview.tags.map((tag) => (
                      <span key={tag} className="viewer-tag-chip">
                        #{tag}
                        <button title={t("removeTag")} onClick={() => onRemoveTag(tag)}>
                          <X size={11} />
                        </button>
                      </span>
                    ))
                  ) : (
                    <small className="viewer-empty">{t("noTags")}</small>
                  )}
                </div>
                {db.tags.length > 0 && (
                  <div className="viewer-tag-add">
                    <span>{t("add")}</span>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v) onAddTag(v);
                        e.target.value = "";
                      }}
                    >
                      <option value="">{t("chooseTag")}</option>
                      {db.tags
                        .filter((tag) => !(preview.tags || []).includes(tag.name))
                        .map((tag) => (
                          <option key={tag.id} value={tag.name}>
                            #{tag.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="viewer-section">
                <div className="viewer-label-row">
                  <span className="viewer-label">{t("info")}</span>
                  <button className="tiny-btn" title={t("editNotesAndSource")} onClick={() => onEditInfo(preview)}>
                    <Pencil size={13} />
                  </button>
                </div>
                <div className="viewer-note">
                  {preview.notes?.trim() ? preview.notes : <small>{t("noNote")}</small>}
                </div>
                {preview.source_url?.trim() ? (
                  <button className="viewer-source" onClick={() => window.mediaVault.openUrl(preview.source_url)} title={preview.source_url}>
                    <ExternalLink size={12} />
                    <span>{preview.source_url}</span>
                  </button>
                ) : (
                  <small className="viewer-empty">{t("noSourceUrl")}</small>
                )}
              </div>

              <div className="viewer-section">
                <span className="viewer-label">{t("color").toUpperCase()}</span>
                <div className="color-grid viewer-color-grid">
                  {ITEM_COLORS.map((c) => (
                    <button
                      key={c.name}
                      className={`color-choice ${preview.color === c.value ? "selected" : ""}`}
                      title={t(c.key)}
                      onClick={() => onSetColor(c.value)}
                    >
                      <span style={{ background: c.css }}>{!c.value && <X size={11} />}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="viewer-section">
                <span className="viewer-label">{t("folder").toUpperCase()}</span>
                <select
                  className="viewer-folder-select"
                  value={preview.folder_id || ""}
                  onChange={(e) => onMoveFolder(e.target.value || null)}
                >
                  <option value="">{t("root")}</option>
                  {db.folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="viewer-section viewer-action-section">
                <button className="small-btn" onClick={() => onEditTags(preview)}>
                  <Tag size={14} /> {t("editTags")}
                </button>
                <button className="small-btn" onClick={() => window.mediaVault.revealFile(preview.stored_path)}>
                  <FolderOpen size={14} /> {t("showInFolder")}
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
