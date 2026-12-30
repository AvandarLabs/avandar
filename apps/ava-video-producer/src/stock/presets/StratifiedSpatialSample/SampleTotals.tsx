import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SAMPLE_CUES } from "./sampleCues.constants";
import { SampleTotal } from "./SampleTotal";
import type { Site } from "./getSitesFromInput";
import type { Input } from "./StratifiedSpatialSample.schema";
import type { ReactNode } from "react";

type Props = {
  copy: Input["copy"];
  sites: readonly Site[];
  frame: number;
  accent: string;
};

const WORDS = { width: 270, maxLines: 3, y: 490, bottom: 522 };
const UNIT = { width: 270, maxLines: 3, y: 564, bottom: 596 };

/** The three totals from left to right. */
function _getColumns(sites: readonly Site[]) {
  const numSelected = sites.filter(({ isSelected }) => {
    return isSelected;
  }).length;
  const numOthers = sites.length - numSelected;
  return [
    { field: "selected", numSites: numSelected, path: "selectedSiteIds" },
    { field: "eligible", numSites: sites.length, path: "sites" },
    { field: "unsampled", numSites: numOthers, path: "selectedSiteIds" },
  ] as const;
}

/** The selected, the eligible and the other sites, all counted at once. */
export function SampleTotals({
  copy,
  sites,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const columns = _getColumns(sites);
  const words = columns.map(({ field }) => {
    return { ...WORDS, text: copy[field] };
  });
  const unit = { ...UNIT, text: copy.unit };
  const types = {
    words: useRoomyType({ step: "3xs", rooms: words }),
    unit: useRoomyType({ step: "3xs", rooms: [unit] }),
  };
  return frame < SAMPLE_CUES.totals ? undefined : (
    <g>
      {columns.map((column, index) => {
        return (
          <SampleTotal
            key={column.field}
            {...column}
            {...{ accent, unit, types }}
            words={words[index]}
            x={40 + index * 310}
          />
        );
      })}
    </g>
  );
}
