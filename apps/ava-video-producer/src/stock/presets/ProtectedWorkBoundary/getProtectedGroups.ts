import { getBlockBox } from "./blockBoxHelpers";
import type { Input } from "./ProtectedWorkBoundary.schema";

/** Protected blocks that stand next to each other. */
export type ProtectedGroup = {
  /** The first block of them. */
  id: string;
  left: number;
  right: number;
};

/** The groups of protected blocks in the plan, from the left. */
export function getProtectedGroups({
  slots,
}: Pick<Input, "slots">): ProtectedGroup[] {
  return slots.reduce<ProtectedGroup[]>((groups, { id, kind }, index) => {
    if (kind === "work") {
      return groups;
    }
    const { x, width } = getBlockBox({ index, numBlocks: slots.length });
    const last = groups.at(-1);
    return last && index > 0 && slots[index - 1].kind !== "work"
      ? [...groups.slice(0, -1), { ...last, right: x + width }]
      : [...groups, { id, left: x, right: x + width }];
  }, []);
}
