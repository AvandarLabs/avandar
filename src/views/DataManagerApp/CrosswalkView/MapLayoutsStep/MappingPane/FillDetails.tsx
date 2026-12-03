import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { ColumnFillControls } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/ColumnFillControls";
import { CombineInput } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/CombineInput";
import { ConstantInput } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/ConstantInput";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { MappingPaneFillProps } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/MappingPane.types";
import type { ReactNode } from "react";

type Props = MappingPaneFillProps & {
  fill: CrosswalkMapping.Fill;
};

/** The controls for the fill's kind. */
export function FillDetails(props: Readonly<Props>): ReactNode {
  const { fill, setFill } = props;
  const columnName = props.column.name;
  switch (fill.kind) {
    case "column":
      return <ColumnFillControls {...props} fill={fill} />;
    case "constant":
      return (
        <ConstantInput
          value={fill.value}
          onChange={(value) => {
            setFill({ kind: "constant", value });
          }}
        />
      );
    case "expression":
      return (
        <CombineInput
          sql={fill.sql}
          columnNames={props.layout.columnNames}
          onChange={(sql) => {
            setFill({ kind: "expression", sql });
          }}
        />
      );
    case "empty":
      return (
        <Text size="sm" c="dimmed">
          <Trans>Rows from these datasets leave {columnName} empty.</Trans>
        </Text>
      );
  }
}
