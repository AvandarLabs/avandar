import { useMemo } from "react";
import { useVideoMotion } from "../../../videoTheme/useVideoMotion";
import {
  useVideoProps,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import { getThesisLayoutFromContent } from "../thesisLayout/getThesisLayoutFromContent";
import css from "./PlacedThesis.module.css";
import { PlacedThesisLine } from "./PlacedThesisLine";
import { UnderlinedTakeaway } from "./UnderlinedTakeaway";
import type { ContinuityBeat } from "../../continuitySchema/continuitySchema";
import type { ThesisLayout } from "../thesisLayout/getThesisLayoutFromContent";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  content: Extract<ContinuityBeat["content"], { kind: "thesis" }>;
  frame: number;
  accent: string;
};

/** Where the statement stands. It is measured again only when it changes. */
function useThesisLayout(content: Props["content"]): ThesisLayout {
  const thesis = useVideoProps({ name: "Thesis", props: {} });
  const { text, sketch } = useVideoTokens();
  const { roughness } = sketch.annotation;
  return useMemo(() => {
    return getThesisLayoutFromContent({
      content,
      thesis,
      stage: text.stage,
      roughness,
    });
  }, [content, thesis, text, roughness]);
}

/**
 * A statement in measured rows, each at its own place on the stage, with a
 * line under every row of its takeaway. `ContinuityThesis` draws it for a beat
 * that sets one of the options of a statement.
 */
export function PlacedThesis({
  content,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const thesis = useVideoProps({ name: "Thesis", props: {} });
  const motion = useVideoMotion();
  const layout = useThesisLayout(content);
  const getEntrance = (index: number): CSSProperties | undefined => {
    return content.settled
      ? undefined
      : motion.enter(frame, index * motion.scale(thesis.lineStagger), {
          y: thesis.lineDistance,
          dur: motion.scale(thesis.lineDuration),
          easing: motion.curve(thesis.lineEasing),
        });
  };
  return (
    <>
      {layout.lines.map((copy, index) => {
        return (
          <PlacedThesisLine
            key={content.lines[index]}
            {...{ index, copy, left: layout.left }}
            entrance={getEntrance(index)}
          />
        );
      })}
      <div className={css.placedThesisTakeaway}>
        <UnderlinedTakeaway
          {...{ layout, frame, accent }}
          drawFrames={content.underline?.drawFrames}
        />
      </div>
    </>
  );
}
