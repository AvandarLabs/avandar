import { Stack } from "@mantine/core";
import { PARTS } from "$/platform/ipc/contracts/HostContracts";
import { DesktopPartAlert } from "./DesktopPartAlert";
import { HostEventReconciler } from "./HostEventReconciler";
import type {
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { PartRetryUiState } from "./DesktopErrorClassification";
import type { ReactNode } from "react";

type Props = {
  snapshot: HostSnapshot;
  partRetryStates?: Partial<Record<Part, PartRetryUiState>>;
  retryingParts: Partial<Record<Part, boolean>>;
  onRetryPart: (part: Part) => void;
  onRefreshPartStatus?: (part: Part) => void;
};

/**
 * Lists recovery alerts for failed or unconfirmed native subsystems.
 * Rendered by `DesktopStart` to offer retry and explicit status checks.
 */
export function DesktopFailedPartsList({
  snapshot,
  partRetryStates,
  retryingParts,
  onRetryPart,
  onRefreshPartStatus,
}: Props): ReactNode {
  const partsNeedingRecovery = PARTS.filter((part) => {
    return (
      snapshot.parts[part] === "failed" ||
      partRetryStates?.[part]?.isStatusUnconfirmed === true
    );
  });
  if (partsNeedingRecovery.length === 0) {
    return null;
  }

  return (
    <Stack gap="sm">
      {partsNeedingRecovery.map((part) => {
        const retryState = partRetryStates?.[part];
        const isStatusUnconfirmed = Boolean(retryState?.isStatusUnconfirmed);
        const canRetry = HostEventReconciler.isPartRetryable({
          snapshot,
          part,
          retryState,
        });
        return (
          <DesktopPartAlert
            key={part}
            part={part}
            errorCode={snapshot.partErrors?.[part]?.code}
            canRetry={canRetry}
            hasFailedRetryAttempt={Boolean(retryState?.hasFailedAttempt)}
            isStatusUnconfirmed={isStatusUnconfirmed}
            isPartStarting={snapshot.parts[part] === "starting"}
            isRetrying={Boolean(retryingParts[part])}
            onRetry={onRetryPart}
            onRefreshStatus={onRefreshPartStatus}
          />
        );
      })}
    </Stack>
  );
}
