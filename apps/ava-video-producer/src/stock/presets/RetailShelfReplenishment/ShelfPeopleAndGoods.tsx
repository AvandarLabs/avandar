import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ShelfBasket } from "./ShelfBasket";
import { ShelfHand } from "./ShelfPerson/ShelfHand";
import { ShelfPerson } from "./ShelfPerson/ShelfPerson";
import { ShelfUnit } from "./ShelfUnit";
import { getRetailerPose } from "./shopMotion/getRetailerPose";
import { getShopperPose } from "./shopMotion/getShopperPose";
import { getShelfUnitPose } from "./shopMotion/shelfUnitPoseHelpers";
import type { ShelfUnitCustody } from "./getShelfUnitsFromInputAndFrame";
import type { Input } from "./RetailShelfReplenishment.schema";
import type { ShelfPersonProps } from "./ShelfPerson/shelfPerson.types";
import type { ShopLayout } from "./shopLayout/getShopLayout";
import type { ShopColors } from "./shopLook/useShopColors";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  units: ShelfUnitCustody[];
  layout: ShopLayout;
  frame: number;
  colors: ShopColors;
};

/**
 * Both people, the basket and every unit. The goods are painted over arms and
 * over a hand on its way, and a hand that holds a good is painted over it.
 */
export function ShelfPeopleAndGoods({
  colors,
  ...shop
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { units, layout, frame } = shop;
  const retailer = getRetailerPose({ ...shop, motion });
  const shopper = getShopperPose({ ...shop, motion });
  const people: ShelfPersonProps[] = [
    { role: "retailer", pose: retailer, color: colors.accent },
    { role: "shopper", pose: shopper, color: colors.highlight },
  ];
  const [busy, free] = [true, false].map((isHolding) => {
    return people
      .filter(({ pose }) => {
        return pose.isHolding === isHolding;
      })
      .map((person) => {
        return <ShelfHand key={person.role} {...person} />;
      });
  });
  return (
    <g>
      <ShelfBasket
        layout={layout}
        shopperX={shopper.x}
        stroke={colors.accent}
      />
      {people.map((person) => {
        return <ShelfPerson key={person.role} layout={layout} {...person} />;
      })}
      {free}
      {units.map((unit) => {
        const pose = getShelfUnitPose({ unit, layout, frame, motion });
        const key = `${unit.good.id}:${unit.unitIndex}`;
        return <ShelfUnit key={key} {...{ unit, pose, colors }} />;
      })}
      {busy}
    </g>
  );
}
