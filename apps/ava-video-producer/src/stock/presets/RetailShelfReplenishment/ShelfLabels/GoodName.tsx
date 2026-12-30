import { FitText } from "../../../primitives/FitText/FitText";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { NAME } from "../shopLayout/shopLayout.constants";
import type { ShopLayout } from "../shopLayout/getShopLayout";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  text: string;
  index: number;
  room: ShopLayout["names"][number];
};

/** Where the lines under the shop start. No name may reach down there. */
const FOOTER = 530;

/**
 * The name of a good over its row. Its lines move together to stay above the
 * goods. A line height that would take the name out of the shop altogether is
 * refused, because that is no longer the type the theme asked for.
 */
export function GoodName({
  text,
  index,
  room: { x, y, bottom, numLines },
}: Readonly<Props>): ReactNode {
  const { lineHeight = 1 } =
    GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const label = {
    x,
    y,
    text,
    fit: {
      slotId: `goods.${index}.label`,
      fieldPath: ["goods", index, "label"],
      bounds: { ...STOCK_TEXT_CANVAS, height: FOOTER },
    },
    width: NAME.width,
    fontSize: NAME.fontSize,
    maxLines: NAME.maxLines,
  } satisfies ComponentProps<typeof FitText>;
  const end = y + (numLines - 1) * NAME.fontSize * lineHeight;
  return end > FOOTER ? (
    <FitText {...label} breakLongWords normalizeWhitespace />
  ) : (
    <LabelInRoom {...label} bottom={bottom} />
  );
}
