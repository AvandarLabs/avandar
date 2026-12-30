import { Motion } from "../../../motion";
import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EvidenceCopyCard } from "./EvidenceCopyCard";
import {
  COLUMN,
  COPY_START,
  getRowTop,
  VALUE_INSET,
} from "./evidenceLayout.constants";
import { EvidenceLiteralValue } from "./EvidenceLiteralValue";
import type { EvidenceCopy } from "./useEvidenceCopies";
import type { ValueType } from "./useValueType";
import type { ReactNode } from "react";

type Props = {
  value: string;
  index: number;
  frame: number;
  type: ValueType;
  copy: EvidenceCopy;
  isWord: boolean;
  isWaiting: boolean;
  accent: string;
  background: string;
};

/** The share of its way on which a copy is still fading in. */
const FADING_SHARE = 0.5;

/** A copy that slides from beside its original into its own row. */
export function EvidenceTravelingCopy({
  value,
  index,
  frame,
  type,
  copy: { from, landed },
  background,
  ...edge
}: Readonly<Props>): ReactNode {
  const { travel, reveal } = GraphicThemeHooks.useGraphicMotion();
  const progress = getSteadyProgress({
    frame,
    from,
    to: landed,
    easing: travel.easing,
  });
  const opacity = getCueProgress({
    frame,
    cue: from,
    frames: reveal.duration,
    last: from + FADING_SHARE * (landed - from),
    easing: reveal.easing,
  });
  const cell = {
    x: Motion.mix({ t: progress, from: COPY_START, to: COLUMN.result }),
    y: getRowTop(index),
  };
  return (
    <>
      {/* Hides the lines of the empty cell from the first frame on, so that
       * none of them runs through letters that are still fading in. */}
      <rect
        {...cell}
        width={COLUMN.width}
        height={COLUMN.height}
        fill={background}
      />
      <g data-output-value={value} x={cell.x + VALUE_INSET} opacity={opacity}>
        <EvidenceCopyCard {...{ ...cell, ...edge, background }} />
        <EvidenceLiteralValue {...{ value, index, cell, type }} isCopy />
      </g>
    </>
  );
}
