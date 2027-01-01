import { useEffect, useRef, useState } from "react";
import { DesktopAboutEvents } from "./DesktopAboutEvents";
import { DesktopAboutNotice } from "./DesktopAboutNotice/DesktopAboutNotice";
import { DesktopAccountSection } from "./DesktopAccountSection";
import { DesktopCloseDialog } from "./DesktopCloseDialog/DesktopCloseDialog";
import { DesktopFailedPartsList } from "./DesktopFailedPartsList";
import { DesktopShellLayout } from "./DesktopShellLayout/DesktopShellLayout";
import { DesktopStartLead } from "./DesktopStartLead";
import { DesktopStatusList } from "./DesktopStatusList/DesktopStatusList";
import type {
  HostClosePayload,
  HostCloseReplyRequest,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { PartRetryUiState } from "./DesktopErrorClassification";
import type { DesktopAccountState } from "./desktopSession.types";
import type { ReactNode } from "react";

type Props = {
  snapshot: HostSnapshot;
  retry: (part: Part) => Promise<void>;
  onRefreshPartStatus?: (part: Part) => Promise<void>;
  partRetryStates?: Partial<Record<Part, PartRetryUiState>>;
  account?: DesktopAccountState;
  onSignOut?: () => Promise<void>;
  onStartLogin?: () => Promise<void>;
  onCancelLogin?: (loginId: string) => Promise<void>;
  onRefreshAccount?: () => Promise<void>;
  pendingClose?: HostClosePayload;
  hasCloseReplyError?: boolean;
  onReplyClose?: (options: HostCloseReplyRequest) => Promise<void>;
};

type RetryingPartsMap = Partial<Record<Part, boolean>>;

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

function _runSettledCloseReply(options: {
  onReplyClose: (reply: HostCloseReplyRequest) => Promise<void>;
  reply: HostCloseReplyRequest;
  onDone: () => void;
}): void {
  void Promise.resolve()
    .then(() => {
      return options.onReplyClose(options.reply);
    })
    .catch(() => {
      return undefined;
    })
    .finally(options.onDone);
}

function useAboutNotice(): {
  isAboutOpen: boolean;
  onDismissAbout: () => void;
} {
  const [isAboutOpen, setIsAboutOpen] = useState(false);

  useEffect(function subscribeAboutNoticeEvents() {
    return DesktopAboutEvents.subscribe(() => {
      setIsAboutOpen(true);
    });
  }, []);

  const onDismissAbout = () => {
    setIsAboutOpen(false);
  };

  return { isAboutOpen, onDismissAbout };
}

function usePartRetry(options: {
  retry: Props["retry"];
  onRefreshPartStatus?: Props["onRefreshPartStatus"];
}): {
  retryingParts: RetryingPartsMap;
  onRetryPart: (part: Part) => void;
  onRefreshPartStatus?: (part: Part) => void;
} {
  const { retry, onRefreshPartStatus: refreshPartStatus } = options;
  const [retryingParts, setRetryingParts] = useState<RetryingPartsMap>({});
  const retryingPartsRef = useRef<Set<Part>>(new Set());

  const runPartAction = (params: {
    part: Part;
    action: (target: Part) => Promise<void>;
  }) => {
    const { part, action } = params;
    if (retryingPartsRef.current.has(part)) {
      return;
    }
    retryingPartsRef.current.add(part);
    setRetryingParts((current) => {
      return _withPartRetrying({ current, part, isRetrying: true });
    });
    const onDone = () => {
      retryingPartsRef.current.delete(part);
      setRetryingParts((current) => {
        return _withPartRetrying({ current, part, isRetrying: false });
      });
    };
    _runSettledRetry({ retry: action, part, onDone });
  };

  const onRetryPart = (part: Part) => {
    runPartAction({ part, action: retry });
  };

  const onRefreshPartStatus = refreshPartStatus
    ? (part: Part) => {
        runPartAction({ part, action: refreshPartStatus });
      }
    : undefined;

  return { retryingParts, onRetryPart, onRefreshPartStatus };
}

function useCloseReply({
  pendingClose,
  onReplyClose,
}: Pick<Props, "pendingClose" | "onReplyClose">): {
  isSubmitting: boolean;
  onStay: () => void;
  onConfirm: () => void;
} {
  const [submittingCloseId, setSubmittingCloseId] = useState<
    number | undefined
  >(undefined);

  const onSendCloseReply = (allow: boolean) => {
    if (
      !pendingClose ||
      !onReplyClose ||
      submittingCloseId === pendingClose.id
    ) {
      return;
    }
    const closeId = pendingClose.id;
    setSubmittingCloseId(closeId);
    _runSettledCloseReply({
      onReplyClose,
      reply: { id: closeId, allow },
      onDone: () => {
        setSubmittingCloseId((current) => {
          return current === closeId ? undefined : current;
        });
      },
    });
  };

  const onStay = () => {
    onSendCloseReply(false);
  };

  const onConfirm = () => {
    onSendCloseReply(true);
  };

  const isSubmitting =
    pendingClose !== undefined && submittingCloseId === pendingClose.id;
  return { isSubmitting, onStay, onConfirm };
}

/** The dialog of a close that waits for the person, if there is one. */
function useCloseOverlay({
  pendingClose,
  hasCloseReplyError = false,
  onReplyClose,
}: Pick<
  Props,
  "pendingClose" | "hasCloseReplyError" | "onReplyClose"
>): ReactNode {
  const closeReplyControls = useCloseReply({ pendingClose, onReplyClose });
  return pendingClose ? (
    <DesktopCloseDialog
      request={pendingClose}
      hasReplyError={hasCloseReplyError}
      {...closeReplyControls}
    />
  ) : undefined;
}

/**
 * Renders the local desktop start surface from a validated `HostSnapshot`,
 * showing who is signed in, surfacing pre-mount About events, handling close
 * confirmation prompts, and exposing per-part recovery UI.
 *
 * Rendered by `startDesktop` once the initial desktop handshake succeeds.
 */
export function DesktopStart({
  snapshot,
  retry,
  onRefreshPartStatus,
  partRetryStates,
  account,
  onSignOut,
  onStartLogin,
  onCancelLogin,
  onRefreshAccount,
  ...closeProps
}: Props): ReactNode {
  const { isAboutOpen, onDismissAbout } = useAboutNotice();
  const partRetryControls = usePartRetry({ retry, onRefreshPartStatus });
  const closeOverlay = useCloseOverlay(closeProps);

  return (
    <DesktopShellLayout
      lead={<DesktopStartLead account={account} snapshot={snapshot} />}
      overlay={closeOverlay}
      isInert={Boolean(closeProps.pendingClose)}
    >
      {isAboutOpen ? <DesktopAboutNotice onDismiss={onDismissAbout} /> : null}
      <DesktopAccountSection
        account={account}
        snapshot={snapshot}
        sessionRetryState={partRetryStates?.session}
        onSignOut={onSignOut}
        onStartLogin={onStartLogin}
        onCancelLogin={onCancelLogin}
        onRefreshAccount={onRefreshAccount}
      />
      <DesktopFailedPartsList
        snapshot={snapshot}
        partRetryStates={partRetryStates}
        {...partRetryControls}
      />
      <DesktopStatusList parts={snapshot.parts} />
    </DesktopShellLayout>
  );
}
