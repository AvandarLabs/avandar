import { Arrive } from "../../graphics-common/Arrive/Arrive";
import { Text } from "../../graphics-common/Text";
import { getSourceMergeStaticTextSlots } from "../../presets/SourceMerge/getSourceMergeStaticTextSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MERGE, MERGE_GLYPH } from "./SourceMerge.constants";
import type { ReactNode } from "react";

type Props = Readonly<{
  frame: number;
  accent: string;
}>;

function useMergeNodeDrawing() {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const { merge } = getSourceMergeStaticTextSlots(
    GraphicThemeHooks.useGraphicTheme(),
  );
  return { style, color, sketch, shapes, merge };
}

/** The node where every source edge meets, with its glyph and label. */
export function MergeNode({ frame, accent }: Props): ReactNode {
  const { style, color, sketch, shapes, merge } = useMergeNodeDrawing();
  return (
    <Arrive frame={frame} at={24}>
      <SketchedShape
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
      <SketchedShape
        shape={{ kind: "path", d: MERGE_GLYPH }}
        profile={sketch.shape}
        fill="none"
        stroke={accent}
        strokeWidth={shapes.stroke(style.glyphWidth)}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Text
        role="note"
        x={merge.x}
        y={merge.y}
        anchor="middle"
        fit={getFitFromSlot(merge)}
      >
        {merge.text}
      </Text>
    </Arrive>
  );
}
