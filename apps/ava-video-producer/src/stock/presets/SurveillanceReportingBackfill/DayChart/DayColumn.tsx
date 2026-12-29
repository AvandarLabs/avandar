import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { COUNT } from "../backfillPlaces.constants";
import {
  getBarFromCount,
  getCountY,
  type DayColumn as DayColumnPlace,
} from "../backfillScene/dayColumnHelpers";
import { FigureLabel } from "../FigureLabel";
import { PriorOutline } from "./PriorOutline";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

/** A bar's tint, before the theme's tint strength. */
const BAR_TINT = 0.18;

type Props = {
  id: string;
  /** The place of the day in the authored days. */
  index: number;
  column: DayColumnPlace;
  /** How many reports lie in it on this frame. */
  numReports: number;
  /** Whether no more reports of this day are to come. */
  isComplete: boolean;
  /** How many it had in the earlier snapshot, and has in the revised one. */
  prior: number;
  revised: number;
  hasPriorOutline: boolean;
  countSize: FitTextSize;
  accent: string;
};

/**
 * One day: a bar of whole reports with their number over it, and the outline
 * of the bar it had in the earlier snapshot.
 */
export function DayColumn({
  id,
  index,
  column,
  numReports,
  isComplete,
  prior,
  revised,
  hasPriorOutline,
  countSize,
  accent,
}: Readonly<Props>): ReactNode {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const bar = getBarFromCount({ column, numReports });
  return (
    <g data-bin={id} data-prior={prior} data-revised={revised}>
      <rect
        data-bin-bar={id}
        {...bar}
        fill={accent}
        fillOpacity={scales.wash(BAR_TINT)}
      />
      {hasPriorOutline && prior > 0 ? (
        <PriorOutline
          {...{ id, accent }}
          bar={getBarFromCount({ column, numReports: prior })}
        />
      ) : null}
      <FigureLabel
        value={numReports}
        x={column.middle}
        y={getCountY({ numReports, isComplete })}
        width={COUNT.width}
        fontSize={countSize}
        fit={{ slotId: `eventBins.${index}.count`, fieldPath: ["records"] }}
      />
    </g>
  );
}
