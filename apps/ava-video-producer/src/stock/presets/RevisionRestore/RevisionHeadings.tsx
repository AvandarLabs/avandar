import { RevisionCheckedLabel } from "./RevisionCheckedLabel";
import type { Input } from "./RevisionRestore.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/** Artifact and status captions identify current or restored content. */
export function RevisionHeadings({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <RevisionCheckedLabel slotId="artifactLabel" />
      <RevisionCheckedLabel
        slotId="statusLabels.current"
        text={
          frame < 126 ? input.statusLabels.current : input.statusLabels.restored
        }
        color={accent}
      />
    </g>
  );
}
