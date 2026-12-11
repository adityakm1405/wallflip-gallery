import { useEffect, useRef, useState } from "react";
import { thumbUrl } from "../lib/api";
import type { Item } from "../lib/api";

interface Props {
  item: Item;
  canvas: boolean;
  fetchPriority?: "high" | "low" | "auto";
  loading?: "eager" | "lazy";
}

/**
 * Optional canvas-backed thumbnail path. The temporary ImageBitmap is closed
 * immediately after drawing; an ordinary <img> remains the fallback.
 */
export function Thumbnail({ item, canvas, fetchPriority = "auto", loading = "eager" }: Props) {
  const src = thumbUrl(item);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFallback(false);
    if (!canvas) return;

    const controller = new AbortController();
    let disposed = false;
    let bitmap: ImageBitmap | null = null;

    const draw = async () => {
      try {
        if (typeof createImageBitmap !== "function") {
          throw new Error("ImageBitmap decoding is unavailable");
        }

        const response = await fetch(src, {
          signal: controller.signal,
          cache: "force-cache",
        });
        if (!response.ok) {
          throw new Error(`Thumbnail request failed: ${response.status}`);
        }

        const blob = await response.blob();
        bitmap = await createImageBitmap(blob);
        if (disposed) {
          bitmap.close();
          bitmap = null;
          return;
        }

        const canvasElement = canvasRef.current;
        const context = canvasElement?.getContext("2d", { alpha: false });
        if (!canvasElement || !context || !bitmap) {
          throw new Error("Could not create a thumbnail canvas");
        }

        canvasElement.width = bitmap.width;
        canvasElement.height = bitmap.height;
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
        bitmap = null;
        setLoaded(true);
      } catch {
        if (!disposed && !controller.signal.aborted) {
          if (canvasRef.current) {
            canvasRef.current.width = 0;
            canvasRef.current.height = 0;
          }
          setFallback(true);
        }
      }
    };

    void draw();
    return () => {
      disposed = true;
      controller.abort();
      bitmap?.close();
      bitmap = null;
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
    };
  }, [canvas, src]);

  if (canvas && !fallback) {
    return <canvas ref={canvasRef} className={loaded ? "loaded" : ""} aria-hidden="true" />;
  }

  return (
    <img
      src={src}
      alt=""
      draggable={false}
      decoding="async"
      loading={loading}
      fetchPriority={fetchPriority}
      className={loaded || !canvas ? "loaded" : ""}
      onLoad={() => setLoaded(true)}
    />
  );
}
