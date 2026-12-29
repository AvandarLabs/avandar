import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { Text } from "../../graphics-common/Text";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = { label: string; barIndex: number };

function useLegendFit({
  barIndex,
  x,
  y,
}: Readonly<{ barIndex: number; x: number; y: number }>): TextFitHint {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.choice;
  const collector = useTextFitCollector();
  const hint = {
    slotId: `bars.${barIndex}.legend`,
    fieldPath: ["bars", barIndex, "label"],
    bounds: STOCK_TEXT_CANVAS,
  };
  if (VIDEO_FONT_REGISTRY[role.fontId].source === "curated") {
    return hint;
  }
  // Classic has no legend width gate. Keep the role in font discovery.
  collector?.report(
    getSingleLineSlotFromHint({
      item: "bar-race",
      tokenPath: "text.graphic.choice",
      role,
      fontSize: role.fontSize,
      text: "",
      x,
      y,
      hint,
    }),
  );
  return { ...hint, skip: true };
}

/** Paints a bar's legend label at its authored anchor. */
export function BarLegendLabel({
  label,
  barIndex,
}: Readonly<Props>): ReactNode {
  const x = 86 + barIndex * 216;
  const y = 552;
  const fit = useLegendFit({ barIndex, x, y });
  return (
    <Text role="choice" x={x} y={y} fit={fit}>
      {label}
    </Text>
  );
}
