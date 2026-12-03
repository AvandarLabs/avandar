import { FillKindControl } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/FillKindControl";
import { makeFillForKind } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/makeFillForKind/makeFillForKind";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { MappingPaneFillProps } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/MappingPane.types";
import type { ReactNode } from "react";

type Props = MappingPaneFillProps & {
  fill: CrosswalkMapping.Fill | undefined;
};

/** Radio control choosing how the selected column is filled for this layout. */
export function FillKindSlot(props: Readonly<Props>): ReactNode {
  const { layout, column } = props;
  const primaryCodeListId = column.entryId
    ? (props.lookups.primaryCodeListIdByEntryId.get(column.entryId) as
        | DataDictionaryCodeList.Id
        | undefined)
    : undefined;
  return (
    <FillKindControl
      kind={props.fill?.kind}
      onChange={(kind) => {
        props.setFill(
          makeFillForKind({
            kind,
            current: props.fill,
            targetName: column.name,
            columnNames: layout.columnNames,
            primaryCodeListId,
          }),
        );
      }}
    />
  );
}
