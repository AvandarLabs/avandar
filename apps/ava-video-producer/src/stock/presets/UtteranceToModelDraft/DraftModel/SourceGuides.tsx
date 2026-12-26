import { propEq } from "@avandar/utils";
import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CAPTION_BAND,
  getGuideWay,
  isBehindTitle,
} from "../draftLayoutHelpers";
import { getDraftItems } from "../getDraftItems";
import { getPathFromPoints } from "../getPathFromPoints";
import { getTransfer } from "../getTransfer";
import { getSentenceStrip } from "../useSentenceParts";
import type { Edges, Point } from "../draftLayoutHelpers";
import type { DraftItem } from "../getDraftItems";
import type { PlacedPhrasePart } from "../getPhrasePositionsFromSentenceParts";
import type { Input } from "../UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  parts: readonly PlacedPhrasePart[];
  /** The part of the stage that the draft's title keeps for itself. */
  title: Edges;
};

/**
 * A guide from under its phrase to its card. It is one line where it passes
 * beside the draft's title and two where the title stands in its way.
 */
function _getStretches({
  input,
  item,
  parts,
  title,
}: Readonly<
  Pick<Props, "input" | "parts" | "title"> & { item: DraftItem }
>): ReadonlyArray<readonly Point[]> {
  const strip = getSentenceStrip(parts);
  const part = parts.find(propEq("id", item.partId));
  const way = getGuideWay({ input, item, title });
  const [{ x }] = way;
  const start = [
    { x: part ? part.x + part.width / 2 : x, y: strip.y + strip.height },
    { x, y: CAPTION_BAND.y },
  ];
  return isBehindTitle({ x, title }) ? [start, way] : [[...start, ...way]];
}

/**
 * Thin lines from under a phrase to its card. They pause where the title of the
 * draft is in their way and go around cards that they do not lead to.
 */
export function SourceGuides({
  frame,
  input,
  accent,
  parts,
  title,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = useCappedStroke("hairline");
  return getDraftItems(input).map((item) => {
    const { cue, land: last } = getTransfer(item);
    const paths = _getStretches({ input, item, parts, title }).map(
      getPathFromPoints,
    );
    return (
      <CueFadeIn
        key={item.id}
        data-source-guide={item.id}
        {...{ frame, cue, last }}
        step="reveal"
      >
        {paths.map((d) => {
          return (
            <SteadyShape
              key={d}
              shape={{ kind: "path", d }}
              profile={sketch.shape}
              {...{ stroke, strokeWidth }}
            />
          );
        })}
      </CueFadeIn>
    );
  });
}
