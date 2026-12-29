import { prop, propEq } from "@avandar/utils";
import { SPINE_COUNT, SPINE_CUES } from "./spineCues.constants";
import type { Input } from "./EntitySpineAssembly.schema";

/** One record and what its value does. */
export type SpineRecord = Input["observations"][number] & {
  /** Its place among the records of the input. */
  authoredIndex: number;
  /** Its place from the top of the stage. */
  order: number;
  /** The frame on which its value counts. */
  cue: number;
  /** The sum of its row up to and with this record. */
  sum: number;
};

/** The records that belong to one row, and how they add up. */
export type SpineGroup = {
  entityId: string;
  /** The row's place from the top. */
  rowIndex: number;
  /** The records in the order they count, none for a row without any. */
  records: SpineRecord[];
  /** Whether they count one after the other. */
  isCounted: boolean;
};

/** The records of one row, in the order of the input. */
function _getRecords({
  observations,
  entityId,
  firstOrder,
}: Readonly<{
  observations: Input["observations"];
  entityId: string;
  firstOrder: number;
}>): SpineRecord[] {
  const own = observations.filter(propEq("entityId", entityId));
  const { fewest, first, step } = SPINE_COUNT;
  return own.map((observation, rank) => {
    return {
      ...observation,
      authoredIndex: observations.indexOf(observation),
      order: firstOrder + rank,
      cue: own.length >= fewest ? first + rank * step : SPINE_CUES.copy.cue,
      sum: own
        .slice(0, rank + 1)
        .map(prop("value"))
        .reduce((total, value) => {
          return total + value;
        }, 0),
    };
  });
}

/** Every row with its own records. Records stand in the order of the rows. */
export function getSpineGroupsFromInput({
  entities,
  observations,
}: Readonly<Pick<Input, "entities" | "observations">>): SpineGroup[] {
  return entities.map(({ id: entityId }, rowIndex) => {
    const above = entities.slice(0, rowIndex).map(prop("id"));
    const firstOrder = observations.filter((observation) => {
      return above.includes(observation.entityId);
    }).length;
    const records = _getRecords({ observations, entityId, firstOrder });
    return {
      entityId,
      rowIndex,
      records,
      isCounted: records.length >= SPINE_COUNT.fewest,
    };
  });
}
