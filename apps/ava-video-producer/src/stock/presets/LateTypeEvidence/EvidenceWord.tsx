import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EVIDENCE_CUES } from "./evidenceCues.constants";
import { COLUMN, getRowTop } from "./evidenceLayout.constants";
import { EvidenceLiteralValue } from "./EvidenceLiteralValue";
import type { ValueType } from "./useValueType";
import type { ReactNode } from "react";

type Props = { value: string; index: number; frame: number; type: ValueType };

/** The farthest it rises, so that no line of its cell crosses the word. */
const MOST_RISE = 4;

/**
 * The last value, which is no number. Its amber frame and its letters come
 * together, but each has an opacity of its own.
 */
export function EvidenceWord({
  value,
  index,
  frame,
  type,
}: Readonly<Props>): ReactNode {
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  const { entrance } = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("default");
  const { word: cue, wordRead: last } = EVIDENCE_CUES;
  const { duration: frames, easing, distance } = entrance;
  const arrival = getCueProgress({ frame, cue, frames, last, easing });
  const cell = {
    x: COLUMN.source,
    y: getRowTop(index) + (1 - arrival) * Math.min(distance, MOST_RISE),
  };
  return (
    <>
      <CueFadeIn {...{ frame, cue, last }} step="reveal" data-late-frame="">
        <SteadyRect
          data-late-cell=""
          {...{ ...cell, strokeWidth }}
          width={COLUMN.width}
          height={COLUMN.height}
          fill="none"
          stroke={highlight}
        />
      </CueFadeIn>
      <CueFadeIn {...{ frame, cue, last }} step="entrance">
        <EvidenceLiteralValue {...{ value, index, cell, type }} />
      </CueFadeIn>
    </>
  );
}
