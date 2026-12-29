import { getPlotBadgePlaces } from "./getPlotBadgePlaces";
import { PlotBadge } from "./PlotBadge";
import type { Plot } from "./getPlotsFromInput";
import type { ReactNode } from "react";
import { prop } from "@avandar/utils";

type Props = { plots: readonly Plot[]; accent: string };

/** The number of every plot, right beside it. */
export function PlotNumbers({ plots, accent }: Readonly<Props>): ReactNode {
  const places = getPlotBadgePlaces(
    plots.map(prop("box")),
  );
  return (
    <g>
      {plots.map(({ id }, index) => {
        return (
          <PlotBadge
            key={id}
            {...{ id, index, accent }}
            {...places[index]}
            place="map"
          />
        );
      })}
    </g>
  );
}
