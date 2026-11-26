import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyCheckedRawText } from "../ConvoyCheckedRawText";
import { getConvoyRouteFromRole } from "../getConvoyRouteFromRole";
import { ArrivalGate } from "./ArrivalGate";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
function _buildDepotPath(origin: Readonly<{ x: number; y: number }>): string {
  const x = 80 + origin.x * 800 - 20;
  const y = 180 + origin.y * 280 - 22;
  return `M${x} ${y} v-20 l20 -15 l20 15 v20 Z`;
}

/** Numbered depot, receiving gate and branch junction match the label rail. */
export function ConvoyLandmarks({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const valueStyle = tokens.text.graphic.value;
  const points = getConvoyRouteFromRole({ input, role: "blocked" }).points;
  const destination = points[points.length - 1];
  return (
    <g>
      {[points[0], destination, points[1]].map((point, index) => {
        return (
          <ConvoyCheckedRawText
            key={index}
            slotId={`landmarks.${index}`}
            fill={tokens.color.accentAlt}
          >
            <text
              x={80 + point.x * 800}
              y={180 + point.y * 280 + 44}
              fill={tokens.color.accentAlt}
              fontFamily={valueStyle.fontFamily}
              fontWeight={valueStyle.fontWeight}
              fontSize={valueStyle.fontSize}
              textAnchor="middle"
            >
              {index + 1}
            </text>
          </ConvoyCheckedRawText>
        );
      })}
      <SketchedShape
        shape={{ kind: "path", d: _buildDepotPath(points[0]) }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={tokens.color.accentAlt}
      />
      <ArrivalGate destination={destination} frame={frame} accent={accent} />
    </g>
  );
}
