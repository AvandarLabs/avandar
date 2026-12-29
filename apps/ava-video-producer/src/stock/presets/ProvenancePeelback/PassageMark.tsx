import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCitationTargetFromSource } from "./getCitationTargetFromSource";
import { getPeelbackScheduleFromMotion } from "./getPeelbackScheduleFromMotion";
import { usePeelbackOpacity } from "./usePeelbackOpacity";
import type { Input } from "./ProvenancePeelback.schema";
import type { ReactNode } from "react";

type Props = {
  source: Input["sources"][number];
  frame: number;
  accent: string;
};

/** From the sheet's border to its words, which start at 16. */
const MARK = { from: 4, to: 11 };

/**
 * A short line inside the selected sheet, level with the link outside it. The
 * border stays whole between the two. A sheet without words has no mark.
 */
export function PassageMark({
  source,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { getOpacity } = usePeelbackOpacity(frame);
  const { underline } = getPeelbackScheduleFromMotion(motion);
  const { kind, y } = getCitationTargetFromSource(source);
  return frame >= underline.from && kind !== "edge" ? (
    <SteadyShape
      shape={{ kind: "path", d: `M${MARK.from} ${y}H${MARK.to}` }}
      profile={tokens.sketch.shape}
      data-passage-mark={kind}
      stroke={accent}
      strokeWidth={scales.stroke(tokens.stroke.hairline)}
      opacity={getOpacity(underline)}
    />
  ) : undefined;
}
