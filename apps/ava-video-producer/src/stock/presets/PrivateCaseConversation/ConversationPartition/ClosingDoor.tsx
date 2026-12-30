import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONVERSATION_LAYOUT } from "../PrivateCaseConversation.constants";
import { useConversationLine } from "../useConversationLine";
import type { ReactNode } from "react";

type Props = { closure: number };

/** Half as thick as the door's leaf. */
const HALF_THICKNESS = 4;
/** How far the hinge is above the doorway, so the open leaf clears it. */
const HINGE_RISE = 9;
/** The leaf laps over the wall by this much under the doorway. */
const LAP = 2;
/** From the hinge to the handle. */
const HANDLE_DISTANCE = 132;

/** The leaf's outline and its handle, turned about the hinge. */
function _getLeafFromClosure(closure: number): {
  d: string;
  knob: { x: number; y: number };
} {
  const { x, top, bottom } = CONVERSATION_LAYOUT.doorway;
  const hinge = { x, y: top - HINGE_RISE };
  const length = bottom + LAP - hinge.y;
  const angle = (closure * Math.PI) / 2;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  /** A point on the leaf, from the hinge along it and out from its middle. */
  const getPoint = ({
    along,
    out,
  }: Readonly<{ along: number; out: number }>): { x: number; y: number } => {
    return {
      x: hinge.x + along * cos - out * sin,
      y: hinge.y + along * sin + out * cos,
    };
  };
  const corners = [
    { along: 0, out: -HALF_THICKNESS },
    { along: length, out: -HALF_THICKNESS },
    { along: length, out: HALF_THICKNESS },
    { along: 0, out: HALF_THICKNESS },
  ].map((corner) => {
    const point = getPoint(corner);
    return `${point.x} ${point.y}`;
  });
  return {
    d: `M${corners.join(" L")} Z`,
    knob: getPoint({ along: HANDLE_DISTANCE, out: 0 }),
  };
}

/**
 * A door that swings shut. Open, it stands out into the waiting room over the
 * doorway. Its free end, with the handle, comes round and down to the wall.
 */
export function ClosingDoor({ closure }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const line = useConversationLine("door");
  const { d, knob } = _getLeafFromClosure(closure);
  return (
    <g data-separator-shape="door">
      <SteadyShape
        shape={{ kind: "path", d }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.accentAlt}
        fill={tokens.color.surface}
        strokeWidth={line}
      />
      <circle
        data-door-handle=""
        cx={knob.x}
        cy={knob.y}
        r={5}
        fill={tokens.color.accentAlt}
      />
    </g>
  );
}
