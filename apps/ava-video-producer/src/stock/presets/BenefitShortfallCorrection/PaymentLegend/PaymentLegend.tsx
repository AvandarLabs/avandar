import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLetterReachFromLayout } from "../../../primitives/LabelInRoom/getLetterReachFromLayout";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PaymentMark } from "../PaymentMark/PaymentMark";
import { QuantityTotal } from "./QuantityTotal";
import {
  KEY_INDENT,
  KEY_LABEL_Y,
  KEY_X,
  useQuantityLabels,
} from "./useQuantityLabels";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../BenefitShortfallCorrection.schema";
import type { PaymentTotals } from "../getPaymentScene";
import type { ReactNode } from "react";

type Props = {
  labels: Input["labels"];
  totals: PaymentTotals;
  showTotals: boolean;
  accent: string;
};

const ENTRIES = [
  { quantity: "stated", mark: "well" },
  { quantity: "received", mark: "original" },
  { quantity: "correction", mark: "correction" },
  { quantity: "unresolved", mark: "missing" },
] as const;
const ICON_Y = 138;

/** Where the longest label ends, so all amounts stand in one line. */
function _getLabelsBottom(
  labels: ReadonlyArray<StockTextLayout | undefined>,
): number {
  return Math.max(
    KEY_LABEL_Y,
    ...labels.map((fitted) => {
      return fitted
        ? KEY_LABEL_Y +
            getLastBaselineRise(fitted) +
            getLetterReachFromLayout(fitted).below
        : KEY_LABEL_Y;
    }),
  );
}

/**
 * The key over the payments: each mark with what it stands for and how many
 * there are by now. An entry is quiet until its amount is known.
 */
export function PaymentLegend({
  labels,
  totals,
  showTotals,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const fitted = useQuantityLabels(labels);
  const labelsBottom = _getLabelsBottom(Object.values(fitted));
  return (
    <g>
      {ENTRIES.map(({ quantity, mark }, index) => {
        const x = KEY_X[quantity];
        const total = totals[quantity];
        return (
          <g key={quantity}>
            <g data-legend={quantity}>
              <PaymentMark {...{ mark, accent }} x={x + 10} y={ICON_Y} r={9} />
            </g>
            <PaintedFitText
              fitted={fitted[quantity]}
              color={total === undefined ? color.textMuted : undefined}
            />
            {showTotals && total !== undefined ? (
              <QuantityTotal
                {...{ quantity, index, total }}
                x={x + KEY_INDENT}
                top={labelsBottom}
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
