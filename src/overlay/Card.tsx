import { memo, useCallback, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { thumbUrl } from "../lib/api";
import type { Item } from "../lib/api";

interface Props {
  item: Item;
  active: boolean;
  style: CSSProperties;
  dim: number;
  onClick: (active: boolean) => void;
  onDoubleClick: () => void;
}

/** One gallery card. Memoised so only cards whose look changed re-render. */
export const Card = memo(function Card({ item, active, style, dim, onClick, onDoubleClick }: Props) {
  const [loaded, setLoaded] = useState(false);
  const imageRef = useRef<HTMLImageElement | null>(null);

  // Cards are continuously replaced while browsing. Explicitly drop the old
  // image resource when React removes a card instead of leaving its src attached
  // to a detached element that may keep decoded image data alive longer.
  const releaseImage = useCallback((node: HTMLImageElement | null) => {
    if (node) {
      imageRef.current = node;
      return;
    }
    imageRef.current?.removeAttribute("src");
    imageRef.current = null;
  }, []);

  return (
    <div
      className={"card" + (active ? " active" : "")}
      style={style}
      onClick={() => onClick(active)}
      onDoubleClick={onDoubleClick}
    >
      <img
        ref={releaseImage}
        src={thumbUrl(item)}
        alt=""
        draggable={false}
        decoding="async"
        fetchPriority={active ? "high" : "auto"}
        className={loaded ? "loaded" : ""}
        onLoad={() => setLoaded(true)}
      />
      <div className="shade" style={{ opacity: dim }} />
    </div>
  );
});
