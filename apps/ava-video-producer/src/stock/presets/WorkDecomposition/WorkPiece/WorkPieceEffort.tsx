import { WorkDecompositionCheckedLabel } from "../WorkDecompositionCheckedLabel";
import type { useWorkPiecePresentation } from "./useWorkPiecePresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useWorkPiecePresentation>,
  "index" | "showEffortValues" | "color"
>;
/** Render the work piece effort. */
export function WorkPieceEffort({
  showEffortValues,
  index,
  color,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {showEffortValues ? (
        <WorkDecompositionCheckedLabel
          slotId={`workItems.${index}.effort`}
          color={color}
        />
      ) : undefined}
    </>
  );
}
