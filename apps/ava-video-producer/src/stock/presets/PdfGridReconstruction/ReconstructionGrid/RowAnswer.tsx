import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GRID_WIDTH, GRID_X } from "../gridLayoutHelpers";
import { getAnswerStrength } from "../gridScheduleHelpers";
import type { ReactNode } from "react";

type Props = {
  region: "source" | "result";
  row: number | "head";
  y: number;
  height: number;
  frame: number;
  cue: number;
  accent: string;
};

/** Lights a row of the page together with the same row of the table. */
export function RowAnswer({
  region,
  row,
  y,
  height,
  frame,
  cue,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strength = getAnswerStrength({ frame, cue, motion });
  return strength > 0 ? (
    <rect
      data-row-answer={`${region}:${row}`}
      x={GRID_X[region]}
      width={GRID_WIDTH}
      {...{ y, height }}
      fill={accent}
      fillOpacity={scales.wash(atomic.opacity["16"])}
      opacity={strength}
    />
  ) : undefined;
}
