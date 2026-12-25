import { prop } from "@avandar/utils";
import { Underline } from "@remotion/rough-notation";
import {
  getReadableColor,
  LEAST_CONTRAST,
} from "../../../stock/graphics-charts/BarRace/getReadableColor";
import { getSteadyProgress } from "../../../stock/primitives/getSteadyProgress/getSteadyProgress";
import { useVideoMotion } from "../../../videoTheme/useVideoMotion";
import {
  useVideoProps,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import { useContinuityAppearance } from "../../ContinuityAppearanceContext/useContinuityAppearance";
import { ContinuityThesisShared } from "../ContinuityThesisShared";
import { getRowProgress } from "../thesisLayout/getRowProgress";
import css from "./PlacedThesis.module.css";
import { PlacedThesisRow } from "./PlacedThesisRow";
import type { ThesisLayout } from "../thesisLayout/getThesisLayoutFromContent";
import type { ReactNode } from "react";

type Props = {
  layout: ThesisLayout;
  /** The beat's own frame. */
  frame: number;
  accent: string;
  /** Frames the drawing takes at normal tempo, or the theme's when omitted. */
  drawFrames?: number;
};

const GRAPHEMES: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});

/** Words whose last letter has no space behind it for a line to run into. */
function _endAtLastLetter(text: string): ReactNode {
  const last = Array.from(GRAPHEMES.segment(text)).at(-1)?.segment ?? "";
  return (
    <>
      {text.slice(0, text.length - last.length)}
      <span className={css.placedThesisLastLetter}>{last}</span>
    </>
  );
}

/** How much of the line under each row is drawn, in reading order. */
function useDrawnRows({
  layout: { emphasis },
  frame,
  drawFrames,
}: Readonly<Pick<Props, "layout" | "frame" | "drawFrames">>): number[] {
  const { drawIn } = useVideoProps({ name: "Underline", props: {} });
  const motion = useVideoMotion();
  const cue = ContinuityThesisShared.UNDERLINE_CUE;
  const length = drawFrames ?? drawIn;
  // The line leaves the frame before its cue, so the cue already shows it.
  const progress =
    frame < cue
      ? 0
      : getSteadyProgress({
          frame,
          from: cue - 1,
          to:
            cue +
            Math.min(
              motion.scale(length),
              ContinuityThesisShared.getLongestDrawing(length),
            ),
          easing: motion.drawOn.easing,
        });
  return getRowProgress({
    progress,
    widths: emphasis.rows.map(prop("width")),
  });
}

/**
 * The takeaway of a statement and the line drawn under it: once along every
 * row, in reading order. `PlacedThesis` puts it below the supporting lines.
 */
export function UnderlinedTakeaway({
  layout,
  frame,
  accent,
  drawFrames,
}: Readonly<Props>): ReactNode {
  const { left, emphasis, mark } = layout;
  const { annotations } = useContinuityAppearance();
  const { color, sketch, text } = useVideoTokens();
  const underline = useVideoProps({ name: "Underline", props: {} });
  const drawn = useDrawnRows({ layout, frame, drawFrames });
  const lineColor = getReadableColor({
    color: accent,
    textColor: text.stage.thesisEmphasis.color,
    ground: color.ground,
    least: LEAST_CONTRAST.mark,
  });
  return emphasis.rows.map((row, index) => {
    const name = `emphasis-${index}`;
    return (
      <PlacedThesisRow key={name} {...{ name, copy: emphasis, row, left }}>
        <Underline
          disabled={!annotations || drawn[index] === 0}
          progress={drawn[index]}
          color={lineColor}
          iterations={1}
          maxRandomnessOffset={mark.randomness}
          padding={{ top: emphasis.baseline + mark.drop - emphasis.lineHeight }}
          roughness={sketch.annotation.roughness}
          seed={underline.seed}
          strokeWidth={mark.strokeWidth}
        >
          {_endAtLastLetter(row.text)}
        </Underline>
      </PlacedThesisRow>
    );
  });
}
