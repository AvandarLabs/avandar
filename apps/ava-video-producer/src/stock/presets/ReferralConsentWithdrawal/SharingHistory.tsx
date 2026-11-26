import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConsentCheckedLabel } from "./ConsentCheckedLabel";
import type { Input } from "./ReferralConsentWithdrawal.schema";
import type { ReactNode } from "react";
/** Inputs for SharingHistory. */
type Props = { input: Input };
/** Prior sharing receipts remain unchanged through withdrawal. */
export function SharingHistory({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-history="retained">
      <g>
        <ConsentCheckedLabel
          slotId="labels.history"
          text={input.labels.history}
        />
      </g>
      {input.priorRecords.map((record, index) => {
        return (
          <g key={record.id} data-record={record.id}>
            <StockRect
              x={48}
              y={524 + index * 38}
              width={864}
              height={34}
              rx={scales.corner(tokens.corner.chip)}
              fill={tokens.color.surface}
              stroke={tokens.color.line}
            />
            <g>
              <ConsentCheckedLabel
                slotId={`priorRecords.${index}.recipient`}
                text={record.recipient}
              />
              <ConsentCheckedLabel
                slotId={`priorRecords.${index}.dateLabel`}
                text={record.dateLabel}
              />
              <ConsentCheckedLabel
                slotId={`priorRecords.${index}.summary`}
                text={record.summary}
              />
            </g>
          </g>
        );
      })}
    </g>
  );
}
