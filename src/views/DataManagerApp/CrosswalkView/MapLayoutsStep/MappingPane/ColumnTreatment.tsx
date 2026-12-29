import { ConvertControl } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/ConvertControl";
import { TranslateCodesControl } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/TranslateCodesControl";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { MappingPaneFillProps } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/MappingPane.types";
import type { ReactNode } from "react";

type Props = MappingPaneFillProps & {
  fill: Extract<CrosswalkMapping.Fill, { kind: "column" }>;
};

function _sameName({
  nameA,
  nameB,
}: Readonly<{ nameA: string; nameB: string }>): boolean {
  return nameA.trim().toLowerCase() === nameB.trim().toLowerCase();
}

/** Translating codes for a governed column, changing values for any other. */
export function ColumnTreatment(props: Readonly<Props>): ReactNode {
  const { fill, column, setFill } = props;
  if (column.entryId) {
    return (
      <TranslateCodesControl
        entry={props.context.entriesById.get(column.entryId)}
        codeListId={fill.codeListId}
        holdsLabels={fill.holdsLabels}
        onChange={(change) => {
          setFill({ ...fill, ...change, convert: undefined });
        }}
      />
    );
  }
  const sourceDataType = props.sourceColumns.find((source) => {
    return _sameName({ nameA: source.name, nameB: fill.sourceColumn });
  })?.dataType;
  return (
    <ConvertControl
      convert={fill.convert}
      sourceDataType={sourceDataType}
      detectedDateFormat={props.dateFormatsBySourceColumn.get(
        fill.sourceColumn,
      )}
      onChange={(convert) => {
        setFill({
          ...fill,
          convert,
          codeListId: undefined,
          holdsLabels: false,
        });
      }}
    />
  );
}
