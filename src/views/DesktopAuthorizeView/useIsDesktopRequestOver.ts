import { useEffect, useState } from "react";
import { DesktopRequestTimeLimit } from "@/views/DesktopAuthorizeView/DesktopRequestTimeLimit";

const CHECK_INTERVAL_MS = 1000;

/**
 * Whether the time for a desktop sign-in is over. `useDesktopRequest` uses it
 * to take the page's buttons away at the right moment.
 */
export function useIsDesktopRequestOver(openedAt: number): boolean {
  const [isOver, setIsOver] = useState(() => {
    return DesktopRequestTimeLimit.isOver(openedAt);
  });

  useEffect(
    function recheckRequestTimeLimit() {
      // One long timer would stand still while the computer sleeps, so the page
      // compares with the clock again and again.
      const timer = setInterval(() => {
        setIsOver(DesktopRequestTimeLimit.isOver(openedAt));
      }, CHECK_INTERVAL_MS);
      return () => {
        clearInterval(timer);
      };
    },
    [openedAt],
  );

  return isOver;
}
