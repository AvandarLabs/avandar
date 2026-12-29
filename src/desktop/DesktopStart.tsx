import { Trans } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { useState } from "react";
import { DesktopPartAlert } from "./DesktopPartAlert";
import { DesktopShellLayout } from "./DesktopShellLayout";
import { DesktopSignedOutAction } from "./DesktopSignedOutAction";
import { DesktopStatusList } from "./DesktopStatusList";
import type { DesktopDiagnosticCode } from "./hostEventReconciler";
import type {
  HostParts,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { ReactNode } from "react";

type Props = {
  snapshot: HostSnapshot;
  retry: (part: Part) => Promise<void>;
  partErrorCodes?: Partial<Record<Part, DesktopDiagnosticCode>>;
};

type RetryingPartsMap = Partial<Record<Part, boolean>>;

const PARTS_ORDER: readonly Part[] = ["session", "database", "query"];

function _getFailedParts(parts: HostParts): Part[] {
  return PARTS_ORDER.filter((part) => {
    return parts[part] === "failed";
  });
}

function _withPartRetrying(options: {
  current: RetryingPartsMap;
  part: Part;
  isRetrying: boolean;
}): RetryingPartsMap {
  return { ...options.current, [options.part]: options.isRetrying };
}

function _runSettledRetry(options: {
  retry: (part: Part) => Promise<void>;
  part: Part;
  onDone: () => void;
}): void {
  void Promise.resolve()
    .then(() => {
      return options.retry(options.part);
    })
    .catch(() => {
      return undefined;
    })
    .finally(options.onDone);
}

/**
 * Renders the local desktop start surface from a validated `HostSnapshot`,
 * exposing the signed-out browser action, per-part failure recovery alerts,
 * and local readiness status.
 *
 * Rendered by `DesktopRoot` once the initial desktop handshake succeeds.
 */
export function DesktopStart({
  snapshot,
  retry,
  partErrorCodes,
}: Props): ReactNode {
  const [retryingParts, setRetryingParts] = useState<RetryingPartsMap>({});
  const failedParts = _getFailedParts(snapshot.parts);
  const onRetryPart = (part: Part) => {
    setRetryingParts((current) => {
      return _withPartRetrying({ current, part, isRetrying: true });
    });
    const onDone = () => {
      setRetryingParts((current) => {
        return _withPartRetrying({ current, part, isRetrying: false });
      });
    };
    _runSettledRetry({ retry, part, onDone });
  };
  const lead = (
    <Trans>
      Sign in to open your workspaces, or check local desktop readiness below.
    </Trans>
  );

  return (
    <DesktopShellLayout lead={lead}>
      {snapshot.parts.session !== "ready" ? <DesktopSignedOutAction /> : null}
      {failedParts.length > 0 ? (
        <Stack gap="sm">
          {failedParts.map((part) => {
            return (
              <DesktopPartAlert
                key={part}
                part={part}
                diagnosticCode={partErrorCodes?.[part]}
                isRetrying={Boolean(retryingParts[part])}
                onRetry={onRetryPart}
              />
            );
          })}
        </Stack>
      ) : null}
      <DesktopStatusList parts={snapshot.parts} />
    </DesktopShellLayout>
  );
}
