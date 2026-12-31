import { Trans } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import type { DesktopLoginRequest } from "../desktopSession.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  isWaiting: boolean;
  /** The request that the host has not answered yet. */
  pendingRequest?: DesktopLoginRequest["kind"];
  onCancel: () => void;
  onTryAgain: () => void;
}>;

/** Cancels an open sign-in, or replaces it before the browser has answered. */
export function OpenLoginActions({
  isWaiting,
  pendingRequest,
  onCancel,
  onTryAgain,
}: Props): ReactNode {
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
