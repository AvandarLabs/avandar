import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
} from "../../../primitives/stockTextSlots";
import { CLUSTER_EPICURVE_LINK_ITEM } from "../ClusterEpicurveLinkTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ClusterEpicurveLink.schema";

type CopySlotSpec = Readonly<{
  fieldPath: readonly string[];
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
}>;

function _getHeaderCopySpecs(input: Readonly<Input>): CopySlotSpec[] {
  return [
    {
      fieldPath: ["copy", "context"],
      text: input.copy.context,
      x: 40,
      y: 36,
      width: 880,
      fontSize: 18,
      maxLines: 2,
    },
    {
      fieldPath: ["copy", "map"],
      text: input.copy.map,
      x: 40,
      y: 80,
      width: 285,
      fontSize: 12,
      maxLines: 4,
    },
    {
      fieldPath: ["copy", "curve"],
      text: input.copy.curve,
      x: 345,
      y: 80,
      width: 280,
      fontSize: 12,
      maxLines: 4,
    },
    {
      fieldPath: ["copy", "unknown"],
      text: input.copy.unknown,
      x: 640,
      y: 84,
      width: 290,
      fontSize: 12,
      maxLines: 4,
    },
  ];
}

function _getFooterHeadingSpecs(input: Readonly<Input>): CopySlotSpec[] {
  return [
    {
      fieldPath: ["copy", "selected"],
      text: input.copy.selected,
      x: 40,
      y: 496,
      width: 290,
      fontSize: 12,
      maxLines: 4,
    },
    {
      fieldPath: ["copy", "total"],
      text: input.copy.total,
      x: 350,
      y: 496,
      width: 290,
      fontSize: 12,
      maxLines: 4,
    },
    {
      fieldPath: ["copy", "unit"],
      text: input.copy.unit,
      x: 660,
      y: 496,
      width: 290,
      fontSize: 12,
      maxLines: 4,
    },
  ];
}

function _getFooterCountSpecs(input: Readonly<Input>): CopySlotSpec[] {
  return [
    {
      fieldPath: ["counts", "selected"],
      text: String(input.investigationCaseIds.length),
      x: 40,
      y: 580,
      width: 150,
      fontSize: 28,
      maxLines: 1,
    },
    {
      fieldPath: ["counts", "total"],
      text: String(input.cases.length),
      x: 350,
      y: 580,
      width: 150,
      fontSize: 28,
      maxLines: 1,
    },
  ];
}

function _createCopySlotFromSpec(
  spec: CopySlotSpec,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  return getStockLabelSlot(
    theme,
    CLUSTER_EPICURVE_LINK_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
}

/** Declares header, footer, count, and unknown-marker base slots. */
export function getClusterCopySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const specs = [
    ..._getHeaderCopySpecs(input),
    ..._getFooterHeadingSpecs(input),
    ..._getFooterCountSpecs(input),
  ];
  const unknownMarker = getStockRawSlot(theme, {
    item: CLUSTER_EPICURVE_LINK_ITEM,
    slotId: "copy.unknownMarker",
    fieldPath: ["copy", "unknown"],
    text: "?",
    x: 620,
    y: 84,
    width: STOCK_TEXT_CANVAS.width,
    anchor: "start",
    nativeAttributes: true,
  });
  return [
    ...specs.map((spec) => {
      return _createCopySlotFromSpec(spec, theme);
    }),
    unknownMarker,
  ];
}
