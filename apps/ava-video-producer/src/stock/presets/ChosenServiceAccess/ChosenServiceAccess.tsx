import { propEq } from "@avandar/utils";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AccessParticipant } from "./AccessParticipant";
import { DEFAULT_INPUT } from "./ChosenServiceAccess.fixtures";
import { ChosenServiceAccessAccessRoute } from "./ChosenServiceAccessAccessRoute/ChosenServiceAccessAccessRoute";
import { ChosenServiceAccessGroundLine } from "./ChosenServiceAccessGroundLine/ChosenServiceAccessGroundLine";
import { ChosenServiceAccessParticipantLabel } from "./ChosenServiceAccessParticipantLabel/ChosenServiceAccessParticipantLabel";
import { ChosenServiceAccessServicesLayer } from "./ChosenServiceAccessServicesLayer/ChosenServiceAccessServicesLayer";
import { ChosenServiceAccessStaffLabel } from "./ChosenServiceAccessStaffLabel/ChosenServiceAccessStaffLabel";
import { getChosenServiceAccessTextSlots } from "./getChosenServiceAccessTextSlots/getChosenServiceAccessTextSlots";
import { ServiceAccessCaption } from "./ServiceAccessCaption/ServiceAccessCaption";
import { ServiceStaff } from "./ServiceStaff";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ChosenServiceAccess.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/**
 * Choice precedes a targeted physical access change and self-directed entry.
 */
export function ChosenServiceAccess({
  input = DEFAULT_INPUT,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const slots = getChosenServiceAccessTextSlots({ input, theme });
  const chosenIndex = input.services.findIndex(
    propEq("id", input.chosenServiceId),
  );
  const doorX = 160 + ((chosenIndex + 0.5) * 640) / input.services.length;
  const threshold = input.accessChange === "clear-entrance" ? 356 : 326;
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <ChosenServiceAccessGroundLine />
        <ChosenServiceAccessServicesLayer
          input={input}
          frame={frame}
          accent={accent}
        />
        <ChosenServiceAccessAccessRoute
          doorX={doorX}
          threshold={threshold}
          tokens={tokens}
          scales={scales}
        />
        <ServiceStaff
          input={input}
          frame={frame}
          accent={tokens.color.highlight}
        />
        <AccessParticipant input={input} frame={frame} accent={accent} />
        <ChosenServiceAccessParticipantLabel />
        <ChosenServiceAccessStaffLabel />
        <ServiceAccessCaption />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
