import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AssignmentLedger } from "./AssignmentLedger";
import { getAssignmentsFromLocations } from "./getAssignmentsFromLocations";
import { getLocationUncertaintyBoundaryTextSlots } from "./getLocationUncertaintyBoundaryTextSlots/getLocationUncertaintyBoundaryTextSlots";
import { UncertaintyMap } from "./UncertaintyMap";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";

/** Explicit authored scene props. */
export type Props = GraphicProps & { input: Input };

const SUMMARY_SLOT_IDS = [
  "copy.context",
  "copy.nominal",
  "copy.possible",
  "copy.definite",
  "summary.definite",
  "copy.unresolved",
  "summary.unresolved",
  "copy.total",
  "summary.total",
  "copy.unit",
] as const;

/**
 * LocationUncertaintyBoundary renders the supplied quantities and explicit
 * timeline.
 */
export function LocationUncertaintyBoundary({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getLocationUncertaintyBoundaryTextSlots({ input, theme });
  const assignments = getAssignmentsFromLocations(input);
  const definite = assignments.filter((location) => {
    return location.district >= 0;
  }).length;
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g
        data-definite={definite}
        data-unresolved={input.locations.length - definite}
      >
        <CheckedLabels slots={slots} ids={SUMMARY_SLOT_IDS} />
        <UncertaintyMap input={input} frame={frame} accent={accent} />
        <AssignmentLedger input={input} frame={frame} accent={accent} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
