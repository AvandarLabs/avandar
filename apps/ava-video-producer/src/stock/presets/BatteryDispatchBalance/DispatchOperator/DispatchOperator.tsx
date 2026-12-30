import { Motion } from "../../../../motion";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DecisionLabels } from "./DecisionLabels";
import { DispatchButton } from "./DispatchButton";
import type { Input } from "../BatteryDispatchBalance.schema";
import type { ReactNode } from "react";

type Props = {
  decision: Input["decision"];
  /** How far the hand is toward the button, from 0 to 1. */
  reach: number;
  isPressed: boolean;
  accent: string;
};

const BUTTON = { x: 480, y: 105 } as const;
const SHOULDER = { x: 445, y: 106 } as const;
const RESTING_HAND = { x: 449, y: 111 } as const;
const HAND_RADIUS = 3;

/** The operator, whose press on the button starts the dispatch. */
export function DispatchOperator({
  decision,
  reach,
  isPressed,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const color = tokens.color.accentAlt;
  const hand = {
    x: Motion.mix({ t: reach, from: RESTING_HAND.x, to: BUTTON.x }),
    y: Motion.mix({ t: reach, from: RESTING_HAND.y, to: BUTTON.y }),
  };
  return (
    <g>
      <DecisionLabels decision={decision} />
      <PersonGlyph x={439} y={106} size={32} role="worker" color={color} />
      <DispatchButton position={BUTTON} {...{ isPressed, accent }} />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M ${SHOULDER.x} ${SHOULDER.y} L ${hand.x} ${hand.y}`,
        }}
        profile={tokens.sketch.shape}
        stroke={color}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
      <circle
        data-dispatch-hand="true"
        cx={hand.x}
        cy={hand.y}
        r={HAND_RADIUS}
        fill={color}
      />
    </g>
  );
}
