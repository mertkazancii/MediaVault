import React from "react";
import {
  Archive, BookmarkPlus, ChevronRight, Clipboard, Filter, Grid,
  Image as ImageIcon, LayoutGrid, Menu, PanelRight, Search, SlidersHorizontal, X
} from "lucide-react";
import { useI18n } from "../i18n/I18nContext";
import { ITEM_COLORS } from "../utils/constants";

export function TopBar({
  title,
  search,
  setSearch,
  searchRef,
  filterOpen,
  setFilterOpen,
  quickFilters,
  setQuickFilters,
  onSaveSearch,
  onPasteClipboard,
  viewMode,
  setViewMode,
  showInspector,
  setShowInspector,
  onWarmThumbnails,
  grid,
  setGrid,
  onToggleSidebar
}) {
  const { t } = useI18n();
  const hasActiveFilter = Object.values(quickFilters).some((v) => v !== "" && v !== false);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="icon-btn sidebar-toggle-btn" title={t("toggleSidebar")} onClick={onToggleSidebar}>
          <Menu size={18} />
        </button>
        <div className="breadcrumbs">
          <span className="crumb-root">{t("library")}</span>
          <ChevronRight size={14} className="crumb-sep" />
          <strong title={title}>{title}</strong>
        </div>
      </div>

      <div className="top-actions">
        <div className="search">
          <Search size={15} />
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchPlaceholder")}
          />
          {search ? (
            <button className="tiny-btn" onClick={() => setSearch("")} title={t("clear")}>
              <X size={13} />
            </button>
          ) : (
            <kbd>Ctrl K</kbd>
          )}
        </div>

        <div className="filter-anchor">
          <button
            className={`icon-btn ${filterOpen || hasActiveFilter ? "active-filter" : ""}`}
            title={t("advancedFilters")}
            onClick={() => setFilterOpen((v) => !v)}
          >
            <Filter size={16} />
          </button>

          {filterOpen && (
            <div className="filter-popover" onClick={(e) => e.stopPropagation()}>
              <div className="filter-popover-head">
                <strong>{t("advancedFilters")}</strong>
                <button className="tiny-btn" onClick={() => setFilterOpen(false)}>
                  <X size={14} />
                </button>
              </div>
              <label>
                {t("mediaType")}
                <select value={quickFilters.type} onChange={(e) => setQuickFilters((f) => ({ ...f, type: e.target.value }))}>
                  <option value="">{t("anyType")}</option>
                  <option value="image">{t("images")}</option>
                  <option value="video">{t("videos")}</option>
                  <option value="file">{t("otherFiles")}</option>
                </select>
              </label>
              <label>
                {t("color")}
                <select value={quickFilters.color} onChange={(e) => setQuickFilters((f) => ({ ...f, color: e.target.value }))}>
                  <option value="">{t("anyColor")}</option>
                  {ITEM_COLORS.filter((c) => c.value).map((c) => (
                    <option key={c.name} value={c.name.toLowerCase()}>
                      {t(c.key)}
                    </option>
                  ))}
                  <option value="none">{t("noColor")}</option>
                </select>
              </label>
              <label>
                {t("favorite")}
                <select value={quickFilters.favorite} onChange={(e) => setQuickFilters((f) => ({ ...f, favorite: e.target.value }))}>
                  <option value="">{t("any")}</option>
                  <option value="yes">{t("favoritesOnly")}</option>
                  <option value="no">{t("notFavorites")}</option>
                </select>
              </label>
              <label>
                {t("added")}
                <select value={quickFilters.created} onChange={(e) => setQuickFilters((f) => ({ ...f, created: e.target.value }))}>
                  <option value="">{t("anyTime")}</option>
                  <option value="today">{t("today")}</option>
                  <option value="7">{t("last7Days")}</option>
                  <option value="30">{t("last30Days")}</option>
                  <option value="90">{t("last90Days")}</option>
                </select>
              </label>
              <label>
                {t("fileSize")}
                <select value={quickFilters.size} onChange={(e) => setQuickFilters((f) => ({ ...f, size: e.target.value }))}>
                  <option value="">{t("anySize")}</option>
                  <option value="large">{t("sizeLarge")}</option>
                  <option value="small">{t("sizeSmall")}</option>
                </select>
              </label>
              <label className="filter-check">
                <input
                  type="checkbox"
                  checked={quickFilters.untagged}
                  onChange={(e) => setQuickFilters((f) => ({ ...f, untagged: e.target.checked }))}
                />
                <span>{t("untaggedOnly")}</span>
              </label>
              <div className="filter-popover-actions">
                <button
                  onClick={() =>
                    setQuickFilters({ type: "", color: "", favorite: "", untagged: false, created: "", size: "" })
                  }
                >
                  {t("clearFilters")}
                </button>
                <button className="primary-mini" onClick={() => setFilterOpen(false)}>
                  {t("done")}
                </button>
              </div>
            </div>
          )}
        </div>

        <button className="icon-btn hide-sm" title={t("saveCurrentSearch")} disabled={!search.trim()} onClick={onSaveSearch}>
          <BookmarkPlus size={16} />
        </button>
        <button className="icon-btn" title={t("pasteClipboard")} onClick={onPasteClipboard}>
          <Clipboard size={16} />
        </button>

        <div className="view-switch" title={t("viewMode")}>
          <button className={viewMode === "grid" ? "active" : ""} onClick={() => setViewMode("grid")} title={t("gridView")}>
            <LayoutGrid size={14} />
            <span>{t("gridView")}</span>
          </button>
          <button className={viewMode === "compact" ? "active" : ""} onClick={() => setViewMode("compact")} title={t("compactView")}>
            <Grid size={14} />
            <span>{t("compactView")}</span>
          </button>
          <button className={viewMode === "masonry" ? "active" : ""} onClick={() => setViewMode("masonry")} title={t("masonryView")}>
            <ImageIcon size={14} />
            <span>{t("masonryView")}</span>
          </button>
        </div>

        <button
          className={`icon-btn ${showInspector ? "active-filter" : ""}`}
          title={t("toggleInspector")}
          onClick={() => setShowInspector((v) => !v)}
        >
          <PanelRight size={16} />
        </button>
        <button className="icon-btn hide-md" title={t("prepareThumbnails")} onClick={onWarmThumbnails}>
          <SlidersHorizontal size={16} />
        </button>
        <input
          className="range hide-md"
          title={viewMode === "masonry" ? t("masonryWidth") : t("gridSize")}
          type="range"
          min="150"
          max="340"
          value={grid}
          onChange={(e) => setGrid(+e.target.value)}
        />
      </div>
    </header>
  );
}
