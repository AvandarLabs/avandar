import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import { subscribeDesktopAboutEvents } from "./desktopAboutEvents";
import { DesktopAboutNotice } from "./DesktopAboutNotice";
import { DesktopCloseDialog } from "./DesktopCloseDialog";
import { recordDesktopMenuDiagnostic } from "./desktopDiagnostics";
import { getMenuSyncFailureFromError } from "./desktopErrorClassification";
import { DesktopFailedPartsList } from "./DesktopFailedPartsList";
import { DesktopShellLayout } from "./DesktopShellLayout";
import { DesktopSignedOutAction } from "./DesktopSignedOutAction";
import { DesktopStatusList } from "./DesktopStatusList";
import { windowMenu } from "./windowMenu";
import type {
  HostClosePayload,
  HostCloseReplyRequest,
  HostSnapshot,
  MenuLabels,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { PartRetryUiState } from "./desktopErrorClassification";
import type { ReactNode } from "react";

type Props = {
  snapshot: HostSnapshot;
  retry: (part: Part) => Promise<void>;
  onRefreshPartStatus?: (part: Part) => Promise<void>;
  partRetryStates?: Partial<Record<Part, PartRetryUiState>>;
  pendingClose?: HostClosePayload;
  hasCloseReplyError?: boolean;
  onReplyClose?: (options: HostCloseReplyRequest) => Promise<void>;
  syncMenu?: (labels: MenuLabels) => Promise<void>;
};

type RetryingPartsMap = Partial<Record<Part, boolean>>;

type MenuSyncAttemptOptions = {
  syncMenu: (labels: MenuLabels) => Promise<void>;
  labels: MenuLabels;
  menuKey: string;
  attempt: number;
  refs: {
    isMountedRef: { current: boolean };
    activeKeyRef: { current: string | undefined };
    retryTimerRef: { current: ReturnType<typeof setTimeout> | undefined };
  };
};

const MAX_MENU_SYNC_RETRIES = 2;
const MENU_SYNC_RETRY_BACKOFF_MS = 25;

const START_LEAD = (
  <Trans>
    Sign in to open your workspaces, or check local desktop readiness below.
  </Trans>
);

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

function _clearMenuSyncRetryTimer(retryTimerRef: {
  current: ReturnType<typeof setTimeout> | undefined;
}): void {
  if (retryTimerRef.current !== undefined) {
    clearTimeout(retryTimerRef.current);
    retryTimerRef.current = undefined;
  }
}

function _runMenuSyncAttempt(options: MenuSyncAttemptOptions): void {
  const { syncMenu, labels, menuKey, attempt, refs } = options;
  void Promise.resolve()
    .then(() => {
      return syncMenu(labels);
    })
    .catch((error: unknown) => {
      if (
        !refs.isMountedRef.current ||
        refs.activeKeyRef.current !== menuKey
      ) {
        return undefined;
      }
      const failure = getMenuSyncFailureFromError(error);
      recordDesktopMenuDiagnostic(failure);
      if (!failure.retryable || attempt >= MAX_MENU_SYNC_RETRIES) {
        return undefined;
      }
      _clearMenuSyncRetryTimer(refs.retryTimerRef);
      refs.retryTimerRef.current = setTimeout(() => {
        refs.retryTimerRef.current = undefined;
        if (
          !refs.isMountedRef.current ||
          refs.activeKeyRef.current !== menuKey
        ) {
          return;
        }
        _runMenuSyncAttempt({
          syncMenu,
          labels,
          menuKey,
          attempt: attempt + 1,
          refs,
        });
      }, MENU_SYNC_RETRY_BACKOFF_MS * (attempt + 1));
      return undefined;
    });
}

function useMenuSync(syncMenu: Props["syncMenu"]): void {
  const { i18n } = useLingui();
  const isMountedRef = useRef(false);
  const activeKeyRef = useRef<string | undefined>(undefined);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      _clearMenuSyncRetryTimer(retryTimerRef);
    };
  }, []);

  useEffect(() => {
    if (!syncMenu) {
      _clearMenuSyncRetryTimer(retryTimerRef);
      activeKeyRef.current = undefined;
      return;
    }
    const labels = windowMenu(i18n);
    const menuKey = JSON.stringify(labels);
    if (activeKeyRef.current === menuKey) {
      return;
    }
    _clearMenuSyncRetryTimer(retryTimerRef);
    activeKeyRef.current = menuKey;
    _runMenuSyncAttempt({
      syncMenu,
      labels,
      menuKey,
      attempt: 0,
      refs: { isMountedRef, activeKeyRef, retryTimerRef },
    });
  }, [i18n, i18n.locale, syncMenu]);
}

function useAboutNotice(): {
  isAboutOpen: boolean;
  onDismissAbout: () => void;
} {
  const [isAboutOpen, setIsAboutOpen] = useState(false);

  useEffect(() => {
    return subscribeDesktopAboutEvents(() => {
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
  submittingCloseId: number | undefined;
  onStay: () => void;
  onConfirmClose: () => void;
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

  const onConfirmClose = () => {
    onSendCloseReply(true);
  };

  return { submittingCloseId, onStay, onConfirmClose };
}

/**
 * Renders the local desktop start surface from a validated `HostSnapshot`,
 * syncing translated native menus, surfacing pre-mount About events, handling
 * close confirmation prompts, and exposing signed-out and per-part recovery UI.
 *
 * Rendered by `DesktopRoot` once the initial desktop handshake succeeds.
 */
export function DesktopStart({
  snapshot,
  retry,
  onRefreshPartStatus,
  partRetryStates,
  pendingClose,
  hasCloseReplyError = false,
  onReplyClose,
  syncMenu,
}: Props): ReactNode {
  useMenuSync(syncMenu);
  const { isAboutOpen, onDismissAbout } = useAboutNotice();
  const {
    retryingParts,
    onRetryPart,
    onRefreshPartStatus: onRefreshStatus,
  } = usePartRetry({ retry, onRefreshPartStatus });
  const { submittingCloseId, onStay, onConfirmClose } = useCloseReply({
    pendingClose,
    onReplyClose,
  });

  const closeOverlay = pendingClose ? (
    <DesktopCloseDialog
      request={pendingClose}
      isSubmitting={submittingCloseId === pendingClose.id}
      hasReplyError={hasCloseReplyError}
      onStay={onStay}
      onConfirm={onConfirmClose}
    />
  ) : undefined;

  return (
    <DesktopShellLayout
      lead={START_LEAD}
      overlay={closeOverlay}
      isInert={Boolean(pendingClose)}
    >
      {isAboutOpen ? <DesktopAboutNotice onDismiss={onDismissAbout} /> : null}
      {snapshot.parts.session !== "ready" ? <DesktopSignedOutAction /> : null}
      <DesktopFailedPartsList
        snapshot={snapshot}
        partRetryStates={partRetryStates}
        retryingParts={retryingParts}
        onRetryPart={onRetryPart}
        onRefreshPartStatus={onRefreshStatus}
      />
      <DesktopStatusList parts={snapshot.parts} />
    </DesktopShellLayout>
  );
}
