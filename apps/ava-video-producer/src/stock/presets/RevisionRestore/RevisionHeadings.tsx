import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getDocumentFrame } from "./revisionLayoutHelpers";
import { RevisionText } from "./RevisionText";
import { useOutlineStroke } from "./useOutlineStroke";
import type { Input } from "./RevisionRestore.schema";
import type { ReactNode } from "react";

type Props = { input: Input; isRestored: boolean; accent: string };
/** The document's name, and whether it shows the draft or the saved version. */
export function RevisionHeadings({
  input,
  isRestored,
  accent,
}: Readonly<Props>): ReactNode {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { reach } = useOutlineStroke();
  const document = getDocumentFrame({ surface: input.surface, scales });
  const status = isRestored ? "restored" : "current";
  return (
    <g>
      <FitText
        fit={{ slotId: "artifactLabel", fieldPath: ["artifactLabel"] }}
        text={input.artifactLabel}
        x={40}
        y={60}
        width={880}
        maxLines={2}
        fontSize={24}
        normalizeWhitespace
        breakLongWords
      />
      <RevisionText
        box={{
          text: input.statusLabels[status],
          x: document.left,
          y: 108,
          width: document.width,
          fontSizes: [16],
          maxLines: 2,
          bottom: document.top - reach,
          fit: {
            slotId: `statusLabels.${status}`,
            fieldPath: ["statusLabels", status],
          },
        }}
        color={accent}
      />
    </g>
  );
}
