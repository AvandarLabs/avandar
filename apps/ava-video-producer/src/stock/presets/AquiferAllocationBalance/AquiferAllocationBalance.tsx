import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../primitives/useHolderLine";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AquiferFlow } from "./AquiferFlow/AquiferFlow";
import { AQUIFER_PORTS, WELL_PATH } from "./AquiferFlow/aquiferPorts.constants";
import { AquiferHeader } from "./AquiferHeader";
import { AquiferRequest } from "./AquiferRequest/AquiferRequest";
import { AquiferReadouts } from "./AquiferTank/AquiferReadouts";
import { AquiferTank } from "./AquiferTank/AquiferTank";
import { getWaterHeight } from "./getWaterHeight";
import { useAquiferState } from "./useAquiferState";
import { useAquiferType } from "./useAquiferType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./AquiferAllocationBalance.schema";
import type { ReactNode } from "react";

/** Inputs for AquiferAllocationBalance. */
type Props = GraphicProps & { input: Input };

/**
 * A planner approves part of a request. The storage of the aquifer changes
 * only with the water that crosses its border, and the refused part of the
 * request stays outside of it.
 */
export function AquiferAllocationBalance({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const state = useAquiferState({ frame, input });
  const type = useAquiferType(input);
  const colors = {
    recharge: accent,
    approved: color.accentAlt,
    natural: color.highlight,
  };
  return (
    <g>
      <AquiferHeader input={input} />
      <AquiferTank
        accent={accent}
        height={getWaterHeight({ input, storageM3: state.storageM3 })}
      />
      <g data-well>
        <SteadyShape
          shape={{ kind: "path", d: WELL_PATH }}
          profile={sketch.shape}
          stroke={useHolderLine()}
          strokeWidth={useCappedStroke("default")}
        />
      </g>
      <AquiferReadouts {...{ frame, input, type }} />
      {AQUIFER_PORTS.map((port) => {
        return (
          <AquiferFlow
            key={port.owner}
            {...{ frame, input, port, type }}
            color={colors[port.owner]}
            progress={
              port.owner === "recharge" ? state.approach : state.departure
            }
          />
        );
      })}
      <AquiferRequest {...{ frame, accent, input, state, type }} />
    </g>
  );
}
