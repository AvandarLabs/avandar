import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MERGE, MERGE_GLYPH } from "./SourceMerge.constants";
import type { ReactNode } from "react";

type Props = Readonly<{ accent: string }>;

/** The hub's disc and merge glyph, without its label or confirmation ring. */
export function MergeHubShape({ accent }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <SteadyShape
        shape={{
          kind: "circle",
          cx: MERGE.x,
          cy: MERGE.y,
          r: style.mergeRadius,
        }}
        profile={sketch.shape}
        fill={color.surface}
        stroke={accent}
        strokeOpacity={style.mergeStrokeAlpha}
        strokeWidth={shapes.stroke(style.mergeStrokeWidth)}
      />
      <SteadyShape
        shape={{ kind: "path", d: MERGE_GLYPH }}
        profile={sketch.shape}
        fill="none"
        stroke={accent}
        strokeWidth={shapes.stroke(style.glyphWidth)}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}
