import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FLOOR_Y, OBJECT_SIDES } from "../remedyLayout.constants";
import type { ObjectPose } from "../getObjectPose";
import type { ReactNode } from "react";

type Props = { object: ObjectPose; accent: string };

/** The top of the table that the lamp stands on. */
const TABLE_Y = 435;
const BASE = { x: 434, y: 420, width: 94, height: 13 };
const SWITCH = { width: 19, height: 11 };
const SHADE = "M458 250 H502 L534 306 H426 Z";
const LIGHT = `M434 308 L418 ${TABLE_Y - 1} H542 L526 308 Z`;

/** The table's top and legs, and the lamp's stem. */
function _getStandPath(): string {
  const [left, right] = OBJECT_SIDES;
  const legs = [left + 11, right - 11].map((x) => {
    return `M${x} ${TABLE_Y} V${FLOOR_Y}`;
  });
  return `M${left} ${TABLE_Y} H${right} ${legs.join(" ")} M515 ${BASE.y} V306`;
}

/**
 * A lamp on a table, with its switch on the base and its bulb under the shade.
 * The light it throws grows with the pose, and there is none while it is off.
 */
export function LampObject({
  object: { light, control },
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = useCappedStroke("default");
  const line = { profile: sketch.shape, strokeWidth };
  const card = { fill: color.surface, stroke: accent };
  return (
    <g>
      <SteadyShape
        {...line}
        shape={{ kind: "path", d: _getStandPath() }}
        stroke={quiet}
      />
      {light > 0 ? (
        <path
          data-light="authored"
          d={LIGHT}
          fill={color.highlight}
          opacity={light * atomic.opacity["35"]}
        />
      ) : undefined}
      <SteadyShape {...line} {...card} shape={{ kind: "path", d: SHADE }} />
      <rect
        data-object-operation="handle"
        x={control.x - SWITCH.width / 2}
        y={control.y}
        width={SWITCH.width}
        height={SWITCH.height}
        rx={scales.corner(2)}
        fill={accent}
      />
      <SteadyRect
        {...BASE}
        {...card}
        rx={scales.corner(3)}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
