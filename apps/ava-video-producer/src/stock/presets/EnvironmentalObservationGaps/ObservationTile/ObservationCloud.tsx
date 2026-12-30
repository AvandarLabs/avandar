import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OBSERVATION_MAP } from "../makeObservationLayoutFromInput";
import { OBSERVATION_CUES } from "../observationCues.constants";
import type { ReactNode } from "react";

/** Sheets on each other, so that the cloud is thinner at its edge. */
const SHEETS = [
  { inset: 6, step: "45" },
  { inset: 14, step: "60" },
  { inset: 24, step: "70" },
] as const;
/** How far it rises. It stays under the name of the map. */
const RISE = 6;
const LIFT_FRAMES = 20;
const WAVE = { width: 12, widest: 16 };
const WAVES = [175, 295]
  .map((y) => {
    const [crest, trough] = [y - 40, y + 40];
    return `M310 ${y} Q367 ${crest} 424 ${y} Q481 ${trough} 538 ${y} Q595 ${crest} 652 ${y} Q709 ${trough} 766 ${y} Q823 ${crest} 880 ${y}`;
  })
  .join(" ");

/** The cloud over the map, which hides what was read until it lifts. */
export function ObservationCloud({
  frame,
}: Readonly<{ frame: number }>): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { lift: from, lifted } = OBSERVATION_CUES;
  const lift = getSteadyProgress({
    frame,
    from,
    to: Math.min(from + motion.scale(LIFT_FRAMES), lifted),
    easing: motion.travel.easing,
  });
  const { x, y, width, height } = OBSERVATION_MAP;
  return lift >= 1 ? undefined : (
    <g
      data-cloud-layer
      opacity={1 - lift}
      transform={`translate(0 ${-RISE * lift})`}
    >
      {SHEETS.map(({ inset, step }) => {
        return (
          <rect
            key={inset}
            x={x + inset}
            y={y + inset}
            width={width - 2 * inset}
            height={height - 2 * inset}
            rx={scales.corner(corner.panel)}
            fill={color.elevated}
            fillOpacity={atomic.opacity[step]}
          />
        );
      })}
      <SteadyShape
        shape={{ kind: "path", d: WAVES }}
        profile={sketch.shape}
        stroke={color.inactive}
        strokeWidth={Math.min(scales.stroke(WAVE.width), WAVE.widest)}
        fill="none"
      />
    </g>
  );
}
