import { prop, propEq } from "@avandar/utils";
import { getTallyRooms, type TallyRooms } from "./getTallyRooms";
import type { Input } from "./PluginCapabilityInstall.schema";

/** The rows counted in one category, and where its words fit. */
export type Tally = {
  categoryId: string;
  ids: string[];
  rooms: TallyRooms;
};

/** Every category in its own order, with the rows read so far in it. */
export function getTalliesFromRecords({
  categories,
  readRecords,
}: Readonly<{
  categories: Input["categories"];
  readRecords: Input["records"];
}>): Tally[] {
  return categories.map(({ id, label }, index) => {
    const ids = readRecords.filter(propEq("categoryId", id)).map(prop("id"));
    const rooms = getTallyRooms({ index, label, count: ids.length });
    return { categoryId: id, ids, rooms };
  });
}
