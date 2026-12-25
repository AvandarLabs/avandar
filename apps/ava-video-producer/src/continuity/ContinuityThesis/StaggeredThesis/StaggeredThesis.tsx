import { StageTheme } from "../../../scenes/StageTheme/StageTheme";
import { useVideoMotion } from "../../../videoTheme/useVideoMotion";
import {
  useVideoProps,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import css from "../ContinuityThesis.module.css";
import { ContinuityThesisEmphasis } from "../ContinuityThesisEmphasis/ContinuityThesisEmphasis";
import type { ContinuityBeat } from "../../continuitySchema/continuitySchema";
import type { ReactNode } from "react";

type Props = {
  content: Extract<ContinuityBeat["content"], { kind: "thesis" }>;
  frame: number;
  accent: string;
};

/**
 * A statement whose lines enter one after another, underlined in the theme's
 * way. `ContinuityThesis` draws it for a beat that sets none of the options.
 */
export function StaggeredThesis({
  content,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const thesis = useVideoProps({
    name: "Thesis",
    props: {},
  });
  const tokens = useVideoTokens();
  const motion = useVideoMotion();
  const thesisTextStyle = StageTheme.getStageTextStyle({
    role: tokens.text.stage.thesis,
    fields: [],
  });
  return (
    <div className={css.continuityThesis}>
      {content.lines.map((line, index) => {
        return (
          <div
            className={css.continuityThesisLine}
            key={line}
            style={{
              ...thesisTextStyle,
              ...motion.enter(frame, index * motion.scale(thesis.lineStagger), {
                y: thesis.lineDistance,
                dur: motion.scale(thesis.lineDuration),
                easing: motion.curve(thesis.lineEasing),
              }),
            }}
          >
            {line}
          </div>
        );
      })}
      <ContinuityThesisEmphasis
        emphasis={content.emphasis}
        frame={frame}
        accent={accent}
      />
    </div>
  );
}
