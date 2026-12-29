import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../PeerContributionRecognition.schema";
import type { WordsBox } from "./useWordsBox";
import type { ReactNode } from "react";

/** From the bubble down to the colleague's mouth, just off their head. */
const TAIL = "M752 120 Q782 245 790 380 Q788 245 786 120";
/** Where the tail opens the edge of the bubble. */
const TAIL_ROOT = { x: 754, width: 30 };
/** The turned corner of a sheet of paper. */
const FOLD = "M884 30 L884 46 L900 46";

/** A bubble that hangs on whoever speaks, or a sheet with a turned corner. */
export function WordsShape({
  form,
  box: { stroke: strokeWidth, radius, left, top, width, height },
  color,
}: Readonly<
  Pick<Input["acknowledgment"], "form"> & { box: WordsBox; color: string }
>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const fill = tokens.color.surface;
  const line = { profile: tokens.sketch.shape, stroke: color, strokeWidth };
  return (
    <>
      <SteadyRect
        data-acknowledgment-box="true"
        {...{ width, height, fill, strokeWidth }}
        x={left}
        y={top}
        rx={radius}
        stroke={color}
      />
      {form === "spoken" ? (
        <g data-speech-tail="">
          <SteadyShape
            shape={{ kind: "path", d: TAIL }}
            fill={fill}
            {...line}
          />
          <rect
            {...TAIL_ROOT}
            y={top + height - strokeWidth / 2}
            height={strokeWidth}
            fill={fill}
          />
        </g>
      ) : (
        <SteadyShape shape={{ kind: "path", d: FOLD }} {...line} />
      )}
    </>
  );
}
