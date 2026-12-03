import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getContactWindowOverlapTextSlots } from "./getContactWindowOverlapTextSlots/getContactWindowOverlapTextSlots";
import { InvestigationStencil } from "./InvestigationStencil";
import { OverlapLedger } from "./OverlapLedger";
import { OverlapSetting } from "./OverlapSetting";
import { PresenceAxis } from "./PresenceAxis/PresenceAxis";
import { PresenceRibbon } from "./PresenceRibbon/PresenceRibbon";
import { SceneLabel } from "./SceneLabel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ContactWindowOverlap.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/** A descending stencil reveals strict positive interval intersections. */
export function ContactWindowOverlap({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getContactWindowOverlapTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <OverlapSetting input={input} accent={accent} />
        <PresenceAxis input={input} />
        <InvestigationStencil input={input} frame={frame} accent={accent} />
        {input.records.map((record, index) => {
          return (
            <PresenceRibbon
              key={record.id}
              record={record}
              index={index}
              frame={frame}
              accent={accent}
              input={input}
            />
          );
        })}
        <OverlapLedger input={input} frame={frame} />
        <SceneLabel slotId="copy.qualifier" />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
