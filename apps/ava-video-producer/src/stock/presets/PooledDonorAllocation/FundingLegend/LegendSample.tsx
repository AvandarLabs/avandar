import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FLEXIBLE_SIGN, TAG_MIDDLE } from "../RequestTag/requestTag.constants";
import { useRequestTag } from "../RequestTag/useRequestTag";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { ReactNode } from "react";

/** What a word of the legend explains. */
export type LegendKind = "credit" | "earmarked" | "flexible" | "allocated";

/** Around the middle of the sample. */
const CREDIT_RADIUS = 7.5;
const ENVELOPE = "M-9 -6 H9 V6 H-9 Z M-9 -6 L0 1 L9 -6";
/** The middle of the diamond, from the middle of the credit it is on. */
const SIGN_MIDDLE = 13;
const SIGN_SCALE = 1.4;

type Props = {
  kind: LegendKind;
  x: number;
  y: number;
  look: FundingLook;
};

function _getOutline(kind: LegendKind) {
  return kind === "credit"
    ? ({ kind: "circle", cx: 0, cy: 0, r: CREDIT_RADIUS } as const)
    : ({ kind: "path", d: ENVELOPE } as const);
}

/** One sign as it is on the credits and envelopes, next to what it means. */
export function LegendSample({ kind, x, y, look }: Readonly<Props>): ReactNode {
  const { shape: profile } = GraphicThemeHooks.useGraphicTokens().sketch;
  const { path } = useRequestTag();
  if (kind === "earmarked") {
    return (
      <g data-legend={kind} transform={`translate(${x} ${y - TAG_MIDDLE})`}>
        <path d={path} fill={look.tag} />
      </g>
    );
  }
  if (kind === "flexible") {
    return (
      <g
        data-legend={kind}
        transform={`translate(${x} ${y - SIGN_MIDDLE * SIGN_SCALE}) scale(${SIGN_SCALE})`}
      >
        <path d={FLEXIBLE_SIGN} fill={look.flexible} />
      </g>
    );
  }
  return (
    <g data-legend={kind} transform={`translate(${x} ${y})`}>
      <SteadyShape
        shape={_getOutline(kind)}
        profile={profile}
        fill={look.surface}
        stroke={look.accent}
        strokeWidth={Math.min(look.lines.credit, 2)}
      />
    </g>
  );
}
