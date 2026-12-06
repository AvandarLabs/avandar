import { prop } from "@avandar/utils";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { SourceFragmentText } from "./SourceFragmentText";
import { SourceSentenceBacking } from "./SourceSentenceBacking";
import { useSourceSentencePresentation } from "./useSourceSentencePresentation";
import type { Input } from "../UtteranceToModelDraft.schema.ts";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  background: string;
};
/** Exact fragments stay in place while only mapped fragments are underlined. */
export function SourceSentence(props: Readonly<Props>): ReactNode {
  const presentation = useSourceSentencePresentation(props);

  const top = 96;
  const backing = {
    x: 44,
    y: top,
    width: 896,
    height: Math.max(...presentation.parts.map(prop("y"))) - top + 14,
  };
  return (
    <g aria-label={props.input.sentenceParts.map(prop("text")).join("")}>
      <SourceSentenceBacking bounds={backing} background={props.background} />
      {presentation.parts.map((part, index) => {
        return (
          <g key={part.id} data-source-fragment={part.id}>
            <SourceFragmentText
              part={part}
              index={index}
              tokens={presentation.tokens}
              bounds={backing}
            />
            {presentation.mapped.has(part.id) ? (
              <SketchedShape
                shape={{
                  kind: "path",
                  d: `M${part.x} ${part.y + 8} h${part.width * presentation.motion.ramp(props.frame, 12, presentation.motion.scale(36))}`,
                }}
                profile={presentation.tokens.sketch.shape}
                stroke={props.accent}
                strokeWidth={presentation.scales.stroke(
                  presentation.tokens.stroke.default,
                )}
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
