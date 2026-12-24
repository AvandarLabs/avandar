import { useWindowStage } from "../useWindowStage";
import { WindowMotion } from "../WindowMotion/WindowMotion";
import { PAIR_BOXES } from "../windowTilt";
import type { WindowStage } from "../WindowMotion/WindowMotion.types";
import type { Props } from "./RacePair.types";
import type { RaceWindows } from "./RaceWindows/RaceWindows";
import type { ComponentProps } from "react";

type RacePairState = ComponentProps<typeof RaceWindows> & {
  /** The frame the plan names for the labels to appear, if it names one. */
  labelsCue: number | undefined;
};

/** The joined card's pose, for a pair that flips in. */
function _getFlip({
  props,
  at,
  stage,
}: Readonly<{
  props: Props;
  at: number;
  stage: WindowStage;
}>): RacePairState["flip"] {
  const { frame, width, enter = { kind: "flip-split" } } = props;
  return enter.kind === "flip-split"
    ? WindowMotion.getFlipSplit({
        frame,
        at,
        canvasWidth: width,
        durationInFrames: enter.durationInFrames,
        split: enter.split,
        ease: enter.ease,
        stage,
      })
    : undefined;
}

/** Samples the shared race layout and its single window-stage hook. */
export function useRacePairState({
  props,
}: Readonly<{ props: Props }>): RacePairState {
  const { frame, pair, width, height, enter: entrance, exit } = props;
  const stage = useWindowStage();
  const tilt = stage.tilt;
  const at = entrance?.atFrame ?? 1;
  const flip = _getFlip({ props, at, stage });
  const split = flip ? flip.split : 1;
  const boxes = PAIR_BOXES.map((box) => {
    return {
      x: box.x * width,
      y: box.y * height,
      width: box.width * width,
      height: box.height * height,
    };
  });
  return {
    frame,
    pair,
    width,
    height,
    entrance,
    exit,
    stage,
    tilt,
    at,
    flip,
    split,
    boxes,
    props,
    labelsCue:
      entrance && "labelsAtFrame" in entrance
        ? entrance.labelsAtFrame
        : undefined,
  };
}
