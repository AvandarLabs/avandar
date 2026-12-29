import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  index: number;
  received: number;
  selectedUnits: number;
  container: TextFitContainer;
  ink: string;
  y: number;
};

/** Checks every count a receipt can show as selected goods arrive. */
export function HandoverReceiptCount(props: Readonly<Props>): ReactNode {
  const { index, received, selectedUnits, container, ink, y } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const role = tokens.text.graphic.secondary;
  const top = y - 20;
  const baseline = y + 4;
  const fontSize = Math.min(role.fontSize, baseline - top - 0.5);
  return (
    <MeasuredSvgText
      role="secondary"
      nativePresentation={{
        letterSpacing: (role.letterSpacing ?? 0) * fontSize,
      }}
      fit={{
        slotId: `receipt.rows.${index}.received`,
        fieldPath: ["contents", index, "selectedUnits"],
        container,
        bounds: { x: 878, y: top, width: 44, height: 45 },
        envelopeTexts: Array.from({ length: selectedUnits + 1 }, (_, count) => {
          return String(count);
        }),
      }}
    >
      <text
        x={910}
        y={baseline}
        textAnchor="end"
        fontSize={fontSize}
        fontFamily={role.fontFamily}
        fontWeight={role.fontWeight}
        fill={ink}
      >
        {received}
      </text>
    </MeasuredSvgText>
  );
}
