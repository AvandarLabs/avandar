import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FIRST_LANE_X, LANE_GAP, type Point } from "../releaseLayout.constants";
import { getLineSpan } from "../releaseScheduleHelpers";
import { getLinePath } from "./getLinePath";
import { LinePort } from "./LinePort";
import type { ReactNode } from "react";

type Props = {
  issueId: string;
  /** Its place in the list, from 0. */
  index: number;
  /** Where the point's mark on the page has its outer edge. */
  source: Point;
  /** The outer edge and the middle of the point's mark in the list. */
  target: Point;
  frame: number;
  accent: string;
};

/** The dashed line from a point on the page to its row, with its end. */
export function ObligationUnfold({
  issueId,
  index,
  source,
  target,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { dash } = GraphicThemeHooks.useGraphicTheme().atomic;
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const strokeWidth = useCappedStroke("default");
  const { from, to } = getLineSpan(index);
  const port = { x: FIRST_LANE_X - LANE_GAP * index, y: target.y };
  if (frame <= from) {
    return undefined;
  }
  const progress = getSteadyProgress({ frame, from, to, easing });
  return (
    <>
      <SteadyShape
        shape={{ kind: "path", d: getLinePath({ source, port, progress }) }}
        data-obligation-unfold={issueId}
        strokeDasharray={dash.spaced.join(" ")}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={strokeWidth}
      />
      {progress < 1 ? undefined : (
        <LinePort
          markX={target.x}
          {...{ issueId, port, accent, strokeWidth }}
        />
      )}
    </>
  );
}
