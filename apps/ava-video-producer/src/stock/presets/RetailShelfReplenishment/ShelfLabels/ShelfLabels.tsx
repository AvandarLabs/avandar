import { FitText } from "../../../primitives/FitText/FitText";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getShelfQuantityEnvelopeTexts } from "../getShelfQuantityEnvelopeTexts";
import { DeliveryAndUnitLabels } from "./DeliveryAndUnitLabels";
import { GoodQuantityLabel } from "./GoodQuantityLabel";
import { RetailerAndShopperLabels } from "./RetailerAndShopperLabels";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ReactNode } from "react";

type Props = { input: Input; shelfQuantities: number[] };

/** Fixed copy rails remain clear of all product and hand travel. */
export function ShelfLabels({
  input,
  shelfQuantities,
}: Readonly<Props>): ReactNode {
  const { motion } = GraphicThemeHooks.useGraphicTokens();
  const envelopes = input.showQuantityLabels
    ? getShelfQuantityEnvelopeTexts({ input, motionTokens: motion })
    : undefined;
  return (
    <g>
      {input.goods.map((good, index) => {
        return (
          <GoodQuantityLabel
            key={good.id}
            quantity={shelfQuantities[index]}
            envelopeTexts={envelopes?.[index]}
            good={good}
            index={index}
          />
        );
      })}
      <RetailerAndShopperLabels labels={input.labels} />
      <DeliveryAndUnitLabels labels={input.labels} />
      <FitText
        text={input.scenarioCaption}
        fit={{
          slotId: "scenarioCaption",
          fieldPath: ["scenarioCaption"],
          bounds: STOCK_TEXT_CANVAS,
        }}
        x={42}
        y={576}
        width={870}
        fontSize={12}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
