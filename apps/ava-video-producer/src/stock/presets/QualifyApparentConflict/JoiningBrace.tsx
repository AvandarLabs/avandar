import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  BRACE_DROP,
  BRACE_TIP,
  CENTER_X,
  PANEL_REACH,
} from "./conflictLayout.constants";
import { BRACE_CUE, BRACE_JOINED } from "./conflictSchedule";
import type { ConflictLayout } from "./useConflictLayout";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  id: string;
  accent: string;
  layout: ConflictLayout;
};

/** Room around the brace for its width and a hand-drawn wobble. */
const MARGIN = 12;
/** How far the bar bends into its tip. */
const BEND = 14;

/** The brace from the bottom of one panel to that of the other. */
function _getBracePath(panelBottom: number): string {
  const bar = panelBottom + BRACE_DROP;
  const left = CENTER_X - PANEL_REACH;
  const right = CENTER_X + PANEL_REACH;
  return [
    `M${left} ${panelBottom} V${bar} H${CENTER_X - BEND}`,
    `Q${CENTER_X} ${bar} ${CENTER_X} ${bar + BRACE_TIP}`,
    `Q${CENTER_X} ${bar} ${CENTER_X + BEND} ${bar}`,
    `H${right} V${panelBottom}`,
  ].join(" ");
}

/** What shows of the brace from either side until its halves meet. */
function useBraceHalves({
  frame,
  panelBottom,
}: Readonly<{ frame: number; panelBottom: number }>): Array<{
  side: string;
  shown: { x: number; y: number; width: number; height: number };
}> {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const width = Motion.mix({
    t: getSteadyProgress({
      frame,
      from: BRACE_CUE - 1,
      to: BRACE_JOINED,
      easing,
    }),
    from: 2 * MARGIN,
    to: PANEL_REACH + MARGIN,
  });
  const shown = {
    y: panelBottom - MARGIN,
    width,
    height: BRACE_DROP + BRACE_TIP + 2 * MARGIN,
  };
  const left = CENTER_X - PANEL_REACH - MARGIN;
  const right = CENTER_X + PANEL_REACH + MARGIN;
  return [
    { side: "left", shown: { ...shown, x: left } },
    { side: "right", shown: { ...shown, x: right - width } },
  ];
}

/**
 * The brace that joins both panels. It grows from the two of them and meets
 * in the middle, over its words. Both halves are the same line behind a clip,
 * and the joined brace is that line itself.
 */
export function JoiningBrace({
  frame,
  id,
  accent,
  layout: { panel, lineWidth },
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const halves = useBraceHalves({ frame, panelBottom: panel.bottom });
  if (frame < BRACE_CUE) {
    return null;
  }
  const brace = (
    <SteadyShape
      shape={{ kind: "path", d: _getBracePath(panel.bottom) }}
      profile={sketch.shape}
      stroke={accent}
      strokeWidth={lineWidth}
    />
  );
  if (frame >= BRACE_JOINED) {
    return (
      <g data-joining-brace="true" opacity={1}>
        {brace}
      </g>
    );
  }
  return (
    <g data-joining-brace="true">
      {halves.map(({ side, shown }) => {
        const clipId = `${id}-brace-${side}`;
        return (
          <g key={side}>
            <clipPath id={clipId}>
              <rect {...shown} />
            </clipPath>
            <g clipPath={`url(#${clipId})`}>{brace}</g>
          </g>
        );
      })}
    </g>
  );
}
