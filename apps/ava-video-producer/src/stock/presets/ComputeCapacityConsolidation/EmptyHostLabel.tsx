import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ComputeCapacityConsolidation.schema";
import type { ReactNode } from "react";

/** Paints HostLabels' idle-state caption as the host folds. */
export function EmptyHostLabel({
  input,
  index,
  x,
  fold,
}: Readonly<{
  input: Input;
  index: number;
  x: number;
  fold: number;
}>): ReactNode {
  return (
    <g opacity={fold}>
      <SceneLabel
        text={input.copy[input.emptyHostState]}
        fit={{
          slotId: `hosts.${index}.${input.emptyHostState}`,
          fieldPath: ["copy", input.emptyHostState],
        }}
        x={x}
        y={285}
        width={180}
        lines={4}
      />
    </g>
  );
}
