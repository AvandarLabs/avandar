import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EmptyHostLabel } from "./EmptyHostLabel";
import { SceneLabel } from "./SceneLabel";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ComputeCapacityConsolidation.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  capacityBounds: StockTextRectangle;
};
/** Capacity and idle-state captions stay outside all work paths. */
export function HostLabels(props: Readonly<Props>): ReactNode {
  const { input, index, frame, capacityBounds } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const host = input.hosts[index];
  const x = 55 + index * 215;
  const isEmpty = !input.jobs.some(propEq("finalHostId", host.id));
  const fold = isEmpty ? motion.reveal(frame, 108) : 0;
  return (
    <g>
      <SceneLabel
        text={host.label}
        fit={{
          slotId: `hosts.${index}.label`,
          fieldPath: ["hosts", index, "label"],
        }}
        x={x}
        y={386}
        width={180}
        lines={3}
      />
      <SceneLabel
        text={String(host.capacityCpuHours)}
        fit={{
          slotId: `hosts.${index}.capacityCpuHours`,
          fieldPath: ["hosts", index, "capacityCpuHours"],
          bounds: capacityBounds,
        }}
        x={x + 110}
        y={366}
        width={65}
        lines={2}
      />
      {isEmpty && frame >= 108 ? (
        <EmptyHostLabel {...{ input, index, x, fold }} />
      ) : undefined}
    </g>
  );
}
