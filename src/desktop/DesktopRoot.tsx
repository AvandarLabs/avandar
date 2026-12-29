import { DesktopStart } from "./DesktopStart";
import type { DesktopDiagnosticCode } from "./hostEventReconciler";
import type { HostSnapshot, Part } from "$/platform/ipc/contracts/HostContracts";
import type { ReactNode } from "react";

type Props = {
  snapshot: HostSnapshot;
  retry: (part: Part) => Promise<void>;
  partErrorCodes?: Partial<Record<Part, DesktopDiagnosticCode>>;
};

/**
 * Thin wrapper around `DesktopStart` dynamically imported by `startDesktop`
 * only after the initial host snapshot passes contract validation.
 */
export function DesktopRoot({
  snapshot,
  retry,
  partErrorCodes,
}: Props): ReactNode {
  return (
    <DesktopStart
      snapshot={snapshot}
      retry={retry}
      partErrorCodes={partErrorCodes}
    />
  );
}
