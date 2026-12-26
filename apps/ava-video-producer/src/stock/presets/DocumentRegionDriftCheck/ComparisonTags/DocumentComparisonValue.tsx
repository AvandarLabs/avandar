import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CURRENT_PAGE_ORIGINS,
  SAVED_PAGE_BOUNDS,
} from "../DocumentPageGeometry.constants";
import { DocumentRegionFitBounds } from "../DocumentRegionFitBounds";
import { ComparisonTagsShared } from "./ComparisonTagsShared";
import type { Input } from "../DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  side: "saved" | "current";
  field: "header" | "fingerprint";
  y: number;
};

function _getColumnBounds({
  input,
  side,
  theme,
}: Readonly<
  Pick<Props, "input" | "side"> & {
    theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
  }
>) {
  const isSaved = side === "saved";
  const x = isSaved ? 0 : ComparisonTagsShared.x + ComparisonTagsShared.width;
  const right = isSaved ? ComparisonTagsShared.x : STOCK_TEXT_CANVAS.width;
  const y = DocumentRegionFitBounds.getPageBottom({
    input,
    stroke: theme.semantic.stroke,
    side,
  });
  return {
    x,
    y,
    width: right - x,
    height: Math.max(0.01, STOCK_TEXT_CANVAS.height - y),
  };
}

/** Draws a measured literal header or fingerprint for ComparisonTags. */
export function DocumentComparisonValue({
  input,
  side,
  field,
  y,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const x = (
    side === "saved" ? SAVED_PAGE_BOUNDS : CURRENT_PAGE_ORIGINS.settled
  ).x;
  const bounds = _getColumnBounds({ input, side, theme });
  const slot = getLiteralDataTextSlot({
    theme,
    item: "document-region-drift-check",
    slotId: `${side}.${field}`,
    fieldPath: [side, field],
    text: input[side][field],
    x,
    y,
    width: bounds.x + bounds.width - x,
    availableBounds: bounds,
  });
  const fitted = measureSlotForPaint({ collector, slot });
  return <PaintedLiteralDataText fitted={fitted} />;
}
