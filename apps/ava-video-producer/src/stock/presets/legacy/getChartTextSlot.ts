import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import {
  getEyebrowTextSlot,
  getPillTextSlot,
} from "../../graphics-common/getSharedGraphicTextSlots";
import { LEGACY_DISPLAY_COPY } from "./legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { GraphicTextRole } from "../../graphics-common/graphicCommon.types";

/** Resolves actual chart typography against authored local geometry. */
export function getChartTextSlot({
  theme,
  roleName,
  size,
  ...slot
}: Readonly<{
  theme: ResolvedVideoTheme;
  roleName: GraphicTextRole;
  size?: string;
}> &
  Omit<
    SingleLineTextSlot,
    "role" | "fontSize" | "policy" | "tokenPath"
  >): SingleLineTextSlot {
  return {
    ...slot,
    policy: "single-line",
    tokenPath: `text.graphic.${roleName}`,
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic[roleName],
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
      size,
    }),
  };
}

/** Frozen chart study headers share their actual pill and eyebrow helpers. */
export function getChartHeaderSlots(
  item: "bar-race" | "line-trace" | "metric-counter",
  theme: ResolvedVideoTheme,
): readonly SingleLineTextSlot[] {
  const name =
    item === "bar-race"
      ? "rankingInMotion"
      : item === "line-trace"
        ? "lineTrace"
        : "metricCounter";
  const descriptor =
    item === "bar-race"
      ? LEGACY_DISPLAY_COPY[item].rankingInMotion
      : item === "line-trace"
        ? LEGACY_DISPLAY_COPY[item].lineTrace
        : LEGACY_DISPLAY_COPY[item].metricCounter;
  return [
    getEyebrowTextSlot({
      theme,
      text: getStockDisplayCopyFromDescriptor({ descriptor }),
      identity: {
        item,
        slotId: `displayCopy.${name}`,
        fieldPath: ["displayCopy", name],
        tokenPath: "text.graphic.eyebrow",
      },
      availableBounds: { x: 0, y: 0, width: 747.5, height: 90 },
    }),
    getPillTextSlot({
      theme,
      x: 748,
      y: 44,
      width: 148,
      text: getStockDisplayCopyFromDescriptor({
        descriptor: LEGACY_DISPLAY_COPY[item].fictionalData,
      }),
      identity: {
        item,
        slotId: "displayCopy.fictionalData",
        fieldPath: ["displayCopy", "fictionalData"],
        tokenPath: "text.graphic.pill",
      },
    }),
  ];
}

/**
 * Finds a declared chart slot without silently losing source
 * correspondence.
 */
export function getChartSlot(
  slots: readonly SingleLineTextSlot[],
  slotId: string,
): SingleLineTextSlot {
  const slot = slots.find((candidate) => {
    return candidate.slotId === slotId;
  });
  if (!slot) {
    throw new Error(`Missing chart text slot ${slotId}`);
  }
  return slot;
}
/** Applies frame-local translation after intrinsic chart text layout. */
export function getPosedChartTextSlot(
  slot: SingleLineTextSlot,
  x: number,
  y: number,
): SingleLineTextSlot {
  return {
    ...slot,
    x: slot.x + x,
    y: slot.y + y,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + x,
          y: slot.availableBounds.y + y,
        }
      : undefined,
  };
}
