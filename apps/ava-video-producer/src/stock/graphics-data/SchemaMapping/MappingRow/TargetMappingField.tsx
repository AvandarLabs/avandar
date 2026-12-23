import { Arrive } from "../../../graphics-common/Arrive/Arrive";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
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
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const fit = useFieldRowFit({
    x: options.right, y: options.y, index: options.index, field: "type",
  });
  return (
    <>
      {options.isComplete ? (
        <MatchRing y={options.y} color={options.color}
          showCheck={options.row.showChecks} />
      ) : null}
      <Arrive frame={options.frame} at={TARGET_ROW_CUE} index={options.index}>
        <FieldRow
          y={options.y}
          color={options.isComplete ? options.color : tokens.color.inactive}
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
          role="secondary"
          fill={tokens.color.text}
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
