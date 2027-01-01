import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  onCreateDataPage: () => void;
  isCreatePending: boolean;
  isCreateDisabled: boolean;
};

/** Opens a new dashboard and reflects whether creation is available. */
export function CreateDashboardButton({
  onCreateDataPage,
  isCreatePending,
  isCreateDisabled,
}: Readonly<Props>): ReactNode {
  return (
    <Button
      leftSection={<IconPlus size={18} />}
      onClick={onCreateDataPage}
      size="compact-sm"
      variant="light"
      loading={isCreatePending}
      disabled={isCreateDisabled}
    >
      <Trans>Create a dashboard</Trans>
    </Button>
  );
}
