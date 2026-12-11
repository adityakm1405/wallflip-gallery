import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Item } from "../lib/api";
import { Thumbnail } from "./Thumbnail";

interface Props {
  items: Item[];
  active: number;
  onSelect: (index: number) => void;
  onApply: (index: number) => void;
  /** reports how many columns the grid currently has (for Up/Down keys) */
  onColumns: (cols: number) => void;
  canvasThumbnails: boolean;
}

interface Layout {
  columns: number;
  rowHeight: number;
  rowGap: number;
  paddingTop: number;
  paddingBottom: number;
}

interface Viewport {
  scrollTop: number;
  height: number;
}

/**
 * Virtualized scrolling grid. The full library remains available for navigation,
 * but only the visible rows plus a small overscan are mounted and decoded.
 */
export function Wall({ items, active, onSelect, onApply, onColumns, canvasThumbnails }: Props) {
  const gridRef = useRef<HTMLDivElement>(null);
  const scrollFrame = useRef<number | null>(null);
  const [layout, setLayout] = useState<Layout>({
    columns: 1,
    rowHeight: 112.5,
    rowGap: 16,
    paddingTop: 40,
    paddingBottom: 24,
  });
  const [viewport, setViewport] = useState<Viewport>({ scrollTop: 0, height: window.innerHeight });
  const [measured, setMeasured] = useState(false);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;

    const measure = () => {
      const style = getComputedStyle(grid);
      // Grid tracks are returned as resolved pixel widths by Chromium/WebView2.
      const tracks = style.gridTemplateColumns.trim().split(/\s+/);
      const columns = Math.max(1, tracks.length);
      const width = Number.parseFloat(tracks[0]) || grid.clientWidth / columns;
      const firstCell = grid.querySelector<HTMLElement>(".cell");
      const rowHeight = firstCell?.offsetHeight || (width * 9) / 16;
      const rowGap = Number.parseFloat(style.rowGap) || 0;
      const paddingTop = Number.parseFloat(style.paddingTop) || 0;
      const paddingBottom = Number.parseFloat(style.paddingBottom) || 0;

      setLayout((old) =>
        old.columns === columns &&
        Math.abs(old.rowHeight - rowHeight) < 0.5 &&
        Math.abs(old.rowGap - rowGap) < 0.5 &&
        Math.abs(old.paddingTop - paddingTop) < 0.5 &&
        Math.abs(old.paddingBottom - paddingBottom) < 0.5
          ? old
          : { columns, rowHeight, rowGap, paddingTop, paddingBottom },
      );
      onColumns(columns);
      setViewport({ scrollTop: grid.scrollTop, height: grid.clientHeight });
      setMeasured(true);
    };

    const onScroll = () => {
      if (scrollFrame.current !== null) return;
      scrollFrame.current = requestAnimationFrame(() => {
        scrollFrame.current = null;
        setViewport({ scrollTop: grid.scrollTop, height: grid.clientHeight });
      });
    };

    measure();
    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(grid);
    grid.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      resizeObserver.disconnect();
      grid.removeEventListener("scroll", onScroll);
      if (scrollFrame.current !== null) cancelAnimationFrame(scrollFrame.current);
      scrollFrame.current = null;
    };
  }, [onColumns]);

  const totalRows = Math.ceil(items.length / layout.columns);
  const rowStride = layout.rowHeight + layout.rowGap;
  // The browser may still hold a scroll offset from a larger gallery or a
  // narrower layout. Clamp it against the newly measured virtual content.
  const rowsHeight = totalRows > 0 ? totalRows * rowStride - layout.rowGap : 0;
  const maxScrollTop = Math.max(
    0,
    layout.paddingTop + rowsHeight + layout.paddingBottom - viewport.height,
  );
  const effectiveScrollTop = Math.min(viewport.scrollTop, maxScrollTop);
  const overscan = 2;
  const firstVisibleRow = Math.floor(
    Math.max(0, effectiveScrollTop - layout.paddingTop) / Math.max(1, rowStride),
  );
  const lastVisibleRow = Math.ceil(
    Math.max(0, effectiveScrollTop + viewport.height - layout.paddingTop) / Math.max(1, rowStride),
  );
  const firstRow = Math.max(0, firstVisibleRow - overscan);
  const endRow = Math.min(totalRows, lastVisibleRow + overscan);
  const startIndex = Math.min(items.length, firstRow * layout.columns);
  const endIndex = Math.min(items.length, endRow * layout.columns);
  const beforeHeight = firstRow > 0 ? Math.max(0, firstRow * rowStride - layout.rowGap) : 0;
  const remainingRows = Math.max(0, totalRows - endRow);
  const afterHeight = remainingRows > 0 ? Math.max(0, remainingRows * rowStride - layout.rowGap) : 0;

  // If the source list shrinks or the grid gains columns, move the actual
  // browser scroll position into the new content range after the virtual window
  // has been recalculated. This also prevents stale blank spacers at the bottom.
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid || !measured) return;
    if (grid.scrollTop > maxScrollTop) {
      grid.scrollTop = maxScrollTop;
      setViewport({ scrollTop: maxScrollTop, height: grid.clientHeight });
    }
  }, [maxScrollTop, measured]);

  // Keep keyboard selection visible even when its row is not currently mounted.
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || items.length === 0 || !measured) return;
    const row = Math.floor(Math.max(0, Math.min(active, items.length - 1)) / layout.columns);
    const top = layout.paddingTop + row * rowStride;
    const bottom = top + layout.rowHeight;
    const visibleTop = grid.scrollTop;
    const visibleBottom = visibleTop + grid.clientHeight;
    if (top < visibleTop || bottom > visibleBottom) {
      const target = Math.max(0, top - (grid.clientHeight - layout.rowHeight) / 2);
      grid.scrollTo({ top: target, behavior: "smooth" });
    }
  }, [active, items.length, layout.columns, layout.paddingTop, layout.rowHeight, measured, rowStride]);

  return (
    <div className="wall" ref={gridRef}>
      {beforeHeight > 0 && (
        <div className="wall-spacer" style={{ height: beforeHeight }} aria-hidden="true" />
      )}
      {items.slice(startIndex, endIndex).map((item, offset) => {
        const index = startIndex + offset;
        return (
          <div
            key={item.id}
            data-index={index}
            className={"cell" + (index === active ? " active" : "")}
            onClick={() => (index === active ? onApply(index) : onSelect(index))}
            onDoubleClick={() => onApply(index)}
            title={item.name}
          >
            <Thumbnail item={item} canvas={canvasThumbnails} loading="lazy" />
          </div>
        );
      })}
      {afterHeight > 0 && (
        <div className="wall-spacer" style={{ height: afterHeight }} aria-hidden="true" />
      )}
    </div>
  );
}
