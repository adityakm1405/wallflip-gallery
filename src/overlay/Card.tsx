import { memo } from "react";
import type { CSSProperties } from "react";
import type { Item } from "../lib/api";
import { Thumbnail } from "./Thumbnail";

interface Props {
  item: Item;
  active: boolean;
  style: CSSProperties;
  dim: number;
  canvasThumbnails: boolean;
  onClick: (active: boolean) => void;
  onDoubleClick: () => void;
}

/** One gallery card. Memoised so only cards whose look changed re-render. */
export const Card = memo(function Card({
  item, active, style, dim, canvasThumbnails, onClick, onDoubleClick,
}: Props) {
  return (
    <div
      className={"card" + (active ? " active" : "")}
      style={style}
      onClick={() => onClick(active)}
      onDoubleClick={onDoubleClick}
    >
      <Thumbnail item={item} canvas={canvasThumbnails} fetchPriority={active ? "high" : "auto"} />
      <div className="shade" style={{ opacity: dim }} />
    </div>
  );
});
