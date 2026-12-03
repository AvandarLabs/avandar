import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DeviceCopy } from "./DeviceCopy";
import { getPocketInferenceTextSlots } from "./getPocketInferenceTextSlots/getPocketInferenceTextSlots";
import { InternalWriting } from "./InternalWriting";
import { ModelCartridge } from "./ModelCartridge/ModelCartridge";
import { PocketDeviceCasing } from "./PocketDeviceCasing";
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
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getPocketInferenceTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <PocketDeviceCasing deviceShape={input.deviceShape} />
        <g data-processing-content="inside-device">
          <ModelCartridge frame={frame} input={input} accent={accent} />
          <InternalWriting frame={frame} input={input} accent={accent} />
        </g>
        <DeviceCopy input={input} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
