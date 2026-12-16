import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Label = Parameters<typeof LabelSlots>[0]["labels"][number];

/** An alternate caption with its original authored field. */
export type SeedCaptionWitness = {
  text: string;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
};

type Props = {
  label: Label;
  fit: TextFitHint;
  witnesses?: readonly SeedCaptionWitness[];
};

/** Fits a caption and its alternate states for SeedCaptionGroup. */
export function SeedCaption({
  label: [text, x, y, width, fontSize, maxLines],
  fit,
  witnesses,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slot = getWrappedSlotFromHint({
    item: "saved-seed-season-return",
    tokenPath: "text.graphic.data",
    role,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
    breakLongWords: true,
    normalizeWhitespace: true,
    hint: fit,
  });
  const fitted = measureSlotForPaint({ collector, slot, witnesses });
  return <PaintedFitText fitted={fitted} />;
}
