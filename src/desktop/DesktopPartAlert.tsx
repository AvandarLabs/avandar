import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { DesktopAlertCard } from "./DesktopAlertCard";
import type { Part } from "$/platform/ipc/contracts/HostContracts";
import type { MessageDescriptor } from "@lingui/core";
import type { ReactNode } from "react";

type PartFailureCopy = {
  title: MessageDescriptor;
  retryableDescription: MessageDescriptor;
  retryAttemptFailedDescription: MessageDescriptor;
  manualDescription: MessageDescriptor;
};

type Props = {
  part: Part;
  canRetry: boolean;
  hasFailedRetryAttempt?: boolean;
  isRetrying: boolean;
  onRetry: (part: Part) => void;
};

const PART_FAILURE_COPY: Record<Part, PartFailureCopy> = {
  session: {
    title: msg`Could not start your account session`,
    retryableDescription: msg`You cannot sign in right now because your account session hit a temporary startup problem. Select Retry to try starting it again.`,
    retryAttemptFailedDescription: msg`Your account session still could not start on the last attempt. Select Retry again in a moment, or restart Avandar if this keeps happening.`,
    manualDescription: msg`You cannot sign in right now, and retrying will not fix this automatically. Check your computer's keychain or credential permissions, then restart Avandar. If this keeps happening, contact support.`,
  },
  database: {
    title: msg`Could not open local storage`,
    retryableDescription: msg`You cannot open or save local workspace data right now because local storage hit a temporary startup problem. Select Retry to try opening it again.`,
    retryAttemptFailedDescription: msg`Local storage still could not open on the last attempt. Select Retry again in a moment, or restart Avandar if this keeps happening.`,
    manualDescription: msg`You cannot open or save local workspace data right now, and retrying will not fix this automatically. Check that Avandar has permission to use its app data folder and that disk space is available, then restart Avandar. If this keeps happening, contact support.`,
  },
  query: {
    title: msg`Could not start local queries`,
    retryableDescription: msg`You cannot run local queries or analyze local data right now because the local query engine hit a temporary startup problem. Select Retry to try starting it again.`,
    retryAttemptFailedDescription: msg`The local query engine still could not start on the last attempt. Select Retry again in a moment, or restart Avandar if this keeps happening.`,
    manualDescription: msg`You cannot run local queries or analyze local data right now, and retrying will not fix this automatically. Close other apps using heavy memory and restart Avandar. If this keeps happening, reinstall Avandar Desktop or contact support.`,
  },
};

function _getPartFailureDescription(options: {
  copy: PartFailureCopy;
  canRetry: boolean;
  hasFailedRetryAttempt: boolean;
}): MessageDescriptor {
  if (!options.canRetry) {
    return options.copy.manualDescription;
  }
  return options.hasFailedRetryAttempt
    ? options.copy.retryAttemptFailedDescription
    : options.copy.retryableDescription;
}

/**
 * Displays an independent recovery alert for one failed native desktop part,
 * offering a scoped Retry button only for temporary failures and manual next
 * steps when retrying cannot help.
 *
 * Rendered by `DesktopFailedPartsList` once per failing subsystem.
 */
export function DesktopPartAlert({
  part,
  canRetry,
  hasFailedRetryAttempt = false,
  isRetrying,
  onRetry,
}: Props): ReactNode {
  const { i18n } = useLingui();
  const copy = PART_FAILURE_COPY[part];
  const description = _getPartFailureDescription({
    copy,
    canRetry,
    hasFailedRetryAttempt,
  });
  const onRetryClick = () => {
    onRetry(part);
  };

  return (
    <DesktopAlertCard
      title={i18n._(copy.title)}
      description={i18n._(description)}
      isRetrying={isRetrying}
      onRetry={canRetry ? onRetryClick : undefined}
    />
  );
}
