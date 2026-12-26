import { ScopeTopicCopy } from "../ScopeTopicCopy";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../ScopeAperture.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  topic: Input["topics"][number];
  showExcluded: boolean;
  index: number;
  x: number;
  y: number;
  opacity: number;
  aperture?: TextFitContainer;
};

/** Positions the topic and its copy at their current animated pose. */
export function ScopeTopicTopic({
  frame,
  accent,
  topic,
  showExcluded,
  index,
  x,
  y,
  opacity,
  aperture,
}: Readonly<Props>): ReactNode {
  return (
    <g
      data-topic={topic.id}
      data-topic-position={topic.id}
      data-x={x}
      data-y={y}
      transform={`translate(${x} ${y})`}
      opacity={opacity}
      aria-hidden={!topic.included && !showExcluded && frame >= 120}
    >
      <ScopeTopicCopy
        {...{ topic, accent, index, aperture }}
        offset={{ x, y }}
      />
    </g>
  );
}
