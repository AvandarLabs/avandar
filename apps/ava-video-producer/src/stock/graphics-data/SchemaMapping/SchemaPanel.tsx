import { Arrive } from "../../graphics-common/Arrive/Arrive";
import { Panel } from "../../graphics-common/Panel";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MappingText } from "./MappingText";
import {
  DIVIDER_Y,
  PANEL_HEIGHT,
  PANEL_TOP,
  PANEL_WIDTH,
  TITLE_INSET,
  TITLE_Y,
} from "./SchemaMapping.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

const PANEL_CUE = 12;

type Props = {
  x: number;
  title: string;
  frame: number;
  index: number;
};
function usePanelTitleFit({
  x,
  index,
}: Readonly<{ x: number; index: number }>): TextFitHint {
  const panel = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const field = index === 0 ? "sourceLabel" : "targetLabel";
  const container = {
    left: x,
    top: PANEL_TOP,
    width: PANEL_WIDTH,
    height: PANEL_HEIGHT,
    radius: shapes.corner(panel.radius),
    stroke: shapes.stroke(panel.strokeWidth) / 2,
  };
  return {
    slotId: field,
    fieldPath: [field],
    classicReference: { fontId: "arial", fontSize: 23, width: 246 },
    container,
    unsupportedGeometry: sketch.box.roughness ? "rough-pill" : undefined,
  };
}

/** One side panel of the mapping: its title and the divider under it. */
export function SchemaPanel({ x, title, frame, index }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SchemaMapping",
    props: {},
  });
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const fit = usePanelTitleFit({ x, index });
  return (
    <Arrive frame={frame} index={index} at={PANEL_CUE}>
      <Panel x={x} y={PANEL_TOP} width={PANEL_WIDTH} height={PANEL_HEIGHT}>
        <MappingText
          frame={frame}
          index={index}
          at={PANEL_CUE}
          role="panelTitle"
          x={x + TITLE_INSET}
          y={TITLE_Y}
          fit={fit}
        >
          {title}
        </MappingText>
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
