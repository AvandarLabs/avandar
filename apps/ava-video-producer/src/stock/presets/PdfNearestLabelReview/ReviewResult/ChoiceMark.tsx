import { propEq } from "@avandar/utils";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CHOICE_CUE, CHOICE_LINE_CUE } from "../reviewCues.constants";
import { getCardBox, PANEL, type Point } from "../reviewLayout.constants";
import { useCueTravel } from "../useCueTravel";
import type { Input } from "../PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

/** From the cards to the line beside them. */
const REACH = 18;

/** The part of a bent line that has been drawn so far. */
function _getPath({
  points,
  progress,
}: Readonly<{ points: readonly Point[]; progress: number }>): string {
  const lengths = points.slice(1).map(({ x, y }, index) => {
    return Math.hypot(x - points[index].x, y - points[index].y);
  });
  const whole = lengths.reduce((sum, length) => {
    return sum + length;
  }, 0);
  const steps = lengths.flatMap((length, index) => {
    const before = lengths.slice(0, index).reduce((sum, earlier) => {
      return sum + earlier;
    }, 0);
    const share = Math.min(1, (progress * whole - before) / length);
    const [from, to] = [points[index], points[index + 1]];
    return share > 0
      ? [
          `L${from.x + share * (to.x - from.x)} ${from.y + share * (to.y - from.y)}`,
        ]
      : [];
  });
  return [`M${points[0].x} ${points[0].y}`, ...steps].join(" ");
}

/** The name a person chose, and the line from it to the result. */
export function ChoiceMark({
  input,
  frame,
  accent,
}: Readonly<{ input: Input; frame: number; accent: string }>): ReactNode {
  const { corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("emphasis");
  const progress = useCueTravel({ frame, ...CHOICE_LINE_CUE });
  const box = getCardBox(
    input.labels.findIndex(propEq("id", input.reviewedLabelId ?? "")),
  );
  const right = box.x + box.width;
  const [top, bottom] = [box.y + box.height / 2, PANEL.y + PANEL.height / 6];
  const points = [
    { x: right, y: top },
    { x: right + REACH, y: top },
    { x: right + REACH, y: bottom },
    { x: right, y: bottom },
  ];
  return frame < CHOICE_CUE ? null : (
    <>
      <SteadyRect
        data-chosen-outline="true"
        {...box}
        rx={scales.corner(corner.chip)}
        fill="none"
        stroke={accent}
        strokeWidth={strokeWidth}
      />
      {frame >= CHOICE_LINE_CUE.cue ? (
        <g data-review-choice={input.reviewedLabelId}>
          <SteadyShape
            shape={{ kind: "path", d: _getPath({ points, progress }) }}
            profile={sketch.shape}
            fill="none"
            stroke={accent}
            strokeWidth={strokeWidth}
          />
        </g>
      ) : undefined}
    </>
  );
}
