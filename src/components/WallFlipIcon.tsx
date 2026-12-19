import { useId } from "react";
import landscapeIconSvg from "../assets/wallflip-landscape.svg?raw";

type WallFlipIconProps = {
  className: string;
  dragRegion?: boolean;
};

/**
 * Shared, palette-aware WallFlip landscape mark.
 * The SVG is inlined so it can inherit the active Settings theme variables.
 */
export function WallFlipIcon({ className, dragRegion = false }: WallFlipIconProps) {
  const generatedId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const svg = landscapeIconSvg.replaceAll("__WALLFLIP_ICON_ID__", generatedId);

  return (
    <span
      className={"wallflip-icon " + className}
      aria-hidden="true"
      {...(dragRegion ? { "data-tauri-drag-region": true } : {})}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
