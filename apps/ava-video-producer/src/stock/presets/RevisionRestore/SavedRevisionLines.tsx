import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { INK } from "./revisionLayoutHelpers";
import { RevisionText } from "./RevisionText";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  content: string[];
  index: number;
  container: TextFitContainer;
};

/** Where a saved version's lines stand on its card. */
export const SAVED_LINES = {
  /** Baseline of the first line. */
  firstBaseline: 438,
  /** Distance between the first baselines of two neighboring lines. */
  pitch: 43,
  /** Type size of every line. */
  fontSize: 12,
  /** Lines that one authored line may take. */
  maxLines: 3,
} as const;

/** Each retained snapshot preserves all of its authored content lines. */
export function SavedRevisionLines({
  content,
  index,
  container,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { firstBaseline, pitch, fontSize, maxLines } = SAVED_LINES;
  return (
    <g>
      {content.map((text, lineIndex) => {
        const y = firstBaseline + lineIndex * pitch;
        return (
          <RevisionText
            key={lineIndex}
            box={{
              text,
              x: container.left + 10,
              y,
              width: 185,
              fontSizes: [fontSize],
              maxLines,
              bottom: y + pitch - fontSize * INK.above,
              fit: {
                slotId: `revisions.${index}.content.${lineIndex}`,
                fieldPath: ["revisions", index, "content", lineIndex],
                container,
              },
            }}
            color={tokens.color.textMuted}
          />
        );
      })}
    </g>
  );
}
