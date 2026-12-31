import { propEq } from "@avandar/utils";
import { getSlotCuesFromIndex } from "./getSlotCuesFromIndex";
import { PART_COLUMNS } from "./samplePlaces.constants";
import type { LabelRoom } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Site } from "./getSitesFromInput";
import type { Input } from "./StratifiedSpatialSample.schema";

/** One part of the map in the key: its name and what is known of its sites. */
export type PartColumn = {
  id: string;
  /** Its left edge. */
  x: number;
  numSelected: number;
  numEligible: number;
  name: LabelRoom;
  /** Its number of sites, or how many of them were selected. */
  figure: LabelRoom;
};

const NAME = { width: 210, maxLines: 3, y: 100, bottom: 134 };
const FIGURE = { width: 180, maxLines: 1, y: 150, bottom: 157 };

/** The parts of the map in the order of the input, as a frame shows them. */
export function getPartColumns({
  strata,
  sites,
  frame,
}: Readonly<{
  strata: Input["strata"];
  sites: readonly Site[];
  frame: number;
}>): PartColumn[] {
  return strata.map(({ id, label }, index) => {
    const own = sites.filter(propEq("stratumId", id));
    const numEligible = own.length;
    const numSelected = own.filter(({ isSelected }) => {
      return isSelected;
    }).length;
    const isAnswered = frame >= getSlotCuesFromIndex(index).fraction;
    const text = isAnswered
      ? `${numSelected} / ${numEligible}`
      : `${numEligible}`;
    return {
      id,
      x: PART_COLUMNS.x + index * PART_COLUMNS.pitch,
      numSelected,
      numEligible,
      name: { ...NAME, text: label },
      figure: { ...FIGURE, text },
    };
  });
}
