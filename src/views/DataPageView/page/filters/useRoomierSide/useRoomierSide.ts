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
}: Readonly<{
  /** The element it is anchored to. */
  target: RefObject<Element | null>;
  isOpen: boolean;
}>): "bottom" | "top" {
  const [side, setSide] = useState<"bottom" | "top">("bottom");
  useLayoutEffect(() => {
    if (isOpen && target.current) {
      const { top, bottom } = target.current.getBoundingClientRect();
      setSide(window.innerHeight - bottom >= top ? "bottom" : "top");
    }
  }, [target, isOpen]);
  return side;
}
