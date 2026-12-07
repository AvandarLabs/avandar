import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

type Label = ComponentProps<typeof LabelSlots>["labels"][number];
type Props = {
  labels: readonly Label[];
  fits: readonly TextFitHint[];
  origin: { x: number; y: number };
  motionDiagnostic?: ReturnType<typeof getUncertifiedMotionEasingFromTheme>;
};

function _getPositionedSlot(
  [text, x, y, width, fontSize, maxLines]: Readonly<Label>,
  origin: Readonly<Props["origin"]>,
  role: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"],
  hint: TextFitHint | undefined,
) {
  return getWrappedSlotFromHint({
    item: "utterance-to-model-draft",
    role,
    tokenPath: "text.graphic.data",
    text,
    x: x + origin.x,
    y: y + origin.y,
    width,
    fontSize,
    maxLines,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint,
  });
}

/**
 * Measures translated copy at its canvas pose for PhraseCopy and PhraseSocket,
 * then paints it in the enclosing group's local coordinates.
 */
export function PositionedDraftLabels({
  labels,
  fits,
  origin,
  motionDiagnostic,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  return (
    <g>
      {labels.map((label, index) => {
        const [, x, y] = label;
        const slot = {
          ..._getPositionedSlot(label, origin, role, fits[index]),
          ...motionDiagnostic,
        };
        const measured = measureSlotForPaint({ collector, slot });
        if (!measured) {
          return null;
        }
        const localSlot = { ...measured.slot, x, y };
        return measured.profile === "generic" ? (
          <GenericFitText
            key={slot.slotId}
            slotId={slot.slotId}
            fitted={{ ...measured, slot: localSlot }}
            color={role.color}
          />
        ) : (
          <ClassicFitText
            key={slot.slotId}
            fitted={{ ...measured, slot: localSlot }}
            color={role.color}
          />
        );
      })}
    </g>
  );
}
