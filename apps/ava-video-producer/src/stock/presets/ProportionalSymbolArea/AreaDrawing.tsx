import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { AreaLegend } from "./AreaLegend/AreaLegend";
import { AreaSite } from "./AreaSite/AreaSite";
import { useAreaTextSlots } from "./AreaTextSlotsContext";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ProportionalSymbolArea.schema";
import type { ReactNode } from "react";

type Props = Omit<GraphicProps, "id"> & { input: Input };

const SCENE_FADE_AT = 0;

/** Renders the proportional area canvas, sites, and legend. */
export function AreaDrawing({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const slots = useAreaTextSlots();
  const { color, stroke } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g opacity={motion.reveal(frame, SCENE_FADE_AT)}>
      <GeospatialLabels
        slots={slots}
        ids={["copy.context", "copy.before", "copy.after"]}
      />
      <StockRect
        x={48}
        y={148}
        width={400}
        height={400}
        fill={color.surface}
        stroke={color.line}
        strokeWidth={shapes.stroke(stroke.hairline)}
      />
      {input.sites.map((site, index) => {
        return (
          <AreaSite key={site.id} {...{ site, index, input, frame, accent }} />
        );
      })}
      <AreaLegend {...{ input, frame, accent }} />
    </g>
  );
}
