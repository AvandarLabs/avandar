import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FieldConnections } from "./FieldConnections";
import { FieldParticles } from "./FieldParticles";
import { getParticlePointsFromFrame } from "./getParticlePointsFromFrame";
import { FOOTER_Y } from "./PlexusField.constants";
import type { Drawing, Props } from "./PlexusField.types";
import type { ReactNode } from "react";

const AMBIENT_CONNECTIONS_FIT = {
  slotId: "displayCopy.ambientConnections",
  fieldPath: ["displayCopy", "ambientConnections"],
} as const;
const DETERMINISTIC_FIELD_FIT = {
  slotId: "displayCopy.deterministicField",
  fieldPath: ["displayCopy", "deterministicField"],
} as const;

function usePlexusDrawing({
  input,
  frame,
  ...graphic
}: Readonly<Props>): Drawing {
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
    input,
    frame,
    drift: motion.drift.distance,
  });
  return {
    ...graphic,
    input,
    frame,
    style,
    color,
    sketch,
    shapes,
    margin,
    right,
    points,
  };
}

/** Renders the authored particle study for StockGraphic at a given frame. */
export function PlexusField({
  input,
  frame,
  ...graphic
}: Readonly<Props>): ReactNode {
  const drawing = usePlexusDrawing({ ...graphic, input, frame });
  return (
    <g>
      <Eyebrow fit={AMBIENT_CONNECTIONS_FIT}>
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["plexus-field"].ambientConnections,
        })}
      </Eyebrow>
      <FieldConnections {...drawing} />
      <FieldParticles {...drawing} />
      <Text
        role="footnote"
        x={drawing.right}
        y={FOOTER_Y}
        anchor="end"
        fit={DETERMINISTIC_FIELD_FIT}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["plexus-field"].deterministicField,
        })}
      </Text>
    </g>
  );
}
