import { Motion } from "../../../../motion";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../../primitives/useHolderLine";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AquiferOwnershipKey } from "../AquiferOwnershipKey";
import { FlowLine } from "./FlowLine";
import { FlowTerm } from "./FlowTerm";
import type { Input } from "../AquiferAllocationBalance.schema";
import type { AquiferType } from "../useAquiferType";
import type { AquiferPort } from "./aquiferPorts.constants";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  port: AquiferPort;
  /** How far the water has come along the line. */
  progress: number;
  color: string;
  type: AquiferType;
};

/**
 * One flow across the border of the tank, with its key and its words. A flow
 * of zero keeps its guide and its amount, and never moves.
 */
export function AquiferFlow({
  frame,
  input,
  port,
  progress,
  color,
  type,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { owner, valueField, from, to, y } = port;
  const amount = input.flows[valueField];
  return (
    <>
      <g data-flow-guide={owner}>
        <SteadyShape
          shape={{ kind: "path", d: `M${from} ${y} H${to}` }}
          profile={sketch.shape}
          stroke={useHolderLine()}
          strokeWidth={useCappedStroke("hairline")}
          strokeDasharray={atomic.dash.short.join(" ")}
        />
      </g>
      {amount > 0 && progress > 0 ? (
        <FlowLine
          {...{ owner, y, from, color }}
          tipX={Motion.mix({ t: progress, from, to })}
        />
      ) : undefined}
      <g data-flow-ownership={owner}>
        <AquiferOwnershipKey
          number={port.number}
          x={port.keyX}
          y={y}
          slotId={`flowKeys.${owner}`}
          fieldPath={["flows", valueField]}
        />
      </g>
      <FlowTerm {...{ frame, input, port, type }} />
    </>
  );
}
