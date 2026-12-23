import { useMemo } from "react";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRevisionTextSlot } from "../getRevisionTextSlot";
import {
  getDocumentFrame,
  getSavedCardFrame,
  HISTORY_HEADING,
  type RoundedFrame,
} from "../revisionLayout";
import { useOutlineStroke } from "../useOutlineStroke";
import {
  getOutlineStrandsFromAnchors,
  getStretchFromPoints,
} from "./getOutlineStrandsFromAnchors";
import { OutlineStroke } from "./OutlineStroke";
import type { Input } from "../RevisionRestore.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  selectedIndex: number;
  /** From 0 on the saved card to 1 around the document. */
  progress: number;
  opacity: number;
  accent: string;
};

/** Where the history heading's letters end, under the surrounding theme. */
function useHistoryHeadingRight(text: string): number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  return useMemo(() => {
    const box = { ...HISTORY_HEADING, text, fit: {} };
    const measured = getTextFitInsideOwnBounds(
      getRevisionTextSlot({ box, role }),
    );
    const width = measured.ok ? measured.value.width : HISTORY_HEADING.width;
    return HISTORY_HEADING.x + width;
  }, [role, text]);
}

/**
 * The selected card's outline unwinds from the card, runs up beside the
 * history heading and closes around the document. It carries no copy, and
 * the card keeps an outline of its own, so nothing leaves the history.
 */
export function RestoreImpression({
  input,
  selectedIndex,
  progress,
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const headingRight = useHistoryHeadingRight(input.statusLabels.history);
  const { width: strokeWidth, reach } = useOutlineStroke();
  // A hand-drawn box has square corners in every theme.
  const isSketched = tokens.sketch.box.roughness > 0;
  const strands = useMemo(() => {
    const getOutline = (frame: RoundedFrame) => {
      return isSketched ? { ...frame, radius: 0 } : frame;
    };
    return getOutlineStrandsFromAnchors({
      card: getOutline(getSavedCardFrame({ index: selectedIndex, scales })),
      document: getOutline(
        getDocumentFrame({ surface: input.surface, scales }),
      ),
      headingRight,
      reach,
    });
  }, [headingRight, input.surface, isSketched, reach, scales, selectedIndex]);
  return (
    <g data-restoring-id={input.restoreRevisionId} opacity={opacity}>
      {strands.map(({ points, length, cardLength, documentLength }, index) => {
        return (
          <OutlineStroke
            key={index}
            points={getStretchFromPoints({
              points,
              from: progress * (length - documentLength),
              to: cardLength + progress * (length - cardLength),
            })}
            accent={accent}
            strokeWidth={strokeWidth}
          />
        );
      })}
    </g>
  );
}
