import { Motion } from "../../../../motion";
import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { NAME_WIDTH } from "../chartLabels/useCategoryNames";
import { LABEL_GAP } from "../getChartLayoutFromInput";
import { getTrailingSpaceFromLayout } from "../getTrailingSpaceFromLayout";
import { NameLaneGuide } from "./NameLaneGuide";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  /** The category it stands for. */
  id: string;
  /** The name, measured next to its bar. */
  fitted: StockTextLayout;
  /** The left end of the bar. */
  zeroX: number;
  /** How far the name is on its way to the bar. */
  move: number;
  /** Whether the guide along its old lane is there. */
  hasGuide: boolean;
};

/** Where the outer lane starts that names stand in at first. */
const LANE_LEFT = 20;

/**
 * A category's name. It moves as one piece from the outer lane to the place
 * just before zero, level with its bar all the way. Names are set flush right
 * in both places, so that they all move by the same distance.
 */
export function CategoryName({
  id,
  fitted,
  zeroX,
  move,
  hasGuide,
}: Readonly<Props>): ReactNode {
  const middleY = fitted.slot.y;
  const rise = getLastBaselineRise(fitted);
  // The space after the last letter is part of a line, but nothing is painted
  // there, so it reaches past the place where the letters end.
  const x =
    Motion.mix({
      t: move,
      from: LANE_LEFT + NAME_WIDTH,
      to: zeroX - LABEL_GAP,
    }) + getTrailingSpaceFromLayout(fitted);
  return (
    <>
      {hasGuide ? (
        <NameLaneGuide
          id={id}
          left={LANE_LEFT}
          right={LANE_LEFT + NAME_WIDTH}
          y={middleY + rise / 2}
        />
      ) : undefined}
      <g
        data-category-label={id}
        transform={`translate(${x} ${middleY - rise / 2})`}
      >
        {/* The moving group supplies the place of the fitted lines. */}
        <PaintedFitText fitted={fitted} position={{ x: 0, y: 0 }} />
      </g>
    </>
  );
}
