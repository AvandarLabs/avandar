import { EmptyCircles } from "./EmptyCircles";
import { ReadingBook } from "./ReadingBook/ReadingBook";
import { ReadingHeadings } from "./ReadingHeadings";
import { ReadingLearner } from "./ReadingLearner/ReadingLearner";
import { ReadingRoster } from "./ReadingRoster";
import { ReadingShelf } from "./ReadingShelf";
import { ReadingTableLabels } from "./ReadingTableLabels";
import { useReadingState } from "./useReadingState";
import { useReadingType } from "./useReadingType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SharedReadingCircles.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A few books and many readers: every book goes from the shelf to one table,
 * and all of its readers sit around that one copy.
 */
export function SharedReadingCircles({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const state = useReadingState({ frame, input });
  const type = useReadingType(input);
  const { tables } = state;
  const shelf = input.startingShelf;
  return (
    <g>
      <ReadingHeadings {...{ input, type }} />
      <ReadingRoster {...{ learners: input.learners, type }} />
      <ReadingShelf {...{ accent, input, state }} />
      <EmptyCircles {...{ accent, tables }} />
      {tables.map((table, groupIndex) => {
        return (
          <g key={table.bookId}>
            <ReadingBook {...{ accent, groupIndex, shelf, table }} />
            <ReadingTableLabels
              {...{ accent, groupIndex, input, table, type }}
            />
          </g>
        );
      })}
      {tables.flatMap(({ bookId, readers }) => {
        return readers.map((reader) => {
          return (
            <ReadingLearner
              key={reader.id}
              {...{ accent, bookId, reader, shelf }}
            />
          );
        });
      })}
    </g>
  );
}
