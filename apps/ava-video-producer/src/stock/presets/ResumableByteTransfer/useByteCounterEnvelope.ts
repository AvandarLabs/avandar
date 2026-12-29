import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./ResumableByteTransfer.schema";

/** Checks each chunk-boundary total using the wrapped counter's own budget. */
export function useByteCounterEnvelope(
  input: Readonly<Input>,
  label: Readonly<Parameters<typeof LabelSlots>[0]["labels"][number]>,
  hint: Readonly<TextFitHint>,
  counter: "confirmed" | "remaining",
): void {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const [, x, y, width, fontSize, maxLines] = label;
  const { sizeBytes, chunkBytes } = input.file;
  const maximum =
    input.finalOutcome === "completed"
      ? sizeBytes
      : Math.min(sizeBytes, input.acknowledgedBytes + chunkBytes);
  // Check each counter value with the width and line budget of FitText.
  const numChunks = Math.ceil(maximum / chunkBytes);
  for (let chunkCount = 0; chunkCount <= numChunks; chunkCount++) {
    const confirmed = Math.min(chunkCount * chunkBytes, maximum);
    const text =
      counter === "confirmed"
        ? `${confirmed} / ${sizeBytes}`
        : String(sizeBytes - confirmed);
    measureSlotForPaint({
      collector,
      slot: getWrappedSlotFromHint({
        item: "resumable-byte-transfer",
        tokenPath: "text.graphic.data",
        role,
        text,
        x,
        y,
        width,
        fontSize,
        maxLines,
        normalizeWhitespace: true,
        breakLongWords: true,
        hint,
      }),
    });
  }
}
