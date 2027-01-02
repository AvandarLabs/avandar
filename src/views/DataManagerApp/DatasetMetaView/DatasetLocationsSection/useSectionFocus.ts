import { useRef, useState } from "react";
import type { FocusEvent, MouseEvent, RefObject } from "react";

type UseSectionFocusResult = {
  /**
   * Whether the section's element must stay on the page while there is
   * nothing to show in it, because it can have the focus or get it back.
   */
  isElementKept: boolean;
  /** Call this as the press of a button starts to open Find locations. */
  onLaunch: () => void;
  /** Call this when Find locations could not be opened after all. */
  onLaunchFailed: () => void;
  /** For the section's element: notes which button is being pressed. */
  onClickCapture: (event: MouseEvent<HTMLElement>) => void;
  /** For the section's element. */
  onFocus: (event: FocusEvent<HTMLElement>) => void;
};

/**
 * Keeps the focus in the Locations section when Find locations closes.
 *
 * The window gives the focus back to what had it, which cannot be the button
 * that was pressed: saving in the window, and later the run that finishes,
 * invalidate the settings, and the section goes away until they were read
 * again. So the section's own element has the focus while the window opens,
 * and passes it on to the button if that is still there.
 */
export function useSectionFocus(
  sectionRef: Readonly<RefObject<HTMLElement | null>>,
): UseSectionFocusResult {
  const pressedButtonRef = useRef<Element | null>(null);
  // Not every press focuses its button, so the focus does not tell which.
  const clickedButtonRef = useRef<Element | null>(null);
  const [isElementKept, setIsElementKept] = useState(false);
  const passFocusOn = () => {
    const pressedButton = pressedButtonRef.current;
    pressedButtonRef.current = null;
    if (pressedButton instanceof HTMLElement && pressedButton.isConnected) {
      pressedButton.focus({ preventScroll: true });
    }
  };
  return {
    isElementKept,
    onLaunch: () => {
      const pressedButton = clickedButtonRef.current;
      // Forgets the last one first, or it would get the focus right away.
      pressedButtonRef.current = null;
      sectionRef.current?.focus({ preventScroll: true });
      pressedButtonRef.current = pressedButton;
      setIsElementKept(true);
    },
    onLaunchFailed: () => {
      // The person can have moved on while the window was loading.
      if (document.activeElement === sectionRef.current) {
        passFocusOn();
      }
      pressedButtonRef.current = null;
    },
    onClickCapture: ({ target }) => {
      clickedButtonRef.current =
        target instanceof Element ? target.closest("button") : null;
    },
    onFocus: (event) => {
      if (event.target === event.currentTarget) {
        passFocusOn();
      }
    },
  };
}
