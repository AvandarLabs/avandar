import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConsentCheckedLabel } from "./ConsentCheckedLabel";
import { ConsentDesk } from "./ConsentDesk";
import { ConsentSlips } from "./ConsentSlips";
import { getReferralConsentWithdrawalTextSlots } from "./getReferralConsentWithdrawalTextSlots/getReferralConsentWithdrawalTextSlots";
import { PreparedContacts } from "./PreparedContacts";
import { SharingHistory } from "./SharingHistory";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ReferralConsentWithdrawal.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/**
 * Destination-specific withdrawal interrupts preparations, preserving history.
 */
export function ReferralConsentWithdrawal({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slots = getReferralConsentWithdrawalTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <g>
          <ConsentCheckedLabel
            slotId="labels.example"
            text={input.labels.example}
          />
          <ConsentCheckedLabel
            slotId="people.participant"
            text={input.people.participant}
          />
          <ConsentCheckedLabel
            slotId="people.worker"
            text={input.people.worker}
          />
        </g>
        <PersonGlyph x={200} y={150} color={accent} />
        <PersonGlyph
          x={760}
          y={150}
          role="worker"
          color={tokens.color.accentAlt}
        />
        <ConsentDesk />
        <ConsentSlips frame={frame} input={input} accent={accent} />
        <PreparedContacts frame={frame} input={input} accent={accent} />
        {input.priorRecords.length > 0 ? (
          <SharingHistory input={input} />
        ) : undefined}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
