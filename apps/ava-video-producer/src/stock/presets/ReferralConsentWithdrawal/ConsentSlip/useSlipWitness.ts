import { getRoomyLabelSlot } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";

/**
 * Tells preflight that `ConsentSlip` will write the withdrawn status in the
 * place of the permitted one, on frames that preflight may not look at.
 */
export function useSlipWitness({
  label,
  text,
  index,
  isNeeded,
}: Readonly<{
  /** The status as it is painted now. */
  label: LabelRoom;
  text: string;
  index: number;
  isNeeded: boolean;
}>): void {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  if (!collector || !isNeeded) {
    return;
  }
  collector.report(
    getRoomyLabelSlot({
      ...label,
      text,
      role,
      item: collector.item,
      fit: {
        ...label.fit,
        slotId: `permissions.${index}.status.withdrawn`,
        fieldPath: ["labels", "withdrawn"],
      },
    }),
  );
}
