import React, { useState } from "react";
import { Check, File, Heart, MoreHorizontal } from "lucide-react";
import { ImageThumb, VideoThumb } from "./MediaThumb";
import { formatBytes } from "../utils/constants";

export const MediaCard = React.memo(function MediaCard({
  item,
  selected,
  compact = false,
  onClick,
  onOpen,
  onFavorite,
  onContextMenu,
  onDragStart,
  onDragEnd,
  onDropTag,
  onDropFiles
}) {
  const [nativeDropOver, setNativeDropOver] = useState(false);

  return (
    <div
      className={`card ${selected ? "selected" : ""} ${item.color ? "has-color" : ""} ${nativeDropOver ? "native-drop-target" : ""} ${compact ? "card-compact" : ""} card-${item.type}`}
      style={item.color ? { "--item-color": item.color } : undefined}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.dropEffect = "move";
        onDragStart?.(item.id, e);
      }}
      onDragEnd={() => onDragEnd?.()}
      onClick={onClick}
      onDoubleClick={() => onOpen(item)}
      onDragEnter={(e) => {
        if (e.dataTransfer.types.includes("Files") || e.dataTransfer.files?.length) {
          e.preventDefault();
          e.stopPropagation();
          setNativeDropOver(true);
        }
      }}
      onDragOver={(e) => {
        const hasFiles = e.dataTransfer.types.includes("Files") || e.dataTransfer.files?.length;
        const hasTag = e.dataTransfer.types.includes("application/x-mediavault-tag");
        if (hasFiles) {
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = "copy";
          if (!nativeDropOver) setNativeDropOver(true);
        } else if (hasTag) {
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = "copy";
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setNativeDropOver(false);
      }}
      onDrop={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        setNativeDropOver(false);
        const tag = e.dataTransfer.getData("application/x-mediavault-tag");
        if (tag) {
          onDropTag?.(item, tag);
          return;
        }
        if (e.dataTransfer.getData("application/x-mediavault-item")) return;
        const files = [...(e.dataTransfer.files || [])];
        if (files.length) onDropFiles?.(item, files);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(e, item);
      }}
    >
      <div className="thumb">
        {item.type === "image" ? (
          <ImageThumb path={item.stored_path} />
        ) : item.type === "video" ? (
          <VideoThumb path={item.stored_path} />
        ) : (
          <div className="file-thumb">
            <File size={38} />
            <span>{item.extension?.replace(".", "").toUpperCase() || "FILE"}</span>
          </div>
        )}
        <button
          className="card-more"
          title="More"
          onClick={(e) => {
            e.stopPropagation();
            onContextMenu(e, item);
          }}
        >
          <MoreHorizontal size={16} />
        </button>
        <button
          className={`fav-btn ${item.favorite ? "on" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            onFavorite(item.id);
          }}
        >
          <Heart size={15} fill={item.favorite ? "currentColor" : "none"} />
        </button>
        {selected && (
          <div className="selected-check">
            <Check size={13} />
          </div>
        )}
      </div>

      <div className="card-info">
        <div className="card-name" title={item.name} style={item.color ? { color: item.color } : undefined}>
          {item.name}
        </div>
        {!compact && (
          <div className="card-meta">
            <span>{item.type}</span>
            {item.size ? <span>{formatBytes(item.size)}</span> : null}
          </div>
        )}
        {!compact && !!item.tags?.length && (
          <div className="card-tags">
            {item.tags.slice(0, 3).map((tag) => (
              <span key={tag}>#{tag}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});
