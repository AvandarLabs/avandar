import { Motion } from "../../../../motion";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARBON_CUES } from "../carbonCues.constants";
import { CARBON_PLACES } from "../carbonPlaces.constants";
import type { ReactNode } from "react";

const { inlet, valve } = CARBON_PLACES;
/** The gate goes a little past the pipe on both sides. */
const GATE_LEFT = inlet.x - inlet.width / 2 - 2;
const GATE_RIGHT = inlet.x + inlet.width / 2 + 2;
/** What still shows of a gate that has slid out of the pipe. */
const OPEN_GATE = 3;

/** The wheel beside the pipe and the gate across it, which it pulls out. */
export function CarbonValve({ frame }: Readonly<{ frame: number }>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const strokeWidth = useCappedStroke("emphasis");
  const open = getSteadyProgress({
    frame,
    from: CARBON_CUES.contact - 0.25,
    to: CARBON_CUES.opened,
    easing,
  });
  const { x, y, radius } = valve.wheel;
  const gateRight = Motion.mix({
    t: open,
    from: GATE_RIGHT,
    to: GATE_LEFT + OPEN_GATE,
  });
  const ink = { profile: sketch.shape, stroke: color.highlight };
  return (
    <>
      <SteadyShape
        {...ink}
        shape={{ kind: "path", d: `M${x + radius} ${y} H${GATE_LEFT}` }}
        strokeWidth={useCappedStroke("default")}
      />
      <g data-valve-gate>
        <SteadyShape
          {...ink}
          shape={{ kind: "path", d: `M${GATE_LEFT} ${y} H${gateRight}` }}
          strokeWidth={strokeWidth}
        />
      </g>
      <g data-transfer-valve>
        <SteadyShape
          {...ink}
          shape={{ kind: "circle", cx: x, cy: y, r: radius }}
          fill={color.surface}
        />
      </g>
    </>
  );
}
