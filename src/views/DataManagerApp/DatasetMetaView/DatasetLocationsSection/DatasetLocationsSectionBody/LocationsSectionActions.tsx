import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { OfflineGated } from "@/components/offline/OfflineGated/OfflineGated";
import type { ReactNode } from "react";

type Props = {
  reviewAction: ReactNode;
  canChangeSettings: boolean;
  isOnline: boolean;
  onChangeSettings: () => void;
};

/**
 * The trailing actions of `DatasetLocationsSectionBody`'s heading: the
 * review action it was given, then "Change settings" for people who can
 * edit.
 */
export function LocationsSectionActions({
  reviewAction,
  canChangeSettings,
  isOnline,
  onChangeSettings,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {reviewAction ? (
        // Reviewing saves to the database. The span gives the gate one
        // element to block, whatever the action is.
        <OfflineGated isBlocked={!isOnline}>
          <span>{reviewAction}</span>
        </OfflineGated>
      ) : null}
      {canChangeSettings ? (
        <OfflineGated isBlocked={!isOnline}>
          <Button variant="default" size="compact-sm" onClick={onChangeSettings}>
            <Trans>Change settings</Trans>
          </Button>
        </OfflineGated>
      ) : null}
    </>
  );
}
