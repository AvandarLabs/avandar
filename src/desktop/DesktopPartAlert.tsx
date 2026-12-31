import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { DesktopAlertCard } from "./DesktopAlertCard";
import { getDesktopPartErrorCopyFromCode } from "./getDesktopPartErrorCopyFromCode";
import type {
  HostErrorCode,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { DesktopPartErrorCopy } from "./getDesktopPartErrorCopyFromCode";
import type { MessageDescriptor } from "@lingui/core";
import type { ReactNode } from "react";

type PartFailureCopy = {
  title: MessageDescriptor;
  unconfirmedTitle: MessageDescriptor;
  retryableDescription: MessageDescriptor;
  retryAttemptFailedDescription: MessageDescriptor;
  unconfirmedDescription: MessageDescriptor;
  manualDescription: MessageDescriptor;
};

type Props = {
  part: Part;
  errorCode?: HostErrorCode;
  canRetry: boolean;
  hasFailedRetryAttempt?: boolean;
  isStatusUnconfirmed?: boolean;
  isPartStarting?: boolean;
  isRetrying: boolean;
  onRetry: (part: Part) => void;
  onRefreshStatus?: (part: Part) => void;
};

const PART_FAILURE_COPY: Record<Part, PartFailureCopy> = {
  session: {
    title: msg`Could not start your account session`,
    unconfirmedTitle: msg`Account session status is unconfirmed`,
    retryableDescription: msg`You cannot sign in right now because your account session hit a temporary startup problem. Select Retry to try starting it again.`,
    retryAttemptFailedDescription: msg`Your account session still could not start on the last attempt. Select Retry again in a moment, or restart Avandar if this keeps happening.`,
    unconfirmedDescription: msg`Avandar retried starting your account session, but could not confirm whether it started. Select Check status to check again without starting another attempt, or restart Avandar if this keeps happening.`,
    manualDescription: msg`You cannot sign in right now, and retrying will not fix this automatically. Check your computer's keychain or credential permissions, then restart Avandar. If this keeps happening, contact support.`,
  },
  database: {
    title: msg`Could not open local storage`,
    unconfirmedTitle: msg`Local storage status is unconfirmed`,
    retryableDescription: msg`You cannot open or save local workspace data right now because local storage hit a temporary startup problem. Select Retry to try opening it again.`,
    retryAttemptFailedDescription: msg`Local storage still could not open on the last attempt. Select Retry again in a moment, or restart Avandar if this keeps happening.`,
    unconfirmedDescription: msg`Avandar retried opening local storage, but could not confirm whether it opened. Select Check status to check again without starting another attempt, or restart Avandar if this keeps happening.`,
    manualDescription: msg`You cannot open or save local workspace data right now, and retrying will not fix this automatically. Check that Avandar has permission to use its app data folder and that disk space is available, then restart Avandar. If this keeps happening, contact support.`,
  },
  query: {
    title: msg`Could not start local queries`,
    unconfirmedTitle: msg`Local query status is unconfirmed`,
    retryableDescription: msg`You cannot run local queries or analyze local data right now because the local query engine hit a temporary startup problem. Select Retry to try starting it again.`,
    retryAttemptFailedDescription: msg`The local query engine still could not start on the last attempt. Select Retry again in a moment, or restart Avandar if this keeps happening.`,
    unconfirmedDescription: msg`Avandar retried starting the local query engine, but could not confirm whether it started. Select Check status to check again without starting another attempt, or restart Avandar if this keeps happening.`,
    manualDescription: msg`You cannot run local queries or analyze local data right now, and retrying will not fix this automatically. Close other apps using heavy memory and restart Avandar. If this keeps happening, reinstall Avandar Desktop or contact support.`,
  },
};

type GetPartFailureDescriptionOptions = {
  copy: PartFailureCopy;
  errorCopy?: DesktopPartErrorCopy;
  canRetry: boolean;
  hasFailedRetryAttempt: boolean;
  isStatusUnconfirmed: boolean;
};

function _getPartFailureDescription(
  options: GetPartFailureDescriptionOptions,
): MessageDescriptor {
  if (options.isStatusUnconfirmed) {
    return options.copy.unconfirmedDescription;
  }
  if (options.errorCopy) {
    const { retryable, manual } = options.errorCopy;
    return options.canRetry && retryable ? retryable : manual;
  }
  if (!options.canRetry) {
    return options.copy.manualDescription;
  }
  return options.hasFailedRetryAttempt
    ? options.copy.retryAttemptFailedDescription
    : options.copy.retryableDescription;
}

type GetPartAlertActionOptions = Pick<
  Props,
  "part" | "canRetry" | "onRetry" | "onRefreshStatus"
> & { isStatusUnconfirmed: boolean };

/** Picks what the alert button does, or nothing when the alert has none. */
function _getPartAlertAction({
  part,
  canRetry,
  onRetry,
  onRefreshStatus,
  isStatusUnconfirmed,
}: GetPartAlertActionOptions): (() => void) | undefined {
  if (isStatusUnconfirmed) {
    return onRefreshStatus
      ? () => {
          onRefreshStatus(part);
        }
      : undefined;
  }
  return canRetry
    ? () => {
        onRetry(part);
      }
    : undefined;
}

/** Whether steps a person may already have tried need a follow-up note. */
function _hasFailedRetryNote(
  options: Omit<GetPartFailureDescriptionOptions, "copy">,
): boolean {
  return (
    options.errorCopy !== undefined &&
    options.canRetry &&
    options.hasFailedRetryAttempt &&
    !options.isStatusUnconfirmed
  );
}

type GetPartAlertContentOptions = Pick<Props, "part" | "errorCode"> & {
  isRetryAllowed: boolean;
  hasFailedRetryAttempt: boolean;
  isStatusUnconfirmed: boolean;
  isPartStarting: boolean;
};

/** Picks what the alert says and whether its part can be retried. */
function _getPartAlertContent({
  part,
  errorCode,
  isRetryAllowed,
  hasFailedRetryAttempt,
  isStatusUnconfirmed,
  isPartStarting,
}: GetPartAlertContentOptions) {
  const copy = PART_FAILURE_COPY[part];
  const errorCopy = errorCode
    ? getDesktopPartErrorCopyFromCode({ code: errorCode, part })
    : undefined;
  const canRetry =
    isRetryAllowed && (!errorCopy || errorCopy.retryable !== undefined);
  const title =
    isStatusUnconfirmed && isPartStarting ? copy.unconfirmedTitle : copy.title;
  const description = _getPartFailureDescription({
    copy,
    errorCopy,
    canRetry,
    hasFailedRetryAttempt,
    isStatusUnconfirmed,
  });
  const hasFailedRetryNote = _hasFailedRetryNote({
    errorCopy,
    canRetry,
    hasFailedRetryAttempt,
    isStatusUnconfirmed,
  });
  return { canRetry, title, description, hasFailedRetryNote };
}

/**
 * Displays an independent recovery alert for one failed native desktop part,
 * explaining the cause that its error code names, also after a failed retry. It
 * offers a scoped Retry button for temporary failures, Check status when a
 * retry outcome could not be confirmed, and manual next steps otherwise.
 *
 * Rendered by `DesktopFailedPartsList` once per failing subsystem.
 */
export function DesktopPartAlert({
  part,
  errorCode,
  canRetry: isRetryAllowed,
  hasFailedRetryAttempt = false,
  isStatusUnconfirmed = false,
  isPartStarting = false,
  isRetrying,
  onRetry,
  onRefreshStatus,
}: Props): ReactNode {
  const { i18n } = useLingui();
  const { canRetry, title, description, hasFailedRetryNote } =
    _getPartAlertContent({
      part,
      errorCode,
      isRetryAllowed,
      hasFailedRetryAttempt,
      isStatusUnconfirmed,
      isPartStarting,
    });
  const onAction = _getPartAlertAction({
    part,
    canRetry,
    isStatusUnconfirmed,
    onRetry,
    onRefreshStatus,
  });

  return (
    <DesktopAlertCard
      title={i18n._(title)}
      description={i18n._(description)}
      // Follows a cause and its steps, which a person may already have tried.
      note={
        hasFailedRetryNote
          ? i18n._(
              msg`The last try did not work. If it fails again after these steps, restart your computer. If that does not help, contact support.`,
            )
          : undefined
      }
      actionLabel={isStatusUnconfirmed ? i18n._(msg`Check status`) : undefined}
      isRetrying={isRetrying}
      onRetry={onAction}
    />
  );
}
