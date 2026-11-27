import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { getEyebrowTextSlot } from "../../graphics-common/getSharedGraphicTextSlots";
import {
  MERGE,
  SOURCE_WIDTH,
  DESTINATION,
} from "../../graphics-data/SourceMerge/SourceMerge.constants";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Constant copy in the source merge diagram, including its footer. */
export function getSourceMergeStaticTextSlots(
  theme: ResolvedVideoTheme,
): Readonly<{
  heading: SingleLineTextSlot;
  merge: SingleLineTextSlot;
  footer: SingleLineTextSlot;
}> {
  const copy = LEGACY_DISPLAY_COPY["source-merge"];
  return {
    heading: getEyebrowTextSlot({
      theme,
      text: getStockDisplayCopyFromDescriptor({
        descriptor: copy.unifyTheInputs,
      }),
      identity: {
        item: "source-merge",
        slotId: "header.unifyTheInputs",
        fieldPath: ["displayCopy", "unifyTheInputs"],
        tokenPath: "text.graphic.eyebrow",
      },
    }),
    merge: _getSlot({
      theme,
      field: "merge",
      role: "note",
      text: getStockDisplayCopyFromDescriptor({ descriptor: copy.merge }),
      x: MERGE.x,
      y: 394,
      anchor: "middle",
      width: _getMergeBounds(theme).width,
    }),
    footer: _getSlot({
      theme,
      field: "conceptualDataFlow",
      role: "pill",
      text: getStockDisplayCopyFromDescriptor({
        descriptor: copy.conceptualDataFlow,
      }),
      x: 960 - theme.semantic.layout.graphic.margin,
      y: 552,
      anchor: "end",
      width: 960 - theme.semantic.layout.graphic.margin * 2,
    }),
  };
}
function _getSlot({
  theme,
  field,
  role,
  text,
  x,
  y,
  anchor,
  width,
}: GetSlotOptions): SingleLineTextSlot {
  return {
    item: "source-merge",
    slotId: `displayCopy.${field}`,
    fieldPath: ["displayCopy", field],
    tokenPath: `text.graphic.${role}`,
    text,
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic[role],
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
    }),
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    x,
    y,
    anchor,
    width,
    availableBounds:
      field === "merge"
        ? _getMergeBounds(theme)
        : {
            x: theme.semantic.layout.graphic.margin,
            y: 0,
            width,
            height: 600,
          },
    unsupportedGeometry:
      field === "merge" && theme.semantic.sketch.box.roughness
        ? "rough-pill"
        : undefined,
  };
}

type GetSlotOptions = Readonly<{
  theme: ResolvedVideoTheme;
  field: string;
  role: "note" | "pill";
  text: string;
  x: number;
  y: number;
  anchor: "middle" | "end";
  width: number;
}>;

function _getMergeBounds(theme: ResolvedVideoTheme) {
  const margin = theme.semantic.layout.graphic.margin;
  const inset =
    (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2;
  const left = margin + SOURCE_WIDTH + inset;
  const right = 960 - margin - DESTINATION.width - inset;
  return { x: left, y: 0, width: right - left, height: 600 };
}
