import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { x: number; anchor?: "end"; children: ReactNode };

/** Paints an endpoint value above the axis line for PresenceAxis. */
export function AxisEndLabel({
  x,
  anchor,
  children,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const kind = anchor === "end" ? "end" : "start";
  return (
    <MeasuredSvgText
      role="data"
      fit={{
        slotId: `axis.${kind}`,
        fieldPath: ["axis", kind],
        bounds: STOCK_TEXT_CANVAS,
        classicValidation: { policy: "target", text: "" },
      }}
    >
      <text
        x={x}
        y={170}
        fill={tokens.color.text}
        fontFamily={tokens.text.graphic.data.fontFamily}
        fontWeight={tokens.text.graphic.data.fontWeight}
        fontSize={tokens.text.graphic.data.fontSize}
        textAnchor={anchor}
      >
        {children}
      </text>
    </MeasuredSvgText>
  );
}
