import React from "react";
import { ExternalLink, File, PanelRight, Pencil, Settings, X } from "lucide-react";
import { useI18n } from "../i18n/I18nContext";
import { ITEM_COLORS, formatBytes } from "../utils/constants";
import { ImageThumb, VideoThumb } from "./MediaThumb";

export function InspectorPanel({
  show,
  onClose,
  selected,
  db,
  inspectorData,
  onRenameItem,
  onSetColor,
  onEditInfo,
  onOpenMetadata
}) {
  const { t } = useI18n();
  if (!show) return null;

  const item = selected.length === 1 ? db.items.find((x) => x.id === selected[0]) : null;

  return (
    <>
      <div className="drawer-backdrop inspector-backdrop" onClick={onClose} />
      <aside className="inspector">
        <div className="inspector-head">
          <div>
            <strong>{t("inspector")}</strong>
            <span>{selected.length ? t("selectedCount", { count: selected.length }) : t("nothingSelected")}</span>
          </div>
          <button className="icon-btn" onClick={onClose} title={t("close")}>
            <X size={16} />
          </button>
        </div>

        {item ? (
          <div className="inspector-body">
            <div className="inspector-preview">
              {item.type === "image" ? (
                <ImageThumb path={item.stored_path} />
              ) : item.type === "video" ? (
                <VideoThumb path={item.stored_path} />
              ) : (
                <File size={38} />
              )}
            </div>

            <div className="inspector-name-row">
              <div className="inspector-name" title={item.name}>
                {item.name}
              </div>
              <button className="tiny-btn" title={t("renameFile")} onClick={() => onRenameItem(item)}>
                <Pencil size={14} />
              </button>
            </div>

            <div className="inspector-section">
              <span>{t("color").toUpperCase()}</span>
              <div className="color-grid inspector-color-grid">
                {ITEM_COLORS.map((c) => (
                  <button
                    key={c.name}
                    className={`color-choice ${item.color === c.value ? "selected" : ""}`}
                    title={t(c.key)}
                    onClick={() => onSetColor([item.id], c.value)}
                  >
                    <span style={{ background: c.css }}>{!c.value && <X size={11} />}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="inspector-section">
              <span>{t("tags")}</span>
              <div className="inspector-tags">
                {item.tags?.length ? item.tags.map((tag) => <span key={tag}>#{tag}</span>) : <small>{t("noTags")}</small>}
              </div>
            </div>

            <div className="inspector-section">
              <span>{t("folder").toUpperCase()}</span>
              <strong>{db.folders.find((f) => f.id === item.folder_id)?.name || t("root")}</strong>
            </div>

            <div className="inspector-section">
              <div className="inspector-section-head">
                <span>{t("info")}</span>
                <button className="tiny-btn" title={t("editNotesAndSource")} onClick={() => onEditInfo(item)}>
                  <Pencil size={13} />
                </button>
              </div>
              <div className="inspector-note">
                {item.notes?.trim() ? item.notes : <small>{t("noNote")}</small>}
              </div>
              {item.source_url?.trim() ? (
                <button
                  className="inspector-source"
                  title={item.source_url}
                  onClick={() => window.mediaVault.openUrl(item.source_url)}
                >
                  <ExternalLink size={12} />
                  <span>{item.source_url}</span>
                </button>
              ) : (
                <small className="inspector-no-source">{t("noSourceUrl")}</small>
              )}
            </div>

            <div className="inspector-grid">
              <div>
                <span>{t("type")}</span>
                <strong>{item.type}</strong>
              </div>
              <div>
                <span>{t("size")}</span>
                <strong>{formatBytes(item.size) || "—"}</strong>
              </div>
              {inspectorData?.width && (
                <div>
                  <span>{t("dimensions")}</span>
                  <strong>
                    {inspectorData.width} × {inspectorData.height}
                  </strong>
                </div>
              )}
              <div>
                <span>{t("format")}</span>
                <strong>{item.extension || "—"}</strong>
              </div>
            </div>

            <div className="inspector-action-row">
              <button className="small-btn" onClick={() => onOpenMetadata(item)}>
                <Settings size={14} /> {t("fullDetails")}
              </button>
              <button className="small-btn" onClick={() => onRenameItem(item)}>
                <Pencil size={14} /> {t("rename")}
              </button>
            </div>
          </div>
        ) : (
          <div className="inspector-empty">
            <PanelRight size={28} />
            <p>{t("inspectorEmpty")}</p>
          </div>
        )}
      </aside>
    </>
  );
}
