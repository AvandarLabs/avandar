import { Trans } from "@lingui/react/macro";
import { Box, Button, Flex, Text } from "@mantine/core";
import { OfflineGated } from "@/components/offline/OfflineGated/OfflineGated";
import { useOfflineGate } from "@/lib/hooks/browser/useOfflineGate/useOfflineGate";
import type { ReactNode } from "react";

type Props = {
  loadingSeats: boolean;
  isInviteDisabled?: boolean;
  usedSeats: number;
  maxSeats: number | null | undefined;
  remainingSeats: number | null | undefined;
  isAdmin: boolean;
  onInvite: () => void;
};

/** Renders seat usage summary and the invite-member action button. */
export function WorkspaceUsersHeader({
  loadingSeats,
  isInviteDisabled = false,
  usedSeats,
  maxSeats,
  remainingSeats,
  isAdmin,
  onInvite,
}: Props): ReactNode {
  const offline = useOfflineGate();
  const isDisabled = loadingSeats || isInviteDisabled;
  return (
    <Flex justify="space-between" align="center" mb="md">
      {!loadingSeats && maxSeats != null ? (
        <Text size="sm" c="dimmed">
          {maxSeats === 1 ? (
            <Trans>
              {usedSeats} of {maxSeats} seat used · {remainingSeats} remaining
            </Trans>
          ) : (
            <Trans>
              {usedSeats} of {maxSeats} seats used · {remainingSeats} remaining
            </Trans>
          )}
        </Text>
      ) : (
        <Box />
      )}
      {isAdmin ? (
        <OfflineGated isBlocked={offline.isBlocked}>
          <Button
            data-disabled={isDisabled || offline.isBlocked || undefined}
            aria-disabled={isDisabled || offline.isBlocked}
            disabled={isDisabled}
            onClick={offline.guard(onInvite)}
          >
            <Trans>Invite member</Trans>
          </Button>
        </OfflineGated>
      ) : null}
    </Flex>
  );
}
