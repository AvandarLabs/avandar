import { Motion } from "../../../motion";
import { BridgeLine } from "./BridgeLine";
import type { ReactNode } from "react";

type Props = {
  id: string;
  accent: string;
  x: number;
  /** The lower end, where the line sets out. */
  bottom: number;
  top: number;
  width: number;
  /** How far up it has grown, from 0 to 1. */
  progress: number;
  isSuggested: boolean;
};

/** Room beside a line for its width and a hand-drawn wobble. */
const MARGIN = 12;

/** A post or a stub, which grows upward from its lower end. */
export function UprightLine({
  id,
  accent,
  x,
  bottom,
  top,
  width,
  progress,
  isSuggested,
}: Readonly<Props>): ReactNode {
  const shownTop = Motion.mix({ t: progress, from: bottom, to: top });
  return (
    <BridgeLine
      id={id}
      accent={accent}
      from={{ x, y: bottom }}
      to={{ x, y: top }}
      width={width}
      isSuggested={isSuggested}
      shown={{
        x: x - MARGIN,
        y: shownTop,
        width: 2 * MARGIN,
        height: bottom - shownTop,
      }}
    />
  );
}
