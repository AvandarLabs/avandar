import { useVideoMotion } from "../../../videoTheme/useVideoMotion";
import { useVideoProps } from "../../../videoTheme/videoThemeHelpers";
import { useThesisLayout } from "../thesisLayout/useThesisLayout";
import css from "./PlacedThesis.module.css";
import { PlacedThesisLine } from "./PlacedThesisLine/PlacedThesisLine";
import { UnderlinedTakeaway } from "./UnderlinedTakeaway/UnderlinedTakeaway";
import type { ContinuityBeat } from "../../continuitySchema/continuitySchema";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  content: Extract<ContinuityBeat["content"], { kind: "thesis" }>;
  frame: number;
  accent: string;
};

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
  return layout ? (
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
  ) : null;
}
