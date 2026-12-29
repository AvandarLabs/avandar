import { DesktopStart } from "./DesktopStart";
import type { DesktopDiagnosticCode } from "./hostEventReconciler";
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
  partErrorCodes?: Partial<Record<Part, DesktopDiagnosticCode>>;
  pendingClose?: HostClosePayload;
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
  partErrorCodes,
  pendingClose,
  onReplyClose,
  syncMenu,
}: Props): ReactNode {
  return (
    <DesktopStart
      snapshot={snapshot}
      retry={retry}
      partErrorCodes={partErrorCodes}
      pendingClose={pendingClose}
      onReplyClose={onReplyClose}
      syncMenu={syncMenu}
    />
  );
}
