import { Stack } from "@mantine/core";
import { DesktopPartAlert } from "./DesktopPartAlert";
import { isPartRetryable } from "./hostEventReconciler";
import type {
  HostParts,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { PartRetryUiState } from "./desktopErrorClassification";
import type { ReactNode } from "react";

type Props = {
  snapshot: HostSnapshot;
  partRetryStates?: Partial<Record<Part, PartRetryUiState>>;
  retryingParts: Partial<Record<Part, boolean>>;
  onRetryPart: (part: Part) => void;
};

const PARTS_ORDER: readonly Part[] = ["session", "database", "query"];

function _getFailedParts(parts: HostParts): Part[] {
  return PARTS_ORDER.filter((part) => {
    return parts[part] === "failed";
  });
}

/**
 * Lists one recovery alert per failed native subsystem, or renders nothing
 * when every subsystem is healthy. Rendered by `DesktopStart`.
 */
export function DesktopFailedPartsList({
  snapshot,
  partRetryStates,
  retryingParts,
  onRetryPart,
}: Props): ReactNode {
  const failedParts = _getFailedParts(snapshot.parts);
  if (failedParts.length === 0) {
    return null;
  }

  return (
    <Stack gap="sm">
      {failedParts.map((part) => {
        const retryState = partRetryStates?.[part];
        const canRetry = isPartRetryable({ snapshot, part, retryState });
        return (
          <DesktopPartAlert
            key={part}
            part={part}
            canRetry={canRetry}
            hasFailedRetryAttempt={Boolean(retryState?.hasFailedAttempt)}
            isRetrying={Boolean(retryingParts[part])}
            onRetry={onRetryPart}
          />
        );
      })}
    </Stack>
  );
}
