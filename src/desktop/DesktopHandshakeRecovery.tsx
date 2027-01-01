import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { DesktopAlertCard } from "./DesktopAlertCard";
import { DesktopShellLayout } from "./DesktopShellLayout/DesktopShellLayout";
import type { DesktopHandshakeFailureReason } from "./DesktopErrorClassification";
import type { MessageDescriptor } from "@lingui/core";
import type { ReactNode } from "react";

type HandshakeFailureCopy = {
  title: MessageDescriptor;
  description: MessageDescriptor;
};

type Props = {
  failureReason: DesktopHandshakeFailureReason;
  canRetry: boolean;
  onRetry?: () => Promise<void>;
};

const HANDSHAKE_FAILURE_COPY: Record<
  DesktopHandshakeFailureReason,
  HandshakeFailureCopy
> = {
  unavailable: {
    title: msg`Could not connect to Avandar Desktop`,
    description: msg`Avandar could not reach its local desktop services. Select Retry to try connecting again.`,
  },
  temporary: {
    title: msg`Could not connect to Avandar Desktop`,
    description: msg`Avandar could not finish starting its local desktop services because of a temporary startup problem. Select Retry to try connecting again.`,
  },
  invalid_snapshot: {
    title: msg`Could not start Avandar Desktop`,
    description: msg`Avandar received an unexpected startup response from the desktop app, so retrying will not fix this automatically. Restart Avandar. If this keeps happening, reinstall Avandar Desktop or contact support.`,
  },
  unauthorized: {
    title: msg`Could not open Avandar Desktop in this window`,
    description: msg`This window is not allowed to connect to local desktop services, so retrying will not fix this. Close this window and reopen Avandar Desktop from your Applications folder or Start menu. If this keeps happening, reinstall Avandar Desktop or contact support.`,
  },
  manual: {
    title: msg`Could not start Avandar Desktop`,
    description: msg`Avandar could not start its local desktop services, and retrying will not fix this automatically. Restart Avandar. If this keeps happening, reinstall Avandar Desktop or contact support.`,
  },
};

/**
 * Renders the local recovery surface when the initial desktop host handshake
 * fails, offering a local Retry only for temporary failures and manual next
 * steps otherwise without importing `DesktopStart` or web auth.
 *
 * Dynamically imported by `startDesktop` inside `DesktopAppFrame` only on
 * handshake failure.
 */
export function DesktopHandshakeRecovery({
  failureReason,
  canRetry,
  onRetry,
}: Props): ReactNode {
  const { i18n } = useLingui();
  const [isRetrying, setIsRetrying] = useState(false);
  const copy = HANDSHAKE_FAILURE_COPY[failureReason];

  const onRetryClick = () => {
    if (isRetrying || !onRetry) {
      return;
    }
    setIsRetrying(true);
    void Promise.resolve()
      .then(() => {
        return onRetry();
      })
      .catch(() => {
        return undefined;
      })
      .finally(() => {
        setIsRetrying(false);
      });
  };

  return (
    <DesktopShellLayout>
      <DesktopAlertCard
        title={i18n._(copy.title)}
        description={i18n._(copy.description)}
        isRetrying={isRetrying}
        onRetry={canRetry && onRetry ? onRetryClick : undefined}
      />
    </DesktopShellLayout>
  );
}
