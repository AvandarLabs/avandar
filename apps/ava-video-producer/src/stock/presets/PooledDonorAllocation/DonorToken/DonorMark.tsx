import { GenericLiteralDataText } from "../../../primitives/LiteralDataText/GenericLiteralDataText";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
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

/** Measures the donor mark inside its token at the current translation. */
export function DonorMark({
  token,
  tokens,
  radius,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const value = token.donor.mark;
  const { x, y } = MARK_BASELINE;
  const color = tokens.color.text;
  const slot = _getMarkSlot({ token, tokens, radius, strokeWidth }, theme);
  const fitted = measureSlotForPaint({ collector, slot });
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <LiteralDataText {...{ value, x, y, color }} />
  ) : (
    <GenericLiteralDataText
      {...{ value, x, y, color }}
      role={slot.role}
      highlight={tokens.color.highlight}
      style={{ ...fitted.style, textTransform: "none" }}
      run={fitted.layout.lines[0]?.run}
      slotId={slot.slotId}
    />
  );
}

const MARK_BASELINE = { x: -12, y: 3 };

function _getMarkSlot(
  { token, tokens, radius, strokeWidth }: Readonly<Props>,
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>,
) {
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
