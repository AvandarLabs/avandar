import { Trans } from "@lingui/react/macro";
import { Group } from "@mantine/core";
import { IconTag } from "@tabler/icons-react";
import type { ColumnPick } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { ReactNode } from "react";

type Props = {
  pick: ColumnPick;
};

/** Describes what attaching a picked entry does to the column. */
export function AttachWhatHappensCell({ pick }: Readonly<Props>): ReactNode {
  return pick.codeListId ? (
    <Group gap={6} wrap="nowrap">
      <IconTag size={14} aria-hidden />
      <Trans>Attached as reference, values unchanged</Trans>
    </Group>
  ) : (
    <Trans>Description added</Trans>
  );
}
