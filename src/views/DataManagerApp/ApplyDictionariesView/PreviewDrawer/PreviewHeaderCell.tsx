import { Trans } from "@lingui/react/macro";
import { Group, Table, VisuallyHidden } from "@mantine/core";
import { IconTag } from "@tabler/icons-react";
import type { PreviewColumnPlan } from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/previewColumns";
import type { ReactNode } from "react";

type Props = {
  plan: PreviewColumnPlan;
};

/** Column header cell for the apply dictionaries preview table. */
export function PreviewHeaderCell({ plan }: Readonly<Props>): ReactNode {
  return (
    <Table.Th>
      <Group gap={4} wrap="nowrap">
        {plan.column.name}
        {plan.isReference ? (
          <>
            <IconTag size={12} aria-hidden />
            <VisuallyHidden>
              <Trans>attached as reference</Trans>
            </VisuallyHidden>
          </>
        ) : null}
      </Group>
    </Table.Th>
  );
}
