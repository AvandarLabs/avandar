import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  content: string[];
  index: number;
  container: TextFitContainer;
};
/** Each retained snapshot preserves all of its authored content lines. */
export function SavedRevisionLines({
  content,
  index,
  container,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {content.map((line, lineIndex) => {
        return (
          <FitText
            fit={{
              slotId: `revisions.${index}.content.${lineIndex}`,
              fieldPath: ["revisions", index, "content", lineIndex],
              container,
            }}
            key={lineIndex}
            text={line}
            x={container.left + 10}
            y={438 + lineIndex * 43}
            width={185}
            maxLines={3}
            fontSize={12}
            normalizeWhitespace
            breakLongWords
            color={tokens.color.textMuted}
          />
        );
      })}
    </g>
  );
}
