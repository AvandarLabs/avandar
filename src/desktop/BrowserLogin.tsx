import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Loader, Paper, Stack, Text } from "@mantine/core";
import { DesktopAlertCard } from "./DesktopAlertCard";
import type {
  LoginStatus,
  SessionLogin,
} from "$/platform/ipc/contracts/SessionContracts/SessionContracts";
import type { DesktopLoginRequest } from "./desktopSession.types";
import type { MessageDescriptor } from "@lingui/core";
import type { ReactNode } from "react";

type Props = Readonly<{
  login: SessionLogin;
  /** The request that the host has not answered yet. */
  pendingRequest?: DesktopLoginRequest["kind"];
  onCancel: () => void;
  onTryAgain: () => void;
}>;

/** Why a sign-in ended without a person, and what to do next. */
const ENDED_LOGIN_COPY: Record<
  Exclude<LoginStatus, "waiting" | "finishing">,
  { title: MessageDescriptor; description: MessageDescriptor }
> = {
  browserNotOpened: {
    title: msg`Could not open your browser`,
    description: msg`Your computer did not open the sign-in page. Check that a default browser is set in your computer's settings, then select Try again.`,
  },
  expired: {
    title: msg`The sign-in took too long`,
    description: msg`A sign-in page works only for a short time, and this one has ended. Select Try again to open a new one.`,
  },
  refused: {
    title: msg`The sign-in was refused`,
    description: msg`The sign-in service did not accept it, so you are not signed in. Select Try again to start over. If this keeps happening, contact support.`,
  },
  connectionFailed: {
    title: msg`Could not finish signing you in`,
    description: msg`Avandar could not complete the sign-in with its server. Check your internet connection, then select Try again. If you are online, wait a few minutes first.`,
  },
};

/** Says what an open sign-in is doing and what the person can do about it. */
function _OpenLoginStatus({
  isWaiting,
}: Readonly<{ isWaiting: boolean }>): ReactNode {
  return (
    <Stack gap="xxs" role="status">
      <Text fw={600}>
        {isWaiting ? (
          <Trans>Waiting for the browser</Trans>
        ) : (
          <Trans>Finishing your sign-in</Trans>
        )}
      </Text>
      <Text size="sm">
        {isWaiting ? (
          <Trans>
            Sign in on the page that opened in your browser. Avandar then signs
            you in here.
          </Trans>
        ) : (
          <Trans>
            You are done in the browser. Avandar is signing you in on this
            computer.
          </Trans>
        )}
      </Text>
      {isWaiting ? (
        // Dimmed text has too little contrast on this white card for a
        // step the person may need.
        <Text size="sm" c="neutral.6">
          <Trans>
            If the browser does not bring you back, select Open Avandar on that
            page. If you closed the page, select Try again to open a new one.
          </Trans>
        </Text>
      ) : null}
    </Stack>
  );
}

/** Cancels an open sign-in, or replaces it before the browser has answered. */
function _OpenLoginActions({
  isWaiting,
  pendingRequest,
  onCancel,
  onTryAgain,
}: Readonly<Omit<Props, "login"> & { isWaiting: boolean }>): ReactNode {
  return (
    <Group gap="sm">
      <Button
        type="button"
        variant="default"
        radius="sm"
        loading={pendingRequest === "cancel"}
        disabled={pendingRequest !== undefined}
        data-testid="browser-login-cancel"
        onClick={onCancel}
      >
        <Trans>Cancel</Trans>
      </Button>
      {isWaiting ? (
        <Button
          type="button"
          variant="default"
          radius="sm"
          loading={pendingRequest === "start"}
          disabled={pendingRequest !== undefined}
          data-testid="browser-login-try-again"
          onClick={onTryAgain}
        >
          <Trans>Try again</Trans>
        </Button>
      ) : null}
    </Group>
  );
}

/**
 * Shows how the sign-in in the person's browser stands. While it is open the
 * person can cancel it, and as long as the browser has not answered they can
 * replace it. A sign-in that ended says why and offers a new one.
 *
 * Rendered by `DesktopSignedOutAction`.
 */
export function BrowserLogin({
  login,
  pendingRequest,
  onCancel,
  onTryAgain,
}: Props): ReactNode {
  const { i18n } = useLingui();

  if (login.status !== "waiting" && login.status !== "finishing") {
    const { title, description } = ENDED_LOGIN_COPY[login.status];
    return (
      <DesktopAlertCard
        title={i18n._(title)}
        description={i18n._(description)}
        actionLabel={<Trans>Try again</Trans>}
        isRetrying={pendingRequest === "start"}
        onRetry={onTryAgain}
      />
    );
  }

  const isWaiting = login.status === "waiting";
  return (
    <Paper
      withBorder
      shadow="none"
      radius="sm"
      p="md"
      bg="var(--ava-surface-raised)"
    >
      <Group gap="sm" align="flex-start" wrap="nowrap">
        <Loader size={16} mt={4} aria-hidden="true" />
        <Stack gap="md" flex={1} miw={0}>
          <_OpenLoginStatus isWaiting={isWaiting} />
          <_OpenLoginActions
            isWaiting={isWaiting}
            pendingRequest={pendingRequest}
            onCancel={onCancel}
            onTryAgain={onTryAgain}
          />
        </Stack>
      </Group>
    </Paper>
  );
}
