import { Motion } from "../../../../motion";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PREVIEW_PANEL } from "./SplicePreview.constants";
import type { ReactNode } from "react";

/** The height the panel shows on its cue. */
const FOLDED_HEIGHT = 12;

/** The panel itself, folded to a strip at first. */
export function PreviewPanel({
  unfolding,
}: Readonly<{ unfolding: number }>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { left, top, width, height, corner } = PREVIEW_PANEL;
  return (
    <SteadyRect
      x={left}
      y={top}
      width={width}
      height={Motion.mix({ t: unfolding, from: FOLDED_HEIGHT, to: height })}
      rx={scales.corner(corner)}
      fill={color.surface}
      stroke={color.line}
    />
  );
}
