import { PaintedSvgText } from "../../../graphics-common/PaintedSvgText/PaintedSvgText";
import { getStockRawSlot } from "../../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getChartCounterRange } from "../../legacy/getChartCounterRange";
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
function _getCountSlot({
  theme,
  props,
}: Readonly<{
  theme: ResolvedVideoTheme;
  props: Readonly<Pick<Props, "y" | "count" | "total" | "kind">>;
}>): SingleLineTextSlot {
  const { y, count, total, kind } = props;
  const range = getChartCounterRange({ theme, to: total });
  const envelopeTexts = Array.from(
    { length: range.maximum - range.minimum + 1 },
    (_, index) => {
      return String(range.minimum + index);
    },
  );
  const slot = getStockRawSlot(theme, {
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
  // Like other Classic callers, state that Classic never bounded this count:
  // the target text is empty, so only the font is recorded.
  return { ...slot, classicValidation: { policy: "target", text: "" } };
}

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
  const slot = _getCountSlot({
    theme,
    props: { y, count: detailCount, total, kind },
  });
  const fitted = measureSlotForPaint({ collector, slot });
  return (
    <PaintedSvgText fitted={fitted}>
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
    </PaintedSvgText>
  );
}
