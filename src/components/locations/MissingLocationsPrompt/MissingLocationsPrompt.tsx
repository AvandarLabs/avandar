import { Plural } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import { OfflineGated } from "@/components/offline/OfflineGated/OfflineGated";
import type { ReactNode } from "react";

type Props = {
  missingAddressCount: number;
  /** Whether the person may start a run, which decides if the button shows. */
  canEdit: boolean;
  isOnline: boolean;
  onFindLocations: () => void;
};

/**
 * Says how many of a located dataset's addresses have no found location
 * yet, with a button that finds just those. For example, the dataset page
 * shows it after a refresh brings in new addresses. Renders nothing when
 * every address is located.
 */
export function MissingLocationsPrompt({
  missingAddressCount,
  canEdit,
  isOnline,
  onFindLocations,
}: Readonly<Props>): ReactNode {
  if (missingAddressCount === 0) {
    return null;
  }
  return (
    <Group gap="sm" wrap="wrap">
      <Text size="sm">
        <Plural
          value={missingAddressCount}
          one="# address is not located yet"
          other="# addresses are not located yet"
        />
      </Text>
      {canEdit ? (
        // Keeps the blocked wrapper, which is full width, on the text's line.
        <div>
          <OfflineGated isBlocked={!isOnline}>
            <Button
              variant="default"
              size="compact-sm"
              onClick={onFindLocations}
            >
              <Plural
                value={missingAddressCount}
                one="Find # new location"
                other="Find # new locations"
              />
            </Button>
          </OfflineGated>
        </div>
      ) : null}
    </Group>
  );
}
