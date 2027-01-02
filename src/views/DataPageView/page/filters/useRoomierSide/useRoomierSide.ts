import { useLayoutEffect, useState } from "react";
import type { RefObject } from "react";

/**
 * The side of an element with more of the window, for something anchored to it
 * whose content arrives after it is placed, such as a popover or a list that
 * loads. It is looked for each time that thing opens.
 */
export function useRoomierSide({
  target,
  isOpen,
  boundary,
}: Readonly<{
  /** The element it is anchored to. */
  target: RefObject<Element | null>;
  isOpen: boolean;
  boundary?: Element | null;
}>): "bottom" | "top" {
  const [side, setSide] = useState<"bottom" | "top">("bottom");
  useLayoutEffect(() => {
    if (isOpen && target.current) {
      const { top, bottom } = target.current.getBoundingClientRect();
      const bounds = boundary?.getBoundingClientRect();
      const upper = Math.max(0, bounds?.top ?? 0);
      const lower = Math.min(
        window.innerHeight,
        bounds?.bottom ?? window.innerHeight,
      );
      setSide(lower - bottom >= top - upper ? "bottom" : "top");
    }
  }, [target, isOpen, boundary]);
  return side;
}
