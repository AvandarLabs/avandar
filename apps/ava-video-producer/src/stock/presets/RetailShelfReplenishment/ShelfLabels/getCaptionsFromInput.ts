import { FEET } from "../shopLayout/shopLayout.constants";
import type { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ShopLayout } from "../shopLayout/getShopLayout";
import type { ComponentProps } from "react";

/** A caption: the authored field it shows, and its place and type. */
export type ShelfCaption = {
  fieldPath: string[];
  label: Omit<ComponentProps<typeof LabelInRoom>, "fit" | "color">;
};

type Options = { input: Input; layout: ShopLayout };

const MARGIN = { left: 42, right: 918 } as const;
/** Captions under the floor start here and end above the shop's own lines. */
const UNDER_FLOOR = {
  y: FEET + 29,
  bottom: 527,
  fontSize: 14,
  maxLines: 5,
} as const;
/** The two lines about the whole shop, at the bottom of the stage. */
const FOOTER = { x: MARGIN.left, width: 870 } as const;

/** Each role stands under its person. */
function _getRoleCaptions({
  input: { labels },
  layout: { retailer, shopper },
}: Readonly<Options>): ShelfCaption[] {
  const column = { ...UNDER_FLOOR, width: 150, anchor: "middle" } as const;
  return [
    {
      fieldPath: ["labels", "retailer"],
      label: { ...column, text: labels.retailer, x: retailer.atShelf },
    },
    {
      fieldPath: ["labels", "shopper"],
      label: { ...column, text: labels.shopper, x: shopper.atShelf - 50 },
    },
  ];
}

/** The order stands beside its slip, the delivery under its carrier. */
function _getSupplyCaptions({
  input: { labels, showOrderSlip },
  layout: { retailer, counter },
}: Readonly<Options>): ShelfCaption[] {
  const besideSlip = counter.right + 8;
  const underCarrier = retailer.atShelf + 89;
  const order: ShelfCaption = {
    fieldPath: ["labels", "order"],
    label: {
      text: labels.order,
      x: besideSlip,
      y: counter.y - 12,
      bottom: counter.y + 22,
      width: MARGIN.right - besideSlip,
      fontSize: 14,
      maxLines: 3,
    },
  };
  return [
    ...(showOrderSlip ? [order] : []),
    {
      fieldPath: ["labels", "delivery"],
      label: {
        ...UNDER_FLOOR,
        text: labels.delivery,
        x: underCarrier,
        width: MARGIN.right - underCarrier,
      },
    },
  ];
}

/** Every caption around the shop. The rows of the shelf have their own. */
export function getCaptionsFromInput(
  options: Readonly<Options>,
): ShelfCaption[] {
  const { labels, scenarioCaption } = options.input;
  return [
    ..._getRoleCaptions(options),
    ..._getSupplyCaptions(options),
    {
      fieldPath: ["labels", "unit"],
      label: {
        ...FOOTER,
        text: labels.unit,
        y: 548,
        bottom: 563,
        fontSize: 14,
        maxLines: 2,
      },
    },
    {
      fieldPath: ["scenarioCaption"],
      label: {
        ...FOOTER,
        text: scenarioCaption,
        y: 576,
        bottom: 598,
        fontSize: 12,
        maxLines: 2,
      },
    },
  ];
}
