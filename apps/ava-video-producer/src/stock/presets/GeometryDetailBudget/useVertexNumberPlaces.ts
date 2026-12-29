import { useMemo } from "react";
import { getPlotPointFromVertex } from "./getPlotPointFromVertex";
import {
  getVertexNumberPlaces,
  type VertexNumberPlace,
} from "./getVertexNumberPlaces";
import { makeDetailSimplificationFromInput } from "./makeDetailSimplificationFromInput";
import type { Input } from "./GeometryDetailBudget.schema";

type Vertex = Input["vertices"][number];

/** Every straight line that the plot draws at some time. */
function _getLines(input: Input): Array<readonly [Vertex, Vertex]> {
  const { vertices, showDeviationGuides } = input;
  const { events, removed } = makeDetailSimplificationFromInput(input);
  const original = vertices.slice(1).map((vertex, index) => {
    return [vertices[index], vertex] as const;
  });
  const chords = events.map(({ start, end }) => {
    return [vertices[start], vertices[end]] as const;
  });
  const guides = [
    ...events.map(({ farthest, projection }) => {
      return [vertices[farthest], projection] as const;
    }),
    ...removed.map(({ index, projection }) => {
      return [vertices[index], projection] as const;
    }),
  ];
  return [...original, ...chords, ...(showDeviationGuides ? guides : [])];
}

/**
 * Where the numbers of the points stand. They only depend on the input, so
 * they are worked out once for all frames.
 */
export function useVertexNumberPlaces(input: Input): VertexNumberPlace[] {
  const geometry = JSON.stringify({
    points: input.vertices.map(getPlotPointFromVertex),
    lines: _getLines(input).map((line) => {
      return line.map(getPlotPointFromVertex);
    }),
  });
  return useMemo(() => {
    return getVertexNumberPlaces(JSON.parse(geometry));
  }, [geometry]);
}
