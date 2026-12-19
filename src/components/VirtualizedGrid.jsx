import React, { useEffect, useMemo, useRef, useState } from "react";
import { MediaCard } from "./MediaCard";

const OVERSCAN_ROWS = 3;

export function VirtualizedGrid({
  items,
  scrollContainerRef,
  viewMode,
  gridSize,
  selectedSet,
  onSelectCard,
  onOpen,
  onFavorite,
  onContextMenu,
  onDragStart,
  onDragEnd,
  onDropTag,
  onDropFiles
}) {
  const hostRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(960);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(720);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    if (el.clientWidth > 0) setContainerWidth(el.clientWidth);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) setContainerWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewMode]);

  useEffect(() => {
    const scroller = scrollContainerRef?.current;
    if (!scroller) return;
    const onScroll = () => setScrollTop(scroller.scrollTop);
    const ro = new ResizeObserver(() => setViewportHeight(scroller.clientHeight || 720));
    setViewportHeight(scroller.clientHeight || 720);
    setScrollTop(scroller.scrollTop || 0);
    scroller.addEventListener("scroll", onScroll, { passive: true });
    ro.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      ro.disconnect();
    };
  }, [scrollContainerRef]);

  const gap = viewMode === "compact" ? 10 : 14;
  const minCardWidth = viewMode === "compact" ? Math.max(130, Math.round(gridSize * 0.78)) : gridSize;
  const cols = Math.max(1, Math.floor((containerWidth + gap) / (minCardWidth + gap)));
  const cardHeight = viewMode === "compact" ? 176 : 272;
  const rowHeight = cardHeight + gap;
  const totalRows = Math.ceil(items.length / cols);
  const totalHeight = totalRows > 0 ? totalRows * rowHeight - gap : 0;

  // Calculate host offset inside scroll container
  const hostOffsetTop = hostRef.current?.offsetTop || 0;
  const relScrollTop = Math.max(0, scrollTop - hostOffsetTop);

  const startRow = Math.max(0, Math.floor(relScrollTop / rowHeight) - OVERSCAN_ROWS);
  const visibleRowCount = Math.ceil(viewportHeight / rowHeight) + OVERSCAN_ROWS * 2;
  const endRow = Math.min(totalRows - 1, startRow + visibleRowCount);

  const visibleSlice = useMemo(() => {
    if (viewMode === "masonry" || totalRows === 0) return [];
    const startIdx = startRow * cols;
    const endIdx = Math.min(items.length, (endRow + 1) * cols);
    return items.slice(startIdx, endIdx);
  }, [viewMode, items, startRow, endRow, cols, totalRows]);

  // Masonry uses responsive CSS columns
  if (viewMode === "masonry") {
    const colCount = Math.max(1, Math.floor((containerWidth + 14) / (Math.max(150, gridSize) + 14)));
    return (
      <div ref={hostRef} className="masonry-grid media-grid" style={{ columnCount: colCount }}>
        {items.map((item) => (
          <div key={item.id} className="masonry-item">
            <MediaCard
              item={item}
              selected={selectedSet.has(item.id)}
              onClick={(e) => onSelectCard(item, e)}
              onOpen={onOpen}
              onFavorite={onFavorite}
              onContextMenu={onContextMenu}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onDropTag={onDropTag}
              onDropFiles={onDropFiles}
            />
          </div>
        ))}
      </div>
    );
  }

  const topPad = startRow * rowHeight;

  return (
    <div ref={hostRef} className="virtual-grid-host media-grid" style={{ height: `${totalHeight}px`, position: "relative" }}>
      <div
        className={`grid media-grid ${viewMode}-grid`}
        style={{
          transform: `translateY(${topPad}px)`,
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gap: `${gap}px`
        }}
      >
        {visibleSlice.map((item) => (
          <MediaCard
            key={item.id}
            item={item}
            compact={viewMode === "compact"}
            selected={selectedSet.has(item.id)}
            onClick={(e) => onSelectCard(item, e)}
            onOpen={onOpen}
            onFavorite={onFavorite}
            onContextMenu={onContextMenu}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDropTag={onDropTag}
            onDropFiles={onDropFiles}
          />
        ))}
      </div>
    </div>
  );
}
