import { Trans } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { match } from "ts-pattern";
import { DesktopAlertCard } from "./DesktopAlertCard";
import { DesktopSignedOutAction } from "./DesktopSignedOutAction/DesktopSignedOutAction";
import type { HostSnapshot } from "$/platform/ipc/contracts/HostContracts";
import type { SessionSnapshot } from "$/platform/ipc/contracts/SessionContracts";
import type { DesktopAccountState } from "./desktopSession.types";
import type { ReactNode } from "react";

type Props = {
  account?: DesktopAccountState;
  snapshot: HostSnapshot;
  onSignOut?: () => Promise<void>;
  onRefreshAccount?: () => Promise<void>;
};

type SignedInPersonProps = {
  session: SessionSnapshot;
  isOffline: boolean;
  isSigningOut: boolean;
  hasSignOutError: boolean;
  onSignOut?: () => Promise<void>;
};

function SignInCheckNotice(): ReactNode {
  return (
    <Text size="sm" c="dimmed" role="status">
      <Trans>Checking your sign-in</Trans>
    </Text>
  );
}

function SignedInPerson({
  session,
  isOffline,
  isSigningOut,
  hasSignOutError,
  onSignOut,
}: SignedInPersonProps): ReactNode {
  const personName = session.identity?.name;
  const onSignOutClick = () => {
    void onSignOut?.();
  };

  return (
    <Stack gap="sm" align="flex-start">
      <Stack gap={2} role="status">
        <Text fw={600}>
          {personName ? (
            <Trans>Signed in as {personName}</Trans>
          ) : (
            <Trans>You are signed in</Trans>
          )}
        </Text>
        {isOffline ? (
          <Text size="sm" c="dimmed">
            <Trans>
              Avandar cannot reach its server right now. It will reconnect on
              its own.
            </Trans>
          </Text>
        ) : null}
      </Stack>
      {hasSignOutError ? (
        <DesktopAlertCard
          title={<Trans>Could not confirm that you are signed out</Trans>}
          description={
            <Trans>
              Avandar did not get an answer from its desktop services. Select
              Sign out to try again, or restart Avandar if this keeps happening.
            </Trans>
          }
        />
      ) : null}
      <Button
        type="button"
        variant="default"
        radius="sm"
        loading={isSigningOut}
        onClick={onSignOutClick}
      >
        <Trans>Sign out</Trans>
      </Button>
    </Stack>
  );
}

/**
 * Shows who is signed in on this computer, with a way to sign out, or offers to
 * sign in. While the credential store cannot be read it shows nothing, because
 * the alert of the session part explains that.
 *
 * Rendered by `DesktopStart`.
 */
export function DesktopAccountSection({
  account,
  snapshot,
  onSignOut,
  onRefreshAccount,
}: Props): ReactNode {
  const session = account?.session;
  if (account?.hasReadError) {
    const onRetry = () => {
      void onRefreshAccount?.();
    };
    return (
      <DesktopAlertCard
        title={<Trans>Could not check whether you are signed in</Trans>}
        description={
          <Trans>
            Avandar did not get an answer from its desktop services. Select
            Retry to check again, or restart Avandar if this keeps happening.
          </Trans>
        }
        onRetry={onRefreshAccount ? onRetry : undefined}
      />
    );
  }
  if (!account || !session) {
    return null;
  }
  return match(session.state)
    .with("signedOut", () => {
      // The host knows nobody until the session part has looked.
      if (snapshot.parts.session === "starting") {
        return <SignInCheckNotice />;
      }
      return snapshot.partErrors?.session?.code ===
        "session_not_configured" ? null : (
        <DesktopSignedOutAction />
      );
    })
    .with("rejected", () => {
      return (
        <Stack gap="sm">
          <Stack gap={2} role="status">
            <Text fw={600}>
              <Trans>Your session has ended</Trans>
            </Text>
            <Text size="sm" c="dimmed">
              <Trans>Sign in again to open your workspaces.</Trans>
            </Text>
          </Stack>
          <DesktopSignedOutAction />
        </Stack>
      );
    })
    .with("refreshing", "online", "offlineKnown", () => {
      return session.state === "refreshing" && !session.identity ? (
        <SignInCheckNotice />
      ) : (
        <SignedInPerson
          session={session}
          // A failed part also stops at the known person, for another reason.
          isOffline={
            session.state === "offlineKnown" &&
            snapshot.parts.session !== "failed"
          }
          isSigningOut={account.isSigningOut}
          hasSignOutError={account.hasSignOutError}
          onSignOut={onSignOut}
        />
      );
    })
    .with("storeLocked", () => {
      return null;
    })
    .exhaustive();
}
