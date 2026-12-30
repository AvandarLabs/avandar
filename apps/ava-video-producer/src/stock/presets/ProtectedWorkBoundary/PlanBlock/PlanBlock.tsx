import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCardInBlock } from "../blockBoxHelpers";
import { BoundaryCard } from "../BoundaryCard";
import { BOUNDARY_CUES } from "../boundaryCues.constants";
import { BlockBody } from "./BlockBody";
import { BlockCaptions } from "./BlockCaptions";
import type { RoomyType } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "../ProtectedWorkBoundary.schema";
import type { CaptionRows } from "../useCaptionRows";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  index: number;
  accent: string;
  patternId: string;
  type: RoomyType;
  rows: CaptionRows;
};

/** One block of the plan, with its commitment and what it is for. */
export function PlanBlock({
  frame,
  input,
  index,
  accent,
  patternId,
  type,
  rows,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const { id, kind, workLabel } = input.slots[index];
  const { plan: cue, planned: last } = BOUNDARY_CUES;
  const place = { index, numBlocks: input.slots.length };
  return (
    <g
      data-slot={id}
      data-kind={kind}
      data-commitment={workLabel ?? ""}
      opacity={getCueProgress({
        ...{ frame, cue, last, easing: reveal.easing },
        frames: reveal.duration,
      })}
    >
      <BlockBody
        {...{ ...place, id, accent, patternId }}
        wordsEnd={rows.end}
        isProtected={kind !== "work"}
      />
      {workLabel === null ? null : (
        <BoundaryCard
          box={getCardInBlock(place)}
          text={workLabel}
          fieldPath={["slots", index, "workLabel"]}
          stroke={quiet}
          type={type}
          mark={{ "data-commitment-card": id }}
        />
      )}
      <BlockCaptions {...{ input, index, type, rows }} />
    </g>
  );
}
