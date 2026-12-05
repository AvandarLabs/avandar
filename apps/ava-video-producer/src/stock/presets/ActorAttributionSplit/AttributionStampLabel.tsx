import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitText } from "../../primitives/FitText/FitText";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<typeof FitText>, "slotContext"> & {
  offset: { x: number; y: number };
};

/** Measures translated copy on the canvas and paints it in local space. */
export function AttributionStampLabel({
  offset,
  fit,
  color,
  ...label
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const container = fit?.container;
  const slot = getWrappedSlotFromHint({
    ...label,
    item: collector?.item ?? "actor-attribution-split",
    tokenPath: "text.graphic.data",
    role,
    x: label.x + offset.x,
    y: label.y + offset.y,
    normalizeWhitespace: label.normalizeWhitespace ?? false,
    breakLongWords: label.breakLongWords ?? false,
    hint: {
      ...fit,
      container: container && {
        ...container,
        left: container.left + offset.x,
        top: container.top + offset.y,
      },
    },
  });
  const measured = measureSlotForPaint({ collector, slot });
  const positionedSlot = { ...slot, x: label.x, y: label.y };
  const fill = color ?? role.color;
  const text =
    measured?.profile === "classic" ? (
      <ClassicFitText
        fitted={{ ...measured, slot: positionedSlot }}
        color={fill}
      />
    ) : measured ? (
      <GenericFitText
        fitted={{ ...measured, slot: positionedSlot }}
        color={fill}
        slotId={fit?.slotId}
      />
    ) : null;
  return <g>{text}</g>;
}
