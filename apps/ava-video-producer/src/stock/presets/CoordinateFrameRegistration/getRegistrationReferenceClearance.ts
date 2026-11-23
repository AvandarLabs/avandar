import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import { hasVisibleInterfaceColor } from "../legacy/hasVisibleInterfaceColor";
import { getRegistrationReferenceGeometry } from "./getRegistrationReferenceGeometry";
import type { TextBounds } from "../../../textMetrics/textMetrics.types";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./CoordinateFrameRegistration.schema";
import type { RegistrationReferenceGeometry } from "./getRegistrationReferenceGeometry";

type ReferenceEnvelope = Readonly<{ xMin: number; xMax: number; yMax: number }>;
/**
 * Full-state envelopes of references and the conservative traveling-dot path.
 */
export function getRegistrationReferenceClearance(
  input: Input,
  theme: ResolvedVideoTheme,
): readonly ReferenceEnvelope[] {
  const progress = getChartMotionProgressBounds(theme, "travel");
  const stroke = theme.semantic.stroke.hairline * theme.semantic.stroke.scale;
  const hasLeader =
    stroke > 0 && hasVisibleInterfaceColor(theme.semantic.color.line);
  const hasTarget =
    stroke > 0 && hasVisibleInterfaceColor(theme.semantic.color.positive);
  const hasSource =
    theme.atomic.opacity["30"] > 0 &&
    hasVisibleInterfaceColor(theme.semantic.color.inactive);
  const hasMoving =
    hasVisibleInterfaceColor(theme.semantic.color.accent) &&
    (stroke > 0 || theme.atomic.opacity["60"] > 0);
  return input.landmarks.flatMap((point, index) => {
    const geometry = getRegistrationReferenceGeometry({
      ...point,
      index,
      targetX: point.x * input.transform.scaleX + input.transform.offsetX,
      targetY: point.y * input.transform.scaleY + input.transform.offsetY,
    });
    return [
      ...(hasMoving ? [_movingEnvelope(geometry, progress, stroke / 2)] : []),
      ...(hasLeader
        ? [
            {
              xMin: Math.min(geometry.target.x, geometry.leader.x) - stroke / 2,
              xMax: Math.max(geometry.target.x, geometry.leader.x) + stroke / 2,
              yMax: geometry.leader.y + stroke / 2,
            },
          ]
        : []),
      ...(hasTarget ? [_circleEnvelope(geometry.target, stroke / 2)] : []),
      ...(hasSource ? [_circleEnvelope(geometry.source, 0)] : []),
    ];
  });
}
function _circleEnvelope(
  circle: Readonly<{ x: number; y: number; radius: number }>,
  outset: number,
): ReferenceEnvelope {
  return {
    xMin: circle.x - circle.radius - outset,
    xMax: circle.x + circle.radius + outset,
    yMax: circle.y + circle.radius + outset,
  };
}
/** Ledger regions stay below reference paint when their x ranges overlap. */
export function getRegistrationReferenceBottom(
  ink: TextBounds,
  envelopes: readonly ReferenceEnvelope[],
): number {
  return Math.max(
    0,
    ...envelopes
      .filter((envelope) => {
        return ink.xMin <= envelope.xMax && ink.xMax >= envelope.xMin;
      })
      .map((envelope) => {
        return envelope.yMax;
      }),
  );
}

function _movingEnvelope(
  geometry: RegistrationReferenceGeometry,
  progress: Readonly<{ minimum: number; maximum: number }>,
  stroke: number,
): ReferenceEnvelope {
  const positions = [progress.minimum, progress.maximum].map((value) => {
    return {
      x: geometry.source.x + (geometry.target.x - geometry.source.x) * value,
      y: geometry.source.y + (geometry.target.y - geometry.source.y) * value,
    };
  });
  const radius = geometry.source.radius + stroke;
  return {
    xMin:
      Math.min(
        ...positions.map((point) => {
          return point.x;
        }),
      ) - radius,
    xMax:
      Math.max(
        ...positions.map((point) => {
          return point.x;
        }),
      ) + radius,
    yMax:
      Math.max(
        ...positions.map((point) => {
          return point.y;
        }),
      ) + radius,
  };
}
