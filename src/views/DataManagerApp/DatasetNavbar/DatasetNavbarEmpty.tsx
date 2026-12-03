import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { IconDatabaseOff } from "@tabler/icons-react";
import css from "@/views/DataManagerApp/DatasetNavbar/DatasetNavbar.module.css";
import type { ReactNode } from "react";

type Props = {
  totalCount: number;
};

/** Empty-state notice shown inside `DatasetNavbarBody`. */
export function DatasetNavbarEmpty({ totalCount }: Readonly<Props>): ReactNode {
  return (
    <Stack gap="xs" align="center" py="lg" px="xs" ta="center">
      <IconDatabaseOff
        size={22}
        stroke={1.5}
        aria-hidden
        className={css.datasetNavbarEmptyIcon}
      />
      <Text size="sm" c="dimmed">
        {totalCount === 0 ? (
          <Trans>No data yet</Trans>
        ) : (
          <Trans>Nothing matches your filter</Trans>
        )}
      </Text>
    </Stack>
  );
}
