import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ServicePoint, ServiceWorkerPose } from "./getWorkerFromSteps";
import type { ReactNode } from "react";

type Props = { pose: ServiceWorkerPose };

/** The heaviest arm that passes through the opening of the case. */
const HEAVIEST = 4;
/** The radius of a hand that holds something. */
const HAND = 5;
/** The elbow, as a share of the way from the hand to the shoulders. */
const ELBOW = { x: 0.1, y: 0.5 };

/** An arm that goes up beside what the hand holds, then to the shoulders. */
function _getArmPath({
  body,
  hand,
}: Readonly<{ body: ServicePoint; hand: ServicePoint }>): string {
  const elbow = {
    x: hand.x + (body.x - hand.x) * ELBOW.x,
    y: hand.y + (body.y - hand.y) * ELBOW.y,
  };
  return `M${body.x} ${body.y} L${elbow.x} ${elbow.y} L${hand.x} ${hand.y}`;
}

/** The worker below the case, with both arms wherever the swap needs them. */
export function ServiceWorker({
  pose: { body, hold, ...hands },
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("emphasis"), HEAVIEST);
  return (
    <g>
      <g data-worker-body="true">
        <PersonGlyph
          x={body.x}
          y={body.y}
          role="participant"
          color={color.highlight}
          omittedArms="both"
        />
      </g>
      {(["left", "right"] as const).map((side) => {
        const hand = hands[side];
        return (
          <g key={side} data-service-arm={side}>
            <SteadyShape
              shape={{ kind: "path", d: _getArmPath({ body, hand }) }}
              profile={sketch.shape}
              fill="none"
              stroke={color.highlight}
              strokeWidth={strokeWidth}
            />
            {hold[side] > 0 ? (
              <circle
                data-service-hand="true"
                cx={hand.x}
                cy={hand.y}
                r={HAND * hold[side]}
                fill={color.highlight}
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
