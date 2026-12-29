import { MappingText } from "../MappingText";
import {
  ROW_INSET,
  ROW_WIDTH,
  TARGET_ROW_CUE,
  TYPE_BASELINE,
  TYPE_INSET,
} from "../SchemaMapping.constants";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { TargetMappingFieldData } from "./MappingRow.types";
import type { ReactNode } from "react";

type Props = TargetMappingFieldData & {
  fit: TextFitHint;
  fill: string;
};

/** Renders the type label at the right edge of a target mapping row. */
export function TargetTypeText({
  fit,
  fill,
  ...options
}: Readonly<Props>): ReactNode {
  return (
    <MappingText
      frame={options.frame}
      index={options.index}
      at={TARGET_ROW_CUE}
      role="detail"
      fill={fill}
      x={options.right + ROW_INSET + ROW_WIDTH - TYPE_INSET}
      y={options.y + TYPE_BASELINE}
      anchor="end"
      fit={fit}
    >
      {options.row.type}
    </MappingText>
  );
}
