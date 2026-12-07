import { ClassicFitText } from "../../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { roleMessages } from "../ProseMeasurementLedger.controls";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { getUncertifiedMotionEasingFromTheme } from "../../../primitives/getUncertifiedMotionEasingFromTheme";
import type { getObservationSlotFromFrame } from "../getObservationSlotFromFrame";
import type { ReactNode } from "react";

type Props = {
  scene: ReturnType<typeof getObservationSlotFromFrame>;
  kind: "caption" | "value";
  bounds?: StockTextRectangle;
  motionDiagnostic?: ReturnType<typeof getUncertifiedMotionEasingFromTheme>;
};

function _getTravelSlot(
  { scene, kind, bounds, motionDiagnostic }: Readonly<Props>,
  role: WrappedTextSlot["role"],
): WrappedTextSlot {
  const isCaption = kind === "caption";
  return {
    ...getWrappedSlotFromHint({
      item: "prose-measurement-ledger",
      role,
      tokenPath: "text.graphic.data",
      text: isCaption ? roleMessages[scene.role].message : scene.value,
      x: scene.x,
      y: isCaption ? scene.y - 22 : scene.y,
      width: 244,
      fontSize: isCaption ? 12 : 16,
      maxLines: isCaption ? 1 : 3,
      normalizeWhitespace: true,
      breakLongWords: true,
      anchor: "start",
      hint: {
        slotId: `observations.${scene.role}.${isCaption ? "movingLabel" : "value"}`,
        fieldPath: [
          "fragments",
          scene.fragmentIndex,
          isCaption ? "role" : "text",
        ],
        bounds,
      },
    }),
    ...motionDiagnostic,
  };
}

/** Measures and paints one traveling caption or value for TravelingFragment. */
export function ObservationTravelLabel(props: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slot = _getTravelSlot(props, role);
  const fitted = measureSlotForPaint({ collector, slot });
  if (!fitted) {
    return null;
  }
  return (
    <g>
      {fitted.profile === "classic" ? (
        <ClassicFitText fitted={fitted} color={role.color} />
      ) : (
        <GenericFitText
          fitted={fitted}
          color={role.color}
          slotId={slot.slotId}
        />
      )}
    </g>
  );
}
