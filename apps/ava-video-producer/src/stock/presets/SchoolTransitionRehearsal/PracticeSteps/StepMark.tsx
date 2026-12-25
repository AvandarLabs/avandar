import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StepState } from "../useRehearsalScene";
import type { ReactNode } from "react";

type Props = { x: number; y: number; state: StepState; accent: string };

/** The ring of a step, which gets its tick once the step is done. */
export function StepMark({ x, y, state, accent }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const [ringWidth, tickWidth] = [
    useCappedStroke("default"),
    useCappedStroke("emphasis"),
  ];
  return (
    <g data-step-mark={state}>
      <SteadyShape
        shape={{ kind: "circle", cx: x, cy: y, r: 11 }}
        profile={sketch.shape}
        stroke={state === "upcoming" ? quiet : accent}
        strokeWidth={ringWidth}
      />
      {state === "done" ? (
        <g data-step-tick="">
          <SteadyShape
            shape={{
              kind: "path",
              d: `M${x - 5} ${y} L${x - 1} ${y + 4} L${x + 5} ${y - 4}`,
            }}
            profile={sketch.shape}
            stroke={accent}
            strokeWidth={tickWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      ) : undefined}
    </g>
  );
}
