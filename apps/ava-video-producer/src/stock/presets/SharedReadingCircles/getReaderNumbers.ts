import type { Input } from "./SharedReadingCircles.schema";

/** The numbers of a group's readers in the class, as one line of text. */
export function getReaderNumbers({
  learnerIds,
  learners,
}: Readonly<{
  learnerIds: readonly string[];
  learners: Input["learners"];
}>): string {
  return learnerIds
    .map((id) => {
      return (
        learners.findIndex((learner) => {
          return learner.id === id;
        }) + 1
      );
    })
    .join(", ");
}
