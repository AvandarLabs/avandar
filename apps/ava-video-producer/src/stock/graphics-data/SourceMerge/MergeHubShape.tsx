import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MERGE, MERGE_GLYPH } from "./SourceMerge.constants";
import { useMergeHub } from "./useMergeHub";
import { useMergeLines } from "./useMergeLines";
import type { ReactNode } from "react";

type Props = { accent: string };

/** The hub's disc and merge glyph, without its label or confirmation ring. */
export function MergeHubShape({ accent }: Readonly<Props>): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const { radius } = useMergeHub();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { rim, glyph } = useMergeLines();
  return (
    <>
      <SteadyShape
        shape={{
          kind: "circle",
          cx: MERGE.x,
          cy: MERGE.y,
          r: radius,
        }}
        profile={sketch.shape}
        fill={color.surface}
        stroke={accent}
        strokeOpacity={style.mergeStrokeAlpha}
        strokeWidth={rim}
      />
      <SteadyShape
        shape={{ kind: "path", d: MERGE_GLYPH }}
        profile={sketch.shape}
        fill="none"
        stroke={accent}
        strokeWidth={glyph}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}
