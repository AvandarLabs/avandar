import { Motion } from "../../../motion";
import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./ChartFocusEdit.schema";
import type { ReactNode } from "react";

type Props = {
  category: Input["categories"][number];
  index: number;
  direct: number;
  y: number;
};
function _getCategoryLabelSlot({
  index,
  ...placement
}: Readonly<
  Pick<
    Parameters<typeof getWrappedSlotFromHint>[0],
    "item" | "role" | "text" | "x" | "y"
  > & {
    index: number;
  }
>): ReturnType<typeof getWrappedSlotFromHint> {
  return getWrappedSlotFromHint({
    ...placement,
    tokenPath: "text.graphic.data",
    width: 176,
    fontSize: 14,
    maxLines: 3,
    breakLongWords: true,
    normalizeWhitespace: true,
    hint: {
      slotId: `categories.${index}.label`,
      fieldPath: ["categories", index, "label"],
    },
  });
}

/** A fixed text slot moves intact into a direct reading position. */
export function CategoryLabel({
  category,
  index,
  direct,
  y,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const x = Motion.mix({ t: direct, from: 20, to: 156 });
  const baselineY = y + 15;
  const slot = _getCategoryLabelSlot({
    item: collector?.item ?? "stock-graphic",
    role,
    text: category.label,
    x,
    y: baselineY,
    index,
  });
  const measured = measureSlotForPaint({ slot, collector });
  // The moving group supplies the translation for the fitted SVG lines.
  const fitted = measured && { ...measured, slot: { ...slot, x: 0, y: 0 } };
  return (
    <g
      data-category-label={category.id}
      transform={`translate(${x} ${baselineY})`}
    >
      {fitted?.profile === "classic" ? (
        <ClassicFitText fitted={fitted} color={role.color} />
      ) : null}
      {fitted?.profile === "generic" ? (
        <GenericFitText
          fitted={fitted}
          color={role.color}
          slotId={slot.slotId}
        />
      ) : null}
    </g>
  );
}
