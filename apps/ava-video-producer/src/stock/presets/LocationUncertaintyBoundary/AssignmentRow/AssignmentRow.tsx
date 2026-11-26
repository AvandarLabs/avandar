import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LocationCheckedLabel } from "../LocationCheckedLabel";
import { AccountingBracket } from "./AccountingBracket";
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
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g data-assignment={location.id} data-district-index={location.district}>
      {isFocused ? (
        <FocusedRecord id={location.id} index={index} accent={accent} />
      ) : undefined}
      <g>
        <LocationCheckedLabel slotId={`assignments.${index}.rowIndex`} />
        <LocationCheckedLabel slotId={`assignments.${index}.label`} />
        <LocationCheckedLabel slotId={`assignments.${index}.district`} />
      </g>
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
