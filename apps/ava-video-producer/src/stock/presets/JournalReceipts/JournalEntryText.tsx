import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JournalFitText } from "./JournalFitText";
import { LABELS_CUE } from "./journalTiming";
import type { Input } from "./JournalReceipts.schema";
import type { ReactNode } from "react";

type Props = {
  entry: Input["entries"][number];
  input: Input;
  frame: number;
  index: number;
  canvasOffset: { x: number; y: number };
  width: number;
  height: number;
};
function _createLabelsFromEntry({
  entry,
  input,
  color,
}: {
  entry: Readonly<Input["entries"][number]>;
  input: Readonly<Input>;
  color: Readonly<{ text: string; textMuted: string }>;
}) {
  const horizontal = input.foldDirection === "horizontal";
  return [
    {
      field: "label",
      text: entry.label,
      x: 10,
      y: horizontal ? 26 : 20,
      width: horizontal ? 134 : 222,
      fontSize: 14 as const,
      maxLines: horizontal ? 4 : 3,
      color: color.text,
    },
    ...(input.showIdentifiers
      ? [
          {
            field: "id",
            text: entry.id,
            x: horizontal ? 10 : 240,
            y: horizontal ? 116 : 20,
            width: horizontal ? 130 : 68,
            fontSize: 12 as const,
            maxLines: horizontal ? 2 : 3,
            color: color.textMuted,
          },
        ]
      : []),
  ];
}
/** Entry labels and optional identities occupy separate fixed-size slots. */
export function JournalEntryText({
  entry,
  input,
  frame,
  index,
  canvasOffset,
  width,
  height,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (!input.showLabels || frame < LABELS_CUE) {
    const horizontal = input.foldDirection === "horizontal";
    return (
      <SketchedShape
        shape={{
          kind: "path",
          d: horizontal ? "M12 36 h96 M12 48 h70" : "M12 25 h220 M12 36 h160",
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
    );
  }
  const container = { left: 0, top: 0, width, height, radius: 0, stroke: 0.5 };
  const labels = _createLabelsFromEntry({ entry, input, color: tokens.color });
  return (
    <g>
      {labels.map(({ field, ...label }) => {
        return (
          <JournalFitText
            key={label.x + label.y}
            {...label}
            canvasOffset={canvasOffset}
            slotId={`entries.${index}.${field}`}
            fieldPath={["entries", index, field]}
            container={container}
          />
        );
      })}
    </g>
  );
}
