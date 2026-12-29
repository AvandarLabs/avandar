import { Trans } from "@lingui/react/macro";
import { Table } from "@mantine/core";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { useHasPermission } from "@/hooks/permissions/useHasPermission/useHasPermission";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { UsageRow } from "@/views/DataManagerApp/DataDictionaryView/DictionaryUsedByTab/UsageRow";
import type { DictionaryUsage } from "@/views/DataManagerApp/DataDictionaryView/useDictionaryUsage/useDictionaryUsage";
import type { ReactNode } from "react";

type Props = {
  usage: DictionaryUsage;
};

/**
 * One row per dataset the dictionary is applied to, and how, with
 * Re-apply on a dataset that is behind and that the user can edit, and
 * Open crosswalk on a combined dataset whose code lists changed.
 */
export function DictionaryUsedByTable({ usage }: Readonly<Props>): ReactNode {
  const workspace = useCurrentWorkspace();
  const canEditCrosswalks = useHasPermission(
    "data_sources__can_edit_crosswalks",
  );
  const [editableIds] = DatasetClient.useGetEditableIds({
    workspaceId: workspace.id,
  });
  const editableIdSet = new Set<string>(editableIds ?? []);
  return (
    <Table layout="fixed" verticalSpacing="xs">
      <Table.Thead>
        <Table.Tr>
          <Table.Th>
            <Trans>Dataset</Trans>
          </Table.Th>
          <Table.Th w="40%">
            <Trans>How it was applied</Trans>
          </Table.Th>
          <Table.Th w="10%" ta="end">
            <Trans>Entries</Trans>
          </Table.Th>
          <Table.Th w="22%">
            <Trans>Status</Trans>
          </Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {usage.rows.map((row) => {
          return (
            <UsageRow
              key={row.datasetId}
              row={row}
              usage={usage}
              canEdit={editableIdSet.has(row.datasetId)}
              canEditCrosswalks={canEditCrosswalks}
            />
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
