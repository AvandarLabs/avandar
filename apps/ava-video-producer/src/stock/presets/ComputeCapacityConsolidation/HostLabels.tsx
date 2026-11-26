import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ComputeCapacityConsolidation.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number; frame: number };
/** Capacity and idle-state captions stay outside all work paths. */
export function HostLabels({
  input,
  index,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const host = input.hosts[index];
  const isEmpty = !input.jobs.some(propEq("finalHostId", host.id));
  const fold = isEmpty ? motion.reveal(frame, 108) : 0;
  return (
    <g>
      <SceneLabel slotId={`hosts.${index}.label`} />
      <SceneLabel slotId={`hosts.${index}.capacity`} />
      {isEmpty && frame >= 108 ? (
        <g opacity={fold}>
          <SceneLabel slotId={`hosts.${index}.emptyState`} />
        </g>
      ) : undefined}
    </g>
  );
}
