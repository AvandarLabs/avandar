import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BufferCompass } from "../BufferCompass/BufferCompass";
import { getStagePoint, PLOT } from "../bufferLayout.constants";
import { DistanceLine } from "./DistanceLine";
import { OriginMark } from "./OriginMark";
import type { Input } from "../DistanceBufferEnvelope.schema";
import type { BufferPlace } from "../getBufferPlaces";
import type { BufferInks } from "../useBufferInks";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  places: readonly BufferPlace[];
  frame: number;
  inks: BufferInks;
};

/** Everything that lies under the marks: frame, distances, circle, origin. */
export function PlotLines({
  input,
  places,
  frame,
  inks,
}: Readonly<Props>): ReactNode {
  const { line } = GraphicThemeHooks.useGraphicTokens().color;
  const strokeWidth = useCappedStroke("hairline");
  const origin = getStagePoint(input.origin);
  // A location on the origin has no distance to draw.
  const distant = places.filter(({ distance }) => {
    return input.showDistances && distance > 0;
  });
  return (
    <g data-plot-lines="">
      <SteadyRect
        x={PLOT.x}
        y={PLOT.y}
        width={PLOT.size}
        height={PLOT.size}
        fill="none"
        stroke={line}
        strokeWidth={strokeWidth}
      />
      {distant.map(({ index, point }) => {
        return <DistanceLine key={index} from={origin} to={point} />;
      })}
      <BufferCompass
        {...{ origin, frame, inks }}
        radius={input.radiusUnits * PLOT.unit}
      />
      <OriginMark input={input} ink={inks.onGround} />
    </g>
  );
}
