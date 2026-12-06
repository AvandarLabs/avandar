import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  canvasOffset: { x: number; y: number };
  index: number;
};

/** Checks the learner ordinal at the translated pose and paints locally. */
export function LearnerOrdinal(props: Readonly<Props>): ReactNode {
  const { canvasOffset, index } = props;
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const localX = -25;
  const localY = -19;
  const slot = getWrappedSlotFromHint({
    item: "classroom-access-rearrangement",
    tokenPath: "text.graphic.data",
    role,
    text: String(index + 1),
    x: canvasOffset.x + localX,
    y: canvasOffset.y + localY,
    width: 18,
    fontSize: 12,
    maxLines: 1,

    normalizeWhitespace: true,
    breakLongWords: false,
    hint: {
      slotId: `learners.${index}.key`,
      fieldPath: ["learners", index],
    },
  });
  const measured = measureSlotForPaint({ collector, slot });
  if (!measured) {
    return null;
  }
  const positionedSlot = { ...slot, x: localX, y: localY };
  return measured.profile === "classic" ? (
    <ClassicFitText
      fitted={{ ...measured, slot: positionedSlot }}
      color={role.color}
    />
  ) : (
    <GenericFitText
      fitted={{ ...measured, slot: positionedSlot }}
      color={role.color}
      slotId={slot.slotId}
    />
  );
}
