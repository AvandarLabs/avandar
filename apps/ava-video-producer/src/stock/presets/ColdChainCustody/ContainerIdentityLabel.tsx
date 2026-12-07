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
  text: string;
};

/** Checks the container ID at the translated pose and paints locally. */
export function ContainerIdentityLabel(props: Readonly<Props>): ReactNode {
  const { canvasOffset, index, text } = props;
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const localX = 22;
  const localY = -5;
  const slot = getWrappedSlotFromHint({
    item: "cold-chain-custody",
    tokenPath: "text.graphic.data",
    role,
    text: text,
    x: canvasOffset.x + localX,
    y: canvasOffset.y + localY,
    width: 185,
    fontSize: 12,
    maxLines: 2,

    normalizeWhitespace: true,
    breakLongWords: true,
    hint: {
      slotId: `crates.${index}.id`,
      fieldPath: ["crates", index, "id"],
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
