import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PROMISED_DASH } from "../MeasuredStructure/MeasuredStructure";
import type { ReactNode } from "react";

type Props = { accent: string };

const KEY = { y: 74, width: 24 };
const PROMISE_X = 48;
const OBSERVATION_X = 505;

/** The line of the promise and that of the structure, before their captions. */
export function CaptionKeys({ accent }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = useCappedStroke("default");
  const line = { profile: sketch.shape, strokeWidth };
  return (
    <g>
      <SteadyShape
        {...line}
        shape={{
          kind: "path",
          d: `M${PROMISE_X} ${KEY.y} H${PROMISE_X + KEY.width}`,
        }}
        stroke={quiet}
        strokeDasharray={PROMISED_DASH}
      />
      <SteadyShape
        {...line}
        shape={{
          kind: "path",
          d: `M${OBSERVATION_X} ${KEY.y} H${OBSERVATION_X + KEY.width}`,
        }}
        stroke={accent}
      />
    </g>
  );
}
