import { VIDEO_FONT_REGISTRY } from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AccountingBracket } from "./AccountingBracket";
import { AssignmentLabels } from "./AssignmentLabels";
import { FocusedRecord } from "./FocusedRecord";
import type { getAssignmentsFromLocations } from "../getAssignmentsFromLocations";
import type { ReactNode } from "react";

type Props = {
  location: ReturnType<typeof getAssignmentsFromLocations>[number];
  index: number;
  frame: number;
  accent: string;
  isFocused: boolean;
};

/**
 * The focused record row mirrors the map's ring without changing accounting.
 */
export function AssignmentRow({
  location,
  index,
  frame,
  accent,
  isFocused,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const isCurated =
    VIDEO_FONT_REGISTRY[tokens.text.graphic.data.fontId].source === "curated";
  const container =
    isFocused && isCurated
      ? {
          left: 472,
          top: 315 + index * 31,
          width: 370,
          height: 25,
          radius: scales.corner(tokens.corner.chip),
          stroke: scales.stroke(tokens.stroke.default) / 2,
        }
      : undefined;
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g data-assignment={location.id} data-district-index={location.district}>
      {isFocused ? (
        <FocusedRecord id={location.id} index={index} accent={accent} />
      ) : undefined}
      <AssignmentLabels {...{ location, index, container }} />
      <AccountingBracket
        location={location}
        index={index}
        frame={frame}
        accent={accent}
        tokens={tokens}
        motion={motion}
      />
    </g>
  );
}
