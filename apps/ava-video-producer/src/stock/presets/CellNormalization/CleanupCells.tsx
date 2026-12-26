import { CellLiteralValue } from "./CellLiteralValue/CellLiteralValue";
import { CleanupEditBracket } from "./CleanupEditBracket";
import { getCleanupEditRanges } from "./getCleanupEditRanges";
import type { Input } from "./CellNormalization.schema";
import type { RowTextPlacement } from "./CellNormalizationShared/CellNormalizationShared.types";
import type { ReactNode } from "react";

type Props = {
  row: Input["rows"][number];
  replaced: boolean;
  marking: boolean;
  rowText: RowTextPlacement;
  showWhitespace: boolean;
  accent: string;
};

function _getCellFit({
  index,
  container,
  field,
}: Readonly<
  Pick<RowTextPlacement, "index" | "container"> & { field: "before" | "after" }
>) {
  return {
    slotId: `rows.${index}.${field}`,
    fieldPath: ["rows", index, field],
    container,
  };
}

/** Paints one value in CleanupRow and validates both authored values. */
export function CleanupCells({
  row,
  replaced,
  marking,
  rowText: { index, container, offset },
  showWhitespace,
  accent,
}: Readonly<Props>): ReactNode {
  const bounds = { x: 88, y: 22, showWhitespace, offset };
  const before = (
    <CellLiteralValue
      {...bounds}
      value={row.before}
      measureOnly={replaced}
      fit={_getCellFit({ index, container, field: "before" })}
      mark={
        marking
          ? {
              ranges: getCleanupEditRanges(row.before, row.after),
              color: accent,
            }
          : undefined
      }
    />
  );
  const after =
    row.before !== row.after ? (
      <CellLiteralValue
        {...bounds}
        value={row.after}
        color={accent}
        measureOnly={!replaced}
        fit={_getCellFit({ index, container, field: "after" })}
      />
    ) : undefined;
  return (
    <g>
      {replaced ? before : <g data-before-cell={row.id}>{before}</g>}
      {replaced ? <g data-replacement={row.id}>{after}</g> : after}
      {replaced ? (
        <CleanupEditBracket rowId={row.id} accent={accent} />
      ) : undefined}
    </g>
  );
}
