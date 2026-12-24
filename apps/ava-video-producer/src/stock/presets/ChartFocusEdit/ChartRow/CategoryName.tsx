import { Motion } from "../../../../motion";
import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { FIGURE_HEIGHT, LABEL_GAP } from "../getChartLayoutFromInput";
import { getTrailingSpaceFromLayout } from "../getTrailingSpaceFromLayout";
import { NameLaneGuide } from "./NameLaneGuide";
import { NAME_FONT_SIZE, NAME_WIDTH, useCategoryName } from "./useCategoryName";
import type { Input } from "../ChartFocusEdit.schema";
import type { ReactNode } from "react";

type Props = {
  category: Input["categories"][number];
  index: number;
  hasGuide: boolean;
  /** The middle of its bar. */
  centerY: number;
  /** The left end of the bar. */
  zeroX: number;
  /** How far the name is on its way to the bar. */
  move: number;
  /** How far the guide along the lane has appeared. */
  guide: number;
};

/** Where the outer lane starts that names stand in at first. */
const LANE_LEFT = 20;

/**
 * A category's name. It moves as one piece from the outer lane to the place
 * just before zero, level with its bar all the way. Names are set flush right
 * in both places, so that they all move by the same distance.
 */
export function CategoryName({
  category,
  index,
  hasGuide,
  centerY,
  zeroX,
  move,
  guide,
}: Readonly<Props>): ReactNode {
  const middleY = centerY + (FIGURE_HEIGHT * NAME_FONT_SIZE) / 2;
  const fitted = useCategoryName({ category, index, zeroX, middleY });
  if (!fitted) {
    return null;
  }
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
          id={category.id}
          left={LANE_LEFT}
          right={LANE_LEFT + NAME_WIDTH}
          y={middleY + rise / 2}
          progress={guide}
        />
      ) : undefined}
      <g
        data-category-label={category.id}
        transform={`translate(${x} ${middleY - rise / 2})`}
      >
        {/* The moving group supplies the place of the fitted lines. */}
        <PaintedFitText fitted={fitted} position={{ x: 0, y: 0 }} />
      </g>
    </>
  );
}
