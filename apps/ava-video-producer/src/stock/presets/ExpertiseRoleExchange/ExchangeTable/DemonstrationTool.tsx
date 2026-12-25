import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TOPIC_CUES } from "../getExchangeSchedule";
import type { Input } from "../ExpertiseRoleExchange.schema";
import type { ToolPose } from "../getToolPose";
import type { ExchangeScene } from "../useExchangeScene";
import type { ReactNode } from "react";

type Props = Pick<ExchangeScene, "toolExit" | "topicIndex"> & {
  tool: ToolPose;
  kind: Input["topics"][number]["demonstration"];
  frame: number;
  accent: string;
};

/** The guide or the ruler that belongs to the topic. */
export function DemonstrationTool({
  tool: { path, hold },
  kind,
  toolExit,
  topicIndex,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const drawing = (
    <g
      data-demonstration-tool={kind}
      data-hold-x={hold.x}
      data-hold-y={hold.y}
      opacity={1 - toolExit}
    >
      <SteadyShape
        shape={{ kind: "path", d: path }}
        profile={sketch.shape}
        fill={color.surface}
        stroke={accent}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
    </g>
  );
  // The second tool comes whole with its topic, for the hand already there.
  return topicIndex === 1 ? (
    drawing
  ) : (
    <CueFadeIn
      frame={frame}
      cue={TOPIC_CUES[0]}
      last={TOPIC_CUES[0] + 9}
      step="reveal"
    >
      {drawing}
    </CueFadeIn>
  );
}
