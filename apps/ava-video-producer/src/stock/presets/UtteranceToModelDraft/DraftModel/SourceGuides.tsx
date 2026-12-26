import { propEq } from "@avandar/utils";
import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CAPTION_BAND, getGuideWay } from "../draftLayout";
import { getTransfer } from "../draftSchedule";
import { getDraftItems } from "../getDraftItems";
import { getPathFromPoints } from "../getPathFromPoints";
import { getSentenceStrip } from "../useSentenceParts";
import type { Point } from "../draftLayout";
import type { DraftItem } from "../getDraftItems";
import type { PlacedPhrasePart } from "../getPhrasePositionsFromSentenceParts";
import type { Input } from "../UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  parts: readonly PlacedPhrasePart[];
};

/** The two stretches of a guide, over the draft's title and under it. */
function _getStretches({
  input,
  item,
  parts,
}: Readonly<
  Pick<Props, "input" | "parts"> & { item: DraftItem }
>): ReadonlyArray<readonly Point[]> {
  const strip = getSentenceStrip(parts);
  const part = parts.find(propEq("id", item.partId));
  const way = getGuideWay({ input, item });
  const [{ x }] = way;
  return [
    [
      { x: part ? part.x + part.width / 2 : x, y: strip.y + strip.height },
      { x, y: CAPTION_BAND.y },
    ],
    way,
  ];
}

/**
 * Thin lines from under a phrase to its card. They pause for the title of the
 * draft and go around cards that they do not lead to.
 */
export function SourceGuides({
  frame,
  input,
  accent,
  parts,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = useCappedStroke("hairline");
  return getDraftItems(input).map((item) => {
    const { cue, land: last } = getTransfer({ input, item });
    const paths = _getStretches({ input, item, parts }).map(getPathFromPoints);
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
