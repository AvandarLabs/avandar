import { BufferHeadings } from "./BufferHeadings";
import { BufferPlot } from "./BufferPlot/BufferPlot";
import { BufferResult } from "./BufferResult/BufferResult";
import { BufferRows } from "./BufferRows/BufferRows";
import { getBufferPlaces } from "./getBufferPlaces";
import { useBufferInks } from "./useBufferInks";
import { useBufferType } from "./useBufferType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./DistanceBufferEnvelope.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * An arm as long as the radius draws a circle, the circle judges all points
 * at once, and a copy of each point inside is counted. Every supplied
 * location stays where it was.
 */
export function DistanceBufferEnvelope({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const inks = useBufferInks(accent);
  const types = useBufferType(input);
  const places = getBufferPlaces(input);
  return (
    <g>
      <BufferPlot {...{ input, places, frame, inks }} />
      <BufferHeadings {...{ input, frame, inks, types }} />
      <BufferRows
        places={places}
        showDistances={input.showDistances}
        type={types.names}
      />
      <BufferResult {...{ input, places, frame, inks }} type={types.names} />
    </g>
  );
}
