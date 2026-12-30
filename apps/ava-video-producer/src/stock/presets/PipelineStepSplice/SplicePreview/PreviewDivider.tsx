import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PREVIEW_PANEL } from "./SplicePreview.constants";
import type { ReactNode } from "react";

/** Its height on the canvas and its distance from the panel edges. */
const DIVIDER = { y: 488, inset: 24 };

/** The line between the two values. */
export function PreviewDivider(): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const left = PREVIEW_PANEL.left + DIVIDER.inset;
  const right = PREVIEW_PANEL.left + PREVIEW_PANEL.width - DIVIDER.inset;
  return (
    <SteadyShape
      shape={{ kind: "path", d: `M${left} ${DIVIDER.y}H${right}` }}
      profile={sketch.shape}
      stroke={color.line}
    />
  );
}
