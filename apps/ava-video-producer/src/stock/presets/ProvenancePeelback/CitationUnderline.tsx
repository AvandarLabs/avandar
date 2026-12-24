import { getTextBoundsFromRun } from "../../../textMetrics/getTextBoundsFromRun";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { getConservativeWidthFromText } from "../../text/getConservativeWidthFromText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCitationTargetFromSource } from "./getCitationTargetFromSource";
import { getPeelbackScheduleFromMotion } from "./getPeelbackScheduleFromMotion";
import { usePeelbackOpacity } from "./usePeelbackOpacity";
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

/** Underlines the first line of the cited excerpt, from its start. */
export function CitationUnderline({
  source,
  fitted,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { getOpacity } = usePeelbackOpacity(frame);
  const { underline } = getPeelbackScheduleFromMotion(motion);
  const { kind, y } = getCitationTargetFromSource(source);
  const { x } = fitted.slot;
  return kind === "excerpt" && frame >= underline.from ? (
    <SteadyShape
      shape={{
        kind: "line",
        x1: x,
        y1: y,
        x2: x + _getFirstLineWidth(fitted),
        y2: y,
      }}
      profile={tokens.sketch.shape}
      data-citation-underline={source.id}
      stroke={accent}
      strokeWidth={scales.stroke(tokens.stroke.hairline)}
      opacity={getOpacity(underline)}
    />
  ) : undefined;
}
