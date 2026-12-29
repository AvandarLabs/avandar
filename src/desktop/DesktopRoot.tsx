import { DesktopStart } from "./DesktopStart";
import type { PartRetryUiState } from "./desktopErrorClassification";
import type {
  HostClosePayload,
  HostCloseReplyRequest,
  HostSnapshot,
  MenuLabels,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { ReactNode } from "react";

type Props = {
  snapshot: HostSnapshot;
  retry: (part: Part) => Promise<void>;
  partRetryStates?: Partial<Record<Part, PartRetryUiState>>;
  pendingClose?: HostClosePayload;
  hasCloseReplyError?: boolean;
  onReplyClose?: (options: HostCloseReplyRequest) => Promise<void>;
  syncMenu?: (labels: MenuLabels) => Promise<void>;
};

/**
 * Thin wrapper around `DesktopStart` dynamically imported by `startDesktop`
 * only after the initial host snapshot passes contract validation.
 */
export function DesktopRoot({
  snapshot,
  retry,
  partRetryStates,
  pendingClose,
  hasCloseReplyError,
  onReplyClose,
  syncMenu,
}: Props): ReactNode {
  return (
    <DesktopStart
      snapshot={snapshot}
      retry={retry}
      partRetryStates={partRetryStates}
      pendingClose={pendingClose}
      hasCloseReplyError={hasCloseReplyError}
      onReplyClose={onReplyClose}
      syncMenu={syncMenu}
    />
  );
}
