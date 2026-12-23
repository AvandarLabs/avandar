import { SceneText } from "./SceneText";
import type { Input } from "./SharedReadingCircles.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  groupIndex: number;
  frame: number;
  tableX: number;
};

/** Paints the group count when the book is ready on its reading table. */
export function ReadingGroupCount({
  input,
  groupIndex,
  frame,
  tableX,
}: Readonly<Props>): ReactNode {
  if (
    !input.showGroupCounts ||
    (input.startingShelf === "side" && frame < 118)
  ) {
    return null;
  }
  const group = input.readingGroups[groupIndex];
  return (
    <SceneText
      text={`${group.learnerIds.length} / ${input.learners.length}`}
      fieldPath={["readingGroups", groupIndex, "learnerIds"]}
      anchor="middle"
      slot={[tableX, 416, 80, 14, 1]}
    />
  );
}
