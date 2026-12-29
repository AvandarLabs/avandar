import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getLetterReachFromLayout } from "../../../primitives/LabelInRoom/getLetterReachFromLayout";
import { useCustodyLabel } from "../useCustodyLabel";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { RowPlace } from "../getCustodyLayoutFromInput";
import type { ReactNode } from "react";

type Props = { text: string; index: number; row: RowPlace };

/** How far a single line may move down, level with its container's ID. */
const MOST_DROP = 4.2;
/** Keeps a name that fits exactly from being moved by rounding. */
const ROUNDING = 1e-6;

/** The first baseline of a name that has been measured for its row. */
function _getBaseline({
  fitted,
  row: { band, label },
}: Readonly<{ fitted: StockTextLayout; row: RowPlace }>): number {
  const rise = getLastBaselineRise(fitted);
  const depth = getLastLineDepthFromLayout(fitted);
  const y = label.y + Math.max(0, MOST_DROP - rise / 2);
  if (y + rise + depth <= label.bottom + ROUNDING) {
    return y;
  }
  // Three lines fill the lowest band. Their letters get equal space on both
  // sides, which leaves them clear of the border above and below.
  const { above } = getLetterReachFromLayout(fitted);
  return band.y + (band.height + above - depth - rise) / 2;
}

/**
 * A container's name at the start of its row. One line stands level with the
 * container. More lines start higher, and all of them stay in the row.
 */
export function ContainerName({
  text,
  index,
  row,
}: Readonly<Props>): ReactNode {
  const { label } = row;
  const fitted = useCustodyLabel({
    ...label,
    text,
    fit: {
      slotId: `crates.${index}.label`,
      fieldPath: ["crates", index, "label"],
    },
  });
  const y = fitted ? _getBaseline({ fitted, row }) : label.y;
  return <PaintedFitText fitted={fitted} position={{ x: label.x, y }} />;
}
