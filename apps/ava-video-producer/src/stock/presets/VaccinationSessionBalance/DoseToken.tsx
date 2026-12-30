import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getColorFromMix } from "./getColorFromMix";
import { getUnitPoseFromRoute } from "./getUnitPoseFromRoute";
import { SESSION_GEOMETRY } from "./sessionGeometry.constants";
import type { SessionUnitRoute } from "./getSessionLayoutFromInput/getSessionLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  route: SessionUnitRoute;
  index: number;
  numUnits: number;
  frame: number;
  accent: string;
};

const { width: WIDTH, height: HEIGHT } = SESSION_GEOMETRY.unit;
const FIRST_REVEAL_AT = 12;
/** Every unit is fully visible on the shelf by this frame. */
const ALL_REVEALED_AT = 43;

/** Reveal opacity of a unit, fitted so the last one ends in time. */
function _getRevealOpacity({
  frame,
  index,
  numUnits,
  motion,
}: Readonly<
  Pick<Props, "frame" | "index" | "numUnits"> & {
    motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  }
>): number {
  const available = ALL_REVEALED_AT - FIRST_REVEAL_AT;
  const duration = Math.min(motion.reveal.duration, available / 2);
  const stagger = Math.min(
    motion.stagger.list,
    (available - duration) / Math.max(1, numUnits - 1),
  );
  return motion.ramp(
    frame,
    FIRST_REVEAL_AT + index * stagger,
    duration,
    motion.reveal.easing,
  );
}

/**
 * One stock unit, drawn by `VaccinationSessionBalance` as the same element
 * on every frame. It is neutral on the shelf, takes the accent as it leaves
 * the carrier, and takes the loss color only inside the loss tray.
 */
export function DoseToken({
  route,
  index,
  numUnits,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const pose = getUnitPoseFromRoute({
    route,
    frame,
    easing: motion.travel.easing,
  });
  return (
    <rect
      data-dose={route.id}
      data-outcome={route.outcome}
      data-recipient-id={route.recipientId ?? undefined}
      x={pose.x - WIDTH / 2}
      y={pose.y - HEIGHT / 2}
      width={WIDTH}
      height={HEIGHT}
      rx={scales.corner(2)}
      fill={getColorFromMix({
        t: pose.lossContact,
        from: getColorFromMix({
          t: pose.liftProgress,
          from: color.inactive,
          to: accent,
        }),
        to: color.highlight,
      })}
      opacity={_getRevealOpacity({ frame, index, numUnits, motion })}
    />
  );
}
