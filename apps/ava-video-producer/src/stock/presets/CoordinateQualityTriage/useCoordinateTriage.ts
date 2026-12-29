import { cacheByOwnerAndContent } from "../../caching/cacheByOwnerAndContent/cacheByOwnerAndContent";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getDeparturesFromPlans } from "./getDeparturesFromPlans";
import { getTriageLayoutFromInput } from "./getTriageLayoutFromInput";
import {
  makeCoordinateTriageFromInputAndFrame,
  type CoordinateTriage,
} from "./makeCoordinateTriageFromInputAndFrame";
import type { Input } from "./CoordinateQualityTriage.schema";

type Easing = (progress: number) => number;

/** Finding a clear way for every key takes a search, so a clip has one plan. */
const getPlan = cacheByOwnerAndContent(
  (easing: Easing, rows: Input["rows"]) => {
    const layout = getTriageLayoutFromInput({ rows });
    const departures = getDeparturesFromPlans({ plans: layout.rows, easing });
    return { layout, departures };
  },
);

/** The rows of an input on one frame, timed by the surrounding theme. */
export function useCoordinateTriage({
  rows,
  frame,
}: Readonly<{ rows: Input["rows"]; frame: number }>): CoordinateTriage {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const plan = getPlan(easing, rows);
  return makeCoordinateTriageFromInputAndFrame({ ...plan, easing, frame });
}
