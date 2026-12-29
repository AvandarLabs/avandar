import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  /** The room for the whole value. */
  width: number;
  fontSize: number;
  color?: string;
  opacity?: number;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  container: TextFitContainer;
};

/** A category exactly as it is authored, with its visible whitespace. */
export function SubscriptionLiteral({
  value,
  width,
  fontSize,
  color,
  opacity,
  container,
  ...place
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const themed = getLiteralDataTextSlot({
    ...{ ...place, width, theme },
    item: "filter-subscription-scope",
    text: value,
  });
  const { letterSpacing } = themed.role;
  // No letter is wider than the type size, so this is what is left between.
  const free = width / fontSize / Math.max(1, value.length) - 1;
  const role = {
    ...themed.role,
    fontSize,
    letterSpacing: letterSpacing && Math.min(letterSpacing, Math.max(0, free)),
  };
  const measured = measureSlotForPaint({
    collector,
    slot: withContainer({ slot: { ...themed, fontSize, role }, container }),
  });
  const { x, y } = place;
  const scale = fontSize / themed.fontSize;
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
   * Classic paints exact data at the theme's own size, whatever was measured,
   * so it is scaled. Measured fonts are painted as measured. */
  const isScaled = measured?.profile === "classic" && scale !== 1;
  return isScaled ? (
    <g opacity={opacity} transform={`translate(${x} ${y}) scale(${scale})`}>
      <PaintedLiteralDataText
        fitted={measured}
        position={{ x: 0, y: 0 }}
        color={color}
      />
    </g>
  ) : (
    <g opacity={opacity}>
      <PaintedLiteralDataText fitted={measured} color={color} />
    </g>
  );
}
