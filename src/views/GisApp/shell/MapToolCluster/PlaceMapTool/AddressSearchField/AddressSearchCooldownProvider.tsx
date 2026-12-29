import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { AddressSearchCooldownContext } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchCooldownContext";
import type { AddressSearchCooldownState } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchCooldownContext";
import type { ReactNode } from "react";

const MAX_TIMER_MS = 2_147_483_647;

// Workspace locale changes remount the whole GIS subtree. Only the provider
// deadline survives a same-scope remount, and the entry expires on its own.
const scopeDeadlines = new Map<string, number>();

type Deadline = {
  retryAt?: number;
  timer?: ReturnType<typeof setTimeout>;
};

type Props = { children: ReactNode; scopeKey: string };

function _getDeadline(scopeKey: string): number | undefined {
  const retryAt = scopeDeadlines.get(scopeKey);
  return retryAt !== undefined && retryAt > performance.now()
    ? retryAt
    : undefined;
}

function _expireDeadline({
  scopeKey,
  retryAt,
}: {
  scopeKey: string;
  retryAt: number;
}): void {
  if (scopeDeadlines.get(scopeKey) !== retryAt) {
    return;
  }
  const remaining = retryAt - performance.now();
  if (remaining <= 0) {
    scopeDeadlines.delete(scopeKey);
    return;
  }
  setTimeout(
    () => {
      _expireDeadline({ scopeKey, retryAt });
    },
    Math.min(remaining, MAX_TIMER_MS),
  );
}

function _recordDeadline({
  scopeKey,
  retryAt,
}: {
  scopeKey: string;
  retryAt: number;
}): void {
  scopeDeadlines.set(scopeKey, retryAt);
  _expireDeadline({ scopeKey, retryAt });
}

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

function useCooldownDeadline(scopeKey: string) {
  const inheritedRetryAt = _getDeadline(scopeKey);
  const [state, setState] = useState<AddressSearchCooldownState>(
    inheritedRetryAt === undefined ? "idle" : "waiting",
  );
  const deadline = useRef<Deadline>({ retryAt: inheritedRetryAt });
  useLayoutEffect(function watchInheritedDeadline() {
    const ownedDeadline = deadline.current;
    if (ownedDeadline.retryAt !== undefined) {
      _scheduleCooldown({
        deadline: ownedDeadline,
        onEnd: () => {
          setState("ready");
        },
      });
    }
    return () => {
      clearTimeout(ownedDeadline.timer);
    };
  }, []);
  return { state, setState, deadline };
}

/**
 * Retains the provider's cooldown across place form steps, reopening and
 * language changes. The caller keys this provider by the local search scope.
 * Search input, attempts and results remain in the keyed address field.
 */
export function AddressSearchCooldownProvider({
  children,
  scopeKey,
}: Readonly<Props>): ReactNode {
  const { state, setState, deadline } = useCooldownDeadline(scopeKey);
  const start = useCallback(
    (seconds: number) => {
      clearTimeout(deadline.current.timer);
      const retryAt = performance.now() + seconds * 1000;
      deadline.current.retryAt = retryAt;
      _recordDeadline({ scopeKey, retryAt });
      setState("waiting");
      _scheduleCooldown({
        deadline: deadline.current,
        onEnd: () => {
          setState("ready");
        },
      });
    },
    [deadline, scopeKey, setState],
  );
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
