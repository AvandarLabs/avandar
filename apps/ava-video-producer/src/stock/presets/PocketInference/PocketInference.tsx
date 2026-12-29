import { DeviceCasing } from "./DeviceCasing";
import { DeviceCopy } from "./DeviceCopy";
import { ModelCartridge } from "./ModelCartridge/ModelCartridge";
import { PocketInput } from "./PocketInput/PocketInput";
import { PocketPorts } from "./PocketPorts";
import { PocketProcessing } from "./PocketProcessing";
import { PocketResponse } from "./PocketResponse";
import { usePocketPhases } from "./usePocketPhases";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PocketInference.schema";
import type { ReactNode } from "react";

/** Complete contained computation illustration input. */
export type Props = GraphicProps & { input: Input };

/**
 * The complete illustrated computation stays inside one stable device
 * silhouette.
 */
export function PocketInference({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const phases = usePocketPhases(frame);
  return (
    <g>
      <DeviceCasing deviceShape={input.deviceShape} />
      <g data-processing-content="inside-device">
        <ModelCartridge
          {...{ input, accent }}
          seat={phases.seat}
          opacity={phases.cartridgeOpacity}
        />
        <PocketInput input={input} opacity={phases.instructionOpacity} />
        <PocketResponse
          {...{ input, accent }}
          opening={phases.border}
          answerOpacity={phases.answerOpacity}
        />
        <PocketPorts input={input} />
        <PocketProcessing {...{ input, accent }} phases={phases.pulse} />
      </g>
      <DeviceCopy input={input} />
    </g>
  );
}
