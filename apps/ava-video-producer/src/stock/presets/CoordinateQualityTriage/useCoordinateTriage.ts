import { useMemo } from "react";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getDeparturesFromPlans } from "./getDeparturesFromPlans";
import { getTriageLayoutFromInput } from "./getTriageLayoutFromInput";
import {
  makeCoordinateTriageFromInputAndFrame,
  type CoordinateTriage,
} from "./makeCoordinateTriageFromInputAndFrame";
import type { Input } from "./CoordinateQualityTriage.schema";

/** The rows of an input on one frame, timed by the surrounding theme. */
export function useCoordinateTriage({
  rows,
  frame,
}: Readonly<{ rows: Input["rows"]; frame: number }>): CoordinateTriage {
  const { travel } = GraphicThemeHooks.useGraphicMotion();
  const plan = useMemo(() => {
    const layout = getTriageLayoutFromInput({ rows });
    const { easing } = travel;
    const departures = getDeparturesFromPlans({ plans: layout.rows, easing });
    return { layout, easing, departures };
  }, [rows, travel]);
  return makeCoordinateTriageFromInputAndFrame({ ...plan, frame });
}
