import { ClassicFitText } from "../../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../PracticeToWorkSample.schema";
import type { ReactNode } from "react";

type Props = {
  task: Input["task"];
  offset: { x: number; y: number };
  panelRadius: number;
  isPractice: boolean;
};

/** The measured value and its unit, under the mark. */
export function MeasurementLabel({
  task,
  offset,
  panelRadius,
  isPractice,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const role = tokens.text.graphic.data;
  const slotId = isPractice
    ? "measurements.practice"
    : "measurements.application";
  const x = 30;
  const y = 95;
  const slot = _createMeasurementSlot({
    task,
    offset,
    panelRadius,
    role,
    slotId,
    x,
    y,
    halfStroke: scales.stroke(tokens.stroke.default) / 2,
  });
  const fitted = measureSlotForPaint({ collector, slot });
  if (!fitted) {
    return null;
  }
  const localSlot = { ...fitted.slot, x, y };
  return fitted.profile === "classic" ? (
    <ClassicFitText
      fitted={{ ...fitted, slot: localSlot }}
      color={role.color}
    />
  ) : (
    <GenericFitText
      fitted={{ ...fitted, slot: localSlot }}
      color={role.color}
      slotId={slotId}
    />
  );
}

type SlotOptions = Pick<Props, "task" | "offset" | "panelRadius"> & {
  role: ResolvedTypeStyle;
  slotId: string;
  x: number;
  y: number;
  halfStroke: number;
};

function _createMeasurementSlot(options: Readonly<SlotOptions>) {
  const { task, offset, panelRadius, role, slotId, x, y, halfStroke } = options;
  return getWrappedSlotFromHint({
    item: "practice-to-work-sample",
    role,
    tokenPath: "text.graphic.data",
    text: `${task.value} ${task.unit}`,
    x: x + offset.x,
    y: y + offset.y,
    width: 180,
    fontSize: 14,
    maxLines: 1,
    breakLongWords: true,
    normalizeWhitespace: true,
    hint: {
      slotId,
      fieldPath: ["task", "unit"],
      container: {
        left: offset.x,
        top: offset.y,
        width: 220,
        height: 116,
        radius: panelRadius,
        stroke: halfStroke,
      },
    },
  });
}
