import { Motion } from "../../../motion";
import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SESSION_GEOMETRY } from "./sessionGeometry.constants";
import { SessionWall } from "./SessionWall";
import type { ReactNode } from "react";

type Props = { frame: number };

const { openingY: TOP, wallClearance, unit } = SESSION_GEOMETRY;
const { left: LEFT, right: RIGHT, bottom, shelfY } = SESSION_GEOMETRY.carrier;
const OPEN_FROM = 16;
/** The carrier stands fully open by this frame, before any unit lifts. */
const OPEN_BY = 43;
/** What still shows of each lid half once it has slid into its wall. */
const LID_LIP = 6;
const BODY_PATH = `M${LEFT} ${TOP} V${bottom} H${RIGHT} V${TOP}`;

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
  return getForwardProgress({
    frame,
    from: OPEN_FROM,
    to: Math.min(OPEN_FROM + motion.scale(20), OPEN_BY),
    easing: motion.entrance.easing,
  });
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
  const lidPath = _getLidPath(_getLidProgress({ frame, motion }));
  return (
    <g>
      <path d={BODY_PATH} fill={tokens.color.surface} />
      <SessionWall
        getPath={() => {
          return BODY_PATH;
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
      <SessionWall
        getPath={(give) => {
          return `M${LEFT} ${shelfLineY + give} H${RIGHT}`;
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeWidth={shelfStroke}
      />
      <g data-carrier-lid="opening">
        <SessionWall
          getPath={() => {
            return lidPath;
          }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.textMuted}
          strokeWidth={scales.stroke(tokens.stroke.heavy)}
        />
      </g>
    </g>
  );
}
