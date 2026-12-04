import { Link } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Table } from "@mantine/core";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { HowAppliedCell } from "@/views/DataManagerApp/DataDictionaryView/DictionaryUsedByTab/HowAppliedCell";
import { UsageRowStatusAction } from "@/views/DataManagerApp/DataDictionaryView/DictionaryUsedByTab/UsageRowStatusAction";
import { UsageStatusCell } from "@/views/DataManagerApp/DataDictionaryView/DictionaryUsedByTab/UsageStatusCell";
import type {
  DictionaryUsage,
  DictionaryUsageRow,
} from "@/views/DataManagerApp/DataDictionaryView/useDictionaryUsage/useDictionaryUsage";
import type { ReactNode } from "react";

type Props = {
  row: DictionaryUsageRow;
  usage: DictionaryUsage;
  /** Whether the user can edit the row's dataset. */
  canEdit: boolean;
  /** Whether the user can edit crosswalks. */
  canEditCrosswalks: boolean;
};

/** One dataset row inside `DictionaryUsedByTable`. */
export function UsageRow({
  row,
  usage,
  canEdit,
  canEditCrosswalks,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const workspace = useCurrentWorkspace();
  const link = AppLinks.dataManagerDatasetView({
    workspaceSlug: workspace.slug,
    datasetId: row.datasetId,
    datasetName: row.datasetName,
  });

  return (
    <Table.Tr>
      <Table.Td>
        <Link to={link.to} params={link.params} size="sm" fw={500}>
          {row.datasetName}
        </Link>
      </Table.Td>
      <Table.Td>
        <HowAppliedCell
          howApplied={row.howApplied}
          crosswalkName={row.crosswalk?.name}
        />
      </Table.Td>
      <Table.Td ta="end">{i18n.number(row.entryCount)}</Table.Td>
      <Table.Td>
        <UsageStatusCell
          row={row}
          currentVersion={usage.currentVersion}
          action={
            <UsageRowStatusAction
              row={row}
              usage={usage}
              canEdit={canEdit}
              canEditCrosswalks={canEditCrosswalks}
            />
          }
        />
      </Table.Td>
    </Table.Tr>
  );
}
