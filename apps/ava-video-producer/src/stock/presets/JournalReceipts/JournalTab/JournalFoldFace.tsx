import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JournalEntryText } from "../JournalEntryText";
import { getNotchedPath } from "../ticketGeometry";
import { useJournalLineWidth } from "../useJournalLineWidth";
import type { Input } from "../JournalReceipts.schema";
import type { ReactNode } from "react";

type Props = {
  entry: Input["entries"][number];
  index: number;
  input: Input;
  frame: number;
  accent: string;
  canvasOffset: { x: number; y: number };
  /** Whether the note's own receipt has closed its tab. */
  isClosed: boolean;
  /** How far the tab still stands out from the note. */
  rise: number;
  width: number;
  height: number;
};

/** A retained note, the tab folded out of it, and its words. */
export function JournalFoldFace({
  accent,
  isClosed,
  rise,
  ...note
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useJournalLineWidth();
  const { entry, input, width, height } = note;
  const direction = input.foldDirection;
  const line = { profile: tokens.sketch.shape, strokeWidth };
  return (
    <>
      <SteadyShape
        shape={{
          kind: "path",
          d: getNotchedPath({ width, height, direction }),
        }}
        {...line}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <g data-fold-face={entry.id}>
        <SteadyShape
          shape={{
            kind: "path",
            d:
              direction === "horizontal"
                ? `M0 0 l12 ${-rise} h${width - 24} l12 ${rise} z`
                : `M0 0 l${-rise} 10 v${height - 20} l${rise} 10 z`,
          }}
          {...line}
          fill={tokens.color.elevated}
          stroke={isClosed ? accent : tokens.color.highlight}
        />
      </g>
      <JournalEntryText {...note} />
    </>
  );
}
