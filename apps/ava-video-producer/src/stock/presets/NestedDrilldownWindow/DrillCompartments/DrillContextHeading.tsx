import { ClassicFitText } from "../../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../../primitives/FitText/GenericFitText";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  COMPARTMENT_HALF_STROKE,
  PARENT_COMPARTMENT_TOP,
} from "../DrillCompartmentGeometry.constants";
import { DrillTiming } from "../DrillTiming";
import type { useDrillCompartmentsPresentation } from "./useDrillCompartmentsPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useDrillCompartmentsPresentation>,
  "frame" | "input"
>;
/** Render the drill context heading. */
export function DrillContextHeading({
  frame,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const color = theme.semantic.text.graphic.data.color;
  const text =
    frame < DrillTiming.CHILD_CUE ? input.dimensions[0] : input.labels.context;
  const label = getStockLabelSlot(
    theme,
    "nested-drilldown-window",
    ["labels", "context"],
    text,
    44,
    154,
    872,
    14,
    1,
  );
  const fitted = measureSlotForPaint({
    collector,
    slot: {
      ...label,
      slotId: "contextHeading",
      envelopeTexts: [input.dimensions[0], input.labels.context],
      availableBounds: {
        ...STOCK_TEXT_CANVAS,
        height: PARENT_COMPARTMENT_TOP - COMPARTMENT_HALF_STROKE,
      },
    },
  });
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={fitted} color={color} />
  ) : (
    <GenericFitText fitted={fitted} color={color} slotId={fitted.slot.slotId} />
  );
}
