import { Trans } from "@lingui/react/macro";
import { Table, Text } from "@mantine/core";
import css from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/MappingPane.module.css";
import type { FillExampleRow } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/useFillExample/useFillExample";
import type { ReactNode } from "react";

type Props = {
  rows: readonly FillExampleRow[];
  labelId: string;
};

/** Before-and-after example table for a single crosswalk column fill. */
export function FillExampleTable(props: Readonly<Props>): ReactNode {
  return (
    <Table fz="xs" verticalSpacing={4} aria-labelledby={props.labelId}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>
            <Trans>In this dataset</Trans>
          </Table.Th>
          <Table.Th>
            <Trans>In the combined dataset</Trans>
          </Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {props.rows.map((row) => {
          return (
            <Table.Tr key={row.before}>
              <Table.Td className={css.exampleValue}>{row.before}</Table.Td>
              <Table.Td className={css.exampleValue}>
                {row.after === undefined ? (
                  <Text span size="xs" c="dimmed" fs="italic">
                    <Trans>Becomes empty</Trans>
                  </Text>
                ) : (
                  row.after
                )}
              </Table.Td>
            </Table.Tr>
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
