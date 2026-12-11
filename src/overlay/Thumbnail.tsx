import { useState } from "react";
import { thumbUrl } from "../lib/api";
import type { Item } from "../lib/api";

interface Props {
  item: Item;
  fetchPriority?: "high" | "low" | "auto";
  loading?: "eager" | "lazy";
}

/** Standard cached-thumbnail image used by the gallery layouts. */
export function Thumbnail({ item, fetchPriority = "auto", loading = "eager" }: Props) {
  const [loaded, setLoaded] = useState(false);

  return (
    <img
      src={thumbUrl(item)}
      alt=""
      draggable={false}
      decoding="async"
      loading={loading}
      fetchPriority={fetchPriority}
      className={loaded ? "loaded" : ""}
      onLoad={() => setLoaded(true)}
    />
  );
}
