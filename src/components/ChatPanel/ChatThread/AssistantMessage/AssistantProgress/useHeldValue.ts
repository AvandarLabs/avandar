import { useEffect, useRef, useState } from "react";

/**
 * Follows `value`, but keeps each value it returns for at least `holdMs`. If
 * `value` changes several times in that time, the latest one comes next. The
 * first value is held too. For example, keeping a progress line on screen
 * long enough that quick step changes do not flicker.
 */
export function useHeldValue<T extends string>(
  options: Readonly<{
    value: T;
    initialValue?: T;
    initialHeldSince?: number;
    holdMs: number;
  }>,
): T {
  const { value, initialValue, initialHeldSince, holdMs } = options;
  const [heldValue, setHeldValue] = useState<T>(initialValue ?? value);
  const heldSinceRef = useRef(0);
  const hasRecordedInitialRef = useRef(false);

  useEffect(
    function recordWhenValueWasShown() {
      if (!hasRecordedInitialRef.current) {
        heldSinceRef.current = initialHeldSince ?? Date.now();
        hasRecordedInitialRef.current = true;
        return;
      }
      heldSinceRef.current = Date.now();
    },
    [heldValue, initialHeldSince],
  );

  useEffect(
    function showLatestValueAfterHold() {
      if (value === heldValue) {
        return undefined;
      }
      const heldMs = Date.now() - heldSinceRef.current;
      const timeoutId = window.setTimeout(
        () => {
          setHeldValue(value);
        },
        Math.max(0, holdMs - heldMs),
      );
      return () => {
        window.clearTimeout(timeoutId);
      };
    },
    [value, heldValue, holdMs],
  );

  return heldValue;
}
