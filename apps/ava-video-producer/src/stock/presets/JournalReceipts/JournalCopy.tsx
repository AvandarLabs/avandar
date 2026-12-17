import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OPEN_CUE } from "./journalTiming";
import type { Input } from "./JournalReceipts.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input };
function _createCaptions({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>) {
  const connectedField = frame < OPEN_CUE ? "disconnected" : "reconnected";
  return [
    { field: "journal", text: input.copy.journal, x: 480, y: 56, width: 700 },
    {
      field: connectedField,
      text: input.copy[connectedField],
      x: 480,
      y: 92,
      width: 700,
    },
    { field: "pending", text: input.copy.pending, x: 250, y: 132, width: 360 },
    {
      field: "acknowledged",
      text: input.copy.acknowledged,
      x: 700,
      y: 132,
      width: 360,
    },
    {
      field: "receiptPocket",
      text: input.copy.receiptPocket,
      x: 800,
      y: 182,
      width: 260,
    },
    { field: "example", text: input.copy.example, x: 480, y: 576, width: 700 },
  ];
}

/** Supplied state legends keep pending and acknowledged meanings explicit. */
export function JournalCopy({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (!input.showLabels) {
    return undefined;
  }
  const captions = _createCaptions({ frame, input });
  return (
    <g>
      {captions.map(({ field, text, x, y, width }) => {
        return (
          <FitText
            key={y + x}
            {...{ text, x, y, width }}
            fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
            fontSize={14}
            maxLines={y === 182 ? 3 : 2}
            anchor="middle"
            normalizeWhitespace
            breakLongWords
            color={tokens.color.textMuted}
          />
        );
      })}
    </g>
  );
}
