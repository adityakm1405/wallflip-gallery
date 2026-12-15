import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CSSProperties, FocusEvent, ReactNode } from "react";

type TooltipPosition = {
  left: number;
  top: number;
  arrowOffset: number;
  placement: "above" | "below";
};

type TooltipProps = {
  content: string;
  children: ReactNode;
};

/**
 * Renders the WallFlip tooltip outside Settings' scroll and stacking contexts.
 * The wrapper also keeps hover available when its child button is disabled.
 */
export function Tooltip({ content, children }: TooltipProps) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [position, setPosition] = useState<TooltipPosition | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipId = useId();

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor || typeof window === "undefined") return;

    const rect = anchor.getBoundingClientRect();
    const maxWidth = Math.min(284, Math.max(160, window.innerWidth - 24));
    const halfWidth = maxWidth / 2;
    const desiredCenter = rect.left + rect.width / 2;
    const left = Math.max(12 + halfWidth, Math.min(desiredCenter, window.innerWidth - 12 - halfWidth));
    const placement = rect.top >= 92 ? "above" : "below";

    setPosition({
      left,
      top: placement === "above" ? rect.top - 10 : rect.bottom + 10,
      arrowOffset: desiredCenter - left,
      placement,
    });
  }, []);

  const syncVisibility = useCallback(() => {
    const shouldOpen = hoveredRef.current || focusedRef.current;

    if (hideTimerRef.current !== null) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }

    setOpen(shouldOpen);
    if (shouldOpen) {
      setMounted(true);
      setLeaving(false);
      updatePosition();
    } else if (mounted) {
      setLeaving(true);
      hideTimerRef.current = setTimeout(() => {
        setMounted(false);
        setLeaving(false);
        hideTimerRef.current = null;
      }, 180);
    }
  }, [mounted, updatePosition]);

  const handleMouseEnter = () => {
    hoveredRef.current = true;
    syncVisibility();
  };

  const handleMouseLeave = () => {
    hoveredRef.current = false;
    syncVisibility();
  };

  const handleFocus = () => {
    focusedRef.current = true;
    syncVisibility();
  };

  const handleBlur = (event: FocusEvent<HTMLSpanElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    focusedRef.current = false;
    syncVisibility();
  };

  useEffect(() => {
    if (!open) return;

    const reposition = () => updatePosition();
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);

    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, updatePosition]);

  useEffect(() => () => {
    if (hideTimerRef.current !== null) clearTimeout(hideTimerRef.current);
  }, []);

  return (
    <>
      <span
        ref={anchorRef}
        className="tooltip-anchor"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocusCapture={handleFocus}
        onBlurCapture={handleBlur}
        aria-describedby={open ? tooltipId : undefined}
      >
        {children}
      </span>
      {mounted && position && typeof document !== "undefined" && createPortal(
        <div
          id={tooltipId}
          className={"wallflip-tooltip " + position.placement + (leaving ? " is-leaving" : "")}
          role="tooltip"
          style={{
            left: position.left,
            top: position.top,
            ["--tooltip-arrow-offset"]: `${position.arrowOffset}px`,
          } as CSSProperties & { "--tooltip-arrow-offset": string }}
        >
          {content}
        </div>,
        document.body,
      )}
    </>
  );
}
