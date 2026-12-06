import { Motion } from "../../../../motion";
import { VIDEO_FONT_REGISTRY } from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../EntitySpineAssembly.schema";
import type { ReactNode } from "react";

type Props = {
  value: number | null;
  attachment: ReturnType<typeof Motion.ramp>;
  frame: number;
  input: Input;
  y: number;
  index: number;
  card: TextFitContainer;
};

function useRowLabelMeasure({
  value,
  attachment,
  input,
  y,
  index,
  card,
}: Readonly<Omit<Props, "frame">>) {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const isMissing = value === null;
  const xOffset = isMissing
    ? Motion.mix({ t: attachment, from: 30, to: 0 })
    : 0;
  const text = isMissing ? input.field.missingLabel : String(value);
  const label = {
    text,
    x: 690,
    y: y + 18,
    width: 195,
    fontSize: 14,
    maxLines: 4,
  } as const;
  const slotId = `entities.${index}.value`;
  // Classic keeps its wrapping and canvas admission as the value slides.
  // Curated ink must clear the live card at the translated paint position.
  const container =
    VIDEO_FONT_REGISTRY[role.fontId].source === "curated" ? card : undefined;
  const slot = getWrappedSlotFromHint({
    ...label,
    x: label.x + xOffset,
    item: "entity-spine-assembly",
    tokenPath: "text.graphic.data",
    role,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: {
      slotId,
      fieldPath: isMissing ? ["field", "missingLabel"] : ["observations"],
      container,
    },
  });
  const measured = measureSlotForPaint({ collector, slot });
  return { label, xOffset, slotId, measured };
}

/** Renders the labels with authored geometry. */
export function EntitySpineRowLabels({
  value,
  attachment,
  frame,
  input,
  y,
  index,
  card,
}: Readonly<Props>): ReactNode {
  const { label, xOffset, slotId, measured } = useRowLabelMeasure({
    value,
    attachment,
    input,
    y,
    index,
    card,
  });
  return (
    <g
      opacity={value === null ? attachment : frame >= 139 ? 1 : 0}
      transform={`translate(${xOffset} 0)`}
    >
      {measured ? (
        <LabelSlots
          labels={[
            [
              label.text,
              label.x,
              label.y,
              label.width,
              label.fontSize,
              label.maxLines,
            ],
          ]}
          fits={[{ slotId, skip: true }]}
        />
      ) : null}
    </g>
  );
}
