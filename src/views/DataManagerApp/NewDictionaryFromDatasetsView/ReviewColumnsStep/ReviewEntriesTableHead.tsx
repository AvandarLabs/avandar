import { Trans } from "@lingui/react/macro";
import { Table } from "@mantine/core";
import { EntryNameHeading } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/ReviewColumnsStep/EntryNameHeading";
import { SelectAllCheckbox } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/ReviewColumnsStep/SelectAllCheckbox";
import type { NewDictionaryAction } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer";
import type { Dispatch, ReactNode } from "react";

type Props = {
  includedCount: number;
  entryCount: number;
  dispatch: Dispatch<NewDictionaryAction>;
};

/** The column headings of the proposed entries table. */
export function ReviewEntriesTableHead(props: Readonly<Props>): ReactNode {
  return (
    <Table.Thead>
      <Table.Tr>
        <Table.Th w={44}>
          <SelectAllCheckbox {...props} />
        </Table.Th>
        <Table.Th>
          <EntryNameHeading />
        </Table.Th>
        <Table.Th>
          <Trans>Column source</Trans>
        </Table.Th>
        <Table.Th w={160}>
          <Trans>Kind</Trans>
        </Table.Th>
        <Table.Th>
          <Trans>Values seen</Trans>
        </Table.Th>
        <Table.Th w={140}>
          <Trans>What comes next</Trans>
        </Table.Th>
      </Table.Tr>
    </Table.Thead>
  );
}
