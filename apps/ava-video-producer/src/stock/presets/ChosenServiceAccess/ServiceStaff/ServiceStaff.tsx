import { Motion } from "../../../../motion";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ServicePlace } from "../getServiceAccessLayout/getServiceAccessLayout";
import type { ReactNode } from "react";

type Props = {
  /** The handle of the barrier the staff works at. */
  handle: ServicePlace;
  /** The hand: 0 at rest beside the body, 1 on the handle. */
  gripping: number;
  /** The height of the ground the staff member stands on. */
  groundY: number;
};

/** The size the staff member is drawn at, in front of the entrance. */
const SIZE = 72;
/** The shoulder: over the ground, and beside the handle it goes along with. */
const SHOULDER = { height: 37.5, besideHandle: 50 };
/** A resting hand, seen from the shoulder: where the glyph has its own. */
const RESTING_HAND = { x: -15, y: 7.5 };
/** How far out the elbow of a resting arm is, for the reach of the arm. */
const RESTING_ELBOW = 0.26;
/**
 * The upper arm and the forearm, while the hand is on the handle. They are long
 * enough for the elbow to bend out past the head, however high the handle is.
 */
const WORKING_BONE = 51;
const HAND_RADIUS = 3;

/** The elbow, which bends outward as far as the reach of the arm leaves. */
function _getElbow({
  shoulder,
  hand,
  gripping,
}: Readonly<{
  shoulder: ServicePlace;
  hand: ServicePlace;
  gripping: number;
}>): ServicePlace {
  const reach = { x: hand.x - shoulder.x, y: hand.y - shoulder.y };
  const length = Math.hypot(reach.x, reach.y);
  const out = Motion.mix({
    t: gripping,
    from: RESTING_ELBOW * length,
    to: Math.sqrt(Math.max(0, WORKING_BONE ** 2 - (length / 2) ** 2)),
  });
  return {
    x: shoulder.x + reach.x / 2 + (out * reach.y) / length,
    y: shoulder.y + reach.y / 2 - (out * reach.x) / length,
  };
}

/** The working arm: its hand goes to the handle, and moves with it. */
function _getArm({
  handle,
  gripping,
  groundY,
}: Readonly<Props>): Record<"shoulder" | "elbow" | "hand", ServicePlace> {
  const shoulder = {
    x: handle.x + SHOULDER.besideHandle,
    y: groundY - SHOULDER.height,
  };
  const hand = {
    x: Motion.mix({
      t: gripping,
      from: shoulder.x + RESTING_HAND.x,
      to: handle.x,
    }),
    y: Motion.mix({
      t: gripping,
      from: shoulder.y + RESTING_HAND.y,
      to: handle.y,
    }),
  };
  return { shoulder, hand, elbow: _getElbow({ shoulder, hand, gripping }) };
}

/** The staff member who works at the chosen entrance's barrier. */
export function ServiceStaff({
  handle,
  gripping,
  groundY,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const { shoulder, elbow, hand } = _getArm({ handle, gripping, groundY });
  return (
    <g data-staff>
      <PersonGlyph
        {...shoulder}
        size={SIZE}
        role="worker"
        color={color.highlight}
        omittedArms="left"
      />
      <SteadyShape
        data-staff-arm
        shape={{
          kind: "path",
          d: `M${shoulder.x} ${shoulder.y} L${elbow.x} ${elbow.y} L${hand.x} ${hand.y}`,
        }}
        profile={sketch.shape}
        stroke={color.highlight}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        data-staff-hand
        cx={hand.x}
        cy={hand.y}
        r={HAND_RADIUS}
        fill={color.highlight}
      />
    </g>
  );
}
