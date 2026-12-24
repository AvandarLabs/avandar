import { CleanupLaneHeading } from "./CleanupLaneHeading";
import { TITLE_CUE } from "./cleanupTiming";
import type { Input } from "./CellNormalization.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
};
/** Frames the lane heading takes to turn from original to result. */
const REFINE_FRAMES = 72;
/**
 * The main lane is original at setup and prepared once replacement resolves.
 */
export function CleanupPrimaryHeading({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const role = frame >= TITLE_CUE ? "result" : "original";
  return (
    <CleanupLaneHeading
      x={88}
      y={122}
      placement="primary"
      text={input.columnLabels[role]}
      labelRole={role}
      color={role === "result" ? accent : undefined}
    />
  );
}
