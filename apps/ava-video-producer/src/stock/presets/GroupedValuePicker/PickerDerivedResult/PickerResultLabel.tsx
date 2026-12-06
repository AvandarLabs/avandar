import { VIDEO_FONT_REGISTRY } from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { ClassicFitText } from "../../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

/** Authored label geometry for a derived result. */
export type PickerResultLabelData = {
  text: string;
  y: number;
  fontSize: 14 | 20;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
};
type Props = {
  offset: number;
  container: TextFitContainer;
  label: PickerResultLabelData;
};
const LABEL_X = 660;

/** Checks the label at canvas coordinates and paints it in its sliding card. */
export function PickerResultLabel({
  offset,
  container,
  label,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { slotId, fieldPath, ...copy } = label;
  const fitted = measureSlotForPaint({
    collector,
    slot: getWrappedSlotFromHint({
      ...copy,
      x: LABEL_X + offset,
      role,
      item: "grouped-value-picker",
      tokenPath: "text.graphic.data",
      width: 237,
      maxLines: 3,
      normalizeWhitespace: true,
      breakLongWords: true,
      hint: {
        slotId,
        fieldPath,
        // Classic keeps its authored width and line count.
        container:
          VIDEO_FONT_REGISTRY[role.fontId].source === "curated"
            ? container
            : undefined,
      },
    }),
  });
  if (!fitted) {
    return null;
  }
  const slot = { ...fitted.slot, x: LABEL_X };
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={{ ...fitted, slot }} color={role.color} />
  ) : (
    <GenericFitText
      fitted={{ ...fitted, slot }}
      color={role.color}
      slotId={slotId}
    />
  );
}
