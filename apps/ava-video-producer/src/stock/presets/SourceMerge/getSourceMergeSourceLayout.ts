import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import {
  SOURCE_TOP,
  SOURCE_STEP,
  SOURCE_HEIGHT,
} from "../../graphics-data/SourceMerge/SourceMerge.constants";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  SingleLineTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { SourceMergeInput } from "./SourceMerge.schema";

/** Source card geometry and actual text roles shared by preflight and paint. */
export function getSourceMergeSourceLayout({
  source,
  index,
  theme,
}: GetSourceMergeSourceLayoutOptions): Readonly<{
  x: number;
  y: number;
  chip: StockTextRectangle;
  name: SingleLineTextSlot;
  kind: SingleLineTextSlot;
}> {
  const x = theme.semantic.layout.graphic.margin;
  const y = SOURCE_TOP + index * SOURCE_STEP;
  return {
    x,
    y,
    chip: getSourceMergeChipGeometry(x, y),
    name: _getSlot({
      theme,
      text: source.name,
      index,
      field: "name",
      x: x + 79,
      y: y + 49,
      width: 127,
      bounds: _getBounds({ theme, x, y, field: "name" }),
    }),
    kind: _getSlot({
      theme,
      text: source.kind,
      index,
      field: "kind",
      x: x + 40,
      y: y + 49,
      width: 40,
      bounds: _getBounds({ theme, x, y, field: "kind" }),
    }),
  };
}

function _getSlot({
  theme,
  text,
  index,
  field,
  x,
  y,
  width,
  bounds,
}: GetSlotOptions): SingleLineTextSlot {
  const role = field === "name" ? "itemLabel" : "pill";
  return {
    item: "source-merge",
    slotId: `sources.${index}.${field}`,
    fieldPath: ["sources", index, field],
    tokenPath: `text.graphic.${role}`,
    text,
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic[role],
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
    }),
    policy: "single-line",
    x,
    y,
    anchor: field === "kind" ? "middle" : "start",
    width,
    availableBounds: bounds,
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-pill"
      : undefined,
    classicReference: {
      fontId: field === "kind" ? "courier" : "arial",
      fontSize: field === "kind" ? 13 : 21,
    },
  };
}

type GetSourceMergeSourceLayoutOptions = Readonly<{
  source: SourceMergeInput["sources"][number];
  index: number;
  theme: ResolvedVideoTheme;
}>;

type GetSlotOptions = Readonly<{
  theme: ResolvedVideoTheme;
  text: string;
  index: number;
  field: "name" | "kind";
  x: number;
  y: number;
  width: number;
  bounds: NonNullable<SingleLineTextSlot["availableBounds"]>;
}>;

function _getBounds({
  theme,
  x,
  y,
  field,
}: GetBoundsOptions): NonNullable<SingleLineTextSlot["availableBounds"]> {
  const isName = field === "name";
  const geometry = getSourceMergeChipGeometry(x, y);
  const chip = theme.components.SourceMerge;
  const chipStroke =
    chip.chipStrokeAlpha > 0
      ? chip.chipStrokeWidth * theme.semantic.stroke.scale
      : 0;
  const stroke = isName
    ? theme.components.Panel.strokeWidth * theme.semantic.stroke.scale
    : chipStroke;
  const ownLeft = (isName ? x : geometry.x) + stroke / 2;
  // The chip's outward outline can enter the neighboring name's region.
  const neighborLeft = isName
    ? geometry.x + geometry.width + chipStroke / 2
    : ownLeft;
  const left = Math.max(x + (isName ? 79 : 20), ownLeft, neighborLeft);
  const right = Math.min(
    x + (isName ? 206 : 60),
    (isName ? x + 226 : geometry.x + geometry.width) - stroke / 2,
  );
  return {
    x: left,
    y: (isName ? y : geometry.y) + stroke / 2,
    width: right - left,
    height: (isName ? SOURCE_HEIGHT : geometry.height) - stroke,
  };
}

/** Exact badge rectangle used by its renderer and outline clearance. */
export function getSourceMergeChipGeometry(
  x: number,
  y: number,
): StockTextRectangle {
  return { x: x + 17, y: y + 20, width: 46, height: 46 };
}

type GetBoundsOptions = Readonly<{
  theme: ResolvedVideoTheme;
  x: number;
  y: number;
  field: "name" | "kind";
}>;
