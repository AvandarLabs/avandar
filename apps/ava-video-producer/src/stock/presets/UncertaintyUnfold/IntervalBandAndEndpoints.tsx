import { Motion } from "../../../motion";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HatchPattern } from "./HatchPattern";
import type { UncertaintyLayout } from "./layout/getUncertaintyLayout";
import type { ReactNode } from "react";

type Props = {
  layout: UncertaintyLayout;
  /** From 0 closed on the estimate to 1 open to both bounds. */
  unfold: number;
  accent: string;
  patternId: string;
};

const BAND_REACH = 22;
const ENDPOINT_REACH = 30;

/** The hatched band between both bounds, and a tick on each of them. */
export function IntervalBandAndEndpoints({
  layout: { rulerY, pointX, lowerX, upperX },
  unfold,
  accent,
  patternId,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const left = Motion.mix({ t: unfold, from: pointX, to: lowerX });
  const right = Motion.mix({ t: unfold, from: pointX, to: upperX });
  const endpoints = [
    { x: left, marker: { "data-lower-endpoint": "true" } },
    { x: right, marker: { "data-upper-endpoint": "true" } },
  ];
  const ends = { y1: rulerY - ENDPOINT_REACH, y2: rulerY + ENDPOINT_REACH };
  return (
    <>
      <HatchPattern patternId={patternId} accent={accent} />
      <SteadyRect
        data-interval-band="true"
        x={left}
        y={rulerY - BAND_REACH}
        width={right - left}
        height={2 * BAND_REACH}
        fill={`url(#${patternId})`}
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.hairline)}
        strokeOpacity={unfold}
      />
      {endpoints.map(({ x, marker }, index) => {
        return (
          <SteadyShape
            key={index}
            shape={{ kind: "line", x1: x, x2: x, ...ends }}
            profile={tokens.sketch.shape}
            stroke={accent}
            strokeWidth={scales.stroke(tokens.stroke.default)}
            opacity={unfold}
            {...marker}
          />
        );
      })}
    </>
  );
}
