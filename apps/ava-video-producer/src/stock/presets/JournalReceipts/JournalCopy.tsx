import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OPEN_CUE } from "./journalTimingHelpers";
import type { Input } from "./JournalReceipts.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input };
/** Every caption keeps this size, checked against its measured letters. */
const CAPTION_SIZE = 14;
const TITLE = { x: 480, width: 700, maxLines: 2 };
const KEY = { y: 132, bottom: 157, width: 360, maxLines: 2 };

function _createCaptions({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>) {
  const connectedField = frame <= OPEN_CUE ? "disconnected" : "reconnected";
  // Beside notes in columns the pocket is narrow, and so is its name.
  const pocket =
    input.foldDirection === "horizontal"
      ? { x: 858, width: 188 }
      : { x: 821, width: 260 };
  const { copy } = input;
  return [
    { ...TITLE, field: "journal", text: copy.journal, y: 56, bottom: 77 },
    {
      ...TITLE,
      field: connectedField,
      text: copy[connectedField],
      y: 92,
      bottom: 112,
    },
    { ...KEY, field: "pending", text: copy.pending, x: 250 },
    { ...KEY, field: "acknowledged", text: copy.acknowledged, x: 700 },
    {
      ...pocket,
      field: "receiptPocket",
      text: copy.receiptPocket,
      y: 176,
      bottom: 217,
      maxLines: 4,
    },
    { ...TITLE, field: "example", text: copy.example, y: 576, bottom: 594 },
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
      {captions.map(({ field, ...caption }) => {
        return (
          <LabelInRoom
            key={field}
            {...caption}
            fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
            fontSize={CAPTION_SIZE}
            anchor="middle"
            color={tokens.color.textMuted}
          />
        );
      })}
    </g>
  );
}
