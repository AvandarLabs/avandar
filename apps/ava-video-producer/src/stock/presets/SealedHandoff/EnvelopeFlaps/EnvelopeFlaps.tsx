import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EnvelopeCover } from "../EnvelopeCover";
import { ClearOfAddress } from "./ClearOfAddress";
import { EnvelopeFlap } from "./EnvelopeFlap";
import type { getFlapsFromFolds } from "../envelopeGeometryHelpers";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof ClearOfAddress>,
  "id" | "plates" | "addressOpacity"
> & {
  flaps: ReturnType<typeof getFlapsFromFolds>;
  isClosed: boolean;
  accent: string;
  /** How far the last flap is down, from 0 to 1. */
  coverProgress: number;
};

/** The flaps in the order they fold in, the top one last and over the rest. */
export function EnvelopeFlaps({
  flaps: { lower, sides, top },
  isClosed,
  accent,
  coverProgress,
  ...address
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-cover-progress={coverProgress}>
      {isClosed ? <EnvelopeCover /> : undefined}
      <ClearOfAddress {...address}>
        <EnvelopeFlap
          path={lower.path}
          fill={color.elevated}
          stroke={color.line}
        />
        <EnvelopeFlap
          path={sides.path}
          fill={color.surface}
          stroke={color.line}
        />
        {top.isOverBrief ? (
          <g data-final-flap="opaque">
            <EnvelopeFlap
              path={top.path}
              fill={color.surface}
              stroke={accent}
            />
          </g>
        ) : undefined}
      </ClearOfAddress>
    </g>
  );
}
