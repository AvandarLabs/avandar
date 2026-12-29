import { FitText } from "../../primitives/FitText/FitText";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getBandPath,
  getShuttleBand,
  getWeaveJoint,
  getWeaveStagger,
} from "./weaveGeometryHelpers";
import type { Input } from "./ContributionWeave.schema";
import type { ReactNode } from "react";

type Props = {
  contributor: Input["warp"][number];
  index: number;
  numWarp: number;
  input: Input;
  frame: number;
  id: string;
};
/** Frames a warp band takes to draw down the loom. */
const TENSION_FRAMES = 14;
/** Frames a warp band takes to fade in. */
const FADE_FRAMES = 10;
/** The contributor's label, centred above its warp band. */
function _createWarpLabel({
  text,
  x,
  index,
}: Readonly<{
  text: string;
  x: number;
  index: number;
}>) {
  return {
    text,
    x,
    fit: {
      slotId: `warp.${index}.label`,
      fieldPath: ["warp", index, "label"],
    },
    y: 88,
    width: 190,
    fontSize: 12 as const,
    maxLines: 3,
    anchor: "middle" as const,
    breakLongWords: true,
    normalizeWhitespace: true,
  };
}

function _getWarpCuts({
  input,
  index,
  frame,
  motion,
}: Readonly<
  Pick<Props, "input" | "index" | "frame"> & {
    motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  }
>): string[] {
  return input.weft.flatMap((_, row) => {
    const { patch, warpCut } = getWeaveJoint(input, row, index);
    const shuttle = getShuttleBand(input, row, frame, motion);
    const width = Math.min(patch.width, shuttle.x + shuttle.width - patch.x);
    return width > 0
      ? [
          getBandPath({
            ...patch,
            width,
            y: patch.y - warpCut,
            height: patch.height + 2 * warpCut,
          }),
        ]
      : [];
  });
}

function _getWarpBand({
  input,
  index,
  frame,
  x,
  id,
  motion,
}: Readonly<
  Omit<Props, "contributor" | "numWarp"> & {
    x: number;
    motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  }
>) {
  const band = {
    x: x - 24,
    y: 180,
    width: 48,
    height:
      300 *
      getSteadyProgress({
        frame,
        from: Math.min(30, 18 + index * getWeaveStagger(motion)),
        to: Math.min(
          36,
          18 + index * getWeaveStagger(motion) + motion.scale(TENSION_FRAMES),
        ),
        easing: motion.entrance.easing,
      }),
    fill: `url(#${id}-band-${index})`,
  };
  const cuts = _getWarpCuts({ input, index, frame, motion });
  return { band, path: [getBandPath(band), ...cuts].join("") };
}

/** Each vertical contribution tensions once and retains its own outer end. */
export function WeaveWarp({
  contributor,
  index,
  numWarp,
  input,
  frame,
  id,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const x = 400 + (index * 400) / (numWarp - 1);
  const { band, path } = _getWarpBand({ input, index, frame, x, id, motion });
  const end = { ...band, y: 150, height: 30 };
  return (
    <g
      opacity={getSteadyProgress({
        frame,
        from: 11,
        to: Math.min(
          36,
          14 + index * getWeaveStagger(motion) + motion.scale(FADE_FRAMES),
        ),
        easing: motion.reveal.easing,
      })}
    >
      <path
        data-warp-band={contributor.id}
        data-height={band.height}
        d={path}
        fillRule="evenodd"
        fill={band.fill}
      />
      {input.showContributorEnds ? (
        <rect data-contributor-end={contributor.id} {...end} />
      ) : undefined}
      {input.showLabels ? (
        <FitText {..._createWarpLabel({ text: contributor.label, x, index })} />
      ) : undefined}
    </g>
  );
}
