import { propEq } from "@avandar/utils";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRevisionRestoreTextSlots } from "./getRevisionRestoreTextSlots/getRevisionRestoreTextSlots";
import { RestoreImpression } from "./RestoreImpression/RestoreImpression";
import { RevisionDocument } from "./RevisionDocument";
import { RevisionHeadings } from "./RevisionHeadings";
import { RevisionHistory } from "./RevisionHistory";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./RevisionRestore.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

function _getActiveLines(
  frame: number,
  previous: readonly string[],
  selected: readonly string[],
): Array<string | undefined> {
  const numLines = Math.max(previous.length, selected.length);
  return Array.from({ length: numLines }, (_, index) => {
    return frame >= 78 + ((index + 1) * 48) / numLines
      ? selected[index]
      : previous[index];
  });
}

/**
 * A selected saved revision replaces current text while history stays intact.
 */
export function RevisionRestore({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getRevisionRestoreTextSlots({ input, theme });
  const selectedIndex = input.revisions.findIndex(
    propEq("id", input.restoreRevisionId),
  );
  const selected = input.revisions[selectedIndex];
  const previous = input.revisions[input.revisions.length - 1].content;
  const content = _getActiveLines(frame, previous, selected.content);
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g opacity={motion.reveal(frame, 12)}>
        <RevisionHeadings input={input} frame={frame} accent={accent} />
        <RevisionDocument
          input={input}
          content={content}
          previous={previous}
          selected={selected.content}
          frame={frame}
          accent={accent}
        />
        <RevisionHistory
          input={input}
          frame={frame}
          accent={accent}
          selectedIndex={selectedIndex}
        />
        <RestoreImpression
          revision={selected}
          index={selectedIndex}
          frame={frame}
          accent={accent}
        />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
