import { SketchedShape } from "../../primitives/SketchedShape";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRetailShelfReplenishmentTextSlots } from "./getRetailShelfReplenishmentTextSlots/getRetailShelfReplenishmentTextSlots";
import { getShelfUnitsFromInputAndFrame } from "./getShelfUnitsFromInputAndFrame";
import { DEFAULT_INPUT } from "./RetailShelfReplenishment.fixtures";
import { ShelfActors } from "./ShelfActors/ShelfActors";
import { ShelfCarrier } from "./ShelfCarrier/ShelfCarrier";
import { ShelfLabels } from "./ShelfLabels/ShelfLabels";
import { ShelfOrder } from "./ShelfOrder";
import { ShelfStructure } from "./ShelfStructure";
import { ShelfUnit } from "./ShelfUnit/ShelfUnit";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./RetailShelfReplenishment.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

function _getShelfQuantities(
  input: Readonly<Input>,
  units: ReturnType<typeof getShelfUnitsFromInputAndFrame>,
): number[] {
  return input.goods.map((good) => {
    return units.filter((unit) => {
      return unit.good.id === good.id && unit.owner === "shelf";
    }).length;
  });
}

/**
 * Exact replenishment and shopper selection, without duplicated product units.
 */
export function RetailShelfReplenishment({
  frame,
  accent,
  input = DEFAULT_INPUT,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const slots = getRetailShelfReplenishmentTextSlots({ input, theme });
  const units = getShelfUnitsFromInputAndFrame({ input, frame, motion });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g color={tokens.color.text}>
        <ShelfStructure input={input} />
        <ShelfCarrier input={input} frame={frame} accent={accent} />
        <SketchedShape
          shape={{
            kind: "path",
            d: "M700 463 L710 498 H830 L840 463 M715 463 Q770 428 825 463",
          }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={accent}
          strokeWidth={scales.stroke(tokens.stroke.default)}
        />
        <ShelfOrder input={input} frame={frame} />
        {units.map((unit) => {
          return (
            <ShelfUnit
              key={`${unit.good.id}:${unit.unitIndex}`}
              {...unit}
              accent={accent}
            />
          );
        })}
        <ShelfActors input={input} frame={frame} accent={accent} />
        <ShelfLabels
          input={input}
          shelfQuantities={_getShelfQuantities(input, units)}
        />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
