import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { OfflineGated } from "@/components/offline/OfflineGated/OfflineGated";
import type { ReactNode } from "react";

type Props = {
  /**
   * The action that opens the review. It is rendered as given and stays
   * mounted when the connection is lost or the right to edit changes, so it
   * must block its own entry offline. Whatever invalidates the settings
   * unmounts it with the rest of the section, so it must keep any open state
   * outside this slot.
   */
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
      {/* The divs keep a blocked button, whose wrapper is full width, from
          squeezing its neighbor. The first is always rendered, so the review
          action stays mounted when "Change settings" comes or goes. */}
      <div>{reviewAction}</div>
      {canChangeSettings ? (
        <div>
          <OfflineGated isBlocked={!isOnline}>
            <Button
              variant="default"
              size="compact-sm"
              onClick={onChangeSettings}
            >
              <Trans>Change settings</Trans>
            </Button>
          </OfflineGated>
        </div>
      ) : null}
    </>
  );
}
