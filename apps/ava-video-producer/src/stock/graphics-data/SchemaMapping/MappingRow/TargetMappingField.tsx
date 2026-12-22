import { Arrive } from "../../../graphics-common/Arrive/Arrive";
import { FieldRow } from "../FieldRow";
import { MappingText } from "../MappingText";
import { MatchRing } from "../MatchRing";
import {
  ROW_INSET,
  ROW_WIDTH,
  TARGET_ROW_CUE,
  TYPE_BASELINE,
  TYPE_INSET,
} from "../SchemaMapping.constants";
import { useFieldRowFit } from "../useFieldRowFit";
import type { TargetMappingFieldData } from "./MappingRow.types";
import type { ReactNode } from "react";

type Props = TargetMappingFieldData;

/** Renders the target mapping field layer for MappingRow. */
export function TargetMappingField(options: Readonly<Props>): ReactNode {
  const fit = useFieldRowFit({
    x: options.right,
    y: options.y,
    index: options.index,
    field: "type",
  });
  return (
    <>
      <MatchRing
        y={options.y}
        color={options.color}
        opacity={options.t}
        showCheck={options.row.showChecks}
      />
      <Arrive frame={options.frame} at={TARGET_ROW_CUE} index={options.index}>
        <FieldRow
          {...options.field}
          index={options.index}
          frame={options.frame}
          at={TARGET_ROW_CUE}
          x={options.right}
          portX={options.right}
          label={options.row.target}
          isPortFirst
        />
        <MappingText
          frame={options.frame}
          index={options.index}
          at={TARGET_ROW_CUE}
          role="detail"
          x={options.right + ROW_INSET + ROW_WIDTH - TYPE_INSET}
          y={options.y + TYPE_BASELINE}
          anchor="end"
          fit={fit}
        >
          {options.row.type}
        </MappingText>
      </Arrive>
    </>
  );
}
