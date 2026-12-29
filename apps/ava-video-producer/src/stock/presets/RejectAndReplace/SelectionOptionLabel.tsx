import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useThemedRoom, type ThemedRoom } from "./useThemedRoom";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = Omit<ThemedRoom, "x" | "anchor" | "fit"> & {
  color: string;
  fieldPath: readonly string[];
  /** The card the label is measured in, where it comes to rest. */
  container: TextFitContainer;
};

/**
 * Measures one label of a card where the card comes to rest and paints it
 * inside the moving card.
 */
export function SelectionOptionLabel({
  color,
  fieldPath,
  container,
  ...room
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const themedRoom = useThemedRoom({
    ...room,
    x: container.left + container.width / 2,
    anchor: "middle",
    fit: {
      item: "reject-and-replace",
      slotId: fieldPath.join("."),
      fieldPath,
      container,
      unsupportedGeometry: sketch.box.roughness ? "rough-box" : undefined,
    },
  });
  const fitted = useLabelInRoom(themedRoom);
  return <PaintedFitText fitted={fitted} position={{ x: 0 }} color={color} />;
}
