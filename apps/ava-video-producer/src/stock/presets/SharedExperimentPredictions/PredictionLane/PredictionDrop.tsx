import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EXPERIMENT_PLACES } from "../experimentPlaces.constants";
import { getDropLines } from "./getDropLines";
import type { PredictionWalk } from "../useExperimentState";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  id: string;
  index: number;
  walks: readonly PredictionWalk[];
};

const { ruler } = EXPERIMENT_PLACES;

/** The line from a flag that has landed to its place on the ruler. */
export function PredictionDrop({
  accent,
  id,
  index,
  walks,
}: Readonly<Props>): ReactNode {
  const { dash, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { targetX } = walks[index];
  const line = {
    profile: sketch.shape,
    stroke: accent,
    strokeWidth: useCappedStroke("default"),
  };
  return (
    <g data-prediction-drop={id}>
      {getDropLines({ index, walks }).map(({ from, to }) => {
        return (
          <SteadyShape
            key={from}
            {...line}
            shape={{ kind: "path", d: `M${targetX} ${from} V${to}` }}
            strokeDasharray={dash.guide.join(" ")}
          />
        );
      })}
      <SteadyShape
        {...line}
        shape={{
          kind: "path",
          d: `M${targetX} ${ruler.y} V${ruler.y + ruler.tick}`,
        }}
      />
    </g>
  );
}
