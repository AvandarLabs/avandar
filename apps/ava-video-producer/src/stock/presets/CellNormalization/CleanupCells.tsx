import { Motion } from "../../../motion";
import { CellLiteralValue } from "./CellLiteralValue";
import { CleanupEditBracket } from "./CleanupEditBracket";
import type { MeasuredSvgTextFit } from "../../graphics-common/MeasuredSvgText";
import type { Input } from "./CellNormalization.schema";
import type { RowTextPlacement } from "./CellNormalizationShared/CellNormalizationShared.types";
import type { ReactNode } from "react";

type Props = {
  row: Input["rows"][number];
  edit: number;
  rowText: RowTextPlacement;
  showWhitespace: boolean;
  accent: string;
};
/** Extra letter spacing the original value loosens from as it is replaced. */
const BEFORE_SPACING = 1;
function _getCellFit({
  rowText,
  field,
}: Readonly<{
  rowText: Readonly<RowTextPlacement>;
  field: "before" | "after";
}>): MeasuredSvgTextFit {
  const { index, container } = rowText;
  return {
    slotId: `rows.${index}.${field}`,
    fieldPath: ["rows", index, field],
    container,
  };
}

/** Only explicitly different pairs get an authored replacement and brackets. */
export function CleanupCells({
  row,
  edit,
  rowText,
  showWhitespace,
  accent,
}: Readonly<Props>): ReactNode {
  const changed = row.before !== row.after;
  const bounds = { x: 88, y: 22, showWhitespace, offset: rowText.offset };
  return (
    <g>
      <g data-before-cell={row.id}>
        <CellLiteralValue
          {...bounds}
          value={row.before}
          fit={_getCellFit({ rowText, field: "before" })}
          opacity={changed ? 1 - edit : 1}
          letterSpacing={Motion.mix({
            t: edit,
            from: BEFORE_SPACING,
            to: 0,
          })}
        />
      </g>
      {changed ? (
        <g data-replacement={row.id} opacity={edit}>
          <CellLiteralValue
            {...bounds}
            value={row.after}
            color={accent}
            fit={_getCellFit({ rowText, field: "after" })}
          />
          <CleanupEditBracket rowId={row.id} edit={edit} accent={accent} />
        </g>
      ) : undefined}
    </g>
  );
}
