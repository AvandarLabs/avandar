import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { CategoryTally } from "./CategoryTally";
import { getTalliesFromRecords } from "./getTalliesFromRecords";
import { ResultTitle } from "./ResultTitle";
import type { InstallState } from "./getInstallStateFromFrame";
import type { Input } from "./PluginCapabilityInstall.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string; state: InstallState };

/** What the tool makes of the rows it has read so far. */
export function CategoryTallies({
  input: { copy, records, categories },
  accent,
  state: { numRead },
}: Readonly<Props>): ReactNode {
  const readRecords = records.slice(0, numRead);
  const tallies = getTalliesFromRecords({ categories, readRecords });
  const getRooms = (word: "name" | "count") => {
    return tallies.map(({ rooms }) => {
      return rooms[word];
    });
  };
  const types = {
    name: useFittingType({ step: "3xs", rooms: getRooms("name") }),
    count: useFittingType({ step: "xl", rooms: getRooms("count") }),
  };
  return (
    <g>
      <ResultTitle text={copy.result} />
      {tallies.map((tally, index) => {
        return (
          <CategoryTally
            key={tally.categoryId}
            {...{ ...tally, index, types, accent }}
          />
        );
      })}
    </g>
  );
}
