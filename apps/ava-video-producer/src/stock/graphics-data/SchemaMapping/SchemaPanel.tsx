import { Arrive } from "../../graphics-common/Arrive/Arrive";
import { Panel } from "../../graphics-common/Panel";
import { Text } from "../../graphics-common/Text";
import { getSchemaMappingPanelLayout } from "../../presets/SchemaMapping/getSchemaMappingPanelLayout";
import { SketchedShape } from "../../primitives/SketchedShape";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  DIVIDER_Y,
  PANEL_HEIGHT,
  PANEL_TOP,
  PANEL_WIDTH,
} from "./SchemaMapping.constants";
import type { ReactNode } from "react";

type Props = {
  x: number;
  title: string;
  frame: number;
  index: number;
};
/** One side panel of the mapping: its title and the divider under it. */
export function SchemaPanel({ x, title, frame, index }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SchemaMapping",
    props: {},
  });
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const text = getSchemaMappingPanelLayout({
    title,
    index,
    theme: GraphicThemeHooks.useGraphicTheme(),
  }).title;
  return (
    <Arrive frame={frame} index={index}>
      <Panel x={x} y={PANEL_TOP} width={PANEL_WIDTH} height={PANEL_HEIGHT}>
        <Text
          role="panelTitle"
          x={text.x}
          y={text.y}
          fit={getFitFromSlot(text)}
        >
          {title}
        </Text>
        <SketchedShape
          shape={{
            kind: "line",
            x1: x,
            y1: DIVIDER_Y,
            x2: x + PANEL_WIDTH,
            y2: DIVIDER_Y,
          }}
          profile={sketch.shape}
          stroke={color.line}
          strokeWidth={shapes.stroke(style.dividerWidth)}
        />
      </Panel>
    </Arrive>
  );
}
