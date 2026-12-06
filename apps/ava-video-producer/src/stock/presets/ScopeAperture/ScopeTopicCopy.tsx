import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TopicLabel } from "./TopicLabel";
import type { Input } from "./ScopeAperture.schema";
import type { ReactNode } from "react";
/** Inputs for ScopeTopicCopy. */
type Props = {
  index: number;
  offset: { x: number; y: number };
  topic: Input["topics"][number];
  accent: string;
};
/** A topic label keeps its full authored text clear of the rule stroke. */
export function ScopeTopicCopy({
  topic,
  accent,
  index,
  offset,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <TopicLabel
        offset={offset}
        index={index}
        topic={topic}
        color={topic.included ? accent : tokens.color.textMuted}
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
