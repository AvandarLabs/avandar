import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getShelfQuantitiesFromUnits } from "./getShelfQuantitiesFromUnits";
import { getShelfUnitsFromInputAndFrame } from "./getShelfUnitsFromInputAndFrame";
import { DEFAULT_INPUT } from "./RetailShelfReplenishment.fixtures";
import { ShelfCarrier } from "./ShelfCarrier/ShelfCarrier";
import { ShelfLabels } from "./ShelfLabels/ShelfLabels";
import { ShelfOrder } from "./ShelfOrder";
import { ShelfPeopleAndGoods } from "./ShelfPeopleAndGoods";
import { GapCue } from "./ShelfStructure/GapCue";
import { ShelfPlaces } from "./ShelfStructure/ShelfPlaces";
import { ShelfStructure } from "./ShelfStructure/ShelfStructure";
import { useShopLayout } from "./shopLayout/useShopLayout";
import { SHELF_CUES } from "./shopMotion/shelfScheduleHelpers";
import { useShopColors } from "./useShopColors";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./RetailShelfReplenishment.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A retailer fills the gaps in a shelf from a carrier, and a shopper chooses
 * from it. Every unit is drawn once and always has one owner: the carrier, a
 * hand, its own place on the shelf, or the basket.
 */
export function RetailShelfReplenishment({
  frame,
  accent,
  input = DEFAULT_INPUT,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const colors = useShopColors(accent);
  const layout = useShopLayout(input);
  const { goods, deliveryMode, showOrderSlip } = input;
  const units = getShelfUnitsFromInputAndFrame({ input, frame });
  const opening = getCueProgress({
    frame,
    cue: SHELF_CUES.open,
    frames: reveal.duration,
    last: SHELF_CUES.opened,
    easing: reveal.easing,
  });
  return (
    <g opacity={opening}>
      <ShelfStructure shelf={layout.shelf} />
      <ShelfPlaces {...{ goods, layout }} color={colors.accent} />
      <GapCue {...{ goods, layout, frame }} color={colors.highlight} />
      <ShelfOrder {...{ layout, frame, colors, showOrderSlip }} />
      <ShelfCarrier {...{ deliveryMode, layout, frame, colors }} />
      <ShelfPeopleAndGoods {...{ input, units, layout, frame, colors }} />
      <ShelfLabels
        input={input}
        layout={layout}
        shelfQuantities={getShelfQuantitiesFromUnits(goods, units)}
        color={colors.print}
      />
    </g>
  );
}
