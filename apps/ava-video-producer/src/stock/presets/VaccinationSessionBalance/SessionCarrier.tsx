import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SESSION_GEOMETRY } from "./sessionGeometry.constants";
import type { ReactNode } from "react";

type Props = { frame: number };

const { openingY: TOP, wallClearance, unit } = SESSION_GEOMETRY;
const { left: LEFT, right: RIGHT, bottom, shelfY } = SESSION_GEOMETRY.carrier;
const OPEN_FROM = 16;
/** The carrier stands fully open by this frame, before any unit lifts. */
const OPEN_BY = 43;
/** What still shows of each lid half once it has slid into its wall. */
const LID_LIP = 6;

/** The two lid halves, meeting in the middle at 0 and parted at 1. */
function _getLidPath(progress: number): string {
  const reach = Motion.mix({
    t: progress,
    from: (RIGHT - LEFT) / 2,
    to: LID_LIP,
  });
  return `M${LEFT} ${TOP} H${LEFT + reach} M${RIGHT} ${TOP} H${RIGHT - reach}`;
}

/** How far the lid has parted, from 0 when closed to 1 when open. */
function _getLidProgress({
  frame,
  motion,
}: Readonly<
  Props & { motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion> }
>): number {
  const progress = motion.ramp(
    frame,
    OPEN_FROM,
    Math.min(motion.scale(20), OPEN_BY - OPEN_FROM),
    motion.entrance.easing,
  );
  return Math.min(1, Math.max(0, progress));
}

/**
 * The supply carrier and the shelf its units wait on. Its lid parts and
 * slides into the walls before the first unit rises, so nothing stands over
 * a port while units pass. Drawn once by `VaccinationSessionBalance`.
 */
export function SessionCarrier({ frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const shelfStroke = scales.stroke(tokens.stroke.hairline);
  const shelfLineY = shelfY + unit.height / 2 + wallClearance + shelfStroke / 2;
  return (
    <g>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${LEFT} ${TOP} V${bottom} H${RIGHT} V${TOP}`,
        }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
      <SketchedShape
        shape={{ kind: "path", d: `M${LEFT} ${shelfLineY} H${RIGHT}` }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeWidth={shelfStroke}
      />
      <g data-carrier-lid="opening">
        <SketchedShape
          shape={{
            kind: "path",
            d: _getLidPath(_getLidProgress({ frame, motion })),
          }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={tokens.color.textMuted}
          strokeWidth={scales.stroke(tokens.stroke.heavy)}
        />
      </g>
    </g>
  );
}
