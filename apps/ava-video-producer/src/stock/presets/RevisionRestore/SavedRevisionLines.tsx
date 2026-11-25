import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RevisionCheckedLabel } from "./RevisionCheckedLabel";
import type { ReactNode } from "react";

type Props = { content: string[]; revisionIndex: number };
/** Each retained snapshot preserves all of its authored content lines. */
export function SavedRevisionLines({
  content,
  revisionIndex,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {content.map((_line, lineIndex) => {
        return (
          <RevisionCheckedLabel
            key={lineIndex}
            slotId={`revisions.${revisionIndex}.content.${lineIndex}`}
            color={tokens.color.textMuted}
          />
        );
      })}
    </g>
  );
}
