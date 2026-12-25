import { useVideoMotion } from "../../videoTheme/useVideoMotion";
import css from "./ContinuityBeatView.module.css";
import { getInkStrength } from "./getBeatInk";
import type { BeatInk } from "./getBeatInk";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  /** When the words come and go. They are drawn as they are when omitted. */
  ink?: BeatInk;
  /** The beat's own frame. */
  frame: number;
  /** Whether only a diagram's labels are words, or everything inside is. */
  words: "labels" | "everything";
  children: ReactNode;
};

/**
 * Fades a beat's words on their own clock while its layer keeps to the
 * transition. The element around them stays in place on every frame, so a
 * product inside keeps its state.
 */
export function BeatWords({
  ink,
  frame,
  words,
  children,
}: Readonly<Props>): ReactNode {
  const motion = useVideoMotion();
  if (!ink) {
    return children;
  }
  const strength = getInkStrength({ ink, frame, motion });
  const style = { "--continuity-beat-ink": strength } as CSSProperties;
  const fading =
    words === "labels"
      ? css.continuityBeatViewLabels
      : css.continuityBeatViewWords;
  return (
    <div
      className={strength < 1 ? fading : undefined}
      data-beat-words={words}
      style={style}
    >
      {children}
    </div>
  );
}
