import { SketchedShape } from "../../primitives/SketchedShape";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCitationUnderlineGeometry } from "./getCitationUnderlineGeometry";
import type { Input } from "./ProvenancePeelback.schema";
import type { ReactNode } from "react";

type Props = {
  source: Input["sources"][number];
  sourceIndex: number;
  frame: number;
  accent: string;
};
/** Underline only the selected source's first actual excerpt line. */
export function CitationUnderline({
  source,
  sourceIndex,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const excerptSlot = useStockWrappedTextSlot(`sources.${sourceIndex}.excerpt`);
  const { x1, x2, y } = getCitationUnderlineGeometry(excerptSlot);
  return (
    <SketchedShape
      shape={{ kind: "line", x1, y1: y, x2, y2: y }}
      profile={tokens.sketch.shape}
      data-citation-underline={source.id}
      stroke={accent}
      strokeWidth={scales.stroke(tokens.stroke.hairline)}
      opacity={motion.ramp(frame, 82, motion.scale(22))}
    />
  );
}
