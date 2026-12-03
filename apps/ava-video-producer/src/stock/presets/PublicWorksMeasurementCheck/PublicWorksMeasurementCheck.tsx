import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPublicWorksMeasurementCheckTextSlots } from "./getPublicWorksMeasurementCheckTextSlots/getPublicWorksMeasurementCheckTextSlots";
import { MeasuredStructure } from "./MeasuredStructure/MeasuredStructure";
import { MeasurementCaptions } from "./MeasurementCaptions";
import { TapeObservers } from "./TapeObservers/TapeObservers";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PublicWorksMeasurementCheck.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/** Community observers compare one authored measurement on a shared ruler. */
export function PublicWorksMeasurementCheck({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getPublicWorksMeasurementCheckTextSlots({ input, theme });
  const endX =
    200 +
    input.observation.length *
      65 *
      motion.ramp(frame, 36, motion.scale(72), motion.travel.easing);
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <MeasuredStructure input={input} accent={accent} />
        <TapeObservers input={input} endX={endX} accent={accent} />
        <MeasurementCaptions input={input} frame={frame} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
