import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EntryPlaceholder } from "./EntryPlaceholder";
import { JournalFitText } from "./JournalFitText";
import { LABELS_AT, OPENED_AT } from "./journalTimingHelpers";
import { useJournalLineWidth } from "./useJournalLineWidth";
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
/** How much of the labels shows on their cue, however a curve sets out. */
const FIRST_SHARE = 0.3;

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
      x: horizontal ? 8 : 10,
      y: horizontal ? 26 : 20,
      bottom: horizontal ? 92 : 56,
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
            x: horizontal ? 8 : 240,
            y: horizontal ? 108 : 20,
            bottom: horizontal ? 130 : 56,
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
  const motion = GraphicThemeHooks.useGraphicMotion();
  const lineWidth = useJournalLineWidth();
  if (!input.showLabels || frame <= OPENED_AT) {
    return <EntryPlaceholder foldDirection={input.foldDirection} />;
  }
  const stroke = lineWidth / 2;
  const container = { left: 0, top: 0, width, height, radius: 0, stroke };
  const labels = _createLabelsFromEntry({ entry, input, color: tokens.color });
  const progress = getSteadyProgress({
    frame,
    from: OPENED_AT,
    to: LABELS_AT,
    easing: motion.reveal.easing,
  });
  return (
    <g opacity={FIRST_SHARE + (1 - FIRST_SHARE) * progress}>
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
