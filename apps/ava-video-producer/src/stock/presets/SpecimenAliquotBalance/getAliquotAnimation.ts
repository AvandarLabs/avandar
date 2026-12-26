import { STOCK_LOOP_FRAMES } from "../../registry/legacyStockEntry";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./SpecimenAliquotBalance.schema";

/** A painted transfer volume and its distinct labels across the loop. */
export type AnimatedVolume = {
  value: number;
  text: string;
  witnesses: readonly string[];
};

type TransferAnimation = {
  aliquots: readonly AnimatedVolume[];
  transferred: AnimatedVolume;
  remainder: AnimatedVolume;
};

type Options = { input: Input; frame: number; motion: VideoMotion };

function _getVolumesAtFrame({ input, frame, motion }: Readonly<Options>) {
  const aliquots = input.aliquots.map(({ volume }, index) => {
    return (
      volume *
      motion.ramp(
        frame,
        36 + index * motion.scaleStagger(12),
        motion.scale(24),
        motion.entrance.easing,
      )
    );
  });
  const transferred = aliquots.reduce((total, volume) => {
    return total + volume;
  }, 0);
  return {
    aliquots,
    transferred,
    remainder: input.parent.volume - transferred,
  };
}

/** Resolves volumes and label witnesses for SpecimenAliquotBalance. */
export function getAliquotAnimation(
  options: Readonly<Options>,
): TransferAnimation {
  const current = _getVolumesAtFrame(options);
  const poses = Array.from({ length: STOCK_LOOP_FRAMES }, (_unused, frame) => {
    return _getVolumesAtFrame({ ...options, frame });
  });
  const getAnimatedVolume = (
    getVolume: (pose: typeof current) => number,
  ): AnimatedVolume => {
    const value = getVolume(current);
    const witnesses = poses.map((pose) => {
      return getVolume(pose).toFixed(1);
    });
    return {
      value,
      text: value.toFixed(1),
      witnesses: [...new Set(witnesses)],
    };
  };
  return {
    aliquots: current.aliquots.map((_volume, index) => {
      return getAnimatedVolume(({ aliquots }) => {
        return aliquots[index];
      });
    }),
    transferred: getAnimatedVolume(({ transferred }) => {
      return transferred;
    }),
    remainder: getAnimatedVolume(({ remainder }) => {
      return remainder;
    }),
  };
}
