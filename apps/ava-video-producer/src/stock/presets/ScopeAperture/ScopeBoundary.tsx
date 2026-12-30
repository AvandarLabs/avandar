import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FocusedQuestion } from "./FocusedQuestion";
import { OutsideCaption } from "./OutsideCaption";
import { ScopeHeading } from "./ScopeHeading";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Props as ApertureProps } from "./ScopeAperture";
import type { ReactNode } from "react";

type Props = Pick<ApertureProps, "frame" | "accent" | "input"> & {
  aperture: TextFitContainer;
  settledAperture: TextFitContainer;
};

/**
 * The aperture draws on as one dash over an outline normalised to this length,
 * so it is geometry, not a theme dash.
 */
const DRAW_ON_LENGTH = 1;

/** The full-field frame contracts around one explicitly authored question. */
export function ScopeBoundary({
  frame,
  accent,
  input,
  aperture,
  settledAperture,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g>
      <ScopeHeading {...{ frame, input, accent, id: "heading" }} />
      <StockRect
        data-aperture="true"
        x={aperture.left}
        y={aperture.top}
        width={aperture.width}
        height={aperture.height}
        rx={aperture.radius}
        fill="none"
        stroke={accent}
        strokeWidth={aperture.stroke * 2}
        pathLength={DRAW_ON_LENGTH}
        strokeDasharray={DRAW_ON_LENGTH}
        strokeDashoffset={
          DRAW_ON_LENGTH * (1 - motion.ramp(frame, 20, motion.scale(16)))
        }
      />
      <FocusedQuestion
        {...{ frame, input, accent, id: "question" }}
        aperture={settledAperture}
      />
      <OutsideCaption {...{ frame, input, accent, id: "outside" }} />
    </g>
  );
}
