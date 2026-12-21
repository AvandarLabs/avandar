import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { AddressSearchCooldownContext } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchCooldownContext";
import type { AddressSearchCooldownState } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchCooldownContext";
import type { ReactNode } from "react";

const MAX_TIMER_MS = 2_147_483_647;

type Deadline = {
  retryAt?: number;
  timer?: ReturnType<typeof setTimeout>;
};

type Props = { children: ReactNode };

function _isBlocked(deadline: Readonly<Deadline>): boolean {
  return deadline.retryAt !== undefined && deadline.retryAt > performance.now();
}

function _scheduleCooldown({
  deadline,
  onEnd,
}: {
  deadline: Deadline;
  onEnd: () => void;
}): void {
  const remaining = (deadline.retryAt ?? 0) - performance.now();
  if (remaining <= 0) {
    deadline.timer = undefined;
    onEnd();
    return;
  }
  // Recheck the absolute deadline between chunks to avoid timer overflow.
  deadline.timer = setTimeout(
    () => {
      _scheduleCooldown({ deadline, onEnd });
    },
    Math.min(remaining, MAX_TIMER_MS),
  );
}

/**
 * Retains the provider's cooldown across place form steps, reopening and
 * language changes. The caller keys this provider by the local search scope.
 * Search input, attempts and results remain in the keyed address field.
 */
export function AddressSearchCooldownProvider({
  children,
}: Readonly<Props>): ReactNode {
  const [state, setState] = useState<AddressSearchCooldownState>("idle");
  const deadline = useRef<Deadline>({});
  useLayoutEffect(function clearTimerOnUnmount() {
    const ownedDeadline = deadline.current;
    return () => {
      clearTimeout(ownedDeadline.timer);
    };
  }, []);
  const start = useCallback((seconds: number) => {
    clearTimeout(deadline.current.timer);
    deadline.current.retryAt = performance.now() + seconds * 1000;
    setState("waiting");
    _scheduleCooldown({
      deadline: deadline.current,
      onEnd: () => {
        setState("ready");
      },
    });
  }, []);
  return (
    <AddressSearchCooldownContext.Provider
      value={{
        state,
        start,
        isBlocked: () => {
          return _isBlocked(deadline.current);
        },
        clearReady: () => {
          if (!_isBlocked(deadline.current)) {
            clearTimeout(deadline.current.timer);
            deadline.current.retryAt = undefined;
            setState("idle");
          }
        },
      }}
    >
      {children}
    </AddressSearchCooldownContext.Provider>
  );
}
