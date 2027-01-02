import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

/** How long a popover waits after the pointer or focus leaves to close. */
const CLOSE_DELAY_MS = 150;

/** What is keeping the popover open. */
type OpenReason = "hover" | "focus" | "click";

type HoverOrFocusOpen = {
  isOpen: boolean;
  /** The pointer entered the tag or the popover. */
  onPointerEnter: () => void;
  /** The pointer left the tag or the popover. */
  onPointerLeave: () => void;
  onFocus: () => void;
  onBlur: () => void;
  /** A click only opens, it never toggles. */
  onClick: () => void;
  /** Closes at once, whatever is keeping it open, as Escape does. */
  close: () => void;
};

type CloseTimerBox = {
  timer: ReturnType<typeof setTimeout> | undefined;
};

/** The refs and setter the open reasons read and write. */
type ReasonRefs = Readonly<{
  reasonsRef: RefObject<Set<OpenReason>>;
  closeTimerBoxRef: RefObject<CloseTimerBox>;
  setIsOpen: (isOpen: boolean) => void;
}>;

/** Adds an open reason, and schedules a close once the last one goes. */
function _createReasonToggles(options: ReasonRefs): {
  add: (reason: OpenReason) => void;
  remove: (...reasons: OpenReason[]) => void;
} {
  const { reasonsRef, closeTimerBoxRef, setIsOpen } = options;
  const add = (reason: OpenReason): void => {
    clearTimeout(closeTimerBoxRef.current.timer);
    reasonsRef.current.add(reason);
    setIsOpen(true);
  };
  const remove = (...reasons: OpenReason[]): void => {
    reasons.forEach((reason) => {
      reasonsRef.current.delete(reason);
    });
    clearTimeout(closeTimerBoxRef.current.timer);
    closeTimerBoxRef.current.timer = setTimeout(() => {
      if (reasonsRef.current.size === 0) {
        setIsOpen(false);
      }
    }, CLOSE_DELAY_MS);
  };
  return { add, remove };
}

function _createReasonActions(
  options: ReasonRefs,
): Omit<HoverOrFocusOpen, "isOpen"> {
  const { add, remove } = _createReasonToggles(options);
  const { reasonsRef, closeTimerBoxRef, setIsOpen } = options;
  return {
    onPointerEnter: () => {
      add("hover");
    },
    // A click made with the pointer ends when the pointer leaves.
    onPointerLeave: () => {
      remove("hover", "click");
    },
    onFocus: () => {
      add("focus");
    },
    onBlur: () => {
      remove("focus", "click");
    },
    onClick: () => {
      add("click");
    },
    close: () => {
      clearTimeout(closeTimerBoxRef.current.timer);
      reasonsRef.current.clear();
      setIsOpen(false);
    },
  };
}

/**
 * Open state for a popover that opens on hover, on keyboard focus, and on
 * click. Hover, focus, and a click are tracked apart, so the pointer
 * leaving does not close a popover the keyboard still has focused. It
 * closes a moment after the last of them ends, which lets the pointer
 * cross from the tag to the popover. A click only opens: the pointer or
 * focus already opened it before the click lands, so toggling would close
 * it again. Use it for a popover that only shows information, such as a
 * column's code list.
 */
export function useHoverOrFocusOpen(): HoverOrFocusOpen {
  const [isOpen, setIsOpen] = useState(false);
  const reasonsRef = useRef(new Set<OpenReason>());
  const closeTimerBoxRef = useRef<CloseTimerBox>({ timer: undefined });
  useEffect(function clearCloseTimerOnUnmount() {
    const closeTimerBox = closeTimerBoxRef.current;
    return () => {
      clearTimeout(closeTimerBox.timer);
    };
  }, []);

  return {
    isOpen,
    ..._createReasonActions({ reasonsRef, closeTimerBoxRef, setIsOpen }),
  };
}
