import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { AvandarI18nProvider } from "@/i18n/AvandarI18nProvider";
import { DesktopAlertCard } from "./DesktopAlertCard";
import { DesktopShellLayout } from "./DesktopShellLayout";
import { DesktopThemeProvider } from "./DesktopThemeProvider";
import type { DesktopDiagnosticCode } from "./hostEventReconciler";
import type { ReactNode } from "react";

type Props = {
  diagnosticCode: DesktopDiagnosticCode;
  onRetry: () => Promise<void>;
};

/**
 * Renders the local recovery surface when the initial desktop host handshake
 * fails, allowing a local retry without importing `DesktopStart` or web auth.
 *
 * Dynamically imported by `startDesktop` only on handshake failure.
 */
export function DesktopHandshakeRecovery({
  diagnosticCode,
  onRetry,
}: Props): ReactNode {
  const [isRetrying, setIsRetrying] = useState(false);

  const onRetryClick = () => {
    setIsRetrying(true);
    void onRetry().finally(() => {
      setIsRetrying(false);
    });
  };

  return (
    <AvandarI18nProvider>
      <DesktopThemeProvider>
        <DesktopShellLayout>
          <DesktopAlertCard
            title={<Trans>Desktop services could not be reached</Trans>}
            description={
              <Trans>
                Avandar could not finish starting local desktop services. Retry
                to connect again.
              </Trans>
            }
            diagnosticCode={diagnosticCode}
            isRetrying={isRetrying}
            onRetry={onRetryClick}
          />
        </DesktopShellLayout>
      </DesktopThemeProvider>
    </AvandarI18nProvider>
  );
}
