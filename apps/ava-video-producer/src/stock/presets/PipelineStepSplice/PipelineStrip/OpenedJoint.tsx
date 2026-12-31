import { propGt } from "@avandar/utils";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JOINT_WIDTH } from "../getSpliceGeometryFromInputAndFrame";
import { SpliceJoint } from "../SpliceJoint";
import type { Input } from "../PipelineStepSplice.schema";
import type { ReactNode } from "react";

type Props = {
  /** The right edge of the card before the joint. */
  left: number;
  /** The left edge of the card after it. */
  right: number;
  joinStyle: Input["joinStyle"];
  accent: string;
  /** How strongly the joint stands out, from 0 to 1. */
  emphasis: number;
};

/**
 * The one original joint that opens. Each of its two halves stays on its own
 * card, so the gap shows between them. Drawn by `PipelineStrip` until the new
 * card lands.
 */
export function OpenedJoint({
  left,
  right,
  joinStyle,
  accent,
  emphasis,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const half = JOINT_WIDTH / 2;
  const isOpen = right - left > JOINT_WIDTH;
  const ends = isOpen
    ? [
        { left, right: left + half, hasTab: false },
        { left: right - half, right, hasTab: true },
      ]
    : [{ left, right, hasTab: true }];
  const looks = [
    { color: tokens.color.inactive, opacity: 1 },
    { color: accent, opacity: emphasis },
  ].filter(propGt("opacity", 0));
  return (
    <>
      {looks.map(({ color, opacity }) => {
        return (
          <g key={color} opacity={opacity}>
            {ends.map((end) => {
              return (
                <SpliceJoint
                  key={end.hasTab ? "right" : "left"}
                  {...end}
                  joinStyle={joinStyle}
                  color={color}
                />
              );
            })}
          </g>
        );
      })}
    </>
  );
}
