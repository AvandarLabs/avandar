import { Eyebrow } from "../../graphics-common/Eyebrow";
import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { Text } from "../../graphics-common/Text";
import { getPlexusFieldTextSlots } from "../../presets/PlexusField/getPlexusFieldTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FieldConnections } from "./FieldConnections";
import { FieldParticles } from "./FieldParticles";
import { getParticlePointsFromFrame } from "./getParticlePointsFromFrame";
import type { PlexusFieldInput } from "../../presets/PlexusField/PlexusField.schema";
import type { Props } from "./PlexusField.types";
import type { ReactNode } from "react";

/** Renders the authored particle study for StockGraphic at a given frame. */
export function PlexusField(props: Readonly<Props>): ReactNode {
  const textSlots = useTextSlots(props.input);
  const style = GraphicThemeHooks.useGraphicProps({
    name: "PlexusField",
    props: {},
  });
  const { color, layout, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const margin = layout.graphic.margin;
  const right = GRAPHIC_WIDTH - margin;
  const points = getParticlePointsFromFrame({
    input: props.input,
    frame: props.frame,
    drift: motion.drift.distance,
  });
  const drawing = {
    ...props,
    style,
    color,
    sketch,
    shapes,
    margin,
    right,
    points,
    textSlots,
  };
  return (
    <g>
      <Eyebrow slotContext={textSlots[0]}>{textSlots[0].text}</Eyebrow>
      <FieldConnections {...drawing} />
      <FieldParticles {...drawing} />
      <Text
        role="footnote"
        x={textSlots[3].x}
        y={textSlots[3].y}
        anchor="end"
        slotContext={textSlots[3]}
      >
        {textSlots[3].text}
      </Text>
    </g>
  );
}

function useTextSlots(input: PlexusFieldInput) {
  const resolved = GraphicThemeHooks.useGraphicTheme();
  const semantic = GraphicThemeHooks.useGraphicTokens();
  const textSlots = getPlexusFieldTextSlots({
    input: input,
    theme: { ...resolved, semantic },
    canvas: { width: 960, height: 600 },
  });
  return textSlots;
}
