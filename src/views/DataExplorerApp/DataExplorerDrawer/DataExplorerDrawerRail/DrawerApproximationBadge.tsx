import { Tooltip } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Badge } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import type { ReactNode } from "react";

/** Warning badge shown on the drawer rail when SQL outgrows the manual form. */
export function DrawerApproximationBadge(): ReactNode {
  const { t } = useLingui();
  return (
    <Tooltip
      label={t`Parts of the SQL cannot be represented in the manual form.`}
    >
      <Badge
        color="warning"
        variant="light"
        size="sm"
        leftSection={<IconAlertTriangle size={11} />}
      >
        <Trans>Form is an approximation</Trans>
      </Badge>
    </Tooltip>
  );
}
