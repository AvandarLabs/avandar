import {
  getStockLabelSlot,
  getStockRawSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  CONTACT_OVERLAP_ITEM,
  type ContactFramePose,
  type ContactThemeMetrics,
} from "../ContactWindowOverlapTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ContactWindowOverlap.schema";

/** Shared context for creating contact window overlap text slots. */
export type ContactSlotContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  metrics: Readonly<ContactThemeMetrics>;
  timeline: readonly ContactFramePose[];
};

function _createNativeLabelRawSlot(
  theme: ResolvedVideoTheme,
  text: string,
): SingleLineTextSlot {
  const selected = theme.semantic.text.graphic.label;
  return {
    item: CONTACT_OVERLAP_ITEM,
    slotId: "records.count",
    fieldPath: ["records"],
    tokenPath: "text.graphic.label",
    text,
    role: {
      ...selected,
      fontStyle: undefined,
      letterSpacing: undefined,
      textTransform: undefined,
      fontVariantNumeric: undefined,
      strokeWidth: undefined,
      alpha: 1,
    },
    fontSize: selected.fontSize,
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    x: 32,
    y: 140,
    width: 240,
    anchor: "start",
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createCanvasLabelSlot(
  theme: ResolvedVideoTheme,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  x: number,
  y: number,
  width: number,
  maxLines: number,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      CONTACT_OVERLAP_ITEM,
      fieldPath,
      text,
      x,
      y,
      width,
      12,
      maxLines,
    ),
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createSettingSlots(
  context: Readonly<ContactSlotContext>,
): TextSlot[] {
  const { input, theme } = context;
  return [
    _createCanvasLabelSlot(
      theme,
      ["sceneLabel"],
      input.sceneLabel,
      32,
      30,
      700,
      3,
    ),
    _createCanvasLabelSlot(
      theme,
      ["axis", "venueLabel"],
      input.axis.venueLabel,
      525,
      60,
      380,
      2,
    ),
    _createCanvasLabelSlot(
      theme,
      ["copy", "denominator"],
      input.copy.denominator,
      32,
      70,
      300,
      3,
    ),
    _createNativeLabelRawSlot(theme, String(input.records.length)),
  ];
}

function _createAxisLabelSlots(
  context: Readonly<ContactSlotContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  return [
    {
      ...getStockLabelSlot(
        theme,
        CONTACT_OVERLAP_ITEM,
        ["investigationWindow", "label"],
        input.investigationWindow.label,
        350,
        125,
        530,
        12,
        2,
      ),
      availableBounds: STOCK_TEXT_CANVAS,
    },
    {
      ...getStockLabelSlot(
        theme,
        CONTACT_OVERLAP_ITEM,
        ["axis", "unitLabel"],
        input.axis.unitLabel,
        32,
        160,
        240,
        12,
        3,
      ),
      availableBounds: STOCK_TEXT_CANVAS,
    },
  ];
}

function _createAxisEndSlot(
  context: Readonly<ContactSlotContext>,
  kind: "start" | "end",
): SingleLineTextSlot {
  const { input, theme } = context;
  return getStockRawSlot(theme, {
    item: CONTACT_OVERLAP_ITEM,
    slotId: `axis.${kind}`,
    fieldPath: ["axis", kind],
    text: String(input.axis[kind]),
    x: kind === "start" ? 280 : 910,
    y: 170,
    width: 630,
    anchor: kind === "start" ? "start" : "end",
    nativeAttributes: true,
    availableBounds: STOCK_TEXT_CANVAS,
  });
}

/** Declares setting and axis text slots for contact window overlap. */
export function getContactSettingAndAxisSlots(
  context: Readonly<ContactSlotContext>,
): TextSlot[] {
  return [
    ..._createSettingSlots(context),
    ..._createAxisLabelSlots(context),
    _createAxisEndSlot(context, "start"),
    _createAxisEndSlot(context, "end"),
  ];
}
