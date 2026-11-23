import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import {
  getEyebrowTextSlot,
  getPillTextSlot,
} from "../../graphics-common/getSharedGraphicTextSlots";
import { getChartTextSlot } from "./getChartTextSlot";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { StockMessageDescriptor } from "../../contracts/StockContract.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

type HeaderOptions = Readonly<{
  item: string;
  theme: ResolvedVideoTheme;
  descriptor: StockMessageDescriptor;
  name: string;
  pill?: Readonly<{ descriptor: StockMessageDescriptor; name: string }>;
  x?: number;
  bottom?: number;
}>;

/**
 * Declares interface copy, such as card labels, for preflight and drawing
 * with its actual typography and independent frozen classic admission.
 */
export function getInterfaceTextSlot(
  options: Parameters<typeof getChartTextSlot>[0],
): SingleLineTextSlot {
  return getChartTextSlot({
    classicValidation: { policy: "unbounded" },
    ...options,
  });
}

/**
 * Declares shared component geometry for interface headers, such as the
 * cohort eyebrow and status badge, in preflight and drawing.
 */
export function getInterfaceHeaderSlots(
  options: HeaderOptions,
): readonly SingleLineTextSlot[] {
  const { item, theme, descriptor, name, pill, x } = options;
  return [
    getEyebrowTextSlot({
      theme,
      x,
      text: getStockDisplayCopyFromDescriptor({ descriptor }),
      identity: {
        item,
        slotId: `displayCopy.${name}`,
        fieldPath: ["displayCopy", name],
        tokenPath: "text.graphic.eyebrow",
      },
      availableBounds: {
        x: 0,
        y: 0,
        width: pill ? 747.5 : 960,
        height: options.bottom ?? 600,
      },
    }),
    ...(pill ? [_getHeaderPillSlot(item, theme, pill)] : []),
  ].map((slot) => {
    return {
      ...slot,
      height: undefined,
      classicValidation: { policy: "unbounded" as const },
    };
  });
}

function _getHeaderPillSlot(
  item: string,
  theme: ResolvedVideoTheme,
  pill: NonNullable<HeaderOptions["pill"]>,
): SingleLineTextSlot {
  return getPillTextSlot({
    theme,
    x: 748,
    y: 44,
    width: 148,
    text: getStockDisplayCopyFromDescriptor({ descriptor: pill.descriptor }),
    identity: {
      item,
      slotId: `displayCopy.${pill.name}`,
      fieldPath: ["displayCopy", pill.name],
      tokenPath: "text.graphic.pill",
    },
  });
}
