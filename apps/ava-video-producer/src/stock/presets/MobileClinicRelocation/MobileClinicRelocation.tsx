import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClinicCheckedLabel } from "./ClinicCheckedLabel";
import { ClinicLedger } from "./ClinicLedger";
import { ClinicMap } from "./ClinicMap";
import { ClinicPeople } from "./ClinicPeople/ClinicPeople";
import { ClinicSlots } from "./ClinicSlots/ClinicSlots";
import { getMobileClinicRelocationTextSlots } from "./getMobileClinicRelocationTextSlots/getMobileClinicRelocationTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./MobileClinicRelocation.schema";
import type { ReactNode } from "react";
/** Supplied sites, finite slots and explicit nullable assignments. */
export type Props = GraphicProps & { input: Input };
/**
 * One service vehicle relocates without inventing bookings or care delivery.
 */
export function MobileClinicRelocation(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getMobileClinicRelocationTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g opacity={motion.ramp(frame, 12, motion.hero, motion.reveal.easing)}>
        <ClinicCheckedLabel
          slotId="sceneLabel"
          text={input.sceneLabel}
          x={50}
          y={38}
          width={850}
          fontSize={14}
          maxLines={2}
        />
        <ClinicCheckedLabel
          slotId="copy.map"
          text={input.copy.map}
          x={50}
          y={72}
          width={850}
          fontSize={14}
          maxLines={2}
        />
        <ClinicMap input={input} frame={frame} accent={accent} />
        <ClinicCheckedLabel
          slotId="copy.clinic"
          text={input.copy.clinic}
          x={50}
          y={334}
          width={480}
          fontSize={14}
          maxLines={3}
        />
        <ClinicSlots input={input} frame={frame} accent={accent} />
        <ClinicPeople input={input} frame={frame} accent={accent} />
        <ClinicLedger input={input} frame={frame} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
