import { Arrive } from "../../../graphics-common/Arrive/Arrive";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FieldRow } from "../FieldRow";
import { MatchRing } from "../MatchRing";
import { TARGET_ROW_CUE } from "../SchemaMapping.constants";
import { useFieldRowFit } from "../useFieldRowFit";
import { TargetTypeText } from "./TargetTypeText";
import type { TargetMappingFieldData } from "./MappingRow.types";
import type { ReactNode } from "react";

type Props = TargetMappingFieldData;

/** Renders the target mapping field layer for MappingRow. */
export function TargetMappingField(options: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const fit = useFieldRowFit({
    x: options.right,
    y: options.y,
    index: options.index,
    field: "type",
  });
  return (
    <>
      {options.isComplete ? (
        <MatchRing
          y={options.y}
          color={options.color}
          showCheck={options.row.showChecks}
        />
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
        <TargetTypeText {...options} fit={fit} fill={tokens.color.text} />
      </Arrive>
    </>
  );
}
