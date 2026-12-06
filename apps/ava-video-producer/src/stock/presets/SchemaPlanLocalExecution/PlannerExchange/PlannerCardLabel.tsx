import { VIDEO_FONT_REGISTRY } from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { ClassicFitText } from "../../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  slotId: string;
  fieldPath: readonly string[];
  pose: { x: number; y: number };
  container: TextFitContainer;
  x: number;
  y: number;
  width: number;
  labelSize: number;
  maxLines: number;
};

/** Checks a moving card's copy in canvas coordinates and paints it locally. */
export function PlannerCardLabel(props: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { slotId, fieldPath, pose, container, labelSize, ...label } = props;
  const slot = getWrappedSlotFromHint({
    item: "schema-plan-local-execution",
    tokenPath: "text.graphic.data",
    role,
    ...label,
    fontSize: labelSize,
    x: label.x + pose.x,
    y: label.y + pose.y,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: {
      slotId,
      fieldPath,
      container:
        VIDEO_FONT_REGISTRY[role.fontId].source === "curated"
          ? container
          : undefined,
    },
  });
  const measured = measureSlotForPaint({ collector, slot });
  if (!measured) {
    return null;
  }
  const fitted = { ...measured, slot: { ...slot, x: label.x, y: label.y } };
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={fitted} color={role.color} />
  ) : (
    <GenericFitText fitted={fitted} color={role.color} slotId={slot.slotId} />
  );
}
