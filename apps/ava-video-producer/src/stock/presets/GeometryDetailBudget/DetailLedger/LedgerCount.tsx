import { VIDEO_FONT_REGISTRY } from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { getStockRawSlot } from "../../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getChartCounterRange } from "../../legacy/getChartCounterRange";
import { CuratedLedgerCount } from "./CuratedLedgerCount";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  y: number;
  count: number;
  total: number;
  kind: "kept" | "removed";
  "data-kept-count"?: number;
  "data-removed-count"?: number;
};
/** One right-aligned count in the ledger, carrying its own data attribute. */
export function LedgerCount({
  y,
  count: detailCount,
  total,
  kind,
  ...dataAttributes
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const figure = theme.semantic.text.graphic.question;
  const slot = _getCountSlot(theme, { y, count: detailCount, total, kind });
  if (VIDEO_FONT_REGISTRY[slot.role.fontId].source === "curated") {
    const fitted = measureSlotForPaint({ collector, slot });
    return fitted?.profile === "generic" ? (
      <CuratedLedgerCount slot={slot} fitted={fitted} />
    ) : null;
  }
  // Record the font while preserving Classic's unbounded native count.
  collector?.report({ ...slot, text: "", envelopeTexts: undefined });
  return (
    <text
      {...dataAttributes}
      x={slot.x}
      y={y}
      fontSize={figure.fontSize}
      fontWeight={figure.fontWeight}
      fill={figure.color}
      textAnchor="end"
    >
      {detailCount}
    </text>
  );
}

function _getCountSlot(
  theme: ResolvedVideoTheme,
  {
    y,
    count,
    total,
    kind,
  }: Readonly<Pick<Props, "y" | "count" | "total" | "kind">>,
): SingleLineTextSlot {
  const range = getChartCounterRange({ theme, to: total });
  const envelopeTexts = Array.from(
    { length: range.maximum - range.minimum + 1 },
    (_, index) => {
      return String(range.minimum + index);
    },
  );
  return getStockRawSlot(theme, {
    item: "geometry-detail-budget",
    slotId: `vertices.${kind}`,
    fieldPath: ["vertices"],
    text: String(count),
    x: 880,
    y,
    width: 960,
    anchor: "end",
    roleName: "question",
    inheritedFamily: true,
    envelopeTexts,
  });
}
