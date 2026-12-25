import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BENCH } from "./getMaterialBoardFromInput";
import type { Point } from "./getMaterialBoardFromInput";
import type { MaterialScene } from "./getMaterialSceneFromFrame";
import type { ReactNode } from "react";

type Props = { id: string; scene: MaterialScene; accent: string };

const PERSON_SIZE = 84;
/** The shoulders, as seen from the hand at rest. */
const SHOULDER = { x: -17.5, y: 124 };
/** How far below the shoulders the elbow bends, at most. */
const LOWEST_ELBOW = 26;
/** From this depth on the forearm hangs straight down. */
const FOREARM = 30;
const STRAIGHT_FROM = 40;
const HAND = { holding: 4, empty: 2.5 };
/** The room over the bench in which the operator can be seen. */
const OVER_BENCH = { x: 0, y: 60, width: 960 };

/**
 * The arm down to the hand. Low over the bench the forearm hangs straight, so
 * that it passes between the parts that stand there.
 */
function _getArmPath({
  shoulder,
  hand,
}: Readonly<{ shoulder: Point; hand: Point }>): string {
  const depth = hand.y - shoulder.y;
  const elbow = {
    x:
      shoulder.x +
      (hand.x - shoulder.x) * Math.min(1, Math.max(0, depth / STRAIGHT_FROM)),
    y: shoulder.y + Math.min(LOWEST_ELBOW, Math.max(0, depth - FOREARM)),
  };
  return `M${shoulder.x} ${shoulder.y}L${elbow.x} ${elbow.y}L${hand.x} ${hand.y}`;
}

/** The operator behind the bench, who takes one part after another. */
export function MaterialOperator({
  id,
  scene: { activePart, hand, isHolding },
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const shoulder = { x: hand.x + SHOULDER.x, y: SHOULDER.y };
  const clipId = `${id}-over-bench`;
  return (
    <g data-operator="physical">
      <clipPath id={clipId}>
        <rect {...OVER_BENCH} height={BENCH.edge - OVER_BENCH.y} />
      </clipPath>
      <g data-operator-body="physical" clipPath={`url(#${clipId})`}>
        <PersonGlyph
          x={shoulder.x}
          y={shoulder.y}
          size={PERSON_SIZE}
          color={accent}
          omittedArms="right"
        />
      </g>
      <g data-operator-arm="right">
        <SteadyShape
          shape={{ kind: "path", d: _getArmPath({ shoulder, hand }) }}
          profile={sketch.shape}
          fill="none"
          stroke={accent}
          strokeWidth={strokeWidth}
        />
      </g>
      <circle
        data-hand="contact"
        data-active-part={activePart}
        cx={hand.x}
        cy={hand.y}
        r={isHolding ? HAND.holding : HAND.empty}
        fill={accent}
      />
    </g>
  );
}
