import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRestoreMomentFromMotion } from "./getRestoreMomentFromMotion";
import { RestoreImpression } from "./RestoreImpression/RestoreImpression";
import { RevisionDocument } from "./RevisionDocument";
import { RevisionHeadings } from "./RevisionHeadings";
import { RevisionHistory } from "./RevisionHistory";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./RevisionRestore.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/**
 * A saved version's outline closes around the document, and all of its lines
 * then become current at once while the history stays intact.
 */
export function RevisionRestore({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const selectedIndex = input.revisions.findIndex(
    propEq("id", input.restoreRevisionId),
  );
  const { isRestored, outlineProgress, markOpacity } =
    getRestoreMomentFromMotion({ motion, frame });
  return (
    <g opacity={motion.reveal(frame, 12)}>
      <RevisionHeadings input={input} isRestored={isRestored} accent={accent} />
      <RevisionDocument
        input={input}
        selectedIndex={selectedIndex}
        isRestored={isRestored}
        markOpacity={markOpacity}
        accent={accent}
      />
      <RevisionHistory
        input={input}
        frame={frame}
        accent={accent}
        selectedIndex={selectedIndex}
      />
      {outlineProgress !== undefined && markOpacity > 0 ? (
        <RestoreImpression
          input={input}
          selectedIndex={selectedIndex}
          progress={outlineProgress}
          opacity={markOpacity}
          accent={accent}
        />
      ) : undefined}
    </g>
  );
}
