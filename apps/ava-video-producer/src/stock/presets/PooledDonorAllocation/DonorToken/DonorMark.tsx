import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { withContainer } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { useDonorTokenPresentation } from "./useDonorTokenPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useDonorTokenPresentation>,
  "token" | "tokens" | "radius" | "strokeWidth"
>;

function _getMarkSlot({
  props,
  theme,
}: Readonly<{
  props: Readonly<Props>;
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
}>) {
  const { token, tokens, radius, strokeWidth } = props;
  return withContainer({
    slot: getLiteralDataTextSlot({
      theme,
      item: "pooled-donor-allocation",
      slotId: `tokens.${token.donorIndex}.${token.unitIndex}.mark`,
      fieldPath: ["contributions", token.donorIndex, "mark"],
      text: token.donor.mark,
      x: token.x + MARK_BASELINE.x,
      y: token.y + MARK_BASELINE.y,
      width: 2 * radius,
      unsupportedGeometry: tokens.sketch.shape.roughness
        ? "rough-shape"
        : undefined,
    }),
    container: {
      left: token.x - radius,
      top: token.y - radius,
      width: 2 * radius,
      height: 2 * radius,
      radius,
      stroke: strokeWidth / 2,
    },
  });
}

/** Measures the donor mark inside its token at the current translation. */
export function DonorMark({
  token,
  tokens,
  radius,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = _getMarkSlot({
    props: { token, tokens, radius, strokeWidth },
    theme,
  });
  const fitted = measureSlotForPaint({ collector, slot });
  return (
    <PaintedLiteralDataText
      fitted={fitted}
      position={MARK_BASELINE}
      color={tokens.color.text}
    />
  );
}

const MARK_BASELINE = { x: -12, y: 3 };
