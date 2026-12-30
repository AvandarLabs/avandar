import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getCapacityFromFloorTiles } from "../getCapacityFromFloorTiles";
import { SHELTER_CUES, SHELTER_FADE_ENDS } from "../shelterCues.constants";
import { useWordStack } from "../WordStack/useWordStack";
import { WordStack } from "../WordStack/WordStack";
import type { ShelterLayout } from "../shelterLayout/shelterLayout.types";
import type { Input } from "../ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; layout: ShelterLayout };

/** How much is left after the last whole place, under that piece. */
export function RestWords({
  input,
  frame,
  layout: { words: fontSize, rest },
}: Readonly<Props>): ReactNode {
  const { x, width, anchor, room } = rest;
  const { labels } = useWordStack({
    texts: [`${getCapacityFromFloorTiles(input).rest} ${input.copy.areaUnit}`],
    ...{ width, fontSize, room },
  });
  return (
    <CueFadeIn
      frame={frame}
      cue={SHELTER_CUES.places}
      last={SHELTER_FADE_ENDS.places}
      step="reveal"
    >
      <WordStack
        places={labels}
        {...{ x, width, anchor, fontSize }}
        fits={[
          { slotId: "copy.areaUnit.rest", fieldPath: ["copy", "areaUnit"] },
        ]}
      />
    </CueFadeIn>
  );
}
