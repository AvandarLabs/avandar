import { Callout } from "@avandar/ui";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { OfflineGated } from "@/components/offline/OfflineGated/OfflineGated";
import type { ReactNode } from "react";

type Props = {
  missingColumnCount: number;
  canEdit: boolean;
  isOnline: boolean;
  onChangeSettings: () => void;
};

/**
 * The warning `LocationsSectionContent` shows when an address column the
 * settings read is no longer in the dataset, with "Change settings" beside
 * it for people who can edit.
 */
export function MissingAddressColumnsCallout({
  missingColumnCount,
  canEdit,
  isOnline,
  onChangeSettings,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const message = t`${plural(missingColumnCount, {
    one: "# address column used to find locations is no longer in this dataset.",
    other:
      "# address columns used to find locations are no longer in this dataset.",
  })}`;
  return (
    <Callout
      color="warning"
      icon={<IconAlertTriangle size={20} aria-hidden />}
      message={message}
      messageSize="sm"
    >
      {canEdit ? (
        <Group>
          <OfflineGated isBlocked={!isOnline}>
            <Button
              size="xs"
              variant="light"
              color="warning"
              onClick={onChangeSettings}
            >
              <Trans>Change settings</Trans>
            </Button>
          </OfflineGated>
        </Group>
      ) : null}
    </Callout>
  );
}
