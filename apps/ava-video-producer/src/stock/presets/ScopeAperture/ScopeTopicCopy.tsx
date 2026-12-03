import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ScopeCheckedText } from "./ScopeCheckedText";
import type { Input } from "./ScopeAperture.schema";
import type { ReactNode } from "react";
/** Inputs for ScopeTopicCopy. */
type Props = { topic: Input["topics"][number]; index: number; accent: string };
/** A topic label keeps its full authored text clear of the rule stroke. */
export function ScopeTopicCopy({
  topic,
  index,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <ScopeCheckedText
        slotId={`topics.${index}.label`}
        color={topic.included ? accent : tokens.color.textMuted}
        localOrigin
      />
      <SketchedShape
        shape={{ kind: "path", d: "M-38 -20 H38" }}
        profile={tokens.sketch.shape}
        stroke={topic.included ? accent : tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
    </>
  );
}
