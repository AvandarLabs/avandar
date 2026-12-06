import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** Paints the refresh heading after checking both authored states. */
export function RefreshStateHeading({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  // Both authored states must fit even when only one is visible.
  const headings = (["before", "after"] as const).map((field) => {
    const fieldPath = ["copy", field];
    return measureSlotForPaint({
      collector,
      slot: getWrappedSlotFromHint({
        normalizeWhitespace: true,
        breakLongWords: true,
        item: collector?.item ?? "stock-graphic",
        role,
        tokenPath: "text.graphic.data",
        text: input.copy[field],
        x: 50,
        y: 30,
        width: 850,
        fontSize: 14,
        maxLines: 1,
        anchor: "start",
        hint: { slotId: fieldPath.join("."), fieldPath },
      }),
    });
  });
  const fitted = headings[frame >= 140 ? 1 : 0];
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={fitted} color={role.color} />
  ) : (
    <GenericFitText
      fitted={fitted}
      color={role.color}
      slotId={fitted.slot.slotId}
    />
  );
}
