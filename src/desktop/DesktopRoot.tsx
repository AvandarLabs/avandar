import { AvandarI18nProvider } from "@/i18n/AvandarI18nProvider";
import { DesktopStart } from "./DesktopStart";
import { DesktopThemeProvider } from "./DesktopThemeProvider";
import type { DesktopDiagnosticCode } from "./hostEventReconciler";
import type { HostSnapshot, Part } from "$/platform/ipc/contracts/HostContracts";
import type { ReactNode } from "react";

type Props = {
  snapshot: HostSnapshot;
  retry: (part: Part) => Promise<void>;
  partErrorCodes?: Partial<Record<Part, DesktopDiagnosticCode>>;
};

/**
 * Wraps `DesktopStart` with `AvandarI18nProvider` and `DesktopThemeProvider`.
 *
 * Dynamically imported by `startDesktop` only after the initial host snapshot
 * passes contract validation.
 */
export function DesktopRoot({
  snapshot,
  retry,
  partErrorCodes,
}: Props): ReactNode {
  return (
    <AvandarI18nProvider>
      <DesktopThemeProvider>
        <DesktopStart
          snapshot={snapshot}
          retry={retry}
          partErrorCodes={partErrorCodes}
        />
      </DesktopThemeProvider>
    </AvandarI18nProvider>
  );
}
