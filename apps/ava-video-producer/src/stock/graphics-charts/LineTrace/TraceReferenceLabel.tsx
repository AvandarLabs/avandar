import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { Text } from "../../graphics-common/Text";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

type Props = {
  label: string;
  isVisible: boolean;
  color: string;
  opacity: number;
};

function useHiddenReferenceCheck({
  label,
  isVisible,
}: Pick<Props, "label" | "isVisible">): void {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.note;
  const collector = useTextFitCollector();
  if (isVisible || VIDEO_FONT_REGISTRY[role.fontId].source === "curated") {
    return;
  }
  const slot = getSingleLineSlotFromHint({
    item: "line-trace",
    tokenPath: "text.graphic.note",
    role,
    fontSize: role.fontSize,
    text: label,
    x: 276,
    y: 548,
    hint: REFERENCE_LABEL_FIT,
  });
  measureSlotForPaint({
    collector,
    slot: { ...slot, purpose: "classic-validation" },
  });
}
import type { ReactNode } from "react";

const REFERENCE_LABEL_FIT = {
  slotId: "referenceLabel",
  fieldPath: ["referenceLabel"],
  width: 170,
  classicReference: { fontId: "arial", fontSize: 15, width: 170 },
} as const;

/** Renders the reference series label and its accent dot for ChartLegend. */
export function TraceReferenceLabel({
  label,
  isVisible,
  color,
  opacity,
}: Readonly<Props>): ReactNode {
  useHiddenReferenceCheck({ label, isVisible });
  if (!isVisible) {
    return null;
  }
  return (
    <>
      <circle cx={260} cy={543} r={4} fill={color} fillOpacity={opacity} />
      <Text role="note" x={276} y={548} fit={REFERENCE_LABEL_FIT}>
        {label}
      </Text>
    </>
  );
}
