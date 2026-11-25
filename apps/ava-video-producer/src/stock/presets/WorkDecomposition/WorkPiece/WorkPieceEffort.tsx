import { WorkDecompositionCheckedLabel } from "../WorkDecompositionCheckedLabel";
import type { useWorkPiecePresentation } from "./useWorkPiecePresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useWorkPiecePresentation>,
  "index" | "showEffortValues" | "color"
>;
/** Render the work piece effort. */
export function WorkPieceEffort(props: Readonly<Props>): ReactNode {
  return (
    <>
      {props.showEffortValues ? (
        <WorkDecompositionCheckedLabel
          slotId={`workItems.${props.index}.effort`}
          color={props.color}
        />
      ) : undefined}
    </>
  );
}
