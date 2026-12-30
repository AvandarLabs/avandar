import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getPartColumns } from "./getPartColumns";
import { SAMPLE_CUES } from "./sampleCues.constants";
import { StratumKeyColumn } from "./StratumKeyColumn";
import type { Site } from "./getSitesFromInput";
import type { Input } from "./StratifiedSpatialSample.schema";
import type { ReactNode } from "react";

type Props = {
  strata: Input["strata"];
  sites: readonly Site[];
  frame: number;
  accent: string;
  /** The prefix of the textures. */
  identity: string;
};

/**
 * The parts by name and texture. Each one first says how many sites it has,
 * and at the end of its slot how many of just these were selected.
 */
export function StratumKey({
  strata,
  sites,
  frame,
  accent,
  identity,
}: Readonly<Props>): ReactNode {
  const columns = getPartColumns({ strata, sites, frame });
  const names = columns.map(({ name }) => {
    return name;
  });
  const figures = columns.map(({ figure }) => {
    return figure;
  });
  const types = {
    name: useRoomyType({ step: "3xs", rooms: names }),
    figure: useRoomyType({ step: "2xl", rooms: figures }),
  };
  return (
    <g>
      {columns.map((column, index) => {
        return (
          <StratumKeyColumn
            key={column.id}
            {...{ column, index, accent, types }}
            texture={`${identity}-${index}`}
            isDivided={frame >= SAMPLE_CUES.parts}
          />
        );
      })}
    </g>
  );
}
