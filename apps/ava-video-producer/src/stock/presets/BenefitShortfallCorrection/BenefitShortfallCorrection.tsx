import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getBenefitShortfallCorrectionTextSlots } from "./getBenefitShortfallCorrectionTextSlots/getBenefitShortfallCorrectionTextSlots";
import { PaymentLegend } from "./PaymentLegend";
import { PaymentRow } from "./PaymentRow";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./BenefitShortfallCorrection.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

const PRIMARY_LABEL_IDS = [
  "exampleLabel",
  "people.participant",
  "people.worker",
  "unitLabel",
] as const;

/** Original, correction and unresolved units remain separately inspectable. */
export function BenefitShortfallCorrection({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slots = getBenefitShortfallCorrectionTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CheckedLabels slots={slots} ids={PRIMARY_LABEL_IDS} />
        <PersonGlyph x={250} y={160} color={accent} />
        <PersonGlyph
          x={740}
          y={160}
          color={tokens.color.accentAlt}
          role="worker"
        />
        {input.payments.map((payment, index) => {
          return (
            <PaymentRow
              key={payment.id}
              payment={payment}
              frame={frame}
              index={index}
              accent={accent}
            />
          );
        })}
        <PaymentLegend input={input} accent={accent} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
