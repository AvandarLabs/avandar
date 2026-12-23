import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONTACT_FRAMES, DOT_REACH, MERGE } from "./SourceMerge.constants";
import { useMergeHub } from "./useMergeHub";
import { useMergeLayout } from "./useMergeLayout";
import { useMergeLines } from "./useMergeLines";
import { useSourceTravel } from "./useSourceTravel";

/** Where the hub's label is set, and how large. */
export type MergeLabelPlace = Readonly<{
  /** The label's baseline. */
  y: number;
  fontSize: number;
}>;

/** The baseline under a hub of any size, while the type leaves room for it. */
const USUAL_BASELINE = 394;
/** Bare canvas between the letters and what stands over or beside them. */
const LABEL_GAP = 2;
/** The most sources a merge takes. */
const MOST_SOURCES = CONTACT_FRAMES.length;

/**
 * Finds the room for the hub's label in the theme's own type. Larger letters
 * reach further up, so their baseline moves down until they are clear of the
 * confirmation ring and of the lowest source line, which is taken from a full
 * merge to keep the label in one place for every source count. Only a label
 * wider than the way between the cards is set smaller.
 */
export function useMergeLabel(text: string): MergeLabelPlace {
  const { note } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const { ringReach } = useMergeHub();
  const { sourceEdge, destinationEdge } = useMergeLayout();
  const { route } = useMergeLines();
  const { samples } = useSourceTravel({
    index: MOST_SOURCES - 1,
    count: MOST_SOURCES,
    frame: 0,
  });
  const measured = getTextFitInsideOwnBounds(
    getSingleLineSlotFromHint({
      item: "source-merge",
      role: note,
      tokenPath: "text.graphic.note",
      text,
      fontSize: note.fontSize,
      x: MERGE.x,
      y: USUAL_BASELINE,
      anchor: "middle",
    }),
  );
  if (!measured.ok) {
    // `Text` reports why, at the size and place the theme asks for.
    return { y: USUAL_BASELINE, fontSize: note.fontSize };
  }
  const halfRoom =
    Math.min(MERGE.x - sourceEdge, destinationEdge - MERGE.x) - LABEL_GAP;
  const scale = Math.min(1, halfRoom / (measured.value.width / 2));
  const left = MERGE.x - (measured.value.width / 2) * scale;
  // The line rises toward the hub, so it is lowest where the label starts.
  const lineBottoms = samples.slice(1).flatMap(({ x }, index) => {
    return x < left - LABEL_GAP
      ? []
      : [samples[index].y + route / 2 + DOT_REACH];
  });
  const ceiling = Math.max(MERGE.y + ringReach, ...lineBottoms) + LABEL_GAP;
  const { above } = getLetterReachFromLayout(measured.value);
  return {
    y: Math.max(USUAL_BASELINE, ceiling + above * scale),
    fontSize: note.fontSize * scale,
  };
}
