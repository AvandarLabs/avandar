import { useCopyFill } from "../../../primitives/RoomyLabel/useCopyFill";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReleaseIssueTabRect } from "./getReleaseIssueTabRect";
import { RELEASE_NOTCH } from "./ReleaseNotchGeometry.constants";
import type { Input } from "../ReleaseRepairObligations.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "issueMarks"> & {
  issueId: string;
  /** Whether it hangs on the page or in the list. */
  place: "artifact" | "register";
  /** The edge it hangs on. */
  x: number;
  y: number;
  color: string;
  strokeWidth: number;
};

/** A tab or a notch, alike on the page and in the list. */
export function IssueMarkShape({
  issueMarks,
  issueId,
  place,
  x,
  y,
  color,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const fill = useCopyFill();
  const isOnPage = place === "artifact";
  const line = {
    "data-page-mark": isOnPage ? issueId : undefined,
    "data-register-mark": isOnPage ? undefined : issueId,
    stroke: color,
    strokeWidth,
  };
  if (issueMarks === "tabs") {
    return (
      <SteadyRect
        data-issue-tab={isOnPage ? issueId : undefined}
        {...getReleaseIssueTabRect({ artifactX: x, y })}
        rx={scales.corner(2)}
        fill={fill}
        {...line}
      />
    );
  }
  const { halfHeight, tipX } = RELEASE_NOTCH;
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d: `M${x} ${y - halfHeight} l${tipX} ${halfHeight} l-${tipX} ${halfHeight}`,
      }}
      profile={tokens.sketch.shape}
      data-issue-notch={isOnPage ? issueId : undefined}
      fill="none"
      {...line}
    />
  );
}
