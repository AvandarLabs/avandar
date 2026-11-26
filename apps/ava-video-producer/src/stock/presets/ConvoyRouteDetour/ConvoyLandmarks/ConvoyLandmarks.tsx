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

function _getLandmarkEntries(
  points: ReadonlyArray<Readonly<{ x: number; y: number }>>,
): ReadonlyArray<
  Readonly<{
    slotId: string;
    point: Readonly<{ x: number; y: number }>;
    number: number;
  }>
> {
  return [
    { slotId: "landmarks.0", point: points[0], number: 1 },
    { slotId: "landmarks.1", point: points[points.length - 1], number: 2 },
    { slotId: "landmarks.2", point: points[1], number: 3 },
  ];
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
      {_getLandmarkEntries(points).map(({ slotId, point, number }) => {
        return (
          <ConvoyCheckedRawText
            key={slotId}
            slotId={slotId}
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
              {number}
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
