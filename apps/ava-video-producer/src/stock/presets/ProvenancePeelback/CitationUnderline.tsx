import { getTextBoundsFromRun } from "../../../textMetrics/getTextBoundsFromRun";
import { SketchedShape } from "../../primitives/SketchedShape";
import { getConservativeWidthFromText } from "../../text/getConservativeWidthFromText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ProvenancePeelback.schema";
import type { ReactNode } from "react";

type Props = {
  source: Input["sources"][number];
  fitted: StockTextLayout;
  frame: number;
  accent: string;
};
function _getFirstLineWidth(fitted: StockTextLayout): number {
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     The Classic underline is as long as the frozen width estimate. */
  if (fitted.profile === "classic") {
    return Math.min(
      fitted.slot.width,
      getConservativeWidthFromText({
        text: fitted.lines[0] ?? "",
        fontSize: fitted.slot.fontSize,
      }),
    );
  }
  const firstLine = fitted.layout.lines[0];
  return firstLine?.run.graphemes.length
    ? getTextBoundsFromRun({
        run: firstLine.run,
        anchor: "start",
        baseline: fitted.slot.y,
      }).xMax
    : 0;
}

/** Underline only the selected source's first actual excerpt line. */
export function CitationUnderline({
  source,
  fitted,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { x, y } = fitted.slot;
  const width = _getFirstLineWidth(fitted);
  return (
    <SketchedShape
      shape={{ kind: "line", x1: x, y1: y + 4, x2: x + width, y2: y + 4 }}
      profile={tokens.sketch.shape}
      data-citation-underline={source.id}
      stroke={accent}
      strokeWidth={scales.stroke(tokens.stroke.hairline)}
      opacity={motion.ramp(frame, 82, motion.scale(22))}
    />
  );
}
