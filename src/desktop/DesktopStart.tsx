import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { subscribeDesktopAboutEvents } from "./desktopAboutEvents";
import { DesktopCloseDialog } from "./DesktopCloseDialog";
import { DesktopPartAlert } from "./DesktopPartAlert";
import { DesktopShellLayout } from "./DesktopShellLayout";
import { DesktopSignedOutAction } from "./DesktopSignedOutAction";
import { DesktopStatusList } from "./DesktopStatusList";
import css from "./DesktopStart.module.css";
import { isPartRetryable } from "./hostEventReconciler";
import { windowMenu } from "./windowMenu";
import type { PartRetryUiState } from "./desktopErrorClassification";
import type {
  HostClosePayload,
  HostCloseReplyRequest,
  HostParts,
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

type RetryingPartsMap = Partial<Record<Part, boolean>>;

const PARTS_ORDER: readonly Part[] = ["session", "database", "query"];

function _getFailedParts(parts: HostParts): Part[] {
  return PARTS_ORDER.filter((part) => {
    return parts[part] === "failed";
  });
}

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
  partRetryStates,
  pendingClose,
  hasCloseReplyError = false,
  onReplyClose,
  syncMenu,
}: Props): ReactNode {
  const { i18n } = useLingui();
  const [retryingParts, setRetryingParts] = useState<RetryingPartsMap>({});
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [submittingCloseId, setSubmittingCloseId] = useState<
    number | undefined
  >(undefined);
  const lastSyncedMenuKeyRef = useRef<string | undefined>(undefined);
  const retryingPartsRef = useRef<Set<Part>>(new Set());
  const failedParts = _getFailedParts(snapshot.parts);

  useEffect(() => {
    if (!syncMenu) {
      return;
    }
    const labels = windowMenu(i18n);
    const menuKey = JSON.stringify(labels);
    if (lastSyncedMenuKeyRef.current === menuKey) {
      return;
    }
    lastSyncedMenuKeyRef.current = menuKey;
    void Promise.resolve()
      .then(() => {
        return syncMenu(labels);
      })
      .catch(() => {
        if (lastSyncedMenuKeyRef.current === menuKey) {
          lastSyncedMenuKeyRef.current = undefined;
        }
        return undefined;
      });
  }, [i18n, i18n.locale, syncMenu]);

  useEffect(() => {
    return subscribeDesktopAboutEvents(() => {
      setIsAboutOpen(true);
    });
  }, []);

  const onRetryPart = (part: Part) => {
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
    _runSettledRetry({ retry, part, onDone });
  };

  const onDismissAbout = () => {
    setIsAboutOpen(false);
  };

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

  const lead = (
    <Trans>
      Sign in to open your workspaces, or check local desktop readiness below.
    </Trans>
  );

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
      lead={lead}
      overlay={closeOverlay}
      isInert={Boolean(pendingClose)}
    >
      {isAboutOpen ? (
        <section
          role="status"
          aria-live="polite"
          className={css.aboutNotice}
        >
          <Group justify="space-between" align="center" gap="sm" wrap="wrap">
            <Stack gap={2}>
              <Text size="sm" fw={600}>
                <Trans>About Avandar</Trans>
              </Text>
              <Text size="xs" c="dimmed">
                <Trans>
                  Avandar Desktop is running locally. Full version details open
                  once the workspace is ready.
                </Trans>
              </Text>
            </Stack>
            <Button
              type="button"
              variant="default"
              size="xs"
              radius="sm"
              onClick={onDismissAbout}
            >
              <Trans>Dismiss</Trans>
            </Button>
          </Group>
        </section>
      ) : null}
      {snapshot.parts.session !== "ready" ? <DesktopSignedOutAction /> : null}
      {failedParts.length > 0 ? (
        <Stack gap="sm">
          {failedParts.map((part) => {
            const retryState = partRetryStates?.[part];
            const canRetry = isPartRetryable({ snapshot, part, retryState });
            return (
              <DesktopPartAlert
                key={part}
                part={part}
                canRetry={canRetry}
                hasFailedRetryAttempt={Boolean(retryState?.hasFailedAttempt)}
                isRetrying={Boolean(retryingParts[part])}
                onRetry={onRetryPart}
              />
            );
          })}
        </Stack>
      ) : null}
      <DesktopStatusList parts={snapshot.parts} />
    </DesktopShellLayout>
  );
}
