import React from "react";
import {
  ArchiveRestore, Bookmark, Check, Copy, Heart, Inbox, Move,
  Palette, PanelRight, Pencil, Tag, Trash2, X
} from "lucide-react";
import { useI18n } from "../i18n/I18nContext";
import { ITEM_COLORS } from "../utils/constants";

export function SelectionBar({
  selected,
  view,
  tags,
  bulkMenu,
  setBulkMenu,
  onClear,
  onAddBulkTag,
  onRemoveBulkTag,
  onQuickAddTag,
  onToggleFavorite,
  onOpenCollections,
  onCopyToFolder,
  onMoveToFolder,
  onSetColor,
  onBatchRename,
  onOrganizeInbox,
  onSendToInbox,
  onArchiveInbox,
  onToggleInspector,
  onDelete,
  onSelectVisible
}) {
  const { t } = useI18n();
  if (!selected.length) return null;

  return (
    <div className="selectionbar" onClick={(e) => e.stopPropagation()}>
      <div className="selection-count">
        <strong>{t("selectedCount", { count: selected.length })}</strong>
      </div>
      <div className="selection-actions">
        <button onClick={onClear}><X size={14} /> {t("clear")}</button>
        <button onClick={() => setBulkMenu(bulkMenu === "tags" ? null : "tags")}>
          <Tag size={14} /> {t("tagsLabel")}
        </button>
        <button onClick={onToggleFavorite}><Heart size={14} /> {t("favorite")}</button>
        <button onClick={onOpenCollections}><Bookmark size={14} /> {t("collectionsLabel")}</button>
        <button onClick={onCopyToFolder}><Copy size={14} /> {t("copy")}</button>
        <button onClick={onMoveToFolder}><Move size={14} /> {t("move")}</button>
        <button onClick={() => setBulkMenu(bulkMenu === "color" ? null : "color")}>
          <Palette size={14} /> {t("color")}
        </button>
        <button onClick={onBatchRename}><Pencil size={14} /> {t("rename")}</button>
        {view === "inbox" ? (
          <>
            <button onClick={onOrganizeInbox}><ArchiveRestore size={14} /> {t("organize")}</button>
            <button onClick={onArchiveInbox}><ArchiveRestore size={14} /> {t("archive")}</button>
          </>
        ) : (
          <button onClick={onSendToInbox}><Inbox size={14} /> {t("inbox")}</button>
        )}
        <button onClick={onToggleInspector}><PanelRight size={14} /> {t("inspector")}</button>
        <button onClick={onDelete} className="danger"><Trash2 size={14} /> {t("delete")}</button>
        <button onClick={onSelectVisible}><Check size={14} /> {t("selectVisible")}</button>
      </div>

      {bulkMenu && (
        <div className="bulk-popover">
          {bulkMenu === "tags" && (
            <>
              <button onClick={onAddBulkTag}><Tag size={14} /> {t("addTag")}</button>
              <button onClick={onRemoveBulkTag}><Tag size={14} /> {t("removeTag")}</button>
              <div className="popover-label">{t("availableTags")}</div>
              {tags.length ? (
                tags.map((tag) => (
                  <button key={tag.id} onClick={() => onQuickAddTag(tag.name)}>
                    <Tag size={13} style={{ color: tag.color || undefined }} />#{tag.name}
                  </button>
                ))
              ) : (
                <span className="popover-empty">{t("noTagsYet")}</span>
              )}
            </>
          )}

          {bulkMenu === "color" && (
            <>
              <div className="popover-label">{t("itemColor")}</div>
              <div className="color-grid">
                {ITEM_COLORS.map((c) => (
                  <button key={c.name} className="color-choice" title={t(c.key)} onClick={() => onSetColor(c.value)}>
                    <span style={{ background: c.css }}>{!c.value && <X size={11} />}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
