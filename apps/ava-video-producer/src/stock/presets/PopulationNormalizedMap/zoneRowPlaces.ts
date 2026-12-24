import { getPopulationRateFromCounts } from "./getPopulationRateFromCounts";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./PopulationNormalizedMap.schema";

/** Columns beside the map: a fraction, and the rate it comes to. */
export const ROW_COLUMNS = {
  /** Where names begin. */
  name: 600,
  /** The middle of every fraction. */
  fraction: 640,
  /** Where rates and their unit begin. */
  rate: 690,
} as const;

/** The first row's name, and the most room any row has. */
const FIRST_ROW = 170;
const ALL_ROWS = 320;
const TALLEST_ROW = 140;
const LOWEST_ROW = 80;
/**
 * Letters that a theme sets far apart may ask for a second line. The rooms
 * hold only one, so the letters move closer instead of being refused.
 */
export const ASKED_LINES = 2;

type ZoneRow = {
  zone: Input["zones"][number];
  /** The baseline of the zone's name. */
  y: number;
  rate: number;
  /** The baseline of the count, and the line it stands on. */
  countY: number;
  ruleY: number;
  /** Each label from the highest place it may take down to its lowest. */
  rooms: Record<"name" | "records" | "population" | "rate", LabelRoom>;
};

function _getRooms({
  zone,
  rate,
  y,
  ruleY,
  spare,
}: Readonly<
  Pick<ZoneRow, "zone" | "rate" | "y" | "ruleY"> & { spare: number }
>): ZoneRow["rooms"] {
  const number = { width: 90, maxLines: ASKED_LINES };
  return {
    name: {
      text: zone.label,
      width: 340,
      maxLines: ASKED_LINES,
      y,
      bottom: y + 5 + spare / 2,
    },
    records: {
      ...number,
      text: String(zone.records),
      y: ruleY - 6 - spare,
      bottom: ruleY - 1,
    },
    population: {
      ...number,
      text: String(zone.population),
      y: ruleY + 18,
      bottom: ruleY + 32 + spare,
    },
    rate: {
      text: String(rate),
      width: 262,
      maxLines: 2,
      y: ruleY + 6,
      bottom: ruleY + 32 + spare,
    },
  };
}

/** The places of every label beside the map, one row for each zone. */
export function getZoneRowsFromInput({ zones, rateBase }: Input): ZoneRow[] {
  const height = Math.min(TALLEST_ROW, ALL_ROWS / zones.length);
  // What a row has over the lowest one goes above and below its line alike.
  const spare = (height - LOWEST_ROW) / 4;
  return zones.map((zone, index) => {
    const y = FIRST_ROW + index * height;
    const rate = getPopulationRateFromCounts({ ...zone, rateBase });
    const ruleY = y + 34 + spare;
    return {
      zone,
      y,
      rate,
      countY: ruleY - 6,
      ruleY,
      rooms: _getRooms({ zone, rate, y, ruleY, spare }),
    };
  });
}
