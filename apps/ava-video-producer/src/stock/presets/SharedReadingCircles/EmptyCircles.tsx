import { ReadingChair } from "./ReadingLearner/ReadingChair";
import { ReadingTable } from "./ReadingTable";
import type { TableState } from "./useReadingState";
import type { ReactNode } from "react";

type Props = { accent: string; tables: readonly TableState[] };

/** All chairs, and in front of them the tables that they belong to. */
export function EmptyCircles({ accent, tables }: Readonly<Props>): ReactNode {
  return (
    <>
      {tables.flatMap(({ readers }) => {
        return readers.map(({ id, chair }) => {
          return (
            <ReadingChair key={id} {...{ accent, chair, learnerId: id }} />
          );
        });
      })}
      {tables.map(({ bookId, x }) => {
        return <ReadingTable key={bookId} {...{ accent, bookId, x }} />;
      })}
    </>
  );
}
