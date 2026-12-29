import { useEffect, useRef, useState } from "react";

/**
 * Follows `value`, but keeps each value it returns for at least `holdMs`. If
 * `value` changes several times in that time, the latest one comes next. The
 * first value is held too.
 */
export function useHeldValue<T extends string>(
  options: Readonly<{ value: T; holdMs: number }>,
): T {
  const { value, holdMs } = options;
  const [heldValue, setHeldValue] = useState<T>(value);
  const heldSinceRef = useRef(0);

  useEffect(
    function recordWhenValueWasShown() {
      heldSinceRef.current = Date.now();
    },
    [heldValue],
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
