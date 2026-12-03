import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { DESTINATION } from "../../graphics-data/SourceMerge/SourceMerge.constants";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  SingleLineTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { SourceMergeInput } from "./SourceMerge.schema";

/** Destination card and baselines shared by preflight and rendering. */
export function getSourceMergeDestinationLayout({
  destination,
  theme,
}: GetSourceMergeDestinationLayoutOptions): Readonly<{
  x: number;
  center: number;
  bar: StockTextRectangle;
  label: SingleLineTextSlot;
  detail: SingleLineTextSlot;
}> {
  const x = 960 - theme.semantic.layout.graphic.margin - DESTINATION.width;
  return {
    x,
    center: x + DESTINATION.width / 2,
    bar: getSourceMergeBarGeometry(x, theme),
    label: _getSlot({ text: destination.label, field: "label", theme, x }),
    detail: _getSlot({ text: destination.detail, field: "detail", theme, x }),
  };
}

function _getSlot({
  text,
  field,
  theme,
  x,
}: GetSlotOptions): SingleLineTextSlot {
  const role = field === "label" ? "title" : "secondary";
  return {
    item: "source-merge",
    slotId: `destination.${field}`,
    fieldPath: ["destination", field],
    tokenPath: `text.graphic.${role}`,
    text,
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic[role],
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
    }),
    policy: "single-line",
    x: x + DESTINATION.width / 2,
    y: field === "label" ? 305 : 336,
    anchor: "middle",
    width: 194,
    availableBounds: _getBounds(theme, x, field),
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-pill"
      : undefined,
    classicReference: {
      fontId: "arial",
      fontSize: field === "label" ? 25 : 16,
    },
  };
}

type GetSourceMergeDestinationLayoutOptions = Readonly<{
  destination: SourceMergeInput["destination"];
  theme: ResolvedVideoTheme;
}>;

type GetSlotOptions = Readonly<{
  text: string;
  field: "label" | "detail";
  theme: ResolvedVideoTheme;
  x: number;
}>;

function _getBounds(
  theme: ResolvedVideoTheme,
  x: number,
  field: "label" | "detail",
) {
  const inset =
    (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2;
  const bar = getSourceMergeBarGeometry(x, theme);
  const left = Math.max(bar.x, x + inset);
  const right = Math.min(bar.x + bar.width, x + DESTINATION.width - inset);
  const top = Math.max(
    field === "label" ? bar.y + bar.height : 305,
    DESTINATION.y + inset,
  );
  const bottom = Math.min(
    field === "label" ? 336 : 361,
    DESTINATION.y + DESTINATION.height - inset,
  );
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The destination bar bounds also define the heading's available top edge. */
export function getSourceMergeBarGeometry(
  x: number,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  return {
    x: x + 20,
    y: 252,
    width: 194,
    height: theme.components.SourceMerge.barHeight,
  };
}
